-- M5: dated observations a linked specialist writes about a child (SCRUM-73)
CREATE TABLE IF NOT EXISTS entries (
  id              INTEGER PRIMARY KEY,
  childId         INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  specialistId    INTEGER NOT NULL REFERENCES users(id),
  entryDate       TEXT NOT NULL,                         -- YYYY-MM-DD, the day the observation is about
  text            TEXT NOT NULL,
  developmentArea TEXT CHECK (developmentArea IS NULL OR developmentArea IN
                    ('language', 'motor', 'cognitive', 'social_emotional', 'self_care')),
  isEdited        INTEGER NOT NULL DEFAULT 0,            -- 1 after the first edit (FR-M5-04)
  createdAt       TEXT NOT NULL DEFAULT (datetime('now')),
  updatedAt       TEXT                                   -- time of the last edit
);

CREATE INDEX IF NOT EXISTS idx_entries_childId ON entries(childId);