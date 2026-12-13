// M5 – Specialist entries API (SCRUM-73)
const request = require('supertest');
const { createTestApp, makeToken } = require('./helpers');
const { seedFixtures } = require('./fixtures');

let app, db, f;
beforeEach(() => {
  ({ app, db } = createTestApp());
  f = seedFixtures(db);
  db.prepare("INSERT INTO specialist_links (childId, specialistId, specialistType) VALUES (?, ?, 'psychologist')")
    .run(f.childId, f.specialist.id);
});

const as = (user) => ({ Authorization: `Bearer ${makeToken(user)}` });
const url = () => `/api/children/${f.childId}/entries`;
const ENTRY = { entryDate: '2026-12-10', text: 'Read a short story aloud without help.', developmentArea: 'language' };
const add = (body = ENTRY, user = f.specialist) => request(app).post(url()).set(as(user)).send(body);

describe('POST entries (FR-M5-01)', () => {
  it('lets a linked specialist add an entry', async () => {
    const res = await add();
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      entryDate: '2026-12-10',
      text: 'Read a short story aloud without help.',
      developmentArea: 'language',
      specialistId: f.specialist.id,
      authorName: 'Linked Specialist',
      specialistType: 'psychologist',
      isEdited: false,
      updatedAt: null,
    });
  });

  it('accepts an entry without a development area', async () => {
    const res = await add({ entryDate: '2026-12-10', text: 'Calm morning.' });
    expect(res.status).toBe(201);
    expect(res.body.developmentArea).toBeNull();
  });

  it('rejects a missing or invalid date, empty text and an unknown area', async () => {
    expect((await add({ text: 'No date' })).status).toBe(400);
    expect((await add({ entryDate: '2026-02-30', text: 'Bad date' })).status).toBe(400);
    expect((await add({ entryDate: '2026-12-10', text: '   ' })).status).toBe(400);
    expect((await add({ ...ENTRY, developmentArea: 'music' })).status).toBe(400);
  });

  it('does not let a parent add an entry', async () => {
    expect((await add(ENTRY, f.parent)).status).toBe(403);
  });
});

describe('GET entries (FR-M5-02)', () => {
  it('shows the parent and the specialist the entries, newest first', async () => {
    await add({ ...ENTRY, entryDate: '2026-12-01', text: 'Older' });
    await add({ ...ENTRY, entryDate: '2026-12-09', text: 'Newer' });

    for (const user of [f.parent, f.specialist]) {
      const res = await request(app).get(url()).set(as(user));
      expect(res.status).toBe(200);
      expect(res.body.map((e) => e.text)).toEqual(['Newer', 'Older']);
      expect(res.body[0]).toMatchObject({ authorName: 'Linked Specialist', specialistType: 'psychologist' });
    }
  });
});

describe('PATCH entries (FR-M5-03, FR-M5-04)', () => {
  it('lets the author edit and marks the entry as edited with the time', async () => {
    const created = (await add()).body;
    const res = await request(app).patch(`${url()}/${created.id}`).set(as(f.specialist))
      .send({ text: 'Read a story aloud and answered questions about it.' });

    expect(res.status).toBe(200);
    expect(res.body.text).toBe('Read a story aloud and answered questions about it.');
    expect(res.body.isEdited).toBe(true);
    expect(res.body.updatedAt).toEqual(expect.any(String));
    expect(res.body.entryDate).toBe('2026-12-10'); // unchanged fields are kept
  });

  it('rejects edits from anyone but the author with 403', async () => {
    db.prepare("INSERT INTO specialist_links (childId, specialistId, specialistType) VALUES (?, ?, 'teacher')")
      .run(f.childId, f.otherSpecialist.id);
    const created = (await add()).body;

    for (const user of [f.otherSpecialist, f.parent]) {
      const res = await request(app).patch(`${url()}/${created.id}`).set(as(user)).send({ text: 'Changed' });
      expect(res.status).toBe(403);
    }
    const list = await request(app).get(url()).set(as(f.parent));
    expect(list.body[0].isEdited).toBe(false);
  });

  it('rejects an empty or invalid edit and an unknown entry', async () => {
    const created = (await add()).body;
    const patch = (id, body) => request(app).patch(`${url()}/${id}`).set(as(f.specialist)).send(body);

    expect((await patch(created.id, {})).status).toBe(400);
    expect((await patch(created.id, { entryDate: 'yesterday' })).status).toBe(400);
    expect((await patch(999, { text: 'x' })).status).toBe(404);
  });
});


