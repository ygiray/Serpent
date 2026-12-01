// M8 – AI summary API (SCRUM-90)
// POST  /api/children/:childId/summaries              { weekStart } -> new AI summary of that week
// GET   /api/children/:childId/summaries?week=        the user's own summaries (optionally of one week)
// GET   /api/children/:childId/summaries/:summaryId   one of the user's summaries
// PATCH /api/children/:childId/summaries/:summaryId   { feedback: "helpful" | "incorrect" } (FR-M8-06)
//
// Rules:
// - only the parent and linked specialists; a child gets 403 (FR-M8-08)
// - the AI gets only this child's records of that week that the reader may see,
//   without names or emails (FR-M8-02); the prompt depends on the reader's role (FR-M8-03)
// - each summary is labelled "AI-generated" and lists its source records (FR-M8-04)
// - if the AI is not available the user gets 503 and the rest of the app keeps working (FR-M8-07)
// - a summary is shown only to the user who asked for it, because it is written for their role
const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const { requireChildAccess } = require('../middleware/childAccess');
// Used as ai.createAiClient() so tests can replace it.
const ai = require('../ai');
const { buildPrompt } = require('../ai/prompts');

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const FEEDBACK = ['helpful', 'incorrect'];

// 'YYYY-MM-DD' of a Monday -> the next Monday, or null if the value is not a Monday date.
function weekEnd(weekStart) {
  if (typeof weekStart !== 'string' || !DATE.test(weekStart)) return null;
  const start = new Date(`${weekStart}T00:00:00Z`);
  if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== weekStart) return null;
  if (start.getUTCDay() !== 1) return null;
  start.setUTCDate(start.getUTCDate() + 7);
  return start.toISOString().slice(0, 10);
}

function tableExists(db, name) {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
}

// The week's records the reader may see. Parents and linked specialists may see the child's
// events, tasks and specialist entries (requireChildAccess has already checked the link).
// Only the fields the prompt needs are selected: no names, emails or user ids.
function collectRecords(db, childId, weekStart, end) {
  const events = db
    .prepare(`SELECT id, title, description, startsAt, endsAt FROM events
              WHERE childId = ? AND startsAt >= ? AND startsAt < ? ORDER BY startsAt, id`)
    .all(childId, weekStart, end);
  const tasks = db
    .prepare(`SELECT id, title, developmentArea, dueDate, status FROM tasks
              WHERE childId = ? AND dueDate >= ? AND dueDate < ? ORDER BY dueDate, id`)
    .all(childId, weekStart, end);
  // M5 entries (SCRUM-73) are used as soon as their table exists.
  const entries = tableExists(db, 'entries')
    ? db
        .prepare(`SELECT id, entryDate, developmentArea, text FROM entries
                  WHERE childId = ? AND entryDate >= ? AND entryDate < ? ORDER BY entryDate, id`)
        .all(childId, weekStart, end)
    : [];
  return { weekStart, events, tasks, entries };
}

function sourcesOf({ events, tasks, entries }) {
  return [
    ...events.map((e) => ({ type: 'event', id: e.id })),
    ...tasks.map((t) => ({ type: 'task', id: t.id })),
    ...entries.map((n) => ({ type: 'entry', id: n.id })),
  ];
}

// Shape sent to the frontend
function toJson(row) {
  return {
    id: row.id,
    childId: row.childId,
    weekStart: row.weekStart,
    readerRole: row.readerRole,
    text: row.text,
    label: 'AI-generated',
    sources: JSON.parse(row.sourceRecords),
    feedback: row.feedback,
    createdAt: row.createdAt,
  };
}

function aiUnavailable() {
  const err = new Error('AI service is not available right now');
  err.status = 503;
  return err;
}

module.exports = {
  path: '/api/children/:childId/summaries',

  createRouter(db) {
    const router = express.Router({ mergeParams: true });

    // 401 without a token, 403/404 from the child check, 403 for a child account.
    router.use(authenticate, requireChildAccess(db), requireRole('parent', 'specialist'));

    router.post('/', async (req, res) => {
      const { weekStart } = req.body || {};
      const end = weekEnd(weekStart);
      if (!end) {
        return res.status(400).json({ error: 'weekStart must be the date of a Monday (YYYY-MM-DD)' });
      }

      const records = collectRecords(db, req.child.id, weekStart, end);
      const { system, prompt } = buildPrompt(req.user.role, records);

      let text;
      try {
        text = await ai.createAiClient().generate({ system, prompt });
      } catch (err) {
        console.error('AI summary failed:', err.reason || err.message);
        throw aiUnavailable();
      }

      const info = db
        .prepare(`INSERT INTO ai_summaries (childId, requestedBy, readerRole, weekStart, text, sourceRecords)
                  VALUES (?, ?, ?, ?, ?, ?)`)
        .run(req.child.id, req.user.id, req.user.role, weekStart, text, JSON.stringify(sourcesOf(records)));

      const row = db.prepare('SELECT * FROM ai_summaries WHERE id = ?').get(info.lastInsertRowid);
      res.status(201).json(toJson(row));
    });

    router.get('/', (req, res) => {
      let sql = 'SELECT * FROM ai_summaries WHERE childId = ? AND requestedBy = ?';
      const params = [req.child.id, req.user.id];
      if (req.query.week !== undefined) {
        if (!weekEnd(req.query.week)) {
          return res.status(400).json({ error: 'week must be the date of a Monday (YYYY-MM-DD)' });
        }
        sql += ' AND weekStart = ?';
        params.push(req.query.week);
      }
      sql += ' ORDER BY createdAt DESC, id DESC';
      res.json(db.prepare(sql).all(...params).map(toJson));
    });

    // The user's own summary of this child, or 404
    function findSummary(req) {
      return db
        .prepare('SELECT * FROM ai_summaries WHERE id = ? AND childId = ? AND requestedBy = ?')
        .get(Number(req.params.summaryId), req.child.id, req.user.id);
    }

    router.get('/:summaryId', (req, res) => {
      const row = findSummary(req);
      if (!row) return res.status(404).json({ error: 'Summary not found' });
      res.json(toJson(row));
    });

    router.patch('/:summaryId', (req, res) => {
      const { feedback } = req.body || {};
      if (!FEEDBACK.includes(feedback)) {
        return res.status(400).json({ error: 'feedback must be "helpful" or "incorrect"' });
      }
      const row = findSummary(req);
      if (!row) return res.status(404).json({ error: 'Summary not found' });

      db.prepare('UPDATE ai_summaries SET feedback = ? WHERE id = ?').run(feedback, row.id);
      res.json(toJson({ ...row, feedback }));
    });

    return router;
  },
};
