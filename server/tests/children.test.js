const request = require('supertest');
const { createTestApp, makeToken } = require('./helpers');
const { seedFixtures } = require('./fixtures');

let app, db, f;
beforeEach(() => {
  ({ app, db } = createTestApp());
  f = seedFixtures(db);
});

const as = (user) => ({ Authorization: `Bearer ${makeToken(user)}` });
const list = (user) => request(app).get('/api/children').set(as(user));
const linkSpecialist = (childId, specialistId, type = 'teacher') =>
  db.prepare('INSERT INTO specialist_links (childId, specialistId, specialistType) VALUES (?, ?, ?)')
    .run(childId, specialistId, type);
const addChild = (parentId, name) =>
  Number(db.prepare('INSERT INTO children (parentId, name) VALUES (?, ?)').run(parentId, name).lastInsertRowid);

describe('M2 – GET /api/children (SCRUM-50)', () => {
  it('requires login', async () => {
    expect((await request(app).get('/api/children')).status).toBe(401);
  });

  it('lists only the parent\'s own children', async () => {
    const secondId = addChild(f.parent.id, 'Another Child');
    addChild(f.otherParent.id, 'Not Mine');

    const res = await list(f.parent);
    expect(res.status).toBe(200);
    expect(res.body.map((c) => c.id).sort()).toEqual([f.childId, secondId].sort());
    expect(res.body[0]).toHaveProperty('name');
  });

  it('returns an empty list for a parent with no children', async () => {
    const res = await list(f.otherParent);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('lists the children a specialist is linked to, with the specialist type (FR-M2-07)', async () => {
    linkSpecialist(f.childId, f.specialist.id, 'psychologist');
    addChild(f.parent.id, 'Unlinked Child');

    const res = await list(f.specialist);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ id: f.childId, name: 'Test Child', specialistType: 'psychologist' });
  });

  it('drops a child from the specialist\'s list as soon as they are unlinked (FR-M2-05)', async () => {
    linkSpecialist(f.childId, f.specialist.id);
    const token = as(f.specialist);
    expect((await request(app).get('/api/children').set(token)).body).toHaveLength(1);

    db.prepare('DELETE FROM specialist_links WHERE childId = ? AND specialistId = ?').run(f.childId, f.specialist.id);
    expect((await request(app).get('/api/children').set(token)).body).toEqual([]);
  });

  it('gives an unlinked specialist an empty list', async () => {
    linkSpecialist(f.childId, f.specialist.id);
    expect((await list(f.otherSpecialist)).body).toEqual([]);
  });

  it('gives a child only their own profile', async () => {
    addChild(f.parent.id, 'Sibling');
    const res = await list(f.childUser);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([expect.objectContaining({ id: f.childId, name: 'Test Child' })]);
  });

  it('does not block the /api/children/:childId/... routes', async () => {
    // This router is mounted on /api/children; make sure it only handles the list itself.
    expect((await request(app).get(`/api/children/${f.childId}/links`).set(as(f.parent))).status).toBe(200);
    expect((await request(app).get(`/api/children/${f.childId}/tasks`).set(as(f.childUser))).status).toBe(200);
  });
});
