-- M8: AI summaries (SCRUM-90)
-- sourceRecords is a JSON list like [{"type":"task","id":5}] of the records sent to the AI.
CREATE TABLE IF NOT EXISTS ai_summaries (
  id            INTEGER PRIMARY KEY,
  childId       INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  requestedBy   INTEGER NOT NULL REFERENCES users(id),
  readerRole    TEXT NOT NULL CHECK (readerRole IN ('parent', 'specialist')),
  weekStart     TEXT NOT NULL,
  text          TEXT NOT NULL,
  sourceRecords TEXT NOT NULL DEFAULT '[]',
  feedback      TEXT CHECK (feedback IN ('helpful', 'incorrect')),
  createdAt     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_ai_summaries_child_week ON ai_summaries (childId, weekStart);
