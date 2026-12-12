CREATE TABLE IF NOT EXISTS goal_snapshots (
 store_id TEXT NOT NULL,
 date TEXT NOT NULL,
 version INTEGER NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 PRIMARY KEY(store_id,date)
);
CREATE TRIGGER IF NOT EXISTS goal_snapshot_revision BEFORE UPDATE ON goal_snapshots
WHEN NEW.version != OLD.version+1 OR NEW.store_id != OLD.store_id OR NEW.date != OLD.date
BEGIN SELECT RAISE(ABORT,'revision_conflict'); END;
CREATE TABLE IF NOT EXISTS goal_snapshot_changes (
 id TEXT PRIMARY KEY,
 store_id TEXT NOT NULL,
 date TEXT NOT NULL,
 version INTEGER NOT NULL,
 actor TEXT NOT NULL,
 reason TEXT NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 created_at TEXT NOT NULL,
 UNIQUE(store_id,date,version)
);
