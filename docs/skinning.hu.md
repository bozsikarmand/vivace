[English](skinning.md) · **Magyar**

# Skinelés

A frontend sima CSS custom propertyket használ. Minden témázható érték a
[`web/theme.css`](../web/theme.css) elején található, a `:root` blokkban
(világos) és egy `prefers-color-scheme: dark` blokkban (sötét).

## Gyors átszínezés

1. Kiindulásként másold a `web/themes/armands-ui.css` fájlt a `web/theme.css` helyére.
2. Cseréld le a tokenértékeket a saját palettádra.
3. Telepítsd újra — kész. Nincs build lépés, nincs keretrendszer.

## Tokenek

| Token | Mire való |
|---|---|
| `--font` | Alap betűtípuskészlet. |
| `--bg`, `--surface` | Oldalháttér, kártyák. |
| `--text`, `--muted` | Elsődleges és másodlagos szöveg. |
| `--border`, `--shadow`, `--radius` | Kártyák kerete és árnyéka. |
| `--accent` | Hivatkozások és hover állapotok. |
| `--ok`, `--warn`, `--bad`, `--maint`, `--none` | Állapotszínek: működik, lassult/részleges, leállt, karbantartás, nincs adat. |
| `--*-soft` változatok | Címkék/sávok háttere (maradjon alacsony kontrasztú). |

## A `status.yml`-ból

Kisebb felülírások CSS helyett a konfigurációban is lehetnek:

```yaml
theme:
  "--accent": "#3b82f6"
```

Ezeket a frontend inline style blokként illeszti az oldalba (a `/api/status`
válasz `data.theme` mezőjéből); hasznos, ha egy kódbázis több környezetet
szolgál ki eltérő palettával.

## Szerkezeti változtatások

Az elrendezés és a komponensek sima CSS-ként vannak a `web/theme.css` fájlban —
nyugodtan forkold. A frontend markupját a `web/app.js` generálja; az osztálynevek
stabilak (`card`, `bars`, `bar-ok`, `pill`, `banner-*`, …).
