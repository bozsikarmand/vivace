// Fill the SQLite database with ~90 days of synthetic check history so the
// uptime bars are populated on a fresh install. Demo use only.
//
//   node tools/seed-demo.mjs              # append synthetic history
//   node tools/seed-demo.mjs --reset      # wipe the checks table first
//   node tools/seed-demo.mjs --if-empty   # do nothing when the table has rows
//
// Reads services from status.yml (no build needed) and writes to DB_PATH
// (default data/vivace.db), the same file the Node server uses.
import path from 'node:path';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { validateConfig } from '../src/core/config.js';
import { openDb } from '../src/storage/sqlite.js';
import { RECORD_CHECK } from '../src/storage/sql.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = new Set(process.argv.slice(2));
const DB_PATH = process.env.DB_PATH ?? path.join(ROOT, 'data', 'vivace.db');
const DAYS = Math.min(Number(process.env.SEED_DAYS ?? 90), 365);
const STEP_SEC = 30 * 60; // one synthetic check per service every 30 minutes

const config = validateConfig(YAML.parse(readFileSync(path.join(ROOT, 'status.yml'), 'utf8')));

mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = openDb(DB_PATH);

const existing = db.prepare('SELECT COUNT(*) AS n FROM checks').get().n;
if (args.has('--if-empty') && existing > 0) {
  console.log(`seed skipped: ${existing} check(s) already in ${DB_PATH}`);
  process.exit(0);
}
if (args.has('--reset')) db.exec('DELETE FROM checks');

// Deterministic PRNG so every reviewer sees the same picture.
let state = 0x9e3779b9;
function rand() {
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  return (state >>> 0) / 4294967296;
}

const now = Math.floor(Date.now() / 1000);
const start = now - DAYS * 86400;
const insert = db.prepare(RECORD_CHECK);
let rows = 0;

db.exec('BEGIN');
config.services.forEach((svc, idx) => {
  const baseMs = 80 + idx * 60;
  // A few incident windows per service: [start, durationSec].
  const outages = Array.from({ length: 2 + idx }, () => [
    start + Math.floor(rand() * (DAYS - 1) * 86400),
    (1 + Math.floor(rand() * 6)) * STEP_SEC,
  ]);
  for (let ts = start; ts <= now; ts += STEP_SEC) {
    // The most recent check is always "up" so the demo opens green.
    const down = ts + STEP_SEC <= now && outages.some(([s, d]) => ts >= s && ts < s + d);
    const blip = !down && rand() < 0.002;
    if (down || blip) {
      insert.run(svc.id, ts, 0, blip ? 503 : null, null, blip ? 'expected 200, got 503' : 'timeout');
    } else {
      insert.run(svc.id, ts, 1, svc.expect_status ?? 200, Math.round(baseMs + rand() * baseMs), null);
    }
    rows++;
  }
});
db.exec('COMMIT');

console.log(`✔ seeded ${rows} synthetic checks for ${config.services.length} service(s) over ${DAYS} days → ${DB_PATH}`);
