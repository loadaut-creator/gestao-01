CREATE TABLE IF NOT EXISTS powerbi_daily_dispatch (
 store_id TEXT PRIMARY KEY,
 request_id TEXT NOT NULL,
 requested_at TEXT NOT NULL,
 run_id TEXT,
 dispatch_error TEXT
);
