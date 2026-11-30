// M6 – Documents (SCRUM-84, SCRUM-85)
// POST /api/children/:childId/documents                     upload one file (multipart/form-data, field "file")
// GET  /api/children/:childId/documents                     list the child's documents, newest first
// GET  /api/children/:childId/documents/:documentId/file    view the file (?download=1 to download)
//
// Only the parent and linked specialists may use these routes. A child account gets 403 (FR-M6-05).
const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { authenticate, requireRole } = require('../middleware/auth');
const { requireChildAccess } = require('../middleware/childAccess');
const { UPLOAD_DIR, MAX_UPLOAD_BYTES } = require('../config');

// Allowed file types (FR-M6-01). The first bytes of each type are checked as well,
// so a renamed .exe cannot pass just by calling itself "report.pdf".
const FILE_TYPES = {
  'application/pdf': { extensions: ['.pdf'], magic: [0x25, 0x50, 0x44, 0x46] }, // %PDF
  'image/jpeg': { extensions: ['.jpg', '.jpeg'], magic: [0xff, 0xd8, 0xff] },
  'image/png': { extensions: ['.png'], magic: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
};

const TYPE_ERROR = 'Only PDF, JPEG and PNG files are allowed';
const SIZE_ERROR = 'File is larger than 10 MB';

// Finds the file's type from its extension and checks that the content really starts with
// the bytes of that type. Returns the MIME type, or null if the file is not allowed.
// Some browsers send "application/octet-stream" when they do not know the type, so that is accepted too.
function detectType(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mimeType = Object.keys(FILE_TYPES).find((t) => FILE_TYPES[t].extensions.includes(ext));
  if (!mimeType) return null;
  if (file.mimetype !== mimeType && file.mimetype !== 'application/octet-stream') return null;
  const { magic } = FILE_TYPES[mimeType];
  return magic.every((byte, i) => file.buffer[i] === byte) ? mimeType : null;
}

const upload = multer({
  storage: multer.memoryStorage(), // at most 10 MB, written to disk after the checks
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  defParamCharset: 'utf8', // keeps Turkish characters in file names
}).single('file');

// Runs multer and turns its errors into clear 400 / 413 answers (FR-M6-02).
function receiveFile(req, res, next) {
  upload(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: SIZE_ERROR });
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: 'Send exactly one file in the "file" field' });
    }
    next(err);
  });
}

const LIST_SQL = `
  SELECT d.id, d.fileName, d.mimeType, d.sizeBytes, d.uploadedAt,
         d.uploadedBy, u.name AS uploaderName
  FROM documents d
  JOIN users u ON u.id = d.uploadedBy
`;

module.exports = {
  path: '/api/children/:childId/documents',

  createRouter(db) {
    const router = express.Router({ mergeParams: true });

    // Logged in, not a child, and allowed to see this child.
    router.use(authenticate, requireRole('parent', 'specialist'), requireChildAccess(db));

    // Upload (FR-M6-01, FR-M6-02)
    router.post('/', receiveFile, (req, res) => {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'No file was sent (use the "file" field)' });
      }
      const mimeType = detectType(file);
      if (!mimeType) {
        return res.status(400).json({ error: TYPE_ERROR });
      }

      const fileName = path.basename(file.originalname).slice(0, 255);
      const storedName = crypto.randomUUID() + path.extname(fileName).toLowerCase();

      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      fs.writeFileSync(path.join(UPLOAD_DIR, storedName), file.buffer);

      let info;
      try {
        info = db
          .prepare(`INSERT INTO documents (childId, uploadedBy, fileName, storedName, mimeType, sizeBytes)
                    VALUES (?, ?, ?, ?, ?, ?)`)
          .run(req.child.id, req.user.id, fileName, storedName, mimeType, file.size);
      } catch (err) {
        fs.rmSync(path.join(UPLOAD_DIR, storedName), { force: true });
        throw err;
      }

      const doc = db.prepare(`${LIST_SQL} WHERE d.id = ?`).get(info.lastInsertRowid);
      res.status(201).json(doc);
    });

    // List (FR-M6-03)
    router.get('/', (req, res) => {
      const docs = db
        .prepare(`${LIST_SQL} WHERE d.childId = ? ORDER BY d.uploadedAt DESC, d.id DESC`)
        .all(req.child.id);
      res.json(docs);
    });

    // View or download (FR-M6-04)
    router.get('/:documentId/file', (req, res) => {
      const doc = db
        .prepare('SELECT * FROM documents WHERE id = ? AND childId = ?')
        .get(Number(req.params.documentId), req.child.id);
      if (!doc) return res.status(404).json({ error: 'Document not found' });

      const filePath = path.join(UPLOAD_DIR, doc.storedName);
      if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File is missing on the server' });

      const disposition = req.query.download === '1' ? 'attachment' : 'inline';
      res.set('Content-Type', doc.mimeType);
      res.set('X-Content-Type-Options', 'nosniff');
      res.set(
        'Content-Disposition',
        `${disposition}; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`
      );
      res.sendFile(filePath);
    });

    return router;
  },
};
