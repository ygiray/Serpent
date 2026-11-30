// M2 – API tests: link/unlink and unlinked access denied (SCRUM-51)
// links.test.js tests the links API on its own, childAccess.test.js the middleware on its own.
// This file tests them together, through the real routes of other modules:
// an unlinked specialist must get an error for every request about the child.


const request = require('supertest');
const { createTestApp, makeToken } = require('./helpers');
const { seedFixtures } = require('./fixtures');

let app, db, f;
beforeEach(() => {
  ({ app, db } = createTestApp());
  f = seedFixtures(db);
});

const as = (user) => ({ Authorization: `Bearer ${makeToken(user)}` });
const links = (childId = f.childId) => `/api/children/${childId}/links`;
const tasks = (childId = f.childId) => `/api/children/${childId}/tasks`;
const newTask = { title: 'Read for 20 minutes', developmentArea: 'language', dueDate: '2026-12-04' };

const link = (email = 'specialist@test.com', specialistType = 'teacher') =>
  request(app).post(links()).set(as(f.parent)).send({ email, specialistType });

// A second family: another parent with their own child.
function addOtherChild() {
  return Number(
    db.prepare('INSERT INTO children (parentId, name) VALUES (?, ?)')
      .run(f.otherParent.id, 'Other Child').lastInsertRowid
  );
}

describe('M2 – linking gives and takes access (FR-M2-05)', () => {
  it('gives access after linking and takes it away right after unlinking', async () => {
    // Not linked yet: no access
    expect((await request(app).get(tasks()).set(as(f.specialist))).status).toBe(403);

    // Parent links the specialist: access to the child's tasks
    const created = await link();
    expect(created.status).toBe(201);
    expect((await request(app).get(tasks()).set(as(f.specialist))).status).toBe(200);
    expect((await request(app).post(tasks()).set(as(f.specialist)).send(newTask)).status).toBe(201);

    // Parent unlinks: the same token is denied on the next request
    expect((await request(app).delete(`${links()}/${created.body.id}`).set(as(f.parent))).status).toBe(204);
    expect((await request(app).get(tasks()).set(as(f.specialist))).status).toBe(403);
    expect((await request(app).post(tasks()).set(as(f.specialist)).send(newTask)).status).toBe(403);
  });

  it('lets the parent link the same specialist again after unlinking', async () => {
    const first = await link();
    await request(app).delete(`${links()}/${first.body.id}`).set(as(f.parent));
    expect((await link()).status).toBe(201);
  });

  it('accepts all five specialist types (FR-M2-01)', async () => {
    const types = ['teacher', 'psychologist', 'doctor', 'special_education_teacher', 'coach'];
    for (const [i, type] of types.entries()) {
      const email = `type-${i}@test.com`;
      db.prepare("INSERT INTO users (email, passwordHash, name, role) VALUES (?, 'x', ?, 'specialist')")
        .run(email, `Specialist ${i}`);
      const res = await link(email, type);
      expect(res.status).toBe(201);
      expect(res.body.specialistType).toBe(type);
    }
  });
});

describe('M2 – an unlinked specialist gets an error for every request about the child', () => {
  const requests = [
    ['GET tasks', (agent) => agent.get(tasks())],
    ['POST task', (agent) => agent.post(tasks()).send(newTask)],
    ['PATCH task', (agent) => agent.patch(`${tasks()}/1`).send({ status: 'done' })],
    ['GET links', (agent) => agent.get(links())],
    ['POST link', (agent) => agent.post(links()).send({ email: 'specialist@test.com', specialistType: 'teacher' })],
  ];

  it.each(requests)('%s → 403', async (_name, send) => {
    const res = await send(request(app)).set(as(f.otherSpecialist));
    expect(res.status).toBe(403);
  });

  // Events have no access check yet; this test is turned on with SCRUM-39.
  it.todo('GET and POST events → 403 (SCRUM-39)');

  it('denies a specialist linked to one child access to another child', async () => {
    await link();
    const otherChildId = addOtherChild();
    expect((await request(app).get(tasks(otherChildId)).set(as(f.specialist))).status).toBe(403);
  });
});

describe('M2 – only the child\'s own parent manages the links (FR-M2-06)', () => {
  it('does not let another parent link a specialist to the child', async () => {
    const res = await request(app).post(links()).set(as(f.otherParent))
      .send({ email: 'specialist@test.com', specialistType: 'teacher' });
    expect(res.status).toBe(403);
  });

  it('does not let another parent unlink the child\'s specialist', async () => {
    const created = await link();
    const res = await request(app).delete(`${links()}/${created.body.id}`).set(as(f.otherParent));
    expect(res.status).toBe(403);
    expect((await request(app).get(tasks()).set(as(f.specialist))).status).toBe(200);
  });

  it('does not delete another child\'s link through the parent\'s own child (IDOR)', async () => {
    // The other parent links the specialist to their own child
    const otherChildId = addOtherChild();
    const theirs = await request(app).post(links(otherChildId)).set(as(f.otherParent))
      .send({ email: 'specialist@test.com', specialistType: 'coach' });
    expect(theirs.status).toBe(201);

    // Our parent tries to delete that link through their own child's URL
    const res = await request(app).delete(`${links()}/${theirs.body.id}`).set(as(f.parent));
    expect(res.status).toBe(404);

    // The other family's link is still there
    const list = await request(app).get(links(otherChildId)).set(as(f.otherParent));
    expect(list.body).toHaveLength(1);
  });
});