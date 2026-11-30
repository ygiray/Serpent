// M2 – List of children the logged-in user may see (SCRUM-50, FR-M2-07)
// GET /api/children
//   parent     -> their own children
//   specialist -> the children they are linked to right now (with their specialistType)
//   child      -> their own profile
// Pages use the returned `id` as childId for /api/children/:childId/... requests.
const express = require('express');
const { authenticate } = require('../middleware/auth');

module.exports = {
  path: '/api/children',

  createRouter(db) {
    const router = express.Router();

    // Only the exact path GET /api/children is handled here. Do not use router.use()
    // in this file: this router is mounted on /api/children, so it would also run
    // for every /api/children/:childId/... route of the other modules.
    router.get('/', authenticate, (req, res) => {
      const { id, role } = req.user;
      let children = [];

      if (role === 'parent') {
        children = db.prepare(`
          SELECT id, name, birthDate
          FROM children
          WHERE parentId = ?
          ORDER BY name, id
        `).all(id);
      } else if (role === 'specialist') {
        // Read from the database on every request, so an unlinked child
        // disappears from the list right away (FR-M2-05).
        children = db.prepare(`
          SELECT c.id, c.name, c.birthDate, l.specialistType, l.createdAt AS linkedAt
          FROM specialist_links l
          JOIN children c ON c.id = l.childId
          WHERE l.specialistId = ?
          ORDER BY c.name, c.id
        `).all(id);
      } else if (role === 'child') {
        children = db.prepare(`
          SELECT id, name, birthDate
          FROM children
          WHERE userId = ?
        `).all(id);
      }

      res.json(children);
    });

    return router;
  },
};
