export const SEVERITIES = ['maintenance', 'degraded', 'partial', 'major'];

// Front matter fields: service (id or "all"), severity, start, end (optional).
// body_html/title/slug are added by the build step.
export function validateIncident(raw, knownServices) {
  const errors = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('incident must be a mapping');
  }
  if (raw.service !== 'all' && !knownServices.has(raw?.service)) {
    errors.push(`unknown service: ${JSON.stringify(raw.service)}`);
  }
  if (!SEVERITIES.includes(raw.severity)) {
    errors.push(`severity must be one of: ${SEVERITIES.join(', ')}`);
  }
  const start = Date.parse(raw.start ?? '');
  if (Number.isNaN(start)) errors.push('start must be a date');
  let end = null;
  if (raw.end !== undefined && raw.end !== null) {
    end = Date.parse(raw.end);
    if (Number.isNaN(end)) errors.push('end must be a date or null');
  }
  if (errors.length) throw new Error(`Invalid incident (${raw.slug ?? 'unknown'}): ${errors.join('; ')}`);
  return {
    slug: String(raw.slug ?? ''),
    service: raw.service,
    severity: raw.severity,
    start: new Date(start).toISOString(),
    end: end === null ? null : new Date(end).toISOString(),
    title: String(raw.title ?? ''),
    body_html: String(raw.body_html ?? ''),
  };
}

export function isOngoing(incident, now = Date.now()) {
  return Date.parse(incident.start) <= now && (incident.end === null || Date.parse(incident.end) > now);
}

export function sortIncidents(incidents) {
  return [...incidents].sort((a, b) => Date.parse(b.start) - Date.parse(a.start));
}
