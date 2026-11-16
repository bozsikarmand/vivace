import config from '../../generated/config.js';
import incidents from '../../generated/incidents.js';
import { checkAll } from '../../core/checker.js';
import { isDue } from '../../core/config.js';
import { buildStatusResponse, normalizeIngestPayload } from '../../core/api.js';
import { d1Storage as storage } from '../../storage/d1.js';

const RETENTION_SLACK_SEC = 86400;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/api/status' && request.method === 'GET') {
        const body = await buildStatusResponse({ config, storage, db: env.DB, incidents });
        return json(body);
      }
      if (url.pathname === '/api/ingest' && request.method === 'POST') {
        return handleIngest(request, env);
      }
      return new Response('not found', { status: 404 });
    } catch (err) {
      return json({ error: String(err?.message ?? err) }, 500);
    }
  },

  async scheduled(_event, env) {
    await runChecks(env.DB);
  },
};

async function runChecks(db) {
  const due = config.services.filter((s) => isDue(s));
  if (!due.length) return;
  const results = await checkAll(due);
  for (const r of results) await storage.recordCheck(db, r);
  await storage.prune(db, Math.floor(Date.now() / 1000) - config.history_days * 86400 - RETENTION_SLACK_SEC);
}

async function handleIngest(request, env) {
  if (!config.ingest.enabled) return json({ error: 'ingest is disabled' }, 404);
  if (!env.INGEST_TOKEN || request.headers.get('authorization') !== `Bearer ${env.INGEST_TOKEN}`) {
    return json({ error: 'unauthorized' }, 401);
  }
  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ error: 'invalid JSON body' }, 400);
  }
  try {
    const checks = normalizeIngestPayload(payload, new Set(config.services.map((s) => s.id)));
    for (const c of checks) await storage.recordCheck(env.DB, c);
    return json({ recorded: checks.length });
  } catch (err) {
    return json({ error: String(err?.message ?? err) }, err.status ?? 400);
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=60',
    },
  });
}
