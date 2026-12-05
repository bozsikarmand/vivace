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

## Quick start for reviewers

No Cloudflare account needed. Requires **Node.js 22.13+** (built-in
`node:sqlite`) or Docker.

```bash
git clone https://github.com/bozsikarmand/vivace.git && cd vivace
npm ci
npm test          # node:test — config, checker, stats, storage, API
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
/api/run`), `CHECKS=off` (disable the built-in scheduler).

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

## License

[MIT](LICENSE)