// SCRUM-74 – Children must not access specialist entries.
describe('Child access to entries (FR-M5-05)', () => {
  it('FR-M5-05: rejects child GET requests with 403', async () => {
    const created = await add();
    expect(created.status).toBe(201);

    const res = await request(app)
      .get(url())
      .set(as(f.childUser));

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: 'Not allowed for your role'
    });
  });

  it('FR-M5-05: rejects child POST requests with 403', async () => {
    const res = await add(ENTRY, f.childUser);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: 'Not allowed for your role'
    });

    const list = await request(app)
      .get(url())
      .set(as(f.parent));

    expect(list.status).toBe(200);
    expect(list.body).toEqual([]);
  });

  it('FR-M5-05: rejects child PATCH requests with 403', async () => {
    const created = await add();
    expect(created.status).toBe(201);

    const res = await request(app)
      .patch(`${url()}/${created.body.id}`)
      .set(as(f.childUser))
      .send({ text: 'Unauthorized change' });

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: 'Not allowed for your role'
    });

    const list = await request(app)
      .get(url())
      .set(as(f.parent));

    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].text).toBe(ENTRY.text);
    expect(list.body[0].isEdited).toBe(false);
    expect(list.body[0].updatedAt).toBeNull();
  });
});

// SCRUM-76 – Specialist entry access tests (FR-M2-05)
describe('Unlinked specialist access to entries (FR-M2-05)', () => {
  const requests = [
    ['GET', (entryId) => request(app).get(url())],
    ['POST', (entryId) => request(app).post(url()).send(ENTRY)],
    ['PATCH', (entryId) => request(app)
      .patch(`${url()}/${entryId}`)
      .send({ text: 'Unauthorized change' })],
  ];

  it.each(requests)('rejects unlinked specialist %s requests with 403', async (_method, send) => {
    const created = await add();
    expect(created.status).toBe(201);

    const res = await send(created.body.id)
      .set(as(f.otherSpecialist));

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: 'No access to this child'
    });

    const list = await request(app)
      .get(url())
      .set(as(f.parent));

    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).toEqual(created.body);
  });
});

describe('Revoked specialist access to entries (FR-M2-05)', () => {
  const requests = [
    ['GET', (entryId) => request(app).get(url()), 200],
    ['POST', (entryId) => request(app).post(url()).send(ENTRY), 201],
    ['PATCH', (entryId) => request(app)
      .patch(`${url()}/${entryId}`)
      .send({ text: 'Updated specialist entry' }), 200],
  ];

  it.each(requests)('rejects specialist %s requests after unlinking', async (_method, send, allowedStatus) => {
    const auth = as(f.specialist);

    const created = await request(app)
      .post(url())
      .set(auth)
      .send(ENTRY);

    expect(created.status).toBe(201);

    // The linked specialist has access before unlinking.
    const allowed = await send(created.body.id).set(auth);
    expect(allowed.status).toBe(allowedStatus);

    const link = db.prepare(
      'SELECT id FROM specialist_links WHERE childId = ? AND specialistId = ?'
    ).get(f.childId, f.specialist.id);

    expect(link).toBeDefined();

    // The parent removes the link through the real API.
    const removed = await request(app)
      .delete(`/api/children/${f.childId}/links/${link.id}`)
      .set(as(f.parent));

    expect(removed.status).toBe(204);

    const before = await request(app)
      .get(url())
      .set(as(f.parent));

    expect(before.status).toBe(200);

    // The exact same token must now be denied.
    const denied = await send(created.body.id).set(auth);

    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({
      error: 'No access to this child'
    });

    // Rejected requests must not modify stored entries.
    const after = await request(app)
      .get(url())
      .set(as(f.parent));

    expect(after.status).toBe(200);
    expect(after.body).toEqual(before.body);
  });
});