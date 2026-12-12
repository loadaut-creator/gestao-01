-- Administrator-selected source; never contains Microsoft credentials.
CREATE TABLE IF NOT EXISTS powerbi_source (
 store_id TEXT PRIMARY KEY, url TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, updated_by TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS powerbi_source_revision_conflict
BEFORE UPDATE ON powerbi_source WHEN NEW.version != OLD.version + 1
BEGIN SELECT RAISE(ABORT,'revision_conflict'); END;
