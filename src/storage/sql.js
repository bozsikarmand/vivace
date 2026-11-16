// Shared SQL for both storage adapters (D1 and node:sqlite both speak SQLite).
export const RECORD_CHECK =
  'INSERT INTO checks (service, ts, ok, status_code, response_ms, error) VALUES (?, ?, ?, ?, ?, ?)';

export const LATEST_PER_SERVICE = `
  SELECT service, ts, ok, status_code, response_ms, error
  FROM (
    SELECT service, ts, ok, status_code, response_ms, error,
           ROW_NUMBER() OVER (PARTITION BY service ORDER BY ts DESC, id DESC) AS rn
    FROM checks
    WHERE service IN ({placeholders})
  )
  WHERE rn = 1`;

export const DAILY_SINCE = `
  SELECT service,
         strftime('%Y-%m-%d', ts, 'unixepoch') AS day,
         COUNT(*) AS total,
         SUM(ok) AS ok_count,
         ROUND(AVG(response_ms)) AS avg_ms
  FROM checks
  WHERE service IN ({placeholders}) AND ts >= ?
  GROUP BY service, day`;

export const PRUNE = 'DELETE FROM checks WHERE ts < ?';

export function placeholders(n) {
  return Array(n).fill('?').join(',');
}
