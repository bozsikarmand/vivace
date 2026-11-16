const STRINGS = {
  en: {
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
    updated: (iso) => `Updated ${new Date(iso).toLocaleString()}`,
    loadError: 'Failed to load status. Is the API reachable?',
  },
  hu: {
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
    updated: (iso) => `Frissítve: ${new Date(iso).toLocaleString('hu-HU')}`,
    loadError: 'Az állapot nem tölthető be. Elérhető az API?',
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
    const t = STRINGS.en;
    section.innerHTML = `<p class="banner banner-bad">${esc(t.loadError)}</p>`;
    return;
  }

  const t = STRINGS[data.page?.lang] ?? STRINGS.en;
  const serviceNames = new Map(data.services.map((s) => [s.id, s.name]));

  injectTheme(data.theme);
  document.documentElement.lang = data.page?.lang ?? 'en';
  document.title = `${data.page.title} — status`;
  document.querySelector('#page-title').textContent = data.page.title;
  document.querySelector('#page-description').textContent = data.page.description ?? '';
  document.querySelector('#updated').textContent = t.updated(data.generated_at);

  renderOverall(data, t);
  section.replaceChildren(...data.services.map((s) => serviceCard(s, t)));
  renderIncidents(data.incidents ?? [], serviceNames, t);
  renderFooterLinks(data.page.links ?? []);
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
        ? `${esc(new Date(cur.ts * 1000).toLocaleString())}${cur.response_ms != null ? ` · ${cur.response_ms} ms` : ''}${cur.error ? ` · ${esc(cur.error)}` : ''}`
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
    ? `${new Date(i.start).toLocaleString()} — ${esc(t.ongoing)}`
    : `${new Date(i.start).toLocaleString()} — ${new Date(i.end).toLocaleString()}`;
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

function injectTheme(theme) {
  if (!theme || typeof theme !== 'object') return;
  const vars = Object.entries(theme).filter(([k]) => /^--[a-z-]+$/.test(k));
  if (!vars.length) return;
  const style = document.createElement('style');
  style.dataset.vivaceTheme = '';
  style.textContent = `:root { ${vars.map(([k, v]) => `${k}: ${v}`).join('; ')} }`;
  document.head.appendChild(style);
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
