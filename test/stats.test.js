import test from 'node:test';
import assert from 'node:assert/strict';
import { lastNDays, uptimePercent, mergeDays, dayFromRow } from '../src/core/stats.js';

test('lastNDays covers n days ending today (UTC), oldest first', () => {
  const end = new Date('2026-11-16T14:00:00Z');
  const days = lastNDays(3, end);
  assert.deepEqual(days, ['2026-11-14', '2026-11-15', '2026-11-16']);
});

test('uptimePercent rounds to two decimals, null when no data', () => {
  assert.equal(uptimePercent(0, 0), null);
  assert.equal(uptimePercent(4, 4), 100);
  assert.equal(uptimePercent(3, 2), 66.67);
  assert.equal(uptimePercent(3, 0), 0);
});

test('dayFromRow converts SQL row', () => {
  const d = dayFromRow({ day: '2026-11-15', total: 10, ok_count: 9, avg_ms: 123.4 });
  assert.deepEqual(d, { date: '2026-11-15', uptime: 90, avg_ms: 123, total: 10, ok: 9 });
});

test('mergeDays fills gaps with no-data placeholders', () => {
  const range = ['2026-11-14', '2026-11-15', '2026-11-16'];
  const filled = mergeDays(range, [
    { date: '2026-11-14', uptime: 100, avg_ms: 90, total: 5, ok: 5 },
    { date: '2026-11-16', uptime: 50, avg_ms: 200, total: 4, ok: 2 },
  ]);
  assert.equal(filled[0].uptime, 100);
  assert.equal(filled[1].uptime, null);
  assert.equal(filled[1].total, 0);
  assert.equal(filled[2].uptime, 50);
});
