import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { RECORD_CHECK, LATEST_PER_SERVICE, DAILY_SINCE, PRUNE, placeholders } from './sql.js';

export function openDb(path) {
  const db = new DatabaseSync(path);
  db.exec(readFileSync(new URL('../../schema.sql', import.meta.url), 'utf8'));
  return db;
}

export const sqliteStorage = {
  async recordCheck(db, r) {
    db.prepare(RECORD_CHECK).run(r.service, r.ts, r.ok, r.status_code, r.response_ms, r.error);
  },

  async latestPerService(db, ids) {
    if (!ids.length) return [];
    return db
      .prepare(LATEST_PER_SERVICE.replace('{placeholders}', placeholders(ids.length)))
      .all(...ids);
  },

  async dailySince(db, ids, since) {
    if (!ids.length) return [];
    return db
      .prepare(DAILY_SINCE.replace('{placeholders}', placeholders(ids.length)))
      .all(...ids, since);
  },

  async prune(db, olderThanTs) {
    db.prepare(PRUNE).run(olderThanTs);
  },
};
