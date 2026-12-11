[English](README.md) · **Magyar**

# vivace

[![CI](https://github.com/bozsikarmand/vivace/actions/workflows/ci.yml/badge.svg)](https://github.com/bozsikarmand/vivace/actions/workflows/ci.yml)

**Egyetlen példányra szabott, konfigurációként kódban leírt státuszoldal.** Egy
`status.yml`, egy SQLite-adatbázis, egy statikus frontend. Fut **Cloudflare
Workersen** (cron + D1) vagy **sima Node.js-en** (beépített ütemező +
`node:sqlite`): ugyanaz a mag, két vékony adapter. Nincs felhasználói fiók,
nincs adminfelület, nincs build-keretrendszer.

```yaml
# status.yml — az egyetlen fájl, amit szerkeszteni kell
page:
  title: "Acme Status"
  lang: en                 # en | hu

services:
  - id: website
    name: Website
    url: https://example.com
    expect_body: null      # opcionális részszöveg, amelyet a válasznak tartalmaznia kell
    interval_min: 5        # 1 | 5 | 15
```

- **Ellenőrzések** — HTTP(S)-státuszkód + opcionális részszöveg a válaszban, időkorlát, szolgáltatásonkénti gyakoriság
- **Előzmények** — napi rendelkezésre állási sávok (legfeljebb 90 nap), aktuális állapot, válaszidő
- **Incidensek kódként** — `incidents/*.md` YAML front matterrel, adminpanel nélkül
- **Két ellenőrzési mód** — beépített ütemező, vagy az eredmények beküldése saját CI-ből/cronból a `POST /api/ingest` végponton
- **Többnyelvűség** — angol és magyar felületi szövegek; a kezdő nyelv a böngészőét követi, a látogató opcionálisan nyelvet válthat (`page.langs`)
- **Sötét mód** — opcionális `dark` tokenkészlet `auto`/`toggle`/`light`/`dark` viselkedéssel (a `toggle` megjegyzett ☀️/🌙 kapcsolót ad; `dark` készlet nélkül a beépített `prefers-color-scheme` tartalék érvényes)
- **Kis lábnyom** — az egyetlen függőség a `yaml` (build lépés); Node 22.13+ alatt a beépített SQLite fut

## Állapot

Aktív. Verzió: 0.1.0, első kiadás 2026 novemberében. A szerző saját példánya a
status.armands.dev címen fut, a
[status-armands](https://github.com/bozsikarmand/status-armands) overlay-repóból.

**Miért:** néhány személyes oldal státuszoldalához ne kelljen felhasználói fiók,
adminfelület vagy adatbázisszerver. Mindaz, ami az oldalt leírja,
verziókezelt fájlokban van (`status.yml`, `incidents/*.md`); az adatbázis csak
az ellenőrzések eredményeit tárolja.

## Követelmények

- Node.js 22.13+ (beépített `node:sqlite`) vagy Docker
- Cloudflare-hez: Cloudflare-fiók, Wrangler (`npx wrangler`) és egy D1-adatbázis

## Gyors kezdés bírálóknak

Cloudflare-fiók nem kell. Szükséges: **Node.js 22.13+** (beépített
`node:sqlite`) vagy Docker.

```bash
git clone https://github.com/bozsikarmand/vivace.git && cd vivace
npm ci
npm test          # node:test — config, checker, stats, storage, API, i18n
npm run demo      # build + kb. 90 napnyi szintetikus előzmény + kiszolgálás a :8787-es porton
```

Nyisd meg a <http://localhost:8787> címet, vagy futtasd: `curl -s
localhost:8787/api/status`. Az `npm run demo` törli a `data/vivace.db` fájlt,
determinisztikus szintetikus ellenőrzésekkel tölti fel
(`tools/seed-demo.mjs`), és `CHECKS=off` beállítással indítja a szervert, így a
`status.yml` example.com helykitöltő szolgáltatásait ténylegesen nem kérdezi le.
Másik port: `PORT=8790 npm run demo`.

Dockerrel:

```bash
docker compose up --build     # üres DB-t feltölt, a :8787-en szolgál ki, ellenőrzések nélkül (CHECKS=on az éles lekérdezéshez)
HOST_PORT=8788 docker compose up --build   # ugyanez másik porton, ha a 8787 foglalt
docker compose down -v        # leállítás és a demókötet törlése
```

Az `npm start` (lásd lent) az éles mód: nincs demóadat, élő ellenőrzés
percenként. A beállítások listája: [`.env.example`](.env.example).

Megjegyzés: a [`web/themes/armands-ui.css`](web/themes/armands-ui.css) a szerző
saját skinje, példaként arra, hogyan lehet tokenekkel átszínezni az oldalt
(lásd [`docs/skinning.hu.md`](docs/skinning.hu.md)); az alapértelmezett megjelenés a
`web/theme.css`.

## Gyors kezdés

### Cloudflare (ajánlott)

```bash
npm install
npm run build                          # status.yml → src/generated/
npx wrangler d1 create vivace          # a database_id-t másold a wrangler.toml-ba
npx wrangler d1 execute vivace --remote --file=schema.sql
npx wrangler secret put INGEST_TOKEN   # csak ha ingest.enabled = true
npx wrangler deploy
```

A `web/` frontendet a Cloudflare asset-rétege szolgálja ki; az `/api/*`
kéréseket a Worker kezeli; az ellenőrzések cron triggerre futnak.

### Node.js / Docker

```bash
npm install
npm start                              # konfiguráció buildelése, kiszolgálás a :8787-en, ellenőrzés percenként
```

```bash
docker build -t vivace .
docker run -p 8787:8787 -v vivace-data:/app/data vivace
```

```bash
CHECKS=on DEMO_SEED=0 docker compose up --build   # ugyanaz az image compose-zal, élő ellenőrzés, demóadat nélkül
```

Opcionális környezeti változók (lásd [`.env.example`](.env.example)): `PORT`
(alapértelmezés: `8787`), `DB_PATH`, `INGEST_TOKEN`, `RUN_TOKEN` (a `POST
/api/run` végpontot védi), `CHECKS=off` (a beépített ütemező kikapcsolása),
valamint csak `docker compose` alatt a `DEMO_SEED` és a `HOST_PORT`.

A `wrangler.toml` Cloudflare-cronja 5 percenként fut, ez az ingyenes csomag
minimuma. Az `interval_min: 1` beállításhoz a cront `* * * * *`-ra kell
módosítani, ami fizetős Workers-csomagot igényel. A Node-ütemező percenként
fut.

## Hogyan áll össze

```
status.yml ──build──▶ src/generated/config.js ─┐
incidents/*.md ─build▶ src/generated/incidents.js
                                                │
   src/core (platformfüggetlen)                 ▼
   config · checker · stats · incidents · api
            │                │
   ┌────────┴───────┐   ┌────┴─────────────────┐
   │ Cloudflare     │   │ Node.js               │
   │ Worker fetch() │   │ node:http + ütemező   │
   │ cron trigger   │   │ node:sqlite           │
   └───────┬────────┘   └────┬─────────────────┘
           │                 │
        D1 (SQLite)      SQLite-fájl (data/vivace.db)
           └───────┬─────────┘
              /api/status ──▶ web/ (statikus, skinelhető)
```

- **A ellenőrzési mód (alapértelmezett)** — a platform a saját ütemezése szerint futtatja az ellenőrzéseket.
- **B ellenőrzési mód (ingest)** — állítsd be az `ingest.enabled: true` értéket, és küldd be az eredményeket egy független rendszerből (GitLab CI, systemd timer, másik VPS):

  ```bash
  curl -X POST https://status.example.com/api/ingest \
    -H "authorization: Bearer $INGEST_TOKEN" \
    -d '{"service":"website","ok":1,"status_code":200,"response_ms":123}'
  ```

## A repó felépítése

| Útvonal | Tartalom |
|---|---|
| `status.yml` | Oldalbeállítások és a figyelt szolgáltatások |
| `incidents/` | Incidensbejegyzések Markdownban, YAML front matterrel |
| `src/core/` | Platformfüggetlen logika: `config`, `checker`, `stats`, `incidents`, `api` |
| `src/storage/` | `d1.js` (Cloudflare), `sqlite.js` (Node), közös lekérdezések a `sql.js`-ben |
| `src/platforms/` | Vékony adapterek: `cloudflare/worker.js`, `node/server.js` |
| `src/generated/` | A `status.yml`-ből és az `incidents/`-ből generált build-kimenet; kézzel nem szerkesztendő |
| `schema.sql` | Adatbázisséma (D1 és SQLite) |
| `web/` | Statikus frontend: `index.html`, `app.js`, `i18n.js` (angol + magyar felületi szövegek), `theme.css`, `themes/` |
| `tools/` | Build-szkriptek és a demóadat-generátor |
| `test/` | `node:test` tesztkészletek |
| `docs/` | Konfigurációs, saját üzemeltetési és skinelési útmutató |

## Konfiguráció és üzemeltetés

- [`docs/config-reference.hu.md`](docs/config-reference.hu.md) — a `status.yml` összes mezője
- [`docs/self-hosting.hu.md`](docs/self-hosting.hu.md) — Docker, Caddy, systemd, külső ellenőrzők
- [`docs/skinning.hu.md`](docs/skinning.hu.md) — tématokenek, sötét mód, példa skin

A dokumentáció angol nyelvű.

## Fejlesztés

```bash
npm test          # node:test — alaplogika + SQLite-tárolás
npm run seed:demo # a data/vivace.db visszaállítása kb. 90 napnyi szintetikus előzménnyel
```

A CI (GitHub Actions, `.github/workflows/ci.yml`) Node 22 és 24 alatt futtatja
az `npm test`-et, egy demóadat + `/api/status` füstpróbát, valamint a `docker
build`-et.

## Licenc

[MIT](LICENSE).

## Szerző

Bozsik Armand Viktor
