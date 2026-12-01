// M3 – events API (SCRUM-37) and its access rules (SCRUM-39)
const request = require('supertest');
const { createTestApp, makeToken } = require('./helpers');
const { seedFixtures } = require('./fixtures');

let app, db, f;
beforeEach(() => {
  ({ app, db } = createTestApp());
  f = seedFixtures(db);
  db.prepare("INSERT INTO specialist_links (childId, specialistId, specialistType) VALUES (?, ?, 'teacher')")
    .run(f.childId, f.specialist.id);
});
afterEach(() => db.close());

const url = (childId = f.childId) => `/api/children/${childId}/events`;
const auth = (user) => ({ Authorization: `Bearer ${makeToken(user)}` });

const validEvent = {
  title: 'Speech therapy',
  description: 'Weekly session',
  startsAt: '2026-11-10T10:00',
  endsAt: '2026-11-10T11:00',
};

function addEvent(title, startsAt, endsAt, childId = f.childId) {
  db.prepare('INSERT INTO events (childId, createdBy, title, startsAt, endsAt) VALUES (?, ?, ?, ?, ?)')
    .run(childId, f.parent.id, title, startsAt, endsAt);
}

describe('POST /api/children/:childId/events', () => {
  it('lets the parent add an event (201)', async () => {
    const res = await request(app).post(url()).set(auth(f.parent)).send(validEvent);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ ...validEvent, childId: f.childId, createdBy: f.parent.id });
  });

  it('lets a linked specialist add an event (201)', async () => {
    const res = await request(app).post(url()).set(auth(f.specialist)).send(validEvent);

    expect(res.status).toBe(201);
    expect(res.body.createdBy).toBe(f.specialist.id);
  });

  it('does not let the child add events (403)', async () => {
    const res = await request(app).post(url()).set(auth(f.childUser)).send(validEvent);

    expect(res.status).toBe(403);
    expect(db.prepare('SELECT COUNT(*) AS n FROM events').get().n).toBe(0);
  });

  it('rejects an event without a title (400)', async () => {
    const res = await request(app).post(url()).set(auth(f.parent)).send({ ...validEvent, title: '  ' });

    expect(res.status).toBe(400);
  });

  it('rejects an event without start or end time (400)', async () => {
    const res = await request(app).post(url()).set(auth(f.parent)).send({ title: 'Swimming' });

    expect(res.status).toBe(400);
  });

  it('rejects an event whose end is not after its start (400)', async () => {
    const res = await request(app)
      .post(url())
      .set(auth(f.parent))
      .send({ ...validEvent, endsAt: validEvent.startsAt });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'End time must be after start time' });
  });
});

describe('GET /api/children/:childId/events', () => {
  it('returns only the events of the given week, ordered by start time', async () => {
    addEvent('Sunday swim', '2026-11-15T18:00', '2026-11-15T19:00'); // last day of the week
    addEvent('Monday music', '2026-11-09T09:00', '2026-11-09T10:00'); // first day of the week
    addEvent('Last week', '2026-11-08T09:00', '2026-11-08T10:00');
    addEvent('Next week', '2026-11-16T00:00', '2026-11-16T01:00');

    const res = await request(app).get(`${url()}?week=2026-11-09`).set(auth(f.parent));

    expect(res.status).toBe(200);
    expect(res.body.map((e) => e.title)).toEqual(['Monday music', 'Sunday swim']);
  });

  it('lets the child read their own schedule (200)', async () => {
    addEvent('Monday music', '2026-11-09T09:00', '2026-11-09T10:00');

    const res = await request(app).get(`${url()}?week=2026-11-09`).set(auth(f.childUser));

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  it('rejects a week that does not start on Monday (400)', async () => {
    const res = await request(app).get(`${url()}?week=2026-11-10`).set(auth(f.parent));

    expect(res.status).toBe(400);
  });
});

describe('access rules (SCRUM-39)', () => {
  it('requires a login token (401)', async () => {
    const res = await request(app).get(`${url()}?week=2026-11-09`);

    expect(res.status).toBe(401);
  });

  it('denies another parent (403)', async () => {
    const res = await request(app).get(`${url()}?week=2026-11-09`).set(auth(f.otherParent));

    expect(res.status).toBe(403);
  });

  it('denies a specialist who is not linked to the child (403)', async () => {
    const res = await request(app).post(url()).set(auth(f.otherSpecialist)).send(validEvent);

    expect(res.status).toBe(403);
  });

  it('denies a specialist as soon as the parent unlinks them, with the same token (403)', async () => {
    const token = auth(f.specialist);
    db.prepare('DELETE FROM specialist_links WHERE childId = ? AND specialistId = ?').run(f.childId, f.specialist.id);

    const res = await request(app).get(`${url()}?week=2026-11-09`).set(token);

    expect(res.status).toBe(403);
  });

  it('returns 404 for a child that does not exist', async () => {
    const res = await request(app).get(`${url(9999)}?week=2026-11-09`).set(auth(f.parent));

    expect(res.status).toBe(404);
  });

  it('does not store an event for a child that does not exist (foreign key)', () => {
    expect(() => addEvent('Ghost', '2026-11-10T09:00', '2026-11-10T10:00', 9999)).toThrow();
  });
});
