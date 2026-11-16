export function dayKey(tsSec) {
  return new Date(tsSec * 1000).toISOString().slice(0, 10);
}

// Oldest-to-newest list of YYYY-MM-DD covering the last n days (UTC).
export function lastNDays(n, end = new Date()) {
  const endUtc = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  const days = [];
  for (let i = n - 1; i >= 0; i--) {
    days.push(new Date(endUtc - i * 86400000).toISOString().slice(0, 10));
  }
  return days;
}

export function uptimePercent(total, ok) {
  if (!total) return null;
  return Math.round((ok / total) * 10000) / 100;
}

// Convert a grouped SQL row into a day object for the API.
export function dayFromRow(row) {
  return {
    date: row.day,
    uptime: uptimePercent(row.total, row.ok_count),
    avg_ms: row.total ? (row.avg_ms == null ? null : Math.round(row.avg_ms)) : null,
    total: row.total,
    ok: row.ok_count,
  };
}

// Fill the full date range with "no data" placeholders for missing days.
export function mergeDays(range, dayObjects) {
  const byDate = new Map(dayObjects.map((d) => [d.date, d]));
  return range.map((date) => byDate.get(date) ?? { date, uptime: null, avg_ms: null, total: 0, ok: 0 });
}
