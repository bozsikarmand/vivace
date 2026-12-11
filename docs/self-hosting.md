**English** · [Magyar](self-hosting.hu.md)

# Self-hosting

vivace has two deployment shapes: **Cloudflare** (managed) and **Node.js**
(your own infrastructure — VPS, homelab, Docker). The core is identical; only
scheduling and storage adapters differ.

## Shape 1 — Cloudflare Workers (recommended)

```bash
npm install
npm run build
npx wrangler d1 create vivace            # → put database_id into wrangler.toml
npx wrangler d1 execute vivace --remote --file=schema.sql
npx wrangler deploy
```

- Checks run on the cron trigger configured in `wrangler.toml`
  (`*/5 * * * *` on the free plan; `"* * * * "` if you pay for 1-minute crons
  and use `interval_min: 1`).
- Static files from `web/` are served by the Workers asset layer; `/api/*`
  reaches the Worker.
- Secrets: `npx wrangler secret put INGEST_TOKEN` (only when
  `ingest.enabled: true`).

## Shape 2 — Node.js

Requirements: Node ≥ 22.13 (uses the built-in `node:sqlite`, no native modules).

```bash
npm install
npm start          # builds, serves :8787, checks due services once a minute
```

Env vars: `PORT` (default 8787), `DB_PATH` (default `data/vivace.db`),
`INGEST_TOKEN`, `RUN_TOKEN`.

### Docker

```bash
docker build -t vivace .
docker run -d --name vivace -p 8787:8787 -v vivace-data:/app/data vivace
```

### systemd (bare metal)

```ini
# /etc/systemd/system/vivace.service
[Unit]
Description=vivace status page
After=network.target

[Service]
WorkingDirectory=/opt/vivace
Environment=PORT=8787 INGEST_TOKEN=change-me
ExecStart=/usr/bin/node src/platforms/node/server.js
Restart=always
StateDirectory=vivace

[Install]
WantedBy=multi-user.target
```

### Caddy / nginx

The Node server serves both the API and the static frontend, so a plain
reverse proxy is enough:

```
status.example.com {
    reverse_proxy 127.0.0.1:8787
}
```

You can also split them: host `web/` on any static provider and point the
frontend at a different origin by adjusting the fetch URL in `web/app.js`
(search for `api/status`).

## Independent / external checkers (Mode B)

By default vivace checks itself (Mode A). If you want the *measurement* on
independent infrastructure — so a dead Cloudflare/Node host doesn't silently
stop your monitoring — keep alerting there and push results into vivace:

1. `status.yml`: `ingest.enabled: true`, set the `INGEST_TOKEN` secret/env var.
2. From your CI (e.g. GitLab CI) or cron, POST check results:

```bash
curl -fsS -X POST https://status.example.com/api/ingest \
  -H "authorization: Bearer $INGEST_TOKEN" \
  -H "content-type: application/json" \
  -d "{
    \"service\": \"website\",
    \"ok\": 1,
    \"status_code\": 200,
    \"response_ms\": 87,
    \"ts\": $(date +%s)
  }"
```

Fields: `service` (must exist in `status.yml`), `ok` (0/1), optional
`status_code` (100–599), `response_ms`, `ts` (epoch seconds, defaults to now),
`error` (short string). Batch with `{"checks": [...]}` (max 100).

Alternatively, an external scheduler can trigger vivace's own checker over HTTP:
`curl -X POST http://host:8787/api/run` (all due services) or
`POST /api/run?all=1` (force every service). Protect it with `RUN_TOKEN`.
