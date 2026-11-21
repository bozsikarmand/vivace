import { dayFromRow, lastNDays, mergeDays } from './stats.js';
import { barsDays } from './config.js';

export async function buildStatusResponse({ config, storage, db, incidents = [], now = new Date() }) {
  const ids = config.services.map((s) => s.id);
  const nowSec = Math.floor(now.getTime() / 1000);
  const since = nowSec - config.history_days * 86400;

  const [latestRows, dayRows] = await Promise.all([
    storage.latestPerService(db, ids),
    storage.dailySince(db, ids, since),
  ]);

  const latestByService = new Map(latestRows.map((r) => [r.service, r]));
  const dayRowsByService = new Map(ids.map((id) => [id, []]));
  for (const row of dayRows) {
    dayRowsByService.get(row.service)?.push(dayFromRow(row));
  }
  const range = lastNDays(barsDays(config), now);

  return {
    page: config.page,
    theme: config.theme,
    dark: config.dark ?? null,
    dark_mode: config.dark_mode,
    generated_at: now.toISOString(),
    history_days: config.history_days,
    services: config.services.map((s) => ({
      id: s.id,
      name: s.name,
      url: s.url,
      interval_min: s.interval_min,
      current: latestByService.get(s.id) ?? null,
      days: mergeDays(range, dayRowsByService.get(s.id)),
    })),
    incidents,
  };
}

// Validate and normalize an external check pushed to POST /api/ingest.
// Accepts a single object or { checks: [...] }. Throws with .status = 400.
export function normalizeIngestPayload(payload, knownIds, nowSec = Math.floor(Date.now() / 1000)) {
  const list = Array.isArray(payload?.checks) ? payload.checks : [payload];
  if (!list.length || list.length > 100) {
    throw Object.assign(new Error('expected 1-100 checks'), { status: 400 });
  }
  return list.map((raw, i) => {
    const errors = [];
    if (!raw || typeof raw !== 'object') errors.push('must be an object');
    if (!knownIds.has(raw?.service)) errors.push(`unknown service: ${JSON.stringify(raw?.service)}`);
    if (raw?.ok !== 0 && raw?.ok !== 1 && raw?.ok !== true && raw?.ok !== false) errors.push('ok must be 0/1');
    const status_code = raw?.status_code ?? null;
    if (status_code !== null && (!Number.isInteger(status_code) || status_code < 100 || status_code > 599)) {
      errors.push('status_code must be an integer 100-599 or null');
    }
    const response_ms = raw?.response_ms ?? null;
    if (response_ms !== null && (!Number.isInteger(response_ms) || response_ms < 0)) {
      errors.push('response_ms must be a non-negative integer');
    }
    const ts = raw?.ts ?? nowSec;
    if (!Number.isInteger(ts) || ts <= 0) errors.push('ts must be epoch seconds');
    if (errors.length) throw Object.assign(new Error(`checks[${i}]: ${errors.join(', ')}`), { status: 400 });
    return {
      service: raw.service,
      ts,
      ok: raw.ok === true ? 1 : Number(raw.ok),
      status_code,
      response_ms,
      error: typeof raw.error === 'string' ? raw.error.slice(0, 500) : null,
    };
  });
}
