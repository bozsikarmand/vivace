import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStatusResponse, normalizeIngestPayload } from '../src/core/api.js';
import { validateConfig } from '../src/core/config.js';
import { openDb, sqliteStorage as storage } from '../src/storage/sqlite.js';

const config = validateConfig({
  page: { title: 'T', lang: 'en' },
  history_days: 7,
  services: [
    { id: 'web', name: 'Web', url: 'https://a.dev' },
    { id: 'api', name: 'API', url: 'https://b.dev' },
  ],
});

const NOW = new Date('2026-11-16T12:00:00Z');

async function seededDb() {
  const db = openDb(':memory:');
  const T0 = Math.floor(NOW.getTime() / 1000);
  await storage.recordCheck(db, { service: 'web', ts: T0 - 3600, ok: 1, status_code: 200, response_ms: 55, error: null });
  await storage.recordCheck(db, { service: 'web', ts: T0 - 86400 - 60, ok: 0, status_code: 500, response_ms: 900, error: 'boom' });
  await storage.recordCheck(db, { service: 'api', ts: T0 - 120, ok: 0, status_code: 503, response_ms: 10, error: null });
  return db;
}

test('buildStatusResponse returns per-service current state and day range', async () => {
  const db = await seededDb();
  const res = await buildStatusResponse({ config, storage, db, incidents: [], now: NOW });

  assert.equal(res.page.title, 'T');
  assert.equal(res.services.length, 2);
  assert.equal(res.history_days, 7);

  const web = res.services.find((s) => s.id === 'web');
  assert.equal(web.current.ok, 1);
  assert.equal(web.current.response_ms, 55);

  const api = res.services.find((s) => s.id === 'api');
  assert.equal(api.current.ok, 0);

  assert.equal(web.days.length, 7);
  const today = web.days.at(-1);
  assert.equal(today.uptime, 100);
  const yesterday = web.days.at(-2);
  assert.equal(yesterday.uptime, 0);
  // two days ago: no checks at all
  assert.equal(web.days.at(-3).uptime, null);
});

test('services without any checks get current=null', async () => {
  const db = openDb(':memory:');
  const res = await buildStatusResponse({ config, storage, db, incidents: [], now: NOW });
  assert.equal(res.services[0].current, null);
  assert.equal(res.services[0].days.at(-1).uptime, null);
});

test('normalizeIngestPayload accepts single and batch, fills defaults', () => {
  const known = new Set(['web']);
  const one = normalizeIngestPayload({ service: 'web', ok: 1 }, known, 1234567);
  assert.equal(one.length, 1);
  assert.equal(one[0].ts, 1234567);
  assert.equal(one[0].status_code, null);

  const batch = normalizeIngestPayload({ checks: [{ service: 'web', ok: true, status_code: 200 }, { service: 'web', ok: 0, error: 'x' }] }, known, 1);
  assert.equal(batch.length, 2);
  assert.equal(batch[0].ok, 1);
  assert.equal(batch[1].ok, 0);
});

test('normalizeIngestPayload rejects bad entries with 400', () => {
  const known = new Set(['web']);
  assert.throws(() => normalizeIngestPayload({ service: 'nope', ok: 1 }, known), /unknown service/);
  assert.throws(() => normalizeIngestPayload({ service: 'web', ok: 'yes' }, known), /ok must be/);
  assert.throws(() => normalizeIngestPayload({ service: 'web', ok: 1, status_code: 99 }, known), /status_code/);
  assert.throws(() => normalizeIngestPayload({ checks: [] }, known), /1-100/);
});
