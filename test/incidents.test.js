import test from 'node:test';
import assert from 'node:assert/strict';
import { validateIncident, isOngoing, sortIncidents, SEVERITIES } from '../src/core/incidents.js';

const known = new Set(['web', 'api']);

test('valid incident normalizes dates', () => {
  const i = validateIncident({
    slug: 'x', service: 'web', severity: 'degraded',
    start: '2026-11-10T14:30:00Z', end: '2026-11-10T15:00:00Z',
    title: 'Slow', body_html: '<p>x</p>',
  }, known);
  assert.equal(i.start, '2026-11-10T14:30:00.000Z');
  assert.equal(i.end, '2026-11-10T15:00:00.000Z');
});

test('incident without end is valid (ongoing)', () => {
  const i = validateIncident({ service: 'all', severity: 'maintenance', start: '2026-11-10T00:00:00Z' }, known);
  assert.equal(i.end, null);
});

test('unknown service and bad severity rejected', () => {
  assert.throws(() => validateIncident({ service: 'nope', severity: 'degraded', start: '2026-11-10' }, known), /unknown service/);
  assert.throws(() => validateIncident({ service: 'web', severity: 'catastrophic', start: '2026-11-10' }, known), /severity/);
});

test('bad start date rejected', () => {
  assert.throws(() => validateIncident({ service: 'web', severity: 'major', start: 'not a date' }, known), /start/);
});

test('isOngoing reflects start/end against now', () => {
  const past = { start: '2026-11-01T00:00:00Z', end: '2026-11-02T00:00:00Z' };
  const ongoing = { start: '2026-11-15T00:00:00Z', end: null };
  const future = { start: '2027-01-01T00:00:00Z', end: null };
  const now = Date.parse('2026-11-16T12:00:00Z');
  assert.equal(isOngoing(past, now), false);
  assert.equal(isOngoing(ongoing, now), true);
  assert.equal(isOngoing(future, now), false);
});

test('sortIncidents orders newest first', () => {
  const sorted = sortIncidents([
    { start: '2026-11-01T00:00:00Z' },
    { start: '2026-11-10T00:00:00Z' },
  ]);
  assert.equal(sorted[0].start, '2026-11-10T00:00:00Z');
});

test('SEVERITIES ordering is maintenance < degraded < partial < major', () => {
  assert.deepEqual(SEVERITIES, ['maintenance', 'degraded', 'partial', 'major']);
});
