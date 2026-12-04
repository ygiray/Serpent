// M6 – End-to-end test of the documents feature for v1.0 (SCRUM-95)
// documents.test.js tests each route on its own with ready-made tokens.
// This file walks through the whole user story, the way the app is used:
// real login with e-mail and password, link a specialist, upload, list, view, download, unlink.
const fs = require('fs');
const os = require('os');
const path = require('path');

const UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'serpent-e2e-'));
process.env.UPLOAD_DIR = UPLOAD_DIR;

const request = require('supertest');
const { createTestApp } = require('./helpers');
const { seedFixtures } = require('./fixtures');

afterAll(() => fs.rmSync(UPLOAD_DIR, { recursive: true, force: true }));

const PDF = Buffer.from('%PDF-1.4\n% school report\n%%EOF\n');
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);

describe('M6 – documents, end to end (SCRUM-95)', () => {
  it('parent and linked specialist share documents; child and others are kept out', async () => {
    const { app, db } = createTestApp();
    seedFixtures(db);
    const agent = request(app);

    // 1. Everyone logs in with e-mail and password, like on the login page.
    const login = async (email) => {
      const res = await agent.post('/api/auth/login').send({ email, password: 'password' });
      expect(res.status).toBe(200);
      return { Authorization: `Bearer ${res.body.token}` };
    };
    const parent = await login('parent@test.com');
    const specialist = await login('specialist@test.com');
    const otherSpecialist = await login('other-specialist@test.com');
    const child = await login('child@test.com');

    // 2. The parent finds their child.
    const children = await agent.get('/api/children').set(parent);
    expect(children.status).toBe(200);
    const childId = children.body[0].id;
    const docs = `/api/children/${childId}/documents`;

    // 3. Not linked yet: the specialist cannot see the documents.
    expect((await agent.get(docs).set(specialist)).status).toBe(403);

    // 4. The parent uploads a PDF report (Turkish file name).
    const pdf = await agent.post(docs).set(parent)
      .attach('file', PDF, { filename: 'Okul karnesi Şubat.pdf', contentType: 'application/pdf' });
    expect(pdf.status).toBe(201);
    expect(pdf.body.fileName).toBe('Okul karnesi Şubat.pdf');

    // 5. A fake PDF is refused, and nothing is saved for it.
    const fake = await agent.post(docs).set(parent)
      .attach('file', Buffer.from('MZ not a pdf'), { filename: 'virus.pdf', contentType: 'application/pdf' });
    expect(fake.status).toBe(400);

    // 6. The parent links the specialist.
    const link = await agent.post(`/api/children/${childId}/links`).set(parent)
      .send({ email: 'specialist@test.com', specialistType: 'psychologist' });
    expect(link.status).toBe(201);

    // 7. The specialist now sees the list, uploads an image, and both appear for the parent.
    expect((await agent.get(docs).set(specialist)).body).toHaveLength(1);
    const png = await agent.post(docs).set(specialist)
      .attach('file', PNG, { filename: 'drawing.png', contentType: 'image/png' });
    expect(png.status).toBe(201);

    const list = await agent.get(docs).set(parent);
    expect(list.body.map((d) => d.fileName)).toEqual(['drawing.png', 'Okul karnesi Şubat.pdf']);
    expect(list.body.map((d) => d.uploaderName)).toEqual(['Linked Specialist', 'Test Parent']);

    // 8. View and download give back the same bytes.
    const view = await agent.get(`${docs}/${pdf.body.id}/file`).set(specialist).buffer(true);
    expect(view.status).toBe(200);
    expect(view.headers['content-type']).toBe('application/pdf');
    expect(view.headers['content-disposition']).toMatch(/^inline/);
    expect(Buffer.from(view.body).equals(PDF)).toBe(true);

    const download = await agent.get(`${docs}/${png.body.id}/file?download=1`).set(parent).buffer(true);
    expect(download.status).toBe(200);
    expect(download.headers['content-disposition']).toMatch(/^attachment/);
    expect(Buffer.from(download.body).equals(PNG)).toBe(true);

    // 9. The child, and a specialist who is not linked, are refused everywhere.
    for (const who of [child, otherSpecialist]) {
      expect((await agent.get(docs).set(who)).status).toBe(403);
      expect((await agent.get(`${docs}/${pdf.body.id}/file`).set(who)).status).toBe(403);
      expect((await agent.post(docs).set(who)
        .attach('file', PDF, { filename: 'x.pdf', contentType: 'application/pdf' })).status).toBe(403);
    }

    // 10. After the parent unlinks the specialist, access ends at once.
    expect((await agent.delete(`/api/children/${childId}/links/${link.body.id}`).set(parent)).status).toBe(204);
    expect((await agent.get(docs).set(specialist)).status).toBe(403);
    expect((await agent.get(`${docs}/${pdf.body.id}/file`).set(specialist)).status).toBe(403);

    // Exactly the two accepted files are on disk.
    expect(fs.readdirSync(UPLOAD_DIR)).toHaveLength(2);
  });
});
