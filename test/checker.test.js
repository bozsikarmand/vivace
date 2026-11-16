import test from 'node:test';
import assert from 'node:assert/strict';
import { checkService } from '../src/core/checker.js';

const baseService = {
  id: 'web', name: 'Web', url: 'https://example.com',
  method: 'GET', expect_status: 200, expect_body: null, timeout_ms: 5000, interval_min: 5,
};

test('ok when status matches expect_status', async () => {
  const fetchImpl = async () => new Response('hello', { status: 200 });
  const r = await checkService(baseService, { fetchImpl });
  assert.equal(r.ok, 1);
  assert.equal(r.status_code, 200);
  assert.equal(r.service, 'web');
  assert.equal(r.error, null);
  assert.ok(Number.isInteger(r.ts));
  assert.ok(r.response_ms >= 0);
});

test('not ok when status differs', async () => {
  const fetchImpl = async () => new Response('oops', { status: 500 });
  const r = await checkService(baseService, { fetchImpl });
  assert.equal(r.ok, 0);
  assert.equal(r.status_code, 500);
});

test('expect_body passes when substring present', async () => {
  const fetchImpl = async () => new Response('{"status":"ok"}', { status: 200 });
  const r = await checkService({ ...baseService, expect_body: '"status":"ok"' }, { fetchImpl });
  assert.equal(r.ok, 1);
});

test('expect_body fails when substring missing', async () => {
  const fetchImpl = async () => new Response('{"status":"degraded"}', { status: 200 });
  const r = await checkService({ ...baseService, expect_body: '"status":"ok"' }, { fetchImpl });
  assert.equal(r.ok, 0);
  assert.match(r.error, /does not contain/);
});

test('network error recorded with null status_code', async () => {
  const fetchImpl = async () => { throw new Error('ENOTFOUND'); };
  const r = await checkService(baseService, { fetchImpl });
  assert.equal(r.ok, 0);
  assert.equal(r.status_code, null);
  assert.match(r.error, /ENOTFOUND/);
});

test('timeout recorded as timeout error', async () => {
  // Mirror real fetch behaviour: reject with AbortError when the signal fires.
  const fetchImpl = (_url, { signal }) =>
    new Promise((_, reject) => {
      signal.addEventListener('abort', () => {
        const err = new Error('The operation was aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });
  const r = await checkService({ ...baseService, timeout_ms: 40 }, { fetchImpl });
  assert.equal(r.ok, 0);
  assert.equal(r.status_code, null);
  assert.match(r.error, /timeout/);
});

test('body read is capped', async () => {
  let cancelled = false;
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('x'.repeat(600 * 1024)));
    },
    cancel() { cancelled = true; },
  });
  const fetchImpl = async () => new Response(body, { status: 200 });
  const r = await checkService({ ...baseService, expect_body: 'needle' }, { fetchImpl });
  assert.equal(r.ok, 0);
  assert.equal(cancelled, true);
});
