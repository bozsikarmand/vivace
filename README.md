**English** · [Magyar](README.hu.md)

# vivace

[![CI](https://github.com/bozsikarmand/vivace/actions/workflows/ci.yml/badge.svg)](https://github.com/bozsikarmand/vivace/actions/workflows/ci.yml)

**Single-tenant, config-as-code status page.** One `status.yml`, one SQLite
database, one static frontend. Runs on **Cloudflare Workers** (cron + D1) or
**plain Node.js** (built-in scheduler + `node:sqlite`) — same core, two thin
adapters. No accounts, no admin UI, no build framework.

```yaml
# status.yml — the only file you edit
page:
  title: "Acme Status"
  lang: en                 # en | hu

services:
  - id: website
    name: Website
    url: https://example.com
    expect_body: null      # optional substring the response must contain
    interval_min: 5        # 1 | 5 | 15
```

- **Checks** — HTTP(S) status + optional body substring, timeout, per-service interval
- **History** — daily uptime bars (up to 90 days), current state, latency
- **Incidents as code** — `incidents/*.md` with YAML front matter, no admin panel
- **Two checker modes** — built-in scheduler, or push results from your own CI/cron via `POST /api/ingest`
- **i18n** — English and Hungarian UI strings; the initial language follows the browser, with an optional visitor-facing language switcher (`page.langs`)
- **Dark mode** — optional `dark` token set with `auto`/`toggle`/`light`/`dark` behaviour (`toggle` gives a persisted ☀️/🌙 switcher; without a `dark` set the built-in `prefers-color-scheme` fallback applies)
- **Tiny footprint** — the only dependency is `yaml` (build step); Node 22.13+ uses the built-in SQLite

## Status

Active. Version 0.1.0, first released in November 2026. The author's own
instance runs at status.armands.dev from the
[status-armands](https://github.com/bozsikarmand/status-armands) overlay repo.

**Why:** a status page for a handful of personal sites should not need an
account, an admin UI or a database server. Everything that describes the page
lives in version-controlled files (`status.yml`, `incidents/*.md`); the
database only holds check results.

## Requirements

- Node.js 22.13+ (built-in `node:sqlite`), or Docker
- For Cloudflare: a Cloudflare account, Wrangler (`npx wrangler`) and a D1 database

## Quick start for reviewers

No Cloudflare account needed. Requires **Node.js 22.13+** (built-in
`node:sqlite`) or Docker.

```bash
git clone https://github.com/bozsikarmand/vivace.git && cd vivace
npm ci
npm test          # node:test — config, checker, stats, storage, API, i18n
npm run demo      # build + seed ~90 days of synthetic history + serve on :8787
```

Open <http://localhost:8787> or `curl -s localhost:8787/api/status`. `npm run
demo` wipes `data/vivace.db`, fills it with deterministic synthetic checks
(`tools/seed-demo.mjs`) and starts the server with `CHECKS=off`, so the
example.com placeholder services in `status.yml` are not actually probed.
Use another port with `PORT=8790 npm run demo`.

With Docker instead:

```bash
docker compose up --build     # seeds an empty DB, serves on :8787 with checks off (CHECKS=on to probe)
HOST_PORT=8788 docker compose up --build   # the same on another host port, if 8787 is taken
docker compose down -v        # stop and remove the demo volume
```

`npm start` (below) is the real mode: no seed, live checks every minute.
Settings are listed in [`.env.example`](.env.example).

Note: [`web/themes/armands-ui.css`](web/themes/armands-ui.css) is the author's
own skin, kept as an example of re-skinning via tokens (see
[`docs/skinning.md`](docs/skinning.md)); the default look is `web/theme.css`.

## Quick start

### Cloudflare (recommended)

```bash
npm install
npm run build                          # status.yml → src/generated/
npx wrangler d1 create vivace          # copy database_id into wrangler.toml
npx wrangler d1 execute vivace --remote --file=schema.sql
npx wrangler secret put INGEST_TOKEN   # only if ingest.enabled = true
npx wrangler deploy
```

The frontend in `web/` is served by Cloudflare's asset layer; `/api/*` is
handled by the Worker; checks run on a cron trigger.

### Node.js / Docker

```bash
npm install
npm start                              # builds config, serves on :8787, checks every minute
```

```bash
docker build -t vivace .
docker run -p 8787:8787 -v vivace-data:/app/data vivace
```

```bash
CHECKS=on DEMO_SEED=0 docker compose up --build   # same image via compose, live checks, no demo seed
```

Optional environment variables (see [`.env.example`](.env.example)): `PORT`
(default `8787`), `DB_PATH`, `INGEST_TOKEN`, `RUN_TOKEN` (protects `POST
/api/run`), `CHECKS=off` (disable the built-in scheduler), and for
`docker compose` only `DEMO_SEED` and `HOST_PORT`.

The Cloudflare cron in `wrangler.toml` runs every 5 minutes, the free-plan
minimum. `interval_min: 1` needs the cron changed to `* * * * *`, which
requires a paid Workers plan. The Node scheduler ticks every minute.

## How it fits together

```
status.yml ──build──▶ src/generated/config.js ─┐
incidents/*.md ─build▶ src/generated/incidents.js
                                                │
   src/core (platform-neutral)                  ▼
   config · checker · stats · incidents · api
            │                │
   ┌────────┴───────┐   ┌────┴─────────────────┐
   │ Cloudflare     │   │ Node.js               │
   │ Worker fetch() │   │ node:http + scheduler │
   │ cron trigger   │   │ node:sqlite           │
   └───────┬────────┘   └────┬─────────────────┘
           │                 │
        D1 (SQLite)      SQLite file (data/vivace.db)
           └───────┬─────────┘
              /api/status ──▶ web/ (static, themeable)
```

- **Checker mode A (default)** — the platform runs checks on its own schedule.
- **Checker mode B (ingest)** — set `ingest.enabled: true` and push results from
  an independent system (GitLab CI, systemd timer, another VPS):

  ```bash
  curl -X POST https://status.example.com/api/ingest \
    -H "authorization: Bearer $INGEST_TOKEN" \
    -d '{"service":"website","ok":1,"status_code":200,"response_ms":123}'
  ```

## Repository layout

| Path | Contents |
|---|---|
| `status.yml` | Page settings and the monitored services |
| `incidents/` | Incident posts as Markdown with YAML front matter |
| `src/core/` | Platform-neutral logic: `config`, `checker`, `stats`, `incidents`, `api` |
| `src/storage/` | `d1.js` (Cloudflare), `sqlite.js` (Node), shared queries in `sql.js` |
| `src/platforms/` | Thin adapters: `cloudflare/worker.js`, `node/server.js` |
| `src/generated/` | Build output from `status.yml` and `incidents/`; do not edit |
| `schema.sql` | Database schema (D1 and SQLite) |
| `web/` | Static frontend: `index.html`, `app.js`, `i18n.js` (en + hu UI strings), `theme.css`, `themes/` |
| `tools/` | Build scripts and the demo seeder |
| `test/` | `node:test` suites |
| `docs/` | Configuration, self-hosting and skinning guides |

## Configuration & operations

- [`docs/config-reference.md`](docs/config-reference.md) — every `status.yml` field
- [`docs/self-hosting.md`](docs/self-hosting.md) — Docker, Caddy, systemd, external checkers
- [`docs/skinning.md`](docs/skinning.md) — theme tokens, dark mode, example skin

## Development

```bash
npm test          # node:test — core logic + SQLite storage
npm run seed:demo # reset data/vivace.db with ~90 days of synthetic history
```

CI (GitHub Actions, `.github/workflows/ci.yml`) runs `npm test` on Node 22 and
24, a seed + `/api/status` smoke test, and `docker build`.

## Licence

[MIT](LICENSE).

## Author

Armand Viktor Bozsik
