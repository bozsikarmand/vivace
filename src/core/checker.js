export const BODY_CAP_BYTES = 512 * 1024;
const USER_AGENT = 'vivace-checker/0.1';

// Platform-neutral availability check. Returns a check row ready for storage:
// { service, ts, ok, status_code, response_ms, error }
export async function checkService(service, { fetchImpl = globalThis.fetch, now = () => Date.now() } = {}) {
  const started = now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), service.timeout_ms);
  try {
    const response = await fetchImpl(service.url, {
      method: service.method,
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'user-agent': USER_AGENT, accept: '*/*' },
    });
    const response_ms = Math.max(0, Math.round(now() - started));
    let ok = response.status === service.expect_status;
    let error = null;
    if (ok && service.expect_body) {
      const text = await readBodyCapped(response, BODY_CAP_BYTES);
      if (!text.includes(service.expect_body)) {
        ok = false;
        error = `response body does not contain ${JSON.stringify(service.expect_body)}`;
      }
    }
    return { service: service.id, ts: Math.floor(started / 1000), ok: ok ? 1 : 0, status_code: response.status, response_ms, error };
  } catch (cause) {
    return {
      service: service.id,
      ts: Math.floor(started / 1000),
      ok: 0,
      status_code: null,
      response_ms: Math.max(0, Math.round(now() - started)),
      error: cause?.name === 'AbortError' ? `timeout after ${service.timeout_ms}ms` : String(cause?.message ?? cause),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkAll(services, options = {}) {
  return Promise.all(services.map((s) => checkService(s, options)));
}

async function readBodyCapped(response, cap) {
  if (!response.body?.getReader) return response.text();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    if (text.length >= cap) {
      reader.cancel().catch(() => {});
      break;
    }
  }
  return text;
}
