import test from 'node:test';
import assert from 'node:assert/strict';
import { validateConfig, isDue, barsDays } from '../src/core/config.js';

const minimal = {
  page: { title: 'Status' },
  services: [{ id: 'web', name: 'Web', url: 'https://example.com' }],
};

test('minimal config passes and defaults are filled', () => {
  const c = validateConfig(minimal);
  assert.equal(c.page.lang, 'en');
  assert.equal(c.services[0].method, 'GET');
  assert.equal(c.services[0].expect_status, 200);
  assert.equal(c.services[0].expect_body, null);
  assert.equal(c.services[0].timeout_ms, 10000);
  assert.equal(c.services[0].interval_min, 5);
  assert.equal(c.history_days, 90);
  assert.deepEqual(c.ingest, { enabled: false });
});

test('invalid config reports all errors', () => {
  assert.throws(
    () =>
      validateConfig({
        page: {},
        services: [
          { id: 'Bad Slug', name: '', url: 'ftp://x' },
          { id: 'web', name: 'W', url: 'https://a.dev' },
          { id: 'web', name: 'W2', url: 'https://b.dev', interval_min: 7 },
        ],
      }),
    /page\.title[\s\S]*Bad Slug[\s\S]*duplicated[\s\S]*interval_min/,
  );
});

test('unknown lang and bad history_days rejected', () => {
  assert.throws(() => validateConfig({ ...minimal, page: { title: 'T', lang: 'de' } }), /page\.lang/);
  assert.throws(() => validateConfig({ ...minimal, history_days: 3 }), /history_days/);
});

test('ingest flag parsed', () => {
  const c = validateConfig({ ...minimal, ingest: { enabled: true } });
  assert.equal(c.ingest.enabled, true);
});

test('isDue respects interval', () => {
  const s5 = { interval_min: 5 };
  const s15 = { interval_min: 15 };
  assert.equal(isDue(s5, new Date('2026-11-16T12:05:00Z')), true);
  assert.equal(isDue(s5, new Date('2026-11-16T12:07:00Z')), false);
  assert.equal(isDue(s15, new Date('2026-11-16T12:15:00Z')), true);
  assert.equal(isDue(s15, new Date('2026-11-16T12:05:00Z')), false);
});

test('barsDays caps at 90', () => {
  assert.equal(barsDays({ history_days: 365 }), 90);
  assert.equal(barsDays({ history_days: 30 }), 30);
});
