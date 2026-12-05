import http from 'node:http';
import path from 'node:path';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { checkAll } from '../../core/checker.js';
import { isDue } from '../../core/config.js';
import { buildStatusResponse, normalizeIngestPayload } from '../../core/api.js';
import { openDb, sqliteStorage as storage } from '../../storage/sqlite.js';

let config;
try {
  config = (await import('../../generated/config.js')).default;
} catch {
  console.error('Missing src/generated/config.js — run `npm run build` first.');
  process.exit(1);
}

let incidents = [];
try {
  incidents = (await import('../../generated/incidents.js')).default;
} catch {
  console.warn('No generated incidents — continuing with an empty list.');
}

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const WEB_ROOT = fileURLToPath(new URL('../../../web/', import.meta.url));
const PORT = Number(process.env.PORT ?? 8787);
const DB_PATH = process.env.DB_PATH ?? path.join(ROOT, 'data', 'vivace.db');
const INGEST_TOKEN = process.env.INGEST_TOKEN ?? null;
const RUN_TOKEN = process.env.RUN_TOKEN ?? null;
// CHECKS=off disables the built-in scheduler (demo data / external checkers only).
const SCHEDULER_ON = process.env.CHECKS !== 'off';
const RETENTION_SLACK_SEC = 86400;

await mkdir(path.dirname(DB_PATH), { recursive: true });
const db = openDb(DB_PATH);

async function runChecks({ forceAll = false } = {}) {
  const due = forceAll ? config.services : config.services.filter((s) => isDue(s));
  if (!due.length) return [];
  const results = await checkAll(due);
  for (const r of results) await storage.recordCheck(db, r);
  await storage.prune(db, Math.floor(Date.now() / 1000) - config.history_days * 86400 - RETENTION_SLACK_SEC);
  return results;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

async function serveStatic(pathname, res) {
  const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
  const filePath = path.normalize(path.join(WEB_ROOT, rel));
  if (!filePath.startsWith(WEB_ROOT)) return false;
  try {
    const data = await readFile(filePath);
    res.writeHead(200, { 'content-type': MIME[path.extname(filePath)] ?? 'application/octet-stream' });
    res.end(data);
    return true;
  } catch {
    return false;
  }
}

function sendJson(res, code, obj) {
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'public, max-age=60',
  });
  res.end(JSON.stringify(obj));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1024 * 1024) reject(new Error('body too large'));
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);

    if (url.pathname === '/api/status' && req.method === 'GET') {
      return sendJson(res, 200, await buildStatusResponse({ config, storage, db, incidents }));
    }

    if (url.pathname === '/api/ingest' && req.method === 'POST') {
      if (!config.ingest.enabled) return sendJson(res, 404, { error: 'ingest is disabled' });
      if (!INGEST_TOKEN || req.headers.authorization !== `Bearer ${INGEST_TOKEN}`) {
        return sendJson(res, 401, { error: 'unauthorized' });
      }
      try {
        const payload = await readJsonBody(req);
        const checks = normalizeIngestPayload(payload, new Set(config.services.map((s) => s.id)));
        for (const c of checks) await storage.recordCheck(db, c);
        return sendJson(res, 200, { recorded: checks.length });
      } catch (err) {
        return sendJson(res, err.status ?? 400, { error: String(err?.message ?? err) });
      }
    }

    if (url.pathname === '/api/run' && req.method === 'POST') {
      // Trigger a check round manually — for systemd timers / external cron / CI.
      // Protect with RUN_TOKEN if the server is reachable from untrusted networks.
      if (RUN_TOKEN && req.headers.authorization !== `Bearer ${RUN_TOKEN}`) {
        return sendJson(res, 401, { error: 'unauthorized' });
      }
      const results = await runChecks({ forceAll: url.searchParams.has('all') });
      return sendJson(res, 200, { checked: results.length, results });
    }

    if (req.method === 'GET' && (await serveStatic(url.pathname, res))) return;

    sendJson(res, 404, { error: 'not found' });
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: String(err?.message ?? err) });
  }
});

if (SCHEDULER_ON) {
  setInterval(() => {
    runChecks().catch((err) => console.error('check round failed:', err));
  }, 60000).unref();

  setTimeout(() => {
    runChecks().catch((err) => console.error('initial check round failed:', err));
  }, 1500);
}

server.listen(PORT, () => {
  console.log(`vivace listening on http://localhost:${PORT} (db: ${DB_PATH}${SCHEDULER_ON ? '' : ', checks off'})`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
