// M8 – AI summaries with the mock AI (SCRUM-92)
// Checks what the server sends to the AI: the prompt of the reader's role, and only the
// selected child's records of the selected week, without names or emails. No test calls a real AI.
const request = require('supertest');
const { createTestApp, makeToken } = require('./helpers');
const { seedFixtures } = require('./fixtures');
const ai = require('../src/ai');
const { getSystemPrompt } = require('../src/ai/prompts');

const WEEK = '2026-11-09'; // Monday
const url = (childId) => `/api/children/${childId}/summaries`;
const auth = (user) => ({ Authorization: `Bearer ${makeToken(user)}` });

let app, db, f, otherChildId;
beforeEach(() => {
  delete process.env.AI_MODE;
  delete process.env.GEMINI_API_KEY;
  ({ app, db } = createTestApp());
  f = seedFixtures(db);
  db.prepare("INSERT INTO specialist_links (childId, specialistId, specialistType) VALUES (?, ?, 'teacher')")
    .run(f.childId, f.specialist.id);
  // a second child of another parent, whose records must never reach the AI
  otherChildId = Number(
    db.prepare('INSERT INTO children (parentId, name) VALUES (?, ?)').run(f.otherParent.id, 'Other Child')
      .lastInsertRowid
  );
});
afterEach(() => {
  db.close();
  delete process.env.AI_MODE;
  delete process.env.GEMINI_API_KEY;
  jest.restoreAllMocks();
});

const insertId = (info) => Number(info.lastInsertRowid);

function addEvent(childId, title, startsAt) {
  return insertId(
    db.prepare('INSERT INTO events (childId, createdBy, title, startsAt, endsAt) VALUES (?, ?, ?, ?, ?)')
      .run(childId, f.parent.id, title, startsAt, startsAt.replace(/T\d\d/, 'T23'))
  );
}

function addTask(childId, title, dueDate, status = 'pending') {
  return insertId(
    db.prepare(`INSERT INTO tasks (childId, assignedBy, title, developmentArea, dueDate, status)
                VALUES (?, ?, ?, 'motor', ?, ?)`)
      .run(childId, f.specialist.id, title, dueDate, status)
  );
}

function addEntry(childId, text, entryDate) {
  return insertId(
    db.prepare(`INSERT INTO entries (childId, specialistId, entryDate, text, developmentArea)
                VALUES (?, ?, ?, ?, 'language')`)
      .run(childId, f.specialist.id, entryDate, text)
  );
}

// Replaces the AI with a mock that records what it receives.
function recordAiCalls(answer = 'Mock answer [T1].') {
  const generate = jest.fn().mockResolvedValue(answer);
  jest.spyOn(ai, 'createAiClient').mockReturnValue({ mode: 'mock', generate });
  return generate;
}

const summarise = (user, childId = f.childId) =>
  request(app).post(url(childId)).set(auth(user)).send({ weekStart: WEEK });

describe('mock mode', () => {
  it('is used by default: the fixed mock summary comes back and no network call is made', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');

    const res = await summarise(f.parent);

    expect(res.status).toBe(201);
    expect(res.body.text).toBe(ai.MOCK_SUMMARY);
    expect(res.body.label).toBe('AI-generated');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('makes no network call with AI_MODE=mock even when an API key is set', async () => {
    process.env.AI_MODE = 'mock';
    process.env.GEMINI_API_KEY = 'should-not-be-used';
    const fetchSpy = jest.spyOn(global, 'fetch');

    const res = await summarise(f.specialist);

    expect(res.status).toBe(201);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('role-based prompt', () => {
  it('sends the parent prompt for a parent and the specialist prompt for a specialist', async () => {
    const generate = recordAiCalls();

    await summarise(f.parent);
    await summarise(f.specialist);

    expect(generate.mock.calls[0][0].system).toBe(getSystemPrompt('parent'));
    expect(generate.mock.calls[1][0].system).toBe(getSystemPrompt('specialist'));
    expect(getSystemPrompt('parent')).not.toBe(getSystemPrompt('specialist'));
  });

  it('always sends the safety rules (no diagnosis or treatment, only the given records)', async () => {
    const generate = recordAiCalls();

    await summarise(f.specialist);

    const { system } = generate.mock.calls[0][0];
    expect(system).toContain('Do not suggest any diagnosis');
    expect(system).toContain('Use only the records given below');
  });

  it('never calls the AI for a child account', async () => {
    const generate = recordAiCalls();

    const res = await summarise(f.childUser);

    expect(res.status).toBe(403);
    expect(generate).not.toHaveBeenCalled();
  });
});

describe('data sent to the AI', () => {
  it('includes this week\'s events, tasks and specialist entries, each with its id', async () => {
    const eventId = addEvent(f.childId, 'Swimming lesson', '2026-11-10T17:00');
    const taskId = addTask(f.childId, 'Jump on one foot', '2026-11-11', 'done');
    const entryId = addEntry(f.childId, 'Used two-word sentences.', '2026-11-12');
    const generate = recordAiCalls();

    const res = await summarise(f.parent);

    const { prompt } = generate.mock.calls[0][0];
    expect(prompt).toContain(`[E${eventId}]`);
    expect(prompt).toContain('Swimming lesson');
    expect(prompt).toContain(`[T${taskId}] Jump on one foot`);
    expect(prompt).toContain('status: done');
    expect(prompt).toContain(`[N${entryId}]`);
    expect(prompt).toContain('Used two-word sentences.');
    expect(res.body.sources).toEqual([
      { type: 'event', id: eventId },
      { type: 'task', id: taskId },
      { type: 'entry', id: entryId },
    ]);
  });

  it('leaves out records of other weeks', async () => {
    addEvent(f.childId, 'Event last week', '2026-11-08T10:00');
    addTask(f.childId, 'Task next week', '2026-11-16');
    addEntry(f.childId, 'Entry last week', '2026-11-02');
    const generate = recordAiCalls();

    const res = await summarise(f.parent);

    const { prompt } = generate.mock.calls[0][0];
    expect(prompt).toContain('There are no records for this week.');
    expect(prompt).not.toContain('last week');
    expect(prompt).not.toContain('next week');
    expect(res.body.sources).toEqual([]);
  });

  it('leaves out the records of another child', async () => {
    addEvent(otherChildId, 'Other child event', '2026-11-10T10:00');
    addTask(otherChildId, 'Other child task', '2026-11-11');
    addEntry(otherChildId, 'Other child entry', '2026-11-12');
    addTask(f.childId, 'Own task', '2026-11-11');
    const generate = recordAiCalls();

    await summarise(f.specialist);

    const { prompt } = generate.mock.calls[0][0];
    expect(prompt).toContain('Own task');
    expect(prompt).not.toContain('Other child');
  });

  it('sends no names, emails or user ids', async () => {
    addEvent(f.childId, 'Music class', '2026-11-10T10:00');
    addTask(f.childId, 'Draw a circle', '2026-11-11');
    addEntry(f.childId, 'Held the pencil correctly.', '2026-11-12');
    const generate = recordAiCalls();

    await summarise(f.parent);

    const { system, prompt } = generate.mock.calls[0][0];
    const sent = `${system}\n${prompt}`;
    for (const secret of ['Test Parent', 'Linked Specialist', 'Test Child', '@test.com', 'specialistId', 'assignedBy', 'createdBy']) {
      expect(sent).not.toContain(secret);
    }
  });
});
