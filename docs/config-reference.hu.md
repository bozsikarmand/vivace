[English](config-reference.md) · **Magyar**

# Konfigurációs referencia

Minden a `status.yml` fájlban van. Szerkesztés után futtasd az `npm run build`
parancsot (vagy indítsd újra a Node-szervert, amely `npm start` esetén
automatikusan újrabuildel).

## Legfelső szint

| Kulcs | Típus | Alapértelmezés | Megjegyzés |
|---|---|---|---|
| `page` | mapping | kötelező | Lásd lent. |
| `history_days` | int | `90` | Ennyi napnyi ellenőrzési előzményt őriz meg (7–365). A sávdiagram legfeljebb 90 napot mutat. |
| `theme` | mapping | `{}` | Opcionális CSS-tokenfelülírások, lásd: `docs/skinning.hu.md`. |
| `dark` | mapping | nincs | CSS-tokenfelülírások sötét módhoz. Ha meg van adva, a témakezelést a JS veszi át a `prefers-color-scheme` tartaléktól. |
| `dark_mode` | `auto` \| `toggle` \| `light` \| `dark` | `auto` | `auto`: élőben követi a rendszert. `toggle`: a látogató kapcsolhat (☀️/🌙), a választás a `localStorage`-ban marad meg. `light`/`dark`: kényszerített, kapcsoló nélkül. |
| `ingest.enabled` | bool | `false` | Bekapcsolja a `POST /api/ingest` végpontot külső ellenőrzők számára. `INGEST_TOKEN` kell hozzá (környezeti változó / wrangler secret). |
| `services` | array | kötelező | Legalább egy. A sorrend határozza meg a megjelenítési sorrendet. |

## `page`

| Kulcs | Típus | Alapértelmezés | Megjegyzés |
|---|---|---|---|
| `title` | string \| `{lang: string}` | kötelező | A fejlécben és a `<title>` elemben jelenik meg. Több `langs` esetén nyelvenként egy objektumot adj meg. |
| `description` | string \| `{lang: string}` | `""` | Alcím a cím alatt. A lokalizációs szabályok ugyanazok, mint a `title` esetén. |
| `lang` | `en` \| `hu` | `en` | Alapértelmezett felületi nyelv. |
| `langs` | `en` \| `hu` tömb | `[lang]` | Nyelvváltót kínál minden felsorolt nyelvhez. A látogató választását a `localStorage` jegyzi meg. |
| `links` | `{label, url}` tömb | `[]` | Láblécbeli hivatkozások. |

## `services[]`

| Kulcs | Típus | Alapértelmezés | Megjegyzés |
|---|---|---|---|
| `id` | slug | kötelező | Kisbetűs `a-z0-9-`, egyedi. Az API és az ingest használja. |
| `name` | string \| `{lang: string}` | = `id` | Megjelenített név; leképezéssel nyelvenként külön név adható (mint a `page.title`-nél). |
| `url` | URL | kötelező | Csak `http(s)`. |
| `method` | `GET` \| `HEAD` | `GET` | Az `expect_body` `GET`-et igényel. |
| `expect_status` | int 100–599 | `200` | Az egészségesnek tekintett HTTP-státusz. |
| `expect_body` | string \| null | `null` | Ha meg van adva, a válasz törzsének tartalmaznia kell ezt a részszöveget (a törzsből legfeljebb 512 KiB-ot olvas be). |
| `timeout_ms` | int 500–60000 | `10000` | Ennyi idő után megszakítja az ellenőrzést. |
| `interval_min` | `1` \| `5` \| `15` | `5` | Milyen gyakran ellenőrizzen. Az 1 perces intervallumhoz 1 perces cron kell (fizetős Cloudflare-csomag); az ingyenes csomagon használd az `5`-öt és a `wrangler.toml`-ban a `*/5 * * * *` beállítást. |

## Incidensek

Az incidensek **markdownfájlok az `incidents/` mappában**, elöl a front matterrel:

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

- A fájlnévből lesz az incidens slugja; a lista `start` szerint rendezett, a legújabb elöl.
- A folyamatban lévő incidensek (nincs `end`, vagy az `end` a jövőben van) színezik a sávot:
  `maintenance` lila, `degraded`/`partial` borostyánsárga, `major` piros.
- Támogatott markdown: `#`–`###` címsorok, bekezdések, `-` listák, `**félkövér**`,
  `` `kód` ``, `[hivatkozások](https://…)`, kemény sortörések.
- Egy incidens eltávolításához töröld a fájlt, és buildeld újra.
