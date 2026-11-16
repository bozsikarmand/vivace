import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, sqliteStorage as storage } from '../src/storage/sqlite.js';

function memoryDb() {
  return openDb(':memory:');
}

// 2026-11-16 = today-ish anchor for ts values below.
const DAY = 86400;
const T0 = Math.floor(Date.UTC(2026, 10, 16, 12, 0, 0) / 1000); // 2026-11-16T12:00:00Z

test('recordCheck + latestPerService returns the newest row per service', async () => {
  const db = memoryDb();
  await storage.recordCheck(db, { service: 'web', ts: T0 - 3600, ok: 0, status_code: 500, response_ms: 80, error: 'boom' });
  await storage.recordCheck(db, { service: 'web', ts: T0, ok: 1, status_code: 200, response_ms: 42, error: null });
  await storage.recordCheck(db, { service: 'api', ts: T0 - 100, ok: 1, status_code: 200, response_ms: 30, error: null });

  const latest = await storage.latestPerService(db, ['web', 'api']);
  const byService = new Map(latest.map((r) => [r.service, r]));
  assert.equal(byService.get('web').ok, 1);
  assert.equal(byService.get('web').response_ms, 42);
  assert.equal(byService.get('api').ts, T0 - 100);
});

test('latestPerService ignores unknown ids and empty list', async () => {
  const db = memoryDb();
  await storage.recordCheck(db, { service: 'web', ts: T0, ok: 1, status_code: 200, response_ms: 1, error: null });
  assert.deepEqual(await storage.latestPerService(db, []), []);
  assert.deepEqual(await storage.latestPerService(db, ['nope']), []);
});

test('dailySince groups by UTC day', async () => {
  const db = memoryDb();
  // 3 checks on 2026-11-15 (2 ok), 1 on 2026-11-16, 1 old one outside range.
  await storage.recordCheck(db, { service: 'web', ts: T0 - DAY - 3600, ok: 1, status_code: 200, response_ms: 100, error: null });
  await storage.recordCheck(db, { service: 'web', ts: T0 - DAY - 1800, ok: 1, status_code: 200, response_ms: 200, error: null });
  await storage.recordCheck(db, { service: 'web', ts: T0 - DAY - 60, ok: 0, status_code: 500, response_ms: 300, error: 'x' });
  await storage.recordCheck(db, { service: 'web', ts: T0, ok: 1, status_code: 200, response_ms: 50, error: null });
  await storage.recordCheck(db, { service: 'web', ts: T0 - 10 * DAY, ok: 0, status_code: 500, response_ms: 10, error: 'old' });

  const rows = await storage.dailySince(db, ['web'], T0 - 7 * DAY);
  assert.equal(rows.length, 2);
  const byDay = new Map(rows.map((r) => [r.day, r]));
  assert.equal(byDay.get('2026-11-15').total, 3);
  assert.equal(byDay.get('2026-11-15').ok_count, 2);
  assert.equal(byDay.get('2026-11-16').total, 1);
});

test('prune deletes old rows only', async () => {
  const db = memoryDb();
  await storage.recordCheck(db, { service: 'web', ts: T0, ok: 1, status_code: 200, response_ms: 1, error: null });
  await storage.recordCheck(db, { service: 'web', ts: T0 - 100 * DAY, ok: 1, status_code: 200, response_ms: 1, error: null });
  await storage.prune(db, T0 - 30 * DAY);
  const remaining = await storage.latestPerService(db, ['web']);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].ts, T0);
});
