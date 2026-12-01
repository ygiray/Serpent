// M8 – AI summary API (SCRUM-90). AI_MODE is mock, so no real AI is called.
const request = require('supertest');
const { createTestApp, makeToken } = require('./helpers');
const { seedFixtures } = require('./fixtures');
const { MOCK_SUMMARY } = require('../src/ai');

const WEEK = '2026-11-09'; // a Monday

let app, db, f;
beforeEach(() => {
  delete process.env.AI_MODE;
  delete process.env.GEMINI_API_KEY;
  ({ app, db } = createTestApp());
  f = seedFixtures(db);
  db.prepare("INSERT INTO specialist_links (childId, specialistId, specialistType) VALUES (?, ?, 'teacher')")
    .run(f.childId, f.specialist.id);
});
afterEach(() => {
  db.close();
  delete process.env.AI_MODE;
  delete process.env.GEMINI_API_KEY;
  jest.restoreAllMocks();
});

const url = (childId = f.childId) => `/api/children/${childId}/summaries`;
const auth = (user) => ({ Authorization: `Bearer ${makeToken(user)}` });

function addEvent(title, startsAt, endsAt, childId = f.childId) {
  return Number(
    db.prepare('INSERT INTO events (childId, createdBy, title, startsAt, endsAt) VALUES (?, ?, ?, ?, ?)')
      .run(childId, f.parent.id, title, startsAt, endsAt).lastInsertRowid
  );
}

function addTask(title, dueDate, childId = f.childId) {
  return Number(
    db.prepare(`INSERT INTO tasks (childId, assignedBy, title, developmentArea, dueDate)
                VALUES (?, ?, ?, 'language', ?)`)
      .run(childId, f.specialist.id, title, dueDate).lastInsertRowid
  );
}

const createSummary = (user, body = { weekStart: WEEK }) =>
  request(app).post(url()).set(auth(user)).send(body);

describe('POST /api/children/:childId/summaries', () => {
  it('creates an AI-generated summary for the parent with the week\'s records as sources', async () => {
    const eventId = addEvent('Speech therapy', '2026-11-10T10:00', '2026-11-10T11:00');
    const taskId = addTask('Read a book', '2026-11-12');
    addEvent('Last week', '2026-11-08T10:00', '2026-11-08T11:00');
    addTask('Next week', '2026-11-16');

    const res = await createSummary(f.parent);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      childId: f.childId,
      weekStart: WEEK,
      readerRole: 'parent',
      text: MOCK_SUMMARY,
      label: 'AI-generated',
      feedback: null,
    });
    expect(res.body.sources).toEqual([
      { type: 'event', id: eventId },
      { type: 'task', id: taskId },
    ]);
  });

  it('lets a linked specialist create a summary with the specialist role', async () => {
    const res = await createSummary(f.specialist);

    expect(res.status).toBe(201);
    expect(res.body.readerRole).toBe('specialist');
  });

  it('uses the prompt of the reader\'s role and sends no names or emails', async () => {
    addTask('Read a book', '2026-11-12');
    const ai = require('../src/ai');
    const generate = jest.fn().mockResolvedValue('A calm week [T1].');
    jest.spyOn(ai, 'createAiClient').mockReturnValue({ mode: 'mock', generate });

    const res = await createSummary(f.parent);

    expect(res.status).toBe(201);
    const { system, prompt } = generate.mock.calls[0][0];
    expect(system).toContain('parent');
    expect(prompt).toContain('Read a book');
    expect(prompt).not.toContain('@');
    expect(prompt).not.toContain('Test Parent');
  });

  it('does not let the child get a summary (403)', async () => {
    const res = await createSummary(f.childUser);

    expect(res.status).toBe(403);
    expect(db.prepare('SELECT COUNT(*) AS n FROM ai_summaries').get().n).toBe(0);
  });

  it('denies a specialist who is not linked (403) and requires a token (401)', async () => {
    expect((await createSummary(f.otherSpecialist)).status).toBe(403);
    expect((await request(app).post(url()).send({ weekStart: WEEK })).status).toBe(401);
  });

  it('rejects a weekStart that is not a Monday (400)', async () => {
    expect((await createSummary(f.parent, { weekStart: '2026-11-10' })).status).toBe(400);
    expect((await createSummary(f.parent, {})).status).toBe(400);
  });

  it('returns 503 and saves nothing when the AI is not available', async () => {
    process.env.AI_MODE = 'gemini';
    process.env.GEMINI_API_KEY = 'test-key';
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('offline'));
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const res = await createSummary(f.parent);

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ error: 'AI service is not available right now' });
    expect(db.prepare('SELECT COUNT(*) AS n FROM ai_summaries').get().n).toBe(0);
  });
});

describe('reading summaries and feedback', () => {
  it('returns the user\'s own summary by id, and 404 for someone else\'s', async () => {
    const { body } = await createSummary(f.parent);

    const own = await request(app).get(`${url()}/${body.id}`).set(auth(f.parent));
    expect(own.status).toBe(200);
    expect(own.body.label).toBe('AI-generated');

    const other = await request(app).get(`${url()}/${body.id}`).set(auth(f.specialist));
    expect(other.status).toBe(404);
  });

  it('lists the user\'s summaries of a week', async () => {
    await createSummary(f.parent);
    await createSummary(f.specialist);

    const res = await request(app).get(`${url()}?week=${WEEK}`).set(auth(f.parent));

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].readerRole).toBe('parent');
  });

  it('saves "helpful" or "incorrect" feedback', async () => {
    const { body } = await createSummary(f.parent);

    const res = await request(app).patch(`${url()}/${body.id}`).set(auth(f.parent)).send({ feedback: 'incorrect' });

    expect(res.status).toBe(200);
    expect(res.body.feedback).toBe('incorrect');
    expect(db.prepare('SELECT feedback FROM ai_summaries WHERE id = ?').get(body.id).feedback).toBe('incorrect');
  });

  it('rejects other feedback values (400)', async () => {
    const { body } = await createSummary(f.parent);

    const res = await request(app).patch(`${url()}/${body.id}`).set(auth(f.parent)).send({ feedback: 'great' });

    expect(res.status).toBe(400);
  });

  it('does not let the child read summaries (403)', async () => {
    const { body } = await createSummary(f.parent);

    expect((await request(app).get(`${url()}/${body.id}`).set(auth(f.childUser))).status).toBe(403);
    expect((await request(app).get(url()).set(auth(f.childUser))).status).toBe(403);
  });
});
