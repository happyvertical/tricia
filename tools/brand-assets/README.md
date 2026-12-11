# Brand assets

Tricia's identity is the Design Pack decided in
[#36](https://github.com/happyvertical/tricia/issues/36):

- her face in line art, beside the bold serif name;
- a monochrome palette;
- the line "An assistant and back office, built from your spreadsheets."

`node tools/brand-assets/generate.mjs` rewrites every raster and SVG asset from the face. It needs:

- Google Chrome or Chromium (set `CHROME_BIN` to point at one);
- Apple's `iconutil` for the macOS `.icns`.

## Sources

| File                              | What it is                                                     |
| --------------------------------- | -------------------------------------------------------------- |
| `source/tricia-face-original.jpg` | The owner's line drawing, as supplied                          |
| `source/tricia-face.svg`          | The drawing traced to vector, with the leaf sprig in her hair  |
| `source/tricia-face-noleaf.svg`   | The same with the leaf removed and the strand under it redrawn |
| `source/tricia-leaf-t.svg`        | The leaf t, a letter mark considered for the favicon           |
| `face.mjs`                        | The face as shipped, plus the palette and lockup geometry      |

`face.mjs` takes the leafless trace and makes two finishing repairs:

- The redrawn strand now joins the traced strand along its tangent, so there is no kink.
- The two hair strands the trace cropped flat at its bottom edge now taper to points, like her left curl.

Everything else is the trace as drawn.

## What it writes

`apps/web/static`:

| File                                            | Use                                                                                              |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `favicon.svg`, `favicon.ico`                    | The browser tab (16, 32 and 48 px). Set `TRICIA_FAVICON=leaf` for the leaf t instead of her face |
| `icon-192.png`, `icon-512.png`                  | The web app icon: her face in light lines on the dark ground, in a rounded tile                  |
| `apple-touch-icon.png`, `icon-maskable-512.png` | The same full bleed, for platforms that round or mask it                                         |
| `og.png`                                        | The 1200 by 630 share card the site's meta tags name (light)                                     |

`apps/web/static/brand`:

| File                              | Use                                                                                     |
| --------------------------------- | --------------------------------------------------------------------------------------- |
| `tricia-face.svg`                 | The face alone in `currentColor`, the master for anything new. The site header masks it |
| `tricia-icon-{variant}.{svg,png}` | The face mark with no tile (512 by 512 PNG)                                             |
| `tricia-full-{variant}.{svg,png}` | The face beside the name (1600 by 400 PNG)                                              |
| `tricia-app-icon.{svg,png}`       | The app icon tile (1024 by 1024 PNG)                                                    |
| `tricia-avatar.{svg,png}`         | Her face in a ringed circle, for profile pictures (512 by 512 PNG)                      |
| `tricia-og-{light,dark}.png`      | Share cards for light and dark contexts                                                 |

The `{variant}` values are:

| Variant         | Use                                                                   |
| --------------- | --------------------------------------------------------------------- |
| `light`         | On light backgrounds: ink face and name                               |
| `dark`          | On dark backgrounds: light face and name                              |
| `mono`          | Black on transparent, for print and stamps                            |
| `mono-reversed` | White on transparent, for dark photos and one-colour dark backgrounds |

`apps/desktop/icons`:

- `32x32.png`, `128x128.png`, `icon.png` and `icon.ico` are the app icon tile.
- `icon.icns` is the tile on Apple's icon grid.

## Type

The SVG wordmarks are live text in the site's serif stack: Charter, Iowan Old Style, Palatino, then
Georgia. Georgia is about 18% wider than Charter, so the `full` lockups leave room for it. The PNGs
and share cards are fixed renders.

## Colours

The colours match the monochrome palette in `apps/web/src/app.css`.
`apps/web/src/lib/contrast.test.ts` keeps them at WCAG AA.

Monochrome has no accent colour, so links and buttons are set apart in other ways:

- A link is semibold and underlined, and the underline thickens on hover.
- The main button is filled with ink.
- A secondary button is an ink outline.
