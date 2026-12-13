// M7 – End-to-end test of the weekly statistics feature for v1.0 (SCRUM-96)
// stats.test.js tests the route on its own with ready-made tokens and tasks put straight in the database.
// This file walks through the whole user story, the way the app is used:
// real login, the parent and a linked specialist assign tasks, the child completes some,
// and the statistics follow each step; the child and others are kept out.
const request = require('supertest');
const { createTestApp } = require('./helpers');
const { seedFixtures } = require('./fixtures');

const WEEK = '2026-12-07'; // a Monday
const NEXT_WEEK = '2026-12-14';

describe('M7 – weekly statistics, end to end (SCRUM-96)', () => {
  it('statistics follow the tasks the child completes; only parent and linked specialist see them', async () => {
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
    const stats = (week = WEEK) => `/api/children/${childId}/stats?week=${week}`;
    const tasks = `/api/children/${childId}/tasks`;

    // 3. A new week with no tasks: no rate yet (FR-M7-04).
    const empty = await agent.get(stats()).set(parent);
    expect(empty.status).toBe(200);
    expect(empty.body).toEqual({ weekStart: WEEK, total: { tasks: 0, done: 0, rate: null }, byArea: [] });

    // 4. Not linked yet: the specialist cannot see the statistics.
    expect((await agent.get(stats()).set(specialist)).status).toBe(403);

    // 5. The parent assigns three tasks this week and one next week.
    const assign = async (who, title, developmentArea, dueDate) => {
      const res = await agent.post(tasks).set(who).send({ title, developmentArea, dueDate });
      expect(res.status).toBe(201);
      return res.body.id;
    };
    const read = await assign(parent, 'Read a book', 'language', '2026-12-07');
    const words = await assign(parent, 'Learn five words', 'language', '2026-12-13'); // Sunday: same week
    const ball = await assign(parent, 'Throw a ball', 'motor', '2026-12-09');
    await assign(parent, 'Puzzle', 'cognitive', NEXT_WEEK);

    // 6. The parent links the specialist, who adds one more task this week.
    const link = await agent.post(`/api/children/${childId}/links`).set(parent)
      .send({ email: 'specialist@test.com', specialistType: 'teacher' });
    expect(link.status).toBe(201);
    await assign(specialist, 'Share toys', 'social_emotional', '2026-12-10');

    // 7. Nothing done yet: 0 %, every area listed in the usual order.
    let res = await agent.get(stats()).set(parent);
    expect(res.body.total).toEqual({ tasks: 4, done: 0, rate: 0 });
    expect(res.body.byArea.map((a) => a.developmentArea)).toEqual(['language', 'motor', 'social_emotional']);

    // 8. The child completes two tasks in the app; completing one twice counts once.
    for (const id of [read, ball, ball]) {
      expect((await agent.patch(`${tasks}/${id}`).set(child).send({ status: 'done' })).status).toBe(200);
    }

    // 9. Parent and specialist see the same new numbers.
    const expected = {
      weekStart: WEEK,
      total: { tasks: 4, done: 2, rate: 50 },
      byArea: [
        { developmentArea: 'language', tasks: 2, done: 1, rate: 50 },
        { developmentArea: 'motor', tasks: 1, done: 1, rate: 100 },
        { developmentArea: 'social_emotional', tasks: 1, done: 0, rate: 0 },
      ],
    };
    res = await agent.get(stats()).set(parent);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(expected);
    expect((await agent.get(stats()).set(specialist)).body).toEqual(expected);

    // 10. One more done: 3 of 4 is 75 %; language is now full.
    await agent.patch(`${tasks}/${words}`).set(child).send({ status: 'done' });
    res = await agent.get(stats()).set(parent);
    expect(res.body.total).toEqual({ tasks: 4, done: 3, rate: 75 });
    expect(res.body.byArea[0]).toEqual({ developmentArea: 'language', tasks: 2, done: 2, rate: 100 });

    // 11. Next week only has its own task.
    res = await agent.get(stats(NEXT_WEEK)).set(parent);
    expect(res.body).toEqual({
      weekStart: NEXT_WEEK,
      total: { tasks: 1, done: 0, rate: 0 },
      byArea: [{ developmentArea: 'cognitive', tasks: 1, done: 0, rate: 0 }],
    });

    // 12. A wrong week is refused with a clear error.
    expect((await agent.get(stats('2026-12-08')).set(parent)).status).toBe(400); // a Tuesday
    expect((await agent.get(stats('not-a-date')).set(parent)).status).toBe(400);

    // 13. The child, a specialist who is not linked, and a visitor without login are refused (FR-M7-05).
    expect((await agent.get(stats()).set(child)).status).toBe(403);
    expect((await agent.get(stats()).set(otherSpecialist)).status).toBe(403);
    expect((await agent.get(stats())).status).toBe(401);

    // 14. After the parent unlinks the specialist, access ends at once.
    expect((await agent.delete(`/api/children/${childId}/links/${link.body.id}`).set(parent)).status).toBe(204);
    expect((await agent.get(stats()).set(specialist)).status).toBe(403);
  });
});
