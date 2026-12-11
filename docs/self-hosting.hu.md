[English](self-hosting.md) · **Magyar**

# Saját üzemeltetés

A vivace kétféleképpen telepíthető: **Cloudflare** (menedzselt) és **Node.js**
(saját infrastruktúra — VPS, homelab, Docker). A mag azonos; csak az ütemezési
és a tárolási adapterek különböznek.

## 1. változat — Cloudflare Workers (ajánlott)

```bash
npm install
npm run build
npx wrangler d1 create vivace            # → put database_id into wrangler.toml
npx wrangler d1 execute vivace --remote --file=schema.sql
npx wrangler deploy
```

- Az ellenőrzések a `wrangler.toml`-ban beállított cron triggerre futnak
  (az ingyenes csomagon `*/5 * * * *`; `"* * * * "`, ha fizetsz az 1 perces
  cronokért, és `interval_min: 1`-et használsz).
- A `web/` statikus fájljait a Workers asset-rétege szolgálja ki; az `/api/*`
  kérések a Workerhez jutnak.
- Titkok: `npx wrangler secret put INGEST_TOKEN` (csak ha
  `ingest.enabled: true`).

## 2. változat — Node.js

Követelmény: Node ≥ 22.13 (a beépített `node:sqlite`-ot használja, natív modul nélkül).

```bash
npm install
npm start          # builds, serves :8787, checks due services once a minute
```

Környezeti változók: `PORT` (alapértelmezés: 8787), `DB_PATH` (alapértelmezés:
`data/vivace.db`), `INGEST_TOKEN`, `RUN_TOKEN`.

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

A Node-szerver az API-t és a statikus frontendet is kiszolgálja, ezért egy
egyszerű reverse proxy elég:

```
status.example.com {
    reverse_proxy 127.0.0.1:8787
}
```

Szét is választhatod őket: a `web/` mappát bármely statikus tárhelyen
kiszolgálhatod, és a frontendet másik originre irányíthatod a `web/app.js`
fetch URL-jének módosításával (keress rá az `api/status` szövegre).

## Független / külső ellenőrzők (B mód)

Alapértelmezésben a vivace maga végzi az ellenőrzést (A mód). Ha a *mérést*
független infrastruktúrán szeretnéd futtatni — hogy egy leállt Cloudflare/Node
host ne állítsa le csendben a monitorozást —, a riasztást hagyd ott, az
eredményeket pedig küldd be a vivace-nak:

1. `status.yml`: `ingest.enabled: true`, és állítsd be az `INGEST_TOKEN` titkot/környezeti változót.
2. A CI-ból (pl. GitLab CI) vagy cronból POST-tal küldd be az ellenőrzési eredményeket:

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

Mezők: `service` (léteznie kell a `status.yml`-ban), `ok` (0/1), opcionálisan
`status_code` (100–599), `response_ms`, `ts` (epoch másodperc, alapértelmezés: a
jelenlegi idő), `error` (rövid szöveg). Kötegelve: `{"checks": [...]}` (legfeljebb 100).

Másik lehetőség, hogy egy külső ütemező HTTP-n indítja a vivace saját ellenőrzőjét:
`curl -X POST http://host:8787/api/run` (minden esedékes szolgáltatás) vagy
`POST /api/run?all=1` (minden szolgáltatás kényszerítve). Védd `RUN_TOKEN`-nel.
