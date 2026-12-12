// M5 – Specialist entries (SCRUM-73)
// GET   /api/children/:childId/entries            list the child's entries, newest first
// POST  /api/children/:childId/entries            a linked specialist adds an entry { entryDate, text, developmentArea? }
// PATCH /api/children/:childId/entries/:entryId   the author edits the entry; it is marked "edited"
// Children get 403 on every request (FR-M5-05).
const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const { requireChildAccess } = require('../middleware/childAccess');

const AREAS = ['language', 'motor', 'cognitive', 'social_emotional', 'self_care'];
const MAX_TEXT = 5000;

// True for a real calendar date written as YYYY-MM-DD.
function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// Checks the fields of a new or edited entry. Returns an error message, or null.
function validate({ entryDate, text, developmentArea }, { partial }) {
  if (!partial || entryDate !== undefined) {
    if (!isDate(entryDate)) return 'entryDate must be a date (YYYY-MM-DD)';
  }
  if (!partial || text !== undefined) {
    if (typeof text !== 'string' || !text.trim()) return 'text is required';
    if (text.length > MAX_TEXT) return `text must be at most ${MAX_TEXT} characters`;
  }
  if (developmentArea !== undefined && developmentArea !== null && !AREAS.includes(developmentArea)) {
    return 'Invalid development area';
  }
  return null;
}
module.exports = {
  path: '/api/children/:childId/entries',

  createRouter(db) {
    const router = express.Router({ mergeParams: true });

    // Logged in, allowed to see the child, and not the child (FR-M5-05).
    router.use(authenticate, requireChildAccess(db), requireRole('parent', 'specialist'));

    // One entry with its author's name and specialist type, as the API returns it.
    const selectEntry = `
      SELECT e.id, e.childId, e.specialistId, u.name AS authorName, l.specialistType,
             e.entryDate, e.text, e.developmentArea, e.isEdited, e.createdAt, e.updatedAt
      FROM entries e
      JOIN users u ON u.id = e.specialistId
      LEFT JOIN specialist_links l ON l.childId = e.childId AND l.specialistId = e.specialistId`;

    const toJson = (row) => ({ ...row, isEdited: row.isEdited === 1 });

    const findEntry = (entryId, childId) =>
      db.prepare(`${selectEntry} WHERE e.id = ? AND e.childId = ?`).get(entryId, childId);

    // FR-M5-02: parent and linked specialists see the entries, newest first.
    router.get('/', (req, res) => {
      const rows = db
        .prepare(`${selectEntry} WHERE e.childId = ? ORDER BY e.entryDate DESC, e.id DESC`)
        .all(req.child.id);
      res.json(rows.map(toJson));
    });

    // FR-M5-01: only a linked specialist adds an entry (requireChildAccess checked the link).
    router.post('/', requireRole('specialist'), (req, res) => {
      const body = req.body || {};
      const error = validate(body, { partial: false });
      if (error) return res.status(400).json({ error });

      const info = db
        .prepare(`INSERT INTO entries (childId, specialistId, entryDate, text, developmentArea)
                  VALUES (?, ?, ?, ?, ?)`)
        .run(req.child.id, req.user.id, body.entryDate, body.text.trim(), body.developmentArea ?? null);

      res.status(201).json(toJson(findEntry(Number(info.lastInsertRowid), req.child.id)));
    });
        // FR-M5-03, FR-M5-04: only the author edits; the entry is marked edited with the time.
    router.patch('/:entryId', (req, res) => {
      const entry = findEntry(Number(req.params.entryId), req.child.id);
      if (!entry) return res.status(404).json({ error: 'Entry not found' });
      if (entry.specialistId !== req.user.id) {
        return res.status(403).json({ error: 'Only the author can edit this entry' });
      }

      const body = req.body || {};
      const fields = ['entryDate', 'text', 'developmentArea'].filter((f) => body[f] !== undefined);
      if (fields.length === 0) {
        return res.status(400).json({ error: 'Nothing to change' });
      }
      const error = validate(body, { partial: true });
      if (error) return res.status(400).json({ error });

      const next = {
        entryDate: body.entryDate ?? entry.entryDate,
        text: body.text !== undefined ? body.text.trim() : entry.text,
        developmentArea: body.developmentArea !== undefined ? body.developmentArea : entry.developmentArea,
      };
      db.prepare(`UPDATE entries
                  SET entryDate = ?, text = ?, developmentArea = ?, isEdited = 1, updatedAt = datetime('now')
                  WHERE id = ?`)
        .run(next.entryDate, next.text, next.developmentArea, entry.id);

      res.json(toJson(findEntry(entry.id, req.child.id)));
    });

    return router;
  },
};