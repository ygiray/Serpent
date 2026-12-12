// M7 – Weekly statistics API (SCRUM-43)
// GET /api/children/:childId/stats?week=YYYY-MM-DD   (the Monday of the week; default: this week)
// Returns the week's task completion rate, in total and per development area.
// Parent and linked specialists only; the child gets 403 (FR-M7-05).
const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const { requireChildAccess } = require('../middleware/childAccess');
const { completionStats, mondayOf, weekRange } = require('../services/statsService');

module.exports = {
  path: '/api/children/:childId/stats',

  createRouter(db) {
    const router = express.Router({ mergeParams: true });

    router.use(authenticate, requireChildAccess(db), requireRole('parent', 'specialist'));

    router.get('/', (req, res) => {
      const week = req.query.week ?? mondayOf(); // FR-M7-01: this week by default
      const range = weekRange(week);
      if (range.error) return res.status(400).json({ error: range.error });

      // One query: tasks due in the week, counted per development area (SDD, M7).
      const rows = db
        .prepare(`SELECT developmentArea,
                         COUNT(*) AS tasks,
                         SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done
                  FROM tasks
                  WHERE childId = ? AND dueDate >= ? AND dueDate < ?
                  GROUP BY developmentArea`)
        .all(req.child.id, range.start, range.end);

      res.json({ weekStart: range.start, ...completionStats(rows) });
    });

    return router;
  },
};