// M6 – Documents API tests (SCRUM-87)
const fs = require('fs');
const os = require('os');
const path = require('path');

// Uploaded files go to a temporary folder, never to server/uploads.
const UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'serpent-docs-'));
process.env.UPLOAD_DIR = UPLOAD_DIR;

const request = require('supertest');
const { createTestApp, makeToken } = require('./helpers');
const { seedFixtures } = require('./fixtures');

let app, db, f;
beforeEach(() => {
  ({ app, db } = createTestApp());
  f = seedFixtures(db);
  db.prepare('INSERT INTO specialist_links (childId, specialistId, specialistType) VALUES (?, ?, ?)')
    .run(f.childId, f.specialist.id, 'teacher');
});

afterAll(() => fs.rmSync(UPLOAD_DIR, { recursive: true, force: true }));

// Small but real file contents: each starts with the bytes of its type.
const PDF = Buffer.from('%PDF-1.4\n% test document\n%%EOF\n');
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(16)]);

const url = (childId = f.childId) => `/api/children/${childId}/documents`;
const as = (user) => ({ Authorization: `Bearer ${makeToken(user)}` });
const upload = (user, content, filename, contentType, childId) =>
  request(app).post(url(childId)).set(as(user)).attach('file', content, { filename, contentType });

describe('M6 – upload (SCRUM-84)', () => {
  it('lets the parent upload a PDF (FR-M6-01)', async () => {
    const res = await upload(f.parent, PDF, 'report.pdf', 'application/pdf');
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      fileName: 'report.pdf',
      mimeType: 'application/pdf',
      sizeBytes: PDF.length,
      uploadedBy: f.parent.id,
      uploaderName: 'Test Parent',
    });
    expect(res.body).not.toHaveProperty('storedName');
  });

  it('lets a linked specialist upload JPEG and PNG images (FR-M6-01)', async () => {
    expect((await upload(f.specialist, JPG, 'photo.jpg', 'image/jpeg')).status).toBe(201);
    expect((await upload(f.specialist, PNG, 'drawing.png', 'image/png')).status).toBe(201);
  });

  it('keeps Turkish characters in the file name', async () => {
    const res = await upload(f.parent, PDF, 'gelişim raporu ğüşıöç.pdf', 'application/pdf');
    expect(res.status).toBe(201);
    expect(res.body.fileName).toBe('gelişim raporu ğüşıöç.pdf');
  });

  it('stores the file on disk under a random name', async () => {
    const res = await upload(f.parent, PDF, 'report.pdf', 'application/pdf');
    const row = db.prepare('SELECT storedName FROM documents WHERE id = ?').get(res.body.id);
    expect(row.storedName).not.toBe('report.pdf');
    expect(fs.readFileSync(path.join(UPLOAD_DIR, row.storedName))).toEqual(PDF);
  });

  it('rejects unsupported file types (FR-M6-02)', async () => {
    const txt = await upload(f.parent, Buffer.from('hello'), 'notes.txt', 'text/plain');
    expect(txt.status).toBe(400);
    expect(txt.body.error).toMatch(/PDF, JPEG and PNG/);
  });

  it('rejects a file whose content does not match its type (FR-M6-02)', async () => {
    const fake = await upload(f.parent, Buffer.from('MZ not really a pdf'), 'virus.pdf', 'application/pdf');
    expect(fake.status).toBe(400);
  });

  it('rejects a file whose extension does not match its type (FR-M6-02)', async () => {
    expect((await upload(f.parent, PDF, 'report.exe', 'application/pdf')).status).toBe(400);
    expect((await upload(f.parent, PDF, 'report.pdf', 'image/png')).status).toBe(400);
  });

  it('accepts a real PDF when the browser does not know its type', async () => {
    const res = await upload(f.parent, PDF, 'report.pdf', 'application/octet-stream');
    expect(res.status).toBe(201);
    expect(res.body.mimeType).toBe('application/pdf');
  });

  it('rejects files larger than 10 MB (FR-M6-02)', async () => {
    const big = Buffer.concat([PDF, Buffer.alloc(10 * 1024 * 1024)]);
    const res = await upload(f.parent, big, 'big.pdf', 'application/pdf');
    expect(res.status).toBe(413);
    expect(res.body.error).toMatch(/10 MB/);
    expect(db.prepare('SELECT COUNT(*) AS n FROM documents').get().n).toBe(0);
  });

  it('accepts a file of exactly 10 MB', async () => {
    const exact = Buffer.concat([PDF, Buffer.alloc(10 * 1024 * 1024 - PDF.length)]);
    expect((await upload(f.parent, exact, 'exact.pdf', 'application/pdf')).status).toBe(201);
  });

  it('returns 400 when no file is sent', async () => {
    const res = await request(app).post(url()).set(as(f.parent)).field('note', 'no file');
    expect(res.status).toBe(400);
  });

  it('returns 400 when the file is sent in another field', async () => {
    const res = await request(app).post(url()).set(as(f.parent))
      .attach('document', PDF, { filename: 'report.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(400);
  });
});

