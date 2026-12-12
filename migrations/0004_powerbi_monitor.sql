-- Operational metadata only; no report data or Microsoft/GitHub credentials.
CREATE TABLE IF NOT EXISTS powerbi_control (
 store_id TEXT PRIMARY KEY, paused INTEGER NOT NULL DEFAULT 0 CHECK(paused IN (0,1)),
 version INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, updated_by TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS powerbi_control_revision_conflict
BEFORE UPDATE ON powerbi_control WHEN NEW.version != OLD.version + 1
BEGIN SELECT RAISE(ABORT,'revision_conflict'); END;
CREATE TABLE IF NOT EXISTS powerbi_runs (
 store_id TEXT NOT NULL, run_id TEXT NOT NULL, attempt INTEGER NOT NULL,
 event TEXT NOT NULL, mode TEXT NOT NULL, status TEXT NOT NULL,
 started_at TEXT NOT NULL, finished_at TEXT, elapsed_seconds REAL, code TEXT,
 PRIMARY KEY(store_id,run_id,attempt)
);
CREATE INDEX IF NOT EXISTS powerbi_runs_store_started ON powerbi_runs(store_id,started_at DESC);
-- Pause also guards an in-flight import atomically, after any earlier checks.
CREATE TRIGGER IF NOT EXISTS powerbi_paused_insert BEFORE INSERT ON powerbi_sync
WHEN EXISTS(SELECT 1 FROM powerbi_control WHERE store_id=NEW.store_id AND paused=1)
BEGIN SELECT RAISE(ABORT,'powerbi_paused'); END;
CREATE TRIGGER IF NOT EXISTS powerbi_paused_update BEFORE UPDATE ON powerbi_sync
WHEN EXISTS(SELECT 1 FROM powerbi_control WHERE store_id=NEW.store_id AND paused=1)
BEGIN SELECT RAISE(ABORT,'powerbi_paused'); END;
