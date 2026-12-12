const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
const INTERVALS = new Set([1, 5, 15]);
const METHODS = new Set(['GET', 'HEAD']);
const LANGS = new Set(['en', 'hu']);
const DARK_MODES = new Set(['auto', 'toggle', 'light', 'dark']);

// A user-facing string is either a plain string or a {lang: string} mapping
// with at least one non-empty value (used for per-language title/description).
function validateLocalised(raw, field, errors, { required = false } = {}) {
  if (typeof raw === 'string') {
    if (required && !raw.trim()) errors.push(`${field} is required`);
    return raw.trim();
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    let any = false;
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!LANGS.has(k)) {
        errors.push(`${field}.${k} must be one of: ${[...LANGS].join(', ')}`);
        continue;
      }
      if (typeof v !== 'string') {
        errors.push(`${field}.${k} must be a string`);
        continue;
      }
      if (v.trim()) any = true;
      out[k] = v;
    }
    if (required && !any) errors.push(`${field} is required`);
    return out;
  }
  if (raw === undefined || raw === null) {
    if (required) errors.push(`${field} is required`);
    return required ? '' : '';
  }
  errors.push(`${field} must be a string or a {lang: string} mapping`);
  return typeof raw === 'string' ? raw : '';
}

export function validateConfig(raw) {
  const errors = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('config must be a mapping (page, services, ...)');
  }

  const page = raw.page ?? {};
  const title = validateLocalised(page.title, 'page.title', errors, { required: true });
  const description = validateLocalised(page.description, 'page.description', errors);
  const lang = page.lang ?? 'en';
  if (page.lang !== undefined && !LANGS.has(page.lang)) {
    errors.push(`page.lang must be one of: ${[...LANGS].join(', ')}`);
  }

  // Optional language switcher: page.langs lists every language the frontend
  // offers to the visitor. Defaults to the single default language.
  let langs = [lang];
  if (page.langs !== undefined) {
    if (!Array.isArray(page.langs) || page.langs.some((l) => !LANGS.has(l))) {
      errors.push(`page.langs must be an array of: ${[...LANGS].join(', ')}`);
    } else {
      langs = [...new Set(page.langs)];
    }
  }
  if (page.links !== undefined) {
    if (!Array.isArray(page.links)) errors.push('page.links must be an array of {label, url}');
    else {
      for (const [i, l] of page.links.entries()) {
        if (!l || typeof l.label !== 'string' || typeof l.url !== 'string') {
          errors.push(`page.links[${i}] must be {label, url}`);
        }
      }
    }
  }

  let services = [];
  const seen = new Set();
  if (!Array.isArray(raw.services) || raw.services.length === 0) {
    errors.push('services must be a non-empty array');
  } else {
    services = raw.services.map((s, i) => {
      const where = `services[${i}]`;
      if (!s || typeof s !== 'object') {
        errors.push(`${where} must be a mapping`);
        return {};
      }
      if (typeof s.id !== 'string' || !SLUG_RE.test(s.id)) {
        errors.push(`${where}.id ${JSON.stringify(s.id)} must match ${SLUG_RE} (lowercase slug)`);
      } else if (seen.has(s.id)) {
        errors.push(`${where}.id "${s.id}" is duplicated`);
      } else {
        seen.add(s.id);
      }
      const name = s.name === undefined ? '' : validateLocalised(s.name, `${where}.name`, errors);
      try {
        const u = new URL(s.url);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error();
      } catch {
        errors.push(`${where}.url must be an http(s) URL`);
      }
      if (s.method !== undefined && !METHODS.has(s.method)) errors.push(`${where}.method must be GET or HEAD`);
      if (s.expect_status !== undefined && (!Number.isInteger(s.expect_status) || s.expect_status < 100 || s.expect_status > 599)) {
        errors.push(`${where}.expect_status must be an integer 100-599`);
      }
      if (s.expect_body !== undefined && s.expect_body !== null && typeof s.expect_body !== 'string') {
        errors.push(`${where}.expect_body must be a string or null`);
      }
      if (s.timeout_ms !== undefined && (!Number.isInteger(s.timeout_ms) || s.timeout_ms < 500 || s.timeout_ms > 60000)) {
        errors.push(`${where}.timeout_ms must be an integer 500-60000`);
      }
      if (s.interval_min !== undefined && !INTERVALS.has(s.interval_min)) {
        errors.push(`${where}.interval_min must be one of: 1, 5, 15`);
      }
      return {
        id: s.id,
        // A plain string or a {lang: string} mapping; falls back to the id.
        name: (typeof name === 'string' ? name : Object.values(name).some((v) => v.trim())) ? name : (s.id ?? 'unnamed'),
        url: s.url,
        method: s.method ?? 'GET',
        expect_status: s.expect_status ?? 200,
        expect_body: s.expect_body ?? null,
        timeout_ms: s.timeout_ms ?? 10000,
        interval_min: s.interval_min ?? 5,
      };
    });
  }

  const history_days = raw.history_days ?? 90;
  if (!Number.isInteger(history_days) || history_days < 7 || history_days > 365) {
    errors.push('history_days must be an integer 7-365');
  }

  let ingest = { enabled: false };
  if (raw.ingest !== undefined) {
    if (!raw.ingest || typeof raw.ingest !== 'object' || Array.isArray(raw.ingest)) {
      errors.push('ingest must be a mapping');
    } else {
      ingest = { enabled: Boolean(raw.ingest.enabled) };
    }
  }

  // Optional dark-mode variable set + behaviour:
  //   auto   (default) follow the system, no toggle button
  //   toggle visitor switcher, choice persisted in localStorage
  //   light / dark   forced, no toggle button
  // Without a `dark` set the built-in prefers-color-scheme fallback is used.
  let dark = null;
  if (raw.dark !== undefined) {
    if (!raw.dark || typeof raw.dark !== 'object' || Array.isArray(raw.dark)) {
      errors.push('dark must be a mapping of CSS custom properties');
    } else {
      dark = {};
      for (const [k, v] of Object.entries(raw.dark)) {
        if (!/^--[a-z-]+$/.test(k) || typeof v !== 'string') {
          errors.push(`dark.${k} must be a CSS custom property name (--...) with a string value`);
          continue;
        }
        dark[k] = v;
      }
    }
  }
  let dark_mode = raw.dark_mode ?? 'auto';
  if (!DARK_MODES.has(dark_mode)) {
    errors.push(`dark_mode must be one of: ${[...DARK_MODES].join(', ')}`);
  }

  if (errors.length) throw new Error(`Invalid config:\n- ${errors.join('\n- ')}`);

  return {
    page: {
      title,
      description,
      lang,
      langs,
      links: Array.isArray(page.links) ? page.links.map((l) => ({ label: l.label, url: l.url })) : [],
    },
    theme: raw.theme && typeof raw.theme === 'object' && !Array.isArray(raw.theme) ? raw.theme : {},
    dark,
    dark_mode,
    history_days,
    ingest,
    services,
  };
}

// A service is due when the current UTC minute is divisible by its interval.
// With a 5-minute cron this yields exact 5/15-minute schedules; a 1-minute
// interval needs a 1-minute cron to actually run every minute.
export function isDue(service, date = new Date()) {
  const minute = date.getUTCHours() * 60 + date.getUTCMinutes();
  return minute % service.interval_min === 0;
}

export function barsDays(config) {
  return Math.min(config.history_days, 90);
}
