const path = require('path');

// Shared settings. Values come from environment variables; the defaults are for local development and tests only.
module.exports = {
  JWT_SECRET: process.env.JWT_SECRET || 'serpent-dev-secret',
  JWT_EXPIRES_IN: '24h',
  // Folder for uploaded documents (M6). Not committed to git.
  UPLOAD_DIR: path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads')),
  MAX_UPLOAD_BYTES: 10 * 1024 * 1024, // 10 MB (FR-M6-02)
};
