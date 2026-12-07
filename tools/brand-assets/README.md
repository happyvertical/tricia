# Brand assets

`node tools/brand-assets/generate.mjs` rewrites the raster assets in `apps/web/static` from the
favicon mark: favicon, apple touch icon, web app icons, the 1200 by 630 share card, and the logo
set in `apps/web/static/brand`. It needs Google Chrome or Chromium (`CHROME_BIN` to point at one).

## Logo set

`apps/web/static/brand/tricia-{icon,full}-{variant}.{svg,png}`

| Variant         | Use                                                                |
| --------------- | ------------------------------------------------------------------ |
| `light`         | On light backgrounds: green tile, paper glyph, ink wordmark        |
| `dark`          | On dark backgrounds: mint tile, dark glyph, light wordmark         |
| `mono`          | One colour (black) on transparent, for print and stamps            |
| `mono-reversed` | The same in white, for dark photos and one-colour dark backgrounds |

`icon` is the tile alone (512 by 512 PNG); `full` is the tile with the wordmark (1320 by 360 PNG).
The SVG wordmark is live text in the site's serif stack, so it renders in whichever of Charter,
Iowan Old Style, Palatino or Georgia the viewer has; the PNGs are fixed renders. Colours match the
palette in `apps/web/src/app.css`, and `apps/web/src/lib/contrast.test.ts` keeps them at WCAG AA.
