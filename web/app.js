const STRINGS = {
  en: {
    locale: undefined,
    docSuffix: 'status',
    loading: 'Loading…',
    operational: 'Operational',
    down: 'Down',
    noData: 'No data',
    allOperational: 'All systems operational',
    degraded: 'Degraded performance',
    partialOutage: 'Partial outage',
    majorOutage: 'Major outage',
    maintenance: 'Maintenance',
    incidents: 'Incidents',
    noIncidents: 'No incidents reported.',
    ongoing: 'Ongoing',
    resolved: 'Resolved',
    allServices: 'All services',
    dayTooltip: (d, u) => (u === null ? `${d} — no data` : `${d} — ${u}% uptime`),
    updated: (iso, locale) => `Updated ${new Date(iso).toLocaleString(locale)}`,
    loadError: 'Failed to load status. Is the API reachable?',
    langLabel: 'Language',
    themeLabel: 'Colour theme',
  },
  hu: {
    locale: 'hu-HU',
    docSuffix: 'státusz',
    loading: 'Betöltés…',
    operational: 'Üzemel',
    down: 'Leállt',
    noData: 'Nincs adat',
    allOperational: 'Minden rendszer üzemel',
    degraded: 'Csökkent teljesítmény',
    partialOutage: 'Részleges leállás',
    majorOutage: 'Súlyos leállás',
    maintenance: 'Karbantartás',
    incidents: 'Incidensek',
    noIncidents: 'Nem jelentettek incidenst.',
    ongoing: 'Folyamatban',
    resolved: 'Megoldva',
    allServices: 'Összes szolgáltatás',
    dayTooltip: (d, u) => (u === null ? `${d} — nincs adat` : `${d} — ${u}% elérhetőség`),
    updated: (iso, locale) => `Frissítve: ${new Date(iso).toLocaleString(locale)}`,
    loadError: 'Az állapot nem tölthető be. Elérhető az API?',
    langLabel: 'Nyelv',
    themeLabel: 'Színséma',
  },
};

const SEVERITY_KEYS = { maintenance: 'maintenance', degraded: 'degraded', partial: 'partialOutage', major: 'majorOutage' };
const SEVERITY_ORDER = ['maintenance', 'degraded', 'partial', 'major'];

main();

async function main() {
  const section = document.querySelector('#services');
  section.innerHTML = '<p class="muted">…</p>';

  let data;
  try {
    const res = await fetch('api/status');
    if (!res.ok) throw new Error(res.status);
    data = await res.json();
  } catch {
    // No config known yet — fall back to English for the error.
    const t = STRINGS.en;
    section.innerHTML = `<p class="banner banner-bad">${esc(t.loadError)}</p>`;
    return;
  }

  const defaultLang = data.page?.lang ?? 'en';
  const langs = data.page?.langs?.length ? data.page.langs : [defaultLang];
  // Visitor preference wins; otherwise follow the browser language.
  let current = localStorage.getItem('vivace-lang');
  if (!langs.includes(current)) {
    const browserLang = (navigator.language || '').slice(0, 2).toLowerCase();
    current = langs.includes(browserLang) ? browserLang : defaultLang;
  }

  initTheme(data);

  renderLangSwitch(langs, current, (lang) => {
    current = lang;
    localStorage.setItem('vivace-lang', lang);
    render(data, lang);
  });
  render(data, current);
}

// A user-facing text is a plain string or a {lang: string} mapping; pick the
// active language, then the page default, then any available value.
function pickText(value, lang, defaultLang) {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    return value[lang] ?? value[defaultLang] ?? Object.values(value).find((v) => v) ?? '';
  }
  return '';
}

function renderLangSwitch(langs, current, onChange) {
  const nav = document.querySelector('#lang-switch');
  if (langs.length < 2) {
    nav.hidden = true;
    return;
  }
  nav.hidden = false;
  nav.replaceChildren(
    ...langs.map((l) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = l.toUpperCase();
      b.lang = l;
      b.addEventListener('click', () => onChange(l));
      return b;
    }),
  );
}

