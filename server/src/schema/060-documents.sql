-- M6: documents uploaded about a child (SCRUM-84)
-- The file itself is stored on disk in the uploads folder under storedName (a random name).
-- fileName is the original name shown to users.
CREATE TABLE IF NOT EXISTS documents (
  id         INTEGER PRIMARY KEY,
  childId    INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  uploadedBy INTEGER NOT NULL REFERENCES users(id),
  fileName   TEXT NOT NULL,
  storedName TEXT NOT NULL UNIQUE,
  mimeType   TEXT NOT NULL CHECK (mimeType IN ('application/pdf', 'image/jpeg', 'image/png')),
  sizeBytes  INTEGER NOT NULL,
  uploadedAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_documents_child ON documents (childId, uploadedAt);
