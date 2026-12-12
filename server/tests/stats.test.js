// M7 – Weekly statistics API (SCRUM-43)
// Unit tests of the calculation itself are in statsService.test.js (SCRUM-45).
const request = require('supertest');
const { createTestApp, makeToken } = require('./helpers');
const { seedFixtures } = require('./fixtures');
const { mondayOf } = require('../src/services/statsService');

let app, db, f;
beforeEach(() => {
  ({ app, db } = createTestApp());
  f = seedFixtures(db);
  db.prepare("INSERT INTO specialist_links (childId, specialistId, specialistType) VALUES (?, ?, 'teacher')")
    .run(f.childId, f.specialist.id);
});

const as = (user) => ({ Authorization: `Bearer ${makeToken(user)}` });
const url = (week) => `/api/children/${f.childId}/stats${week ? `?week=${week}` : ''}`;

function addTask(dueDate, developmentArea, status = 'pending', childId = f.childId) {
  db.prepare(`INSERT INTO tasks (childId, assignedBy, title, developmentArea, dueDate, status)
              VALUES (?, ?, 'Task', ?, ?, ?)`).run(childId, f.parent.id, developmentArea, dueDate, status);
}

describe('GET stats', () => {
  it('returns the completion rate of the week, in total and per area (FR-M7-02, FR-M7-03)', async () => {
    // Week of Monday 2026-12-07: 3 language tasks (2 done), 1 motor task (done)
    addTask('2026-12-07', 'language', 'done');
    addTask('2026-12-09', 'language', 'done');
    addTask('2026-12-13', 'language');           // Sunday: still in the week
    addTask('2026-12-10', 'motor', 'done');
    // Outside the week: not counted
    addTask('2026-12-06', 'language', 'done');   // Sunday before
    addTask('2026-12-14', 'cognitive');          // Monday after

    const res = await request(app).get(url('2026-12-07')).set(as(f.parent));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      weekStart: '2026-12-07',
      total: { tasks: 4, done: 3, rate: 75 },
      byArea: [
        { developmentArea: 'language', tasks: 3, done: 2, rate: 67 },
        { developmentArea: 'motor', tasks: 1, done: 1, rate: 100 },
      ],
    });
  });

  it('returns no rate when the week has no tasks (FR-M7-04)', async () => {
    const res = await request(app).get(url('2026-12-07')).set(as(f.parent));
    expect(res.body).toEqual({ weekStart: '2026-12-07', total: { tasks: 0, done: 0, rate: null }, byArea: [] });
  });

  it('counts only this child\'s tasks', async () => {
    const otherChild = Number(db.prepare('INSERT INTO children (parentId, name) VALUES (?, ?)')
      .run(f.otherParent.id, 'Other').lastInsertRowid);
    addTask('2026-12-08', 'language', 'done', otherChild);

    const res = await request(app).get(url('2026-12-07')).set(as(f.parent));
    expect(res.body.total.tasks).toBe(0);
  });

  it('uses this week when no week is given (FR-M7-01)', async () => {
    const res = await request(app).get(url()).set(as(f.specialist));
    expect(res.status).toBe(200);
    expect(res.body.weekStart).toBe(mondayOf());
  });

  it('rejects a week that is not a Monday or not a date', async () => {
    expect((await request(app).get(url('2026-12-08')).set(as(f.parent))).status).toBe(400);
    expect((await request(app).get(url('2026-02-30')).set(as(f.parent))).status).toBe(400);
    expect((await request(app).get(url('last-week')).set(as(f.parent))).status).toBe(400);
  });

  it('lets the parent and the linked specialist see the statistics', async () => {
    for (const user of [f.parent, f.specialist]) {
      expect((await request(app).get(url('2026-12-07')).set(as(user))).status).toBe(200);
    }
  });

  it('denies the child, an unlinked specialist and another parent (FR-M7-05)', async () => {
    for (const user of [f.childUser, f.otherSpecialist, f.otherParent]) {
      expect((await request(app).get(url('2026-12-07')).set(as(user))).status).toBe(403);
    }
    expect((await request(app).get(url('2026-12-07'))).status).toBe(401);
  });
});
