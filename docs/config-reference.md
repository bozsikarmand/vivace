**English** · [Magyar](config-reference.hu.md)

# Configuration reference

Everything lives in `status.yml`. After editing, run `npm run build` (or
restart the Node server, which rebuilds automatically via `npm start`).

## Top level

| Key | Type | Default | Notes |
|---|---|---|---|
| `page` | mapping | required | See below. |
| `history_days` | int | `90` | Days of check history to keep (7–365). The bar chart shows at most 90 days. |
| `theme` | mapping | `{}` | Optional CSS token overrides, see `docs/skinning.md`. |
| `dark` | mapping | none | CSS token overrides for dark mode. When set, the JS takes over theme handling from the `prefers-color-scheme` fallback. |
| `dark_mode` | `auto` \| `toggle` \| `light` \| `dark` | `auto` | `auto`: follow the system live. `toggle`: visitor switcher (☀️/🌙), persisted in `localStorage`. `light`/`dark`: forced, no switcher. |
| `ingest.enabled` | bool | `false` | Enable `POST /api/ingest` for external checkers. Requires `INGEST_TOKEN` (env var / wrangler secret). |
| `services` | array | required | At least one. Order defines display order. |

## `page`

| Key | Type | Default | Notes |
|---|---|---|---|
| `title` | string \| `{lang: string}` | required | Shown in the header and `<title>`. With multiple `langs`, provide an object per language. |
| `description` | string \| `{lang: string}` | `""` | Subtitle under the title. Same localisation rules as `title`. |
| `lang` | `en` \| `hu` | `en` | Default UI language. |
| `langs` | array of `en` \| `hu` | `[lang]` | Offer a language switcher for every listed language. The visitor's choice is remembered in `localStorage`. |
| `links` | array of `{label, url}` | `[]` | Footer links. |

## `services[]`

| Key | Type | Default | Notes |
|---|---|---|---|
| `id` | slug | required | Lowercase `a-z0-9-`, unique. Used in API and ingest. |
| `name` | string \| `{lang: string}` | = `id` | Display name; a mapping gives one name per language (like `page.title`). |
| `url` | URL | required | `http(s)` only. |
| `method` | `GET` \| `HEAD` | `GET` | `expect_body` requires `GET`. |
| `expect_status` | int 100–599 | `200` | HTTP status considered healthy. |
| `expect_body` | string \| null | `null` | If set, the response body must contain this substring (body read is capped at 512 KiB). |
| `timeout_ms` | int 500–60000 | `10000` | Abort the check after this. |
| `interval_min` | `1` \| `5` \| `15` | `5` | How often to check. A 1-minute interval needs a 1-minute cron (Cloudflare paid plan); on the free plan use `5` and `wrangler.toml` `*/5 * * * *`. |

## Incidents

Incidents are **markdown files in `incidents/`**, front matter first:

```yaml
---
service: website        # a service id, or "all"
severity: degraded      # degraded | partial | major | maintenance
start: 2026-11-10T14:30:00Z
end: 2026-11-10T15:05:00Z   # omit for ongoing
title: Database latency spike
---

Free-form **markdown** narrative: what happened, why, what you did.
```

- File name becomes the incident slug; list order is by `start`, newest first.
- Ongoing incidents (no `end`, or `end` in the future) color the banner:
  `maintenance` purple, `degraded`/`partial` amber, `major` red.
- Supported markdown: `#`–`###` headings, paragraphs, `-` lists, `**bold**`,
  `` `code` ``, `[links](https://…)`, hard line breaks.
- Delete the file and rebuild to remove an incident.
