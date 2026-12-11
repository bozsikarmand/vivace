import test from 'node:test';
import assert from 'node:assert/strict';
import { STRINGS } from '../web/i18n.js';

test('i18n: en and hu define the same keys with the same types', () => {
  assert.deepEqual(Object.keys(STRINGS).sort(), ['en', 'hu']);
  const en = STRINGS.en;
  const hu = STRINGS.hu;
  assert.deepEqual(Object.keys(hu).sort(), Object.keys(en).sort());
  for (const key of Object.keys(en)) {
    if (key === 'locale') continue; // en uses the browser default (undefined)
    assert.equal(typeof hu[key], typeof en[key], `type of ${key}`);
  }
});

test('i18n: every text is non-empty and differs per language', () => {
  for (const key of Object.keys(STRINGS.en)) {
    if (key === 'locale') continue;
    const value = (lang) => {
      const v = STRINGS[lang][key];
      return typeof v === 'function' ? v('2026-11-10', 99.5) : v;
    };
    assert.ok(value('en'), `en.${key} is empty`);
    assert.ok(value('hu'), `hu.${key} is empty`);
    assert.notEqual(value('hu'), value('en'), `${key} is not translated`);
  }
});

test('i18n: parameterised strings', () => {
  assert.equal(STRINGS.en.uptimeHistory('API'), 'API uptime history');
  assert.equal(STRINGS.hu.uptimeHistory('API'), 'API – elérhetőségi előzmények');
  assert.equal(STRINGS.en.dayTooltip('2026-11-10', null), '2026-11-10 — no data');
  assert.equal(STRINGS.hu.dayTooltip('2026-11-10', 100), '2026-11-10 — 100% elérhetőség');
});
