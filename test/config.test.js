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

test('langs defaults to the default language; validated and deduped when set', () => {
  assert.deepEqual(validateConfig(minimal).page.langs, ['en']);

  const c = validateConfig({ ...minimal, page: { title: 'T', lang: 'hu', langs: ['hu', 'en', 'hu'] } });
  assert.deepEqual(c.page.langs, ['hu', 'en']);

  assert.throws(() => validateConfig({ ...minimal, page: { title: 'T', langs: 'hu' } }), /page\.langs/);
  assert.throws(() => validateConfig({ ...minimal, page: { title: 'T', langs: ['de'] } }), /page\.langs/);
});

test('localised title/description accepted as {lang: string} mappings', () => {
  const c = validateConfig({
    ...minimal,
    page: {
      title: { hu: 'Állapot', en: 'Status' },
      description: { hu: 'Elérhetőség', en: 'Availability' },
      lang: 'hu',
      langs: ['hu', 'en'],
    },
  });
  assert.deepEqual(c.page.title, { hu: 'Állapot', en: 'Status' });
  assert.deepEqual(c.page.description, { hu: 'Elérhetőség', en: 'Availability' });

  assert.throws(() => validateConfig({ ...minimal, page: { title: { de: 'X' } } }), /page\.title\.de/);
  assert.throws(() => validateConfig({ ...minimal, page: { title: 42 } }), /page\.title/);
  assert.throws(() => validateConfig({ ...minimal, page: { title: { hu: '' } } }), /page\.title is required/);
});

test('dark mode: defaults, validation, variable set passthrough', () => {
  const d = validateConfig(minimal);
  assert.equal(d.dark_mode, 'auto');
  assert.equal(d.dark, null);

  const c = validateConfig({
    ...minimal,
    dark_mode: 'toggle',
    dark: { '--bg': '#000', '--accent-text': '#fff' },
  });
  assert.equal(c.dark_mode, 'toggle');
  assert.deepEqual(c.dark, { '--bg': '#000', '--accent-text': '#fff' });

  assert.throws(() => validateConfig({ ...minimal, dark_mode: 'sometimes' }), /dark_mode/);
  assert.throws(() => validateConfig({ ...minimal, dark: 'yes' }), /dark must be a mapping/);
  assert.throws(() => validateConfig({ ...minimal, dark: { bg: '#000' } }), /dark\.bg/);
  assert.throws(() => validateConfig({ ...minimal, dark: { '--bg': 5 } }), /dark\.--bg/);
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

test('service name may be a per-language mapping; falls back to the id', () => {
  const c = validateConfig({
    ...minimal,
    services: [
      { id: 'a', name: { hu: 'Késésfigyelő', en: 'Budapest Transit Delays' }, url: 'https://example.com' },
      { id: 'b', url: 'https://example.com' },
    ],
  });
  assert.deepEqual(c.services[0].name, { hu: 'Késésfigyelő', en: 'Budapest Transit Delays' });
  assert.equal(c.services[1].name, 'b');
  assert.throws(() => validateConfig({ ...minimal, services: [{ id: 'a', name: { de: 'X' }, url: 'https://example.com' }] }), /name\.de/);
});
