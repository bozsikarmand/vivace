**English** · [Magyar](skinning.hu.md)

# Skinning

The frontend is plain CSS custom properties. Everything themeable lives at the
top of [`web/theme.css`](../web/theme.css) in `:root` (light) and a
`prefers-color-scheme: dark` block (dark).

## Quick re-skin

1. Copy `web/themes/armands-ui.css` over `web/theme.css` as a starting point.
2. Replace the token values with your own palette.
3. Redeploy — done. No build step, no framework.

## Tokens

| Token | Used for |
|---|---|
| `--font` | Base font stack. |
| `--bg`, `--surface` | Page background, cards. |
| `--text`, `--muted` | Primary and secondary text. |
| `--border`, `--shadow`, `--radius` | Card chrome. |
| `--accent` | Links and hover states. |
| `--ok`, `--warn`, `--bad`, `--maint`, `--none` | Status colors: operational, degraded/partial, down, maintenance, no-data. |
| `--*-soft` variants | Badge/banner backgrounds (keep them low-contrast). |

## From `status.yml`

Small overrides can also live in config instead of CSS:

```yaml
theme:
  "--accent": "#3b82f6"
```

These are injected into the page as an inline style block by the frontend
(`data.theme` from `/api/status`), useful when one codebase serves multiple
environments with different palettes.

## Structural changes

Layout and components are plain CSS in `web/theme.css` — fork freely. The
frontend markup is generated in `web/app.js`; class names are stable
(`card`, `bars`, `bar-ok`, `pill`, `banner-*`, …).