describe('M6 – list and download (SCRUM-85)', () => {
  it('lists documents newest first with name, type, uploader and date (FR-M6-03)', async () => {
    await upload(f.parent, PDF, 'first.pdf', 'application/pdf');
    await upload(f.specialist, PNG, 'second.png', 'image/png');

    const res = await request(app).get(url()).set(as(f.specialist));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0]).toMatchObject({ fileName: 'second.png', mimeType: 'image/png', uploaderName: 'Linked Specialist' });
    expect(res.body[1]).toMatchObject({ fileName: 'first.pdf', uploaderName: 'Test Parent' });
    expect(res.body[0].uploadedAt).toEqual(expect.any(String));
  });

  it('only lists documents of the requested child', async () => {
    const otherChild = Number(db.prepare('INSERT INTO children (parentId, name) VALUES (?, ?)')
      .run(f.parent.id, 'Sibling').lastInsertRowid);
    await upload(f.parent, PDF, 'sibling.pdf', 'application/pdf', otherChild);

    const res = await request(app).get(url()).set(as(f.parent));
    expect(res.body).toHaveLength(0);
  });

  it('returns the file for viewing in the browser (FR-M6-04)', async () => {
    const { body: doc } = await upload(f.parent, PDF, 'report.pdf', 'application/pdf');
    const res = await request(app).get(`${url()}/${doc.id}/file`).set(as(f.specialist));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/pdf/);
    expect(res.headers['content-disposition']).toMatch(/^inline/);
    expect(Buffer.from(res.body)).toEqual(PDF);
  });

  it('returns the file as a download with ?download=1 (FR-M6-04)', async () => {
    const { body: doc } = await upload(f.parent, PNG, 'çizim.png', 'image/png');
    const res = await request(app).get(`${url()}/${doc.id}/file?download=1`).set(as(f.parent));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/image\/png/);
    expect(res.headers['content-disposition']).toBe(`attachment; filename*=UTF-8''${encodeURIComponent('çizim.png')}`);
  });

  it('returns 404 for an unknown document or one of another child', async () => {
    expect((await request(app).get(`${url()}/999/file`).set(as(f.parent))).status).toBe(404);

    const otherChild = Number(db.prepare('INSERT INTO children (parentId, name) VALUES (?, ?)')
      .run(f.parent.id, 'Sibling').lastInsertRowid);
    const { body: doc } = await upload(f.parent, PDF, 'sibling.pdf', 'application/pdf', otherChild);
    expect((await request(app).get(`${url()}/${doc.id}/file`).set(as(f.parent))).status).toBe(404);
  });

  it('returns 404 when the file is missing on disk', async () => {
    const { body: doc } = await upload(f.parent, PDF, 'report.pdf', 'application/pdf');
    const { storedName } = db.prepare('SELECT storedName FROM documents WHERE id = ?').get(doc.id);
    fs.rmSync(path.join(UPLOAD_DIR, storedName));
    expect((await request(app).get(`${url()}/${doc.id}/file`).set(as(f.parent))).status).toBe(404);
  });
});

describe('M6 – access rules (FR-M6-05, NFR-02)', () => {
  it('requires login on every route', async () => {
    expect((await request(app).get(url())).status).toBe(401);
    expect((await request(app).post(url())).status).toBe(401);
    expect((await request(app).get(`${url()}/1/file`)).status).toBe(401);
  });

  it('rejects the child with 403 on every route, even for their own documents', async () => {
    const { body: doc } = await upload(f.parent, PDF, 'report.pdf', 'application/pdf');
    expect((await request(app).get(url()).set(as(f.childUser))).status).toBe(403);
    expect((await upload(f.childUser, PDF, 'mine.pdf', 'application/pdf')).status).toBe(403);
    expect((await request(app).get(`${url()}/${doc.id}/file`).set(as(f.childUser))).status).toBe(403);
  });

  it('rejects another parent and an unlinked specialist with 403', async () => {
    const { body: doc } = await upload(f.parent, PDF, 'report.pdf', 'application/pdf');
    for (const user of [f.otherParent, f.otherSpecialist]) {
      expect((await request(app).get(url()).set(as(user))).status).toBe(403);
      expect((await upload(user, PDF, 'x.pdf', 'application/pdf')).status).toBe(403);
      expect((await request(app).get(`${url()}/${doc.id}/file`).set(as(user))).status).toBe(403);
    }
  });

  it('ends a specialist\'s access as soon as they are unlinked', async () => {
    const { body: doc } = await upload(f.specialist, PDF, 'report.pdf', 'application/pdf');
    db.prepare('DELETE FROM specialist_links WHERE specialistId = ?').run(f.specialist.id);
    expect((await request(app).get(url()).set(as(f.specialist))).status).toBe(403);
    expect((await request(app).get(`${url()}/${doc.id}/file`).set(as(f.specialist))).status).toBe(403);
  });

  it('returns 404 for a child that does not exist', async () => {
    expect((await request(app).get(url(999)).set(as(f.parent))).status).toBe(404);
  });
});
