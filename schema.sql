CREATE TABLE IF NOT EXISTS checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service TEXT NOT NULL,
  ts INTEGER NOT NULL,          -- epoch seconds
  ok INTEGER NOT NULL,          -- 0 or 1
  status_code INTEGER,          -- HTTP status or NULL on network error
  response_ms INTEGER,          -- measured latency
  error TEXT                    -- short failure reason or NULL
);
CREATE INDEX IF NOT EXISTS idx_checks_service_ts ON checks(service, ts);