function render(data, lang) {
  const t = STRINGS[lang] ?? STRINGS.en;
  const defaultLang = data.page?.lang ?? 'en';
  const serviceNames = new Map(data.services.map((s) => [s.id, s.name]));

  const pageTitle = pickText(data.page.title, lang, defaultLang);
  document.documentElement.lang = lang;
  document.title = `${pageTitle} — ${t.docSuffix}`;
  document.querySelector('#page-title').textContent = pageTitle;
  document.querySelector('#page-description').textContent = pickText(data.page.description, lang, defaultLang);
  document.querySelector('#updated').textContent = t.updated(data.generated_at, t.locale);
  syncLangSwitch(lang, t);

  renderOverall(data, t);
  const section = document.querySelector('#services');
  section.replaceChildren(...data.services.map((s) => serviceCard(s, t)));
  renderIncidents(data.incidents ?? [], serviceNames, t);
  renderFooterLinks(data.page.links ?? []);
}

// --- Colour theme ------------------------------------------------------------
// With a config `dark` variable set we take over from the prefers-color-scheme
// fallback and resolve the active theme ourselves:
//   dark_mode 'auto'   → follow the system, live
//   dark_mode 'toggle' → visitor switcher, persisted in localStorage
//   dark_mode 'light'/'dark' → forced, no switcher
// The active variable set is re-injected on every change so it always wins
// over the stylesheet.
let themeState = null;

function initTheme(data) {
  const btn = document.querySelector('#theme-switch');
  const vars = { light: data.theme, dark: data.dark };
  themeState = {
    btn,
    vars,
    mode: data.dark ? data.dark_mode : null,
    dark: null,
  };
  if (!themeState.mode) {
    btn.hidden = true;
    return; // no dark set — the CSS prefers-color-scheme fallback applies
  }
  // From here on the JS is the source of truth; disable the CSS fallback.
  document.documentElement.dataset.vivaceManaged = '';

  const stored = localStorage.getItem('vivace-theme');
  const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  if (themeState.mode === 'dark') themeState.dark = true;
  else if (themeState.mode === 'light') themeState.dark = false;
  else themeState.dark = stored === 'dark' || stored === 'light' ? stored === 'dark' : systemDark;

  if (themeState.mode === 'toggle') {
    btn.hidden = false;
    btn.addEventListener('click', () => {
      themeState.dark = !themeState.dark;
      localStorage.setItem('vivace-theme', themeState.dark ? 'dark' : 'light');
      applyTheme();
    });
  }

  // In auto (and stored-less toggle) mode, track the system preference live.
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    const storedNow = localStorage.getItem('vivace-theme');
    if (themeState.mode === 'auto' || (themeState.mode === 'toggle' && storedNow !== 'dark' && storedNow !== 'light')) {
      themeState.dark = e.matches;
      applyTheme();
    }
  });

  applyTheme();
}

function applyTheme() {
  const { btn, vars, mode } = themeState;
  const set = themeState.dark ? vars.dark : vars.light;
  const entries = Object.entries(set ?? {}).filter(([k]) => /^--[a-z-]+$/.test(k));
  if (entries.length) {
    let style = document.querySelector('style[data-vivace-active-theme]');
    if (!style) {
      style = document.createElement('style');
      style.dataset.vivaceActiveTheme = '';
      document.head.appendChild(style);
    }
    style.textContent = `:root { ${entries.map(([k, v]) => `${k}: ${v}`).join('; ')} }`;
  }
  document.documentElement.dataset.vivaceDark = themeState.dark ? 'true' : 'false';
  if (mode === 'toggle' && btn) {
    btn.textContent = themeState.dark ? '☀️' : '🌙';
    btn.setAttribute('aria-pressed', themeState.dark ? 'true' : 'false');
  }
}

function syncLangSwitch(lang, t) {
  const nav = document.querySelector('#lang-switch');
  if (!nav.hidden) {
    nav.setAttribute('aria-label', t.langLabel);
    for (const b of nav.querySelectorAll('button')) {
      const active = b.lang === lang;
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
      b.classList.toggle('is-active', active);
    }
  }
  const themeBtn = document.querySelector('#theme-switch');
  if (themeBtn && !themeBtn.hidden) themeBtn.setAttribute('aria-label', t.themeLabel);
}

