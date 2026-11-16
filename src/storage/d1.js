import { RECORD_CHECK, LATEST_PER_SERVICE, DAILY_SINCE, PRUNE, placeholders } from './sql.js';

export const d1Storage = {
  async recordCheck(db, r) {
    await db.prepare(RECORD_CHECK)
      .bind(r.service, r.ts, r.ok, r.status_code, r.response_ms, r.error)
      .run();
  },

  async latestPerService(db, ids) {
    if (!ids.length) return [];
    const { results } = await db
      .prepare(LATEST_PER_SERVICE.replace('{placeholders}', placeholders(ids.length)))
      .bind(...ids)
      .all();
    return results ?? [];
  },

  async dailySince(db, ids, since) {
    if (!ids.length) return [];
    const { results } = await db
      .prepare(DAILY_SINCE.replace('{placeholders}', placeholders(ids.length)))
      .bind(...ids, since)
      .all();
    return results ?? [];
  },

  async prune(db, olderThanTs) {
    await db.prepare(PRUNE).bind(olderThanTs).run();
  },
};