function computeOverall(data, now = Date.now()) {
  const ongoing = (data.incidents ?? []).filter(
    (i) => Date.parse(i.start) <= now && (i.end === null || Date.parse(i.end) > now),
  );
  if (ongoing.length) {
    const worst = Math.max(...ongoing.map((i) => SEVERITY_ORDER.indexOf(i.severity)));
    return SEVERITY_ORDER[worst];
  }
  const states = data.services.map((s) => s.current?.ok);
  if (states.length && states.every((x) => x === 1)) return 'operational';
  if (states.length && states.every((x) => x === 0)) return 'major';
  if (states.some((x) => x === 0)) return 'partial';
  return 'noData';
}

function renderOverall(data, t) {
  const el = document.querySelector('#overall');
  const overall = computeOverall(data);
  const map = {
    operational: ['banner-ok', t.allOperational],
    degraded: ['banner-warn', t.degraded],
    partial: ['banner-warn', t.partialOutage],
    major: ['banner-bad', t.majorOutage],
    maintenance: ['banner-maint', t.maintenance],
    noData: ['banner-none', t.noData],
  };
  const [cls, label] = map[overall];
  el.hidden = false;
  el.className = `banner ${cls}`;
  el.textContent = label;
}

function serviceCard(s, t) {
  const cur = s.current;
  const state = !cur ? 'none' : cur.ok ? 'ok' : 'down';
  const stateLabel = !cur ? t.noData : cur.ok ? t.operational : t.down;

  const card = document.createElement('article');
  card.className = 'card';
  card.innerHTML = `
    <header class="card-header">
      <a class="service-name" href="${esc(s.url)}" rel="noopener">${esc(s.name)}</a>
      <span class="pill pill-${state}">${esc(stateLabel)}</span>
    </header>
    <div class="bars" role="img"
         aria-label="${esc(s.name)} uptime history">
      ${s.days.map((d) => `<div class="bar bar-${barClass(d)}" title="${esc(t.dayTooltip(d.date, d.uptime))}"></div>`).join('')}
    </div>
    <footer class="card-footer muted small">
      ${cur
        ? `${esc(new Date(cur.ts * 1000).toLocaleString(t.locale))}${cur.response_ms != null ? ` · ${cur.response_ms} ms` : ''}${cur.error ? ` · ${esc(cur.error)}` : ''}`
        : esc(t.noData)}
    </footer>`;
  return card;
}

function barClass(day) {
  if (day.uptime === null) return 'none';
  if (day.uptime === 100) return 'ok';
  if (day.uptime === 0) return 'bad';
  return 'warn';
}

function renderIncidents(incidents, serviceNames, t) {
  document.querySelector('#incidents-heading').textContent = t.incidents;
  const list = document.querySelector('#incident-list');
  if (!incidents.length) {
    list.innerHTML = `<p class="muted">${esc(t.noIncidents)}</p>`;
    return;
  }
  list.replaceChildren(...incidents.map((i) => incidentItem(i, serviceNames, t)));
}

function incidentItem(i, serviceNames, t) {
  const ongoing = i.end === null || Date.parse(i.end) > Date.now();
  const el = document.createElement('article');
  el.className = `card incident incident-${esc(i.severity)}`;
  const when = ongoing
    ? `${new Date(i.start).toLocaleString(t.locale)} — ${esc(t.ongoing)}`
    : `${new Date(i.start).toLocaleString(t.locale)} — ${new Date(i.end).toLocaleString(t.locale)}`;
  el.innerHTML = `
    <header class="card-header">
      <span class="service-name">${esc(serviceNames.get(i.service) ?? t.allServices)}</span>
      <span class="pill pill-sev-${esc(i.severity)}">${esc(t[SEVERITY_KEYS[i.severity]] ?? i.severity)}</span>
    </header>
    <p class="muted small">${esc(when)}</p>
    ${i.title ? `<h3>${esc(i.title)}</h3>` : ''}
    ${i.body_html ? `<div class="incident-body">${i.body_html}</div>` : ''}`;
  return el;
}

function renderFooterLinks(links) {
  const nav = document.querySelector('#page-links');
  nav.replaceChildren(
    ...links.map((l) => {
      const a = document.createElement('a');
      a.href = l.url;
      a.rel = 'noopener';
      a.textContent = l.label;
      return a;
    }),
  );
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
