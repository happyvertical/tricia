# Brand usage sheet

Status: draft derived from `apps/web/src/app.css` and `apps/web/static/favicon.svg`. Ratios computed with the WCAG 2.x relative-luminance formula. The owner has not approved a brand; this documents what the site does today. No standalone logo artwork exists beyond the favicon and desktop icons in `apps/desktop/icons`; logo rules below are proposals.

## Colour tokens

| Token                | Light HEX | Light RGB     | Dark HEX | Dark RGB      |
| -------------------- | --------- | ------------- | -------- | ------------- |
| bg                   | #f1f5f2   | 241, 245, 242 | #0d1511  | 13, 21, 17    |
| paper                | #fbfdfb   | 251, 253, 251 | #131e19  | 19, 30, 25    |
| ink                  | #12201b   | 18, 32, 27    | #e5efe9  | 229, 239, 233 |
| muted                | #475750   | 71, 87, 80    | #a6b9b0  | 166, 185, 176 |
| rule                 | #b9c8c0   | 185, 200, 192 | #34493f  | 52, 73, 63    |
| control              | #5f7a6e   | 95, 122, 110  | #6e887b  | 110, 136, 123 |
| head                 | #e1ebe5   | 225, 235, 229 | #1b2b24  | 27, 43, 36    |
| accent               | #0a6354   | 10, 99, 84    | #6fd9be  | 111, 217, 190 |
| mark (highlight)     | #ffe28a   | 255, 226, 138 | #4a3b05  | 74, 59, 5     |
| mark-ink             | #2b2100   | 43, 33, 0     | #ffe9a6  | 255, 233, 166 |
| mark-edge            | #8a6600   | 138, 102, 0   | #d9a920  | 217, 169, 32  |
| icon green (favicon) | #0b6a5a   | 11, 106, 90   | same     | same          |
| icon mark (favicon)  | #f3f6f4   | 243, 246, 244 | same     | same          |

## Contrast-safe pairings

| Pair                    | Light | Dark  | Use                                               |
| ----------------------- | ----- | ----- | ------------------------------------------------- |
| ink on bg               | 15.29 | 15.77 | body text (AAA)                                   |
| ink on paper            | 16.46 | 14.55 | body text on cards (AAA)                          |
| muted on bg             | 6.95  | 9.00  | secondary text (AA, AAA large)                    |
| muted on paper          | 7.48  | 8.30  | secondary text                                    |
| accent on bg            | 6.52  | 10.90 | links, numbers, headings accent (AA)              |
| accent on paper         | 7.02  | 10.06 | same                                              |
| accent on head          | 5.88  | 8.71  | accent on table header                            |
| mark-ink on mark        | 12.50 | 9.10  | highlight/status banner (AAA)                     |
| mark-edge on mark       | 4.14  | 5.03  | border only; below 4.5 in light so never for text |
| icon mark on icon green | 5.99  | 5.99  | favicon glyph (AA)                                |

Avoid: `rule` (1.58 light, 1.92 dark vs bg) for anything but decorative dividers; `control` (4.24 on bg light) for text, borders only (the site uses it for button borders, 3:1 non-text is met); `mark-edge` as text on `mark` in light.

## Type

The site uses system font stacks and loads no web fonts:

- Headings: `Charter, "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Georgia, serif`
- Body: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`
- Code and numbers: `ui-monospace, "SF Mono", Menlo, Consolas, monospace`

Scale in CSS: body 1.0625rem at 1.6 line-height; h1 clamp 2.1 to 4rem (home) with tight tracking; headings serif, sentence case, left aligned. Social/video templates should reuse the stack rather than pull in new fonts.

Font licensing: no fonts are bundled or downloaded by the site (no `@font-face`, no font packages in apps/web/package.json), so the site redistributes none. Charter, SF Mono, Segoe UI and Roboto are whatever the visitor's operating system provides. Whether any template made in a design tool may embed these fonts is unverified; if a template needs a specific face, pick an open-licence font (for example one under the SIL Open Font License) and record its licence here first.

## Logo

Current mark: a white (#f3f6f4) capital T-like glyph (horizontal bar over a vertical stem, rounded caps) on a #0b6a5a rounded square (radius 6 of 32). Source: `apps/web/static/favicon.svg`; desktop icons in `apps/desktop/icons`. The wordmark is the word "Tricia" in the serif heading face. These rules are proposals for owner approval:

- Clear space: at least half the mark's width on every side (the rounded square counts as the edge).
- Minimum size: mark 16 px (favicon is 32 viewbox); mark with wordmark 96 px wide on screen, 20 mm in print.
- Light backgrounds: green mark as is. Dark backgrounds: mark as is, or invert (green glyph #6fd9be on #0d1511) when the green square would vanish; check the pairing in the table.
- Mono: one colour, either #12201b on light or #e5efe9 on dark, glyph knocked out of the square.
- Parent lockup: "Tricia by HappyVertical" in plain text, "by HappyVertical" smaller and in muted. Use the HappyVertical logo only from the HappyVertical brand source; none is stored here (unverified).
- Always write the product as "Tricia", never "TRICIA" or "tricia" in sentences; "She" in running copy follows the site's voice.

## Never do

- Recolour the mark outside the palette; add gradients, shadows, outlines or glow.
- Stretch, rotate, crop the rounded square, or place the mark on busy photography.
- Use `rule`, `control` or `mark-edge` for text.
- Put the mark next to a claim the product cannot support (a download button before a release; badges, stars or user counts not verified).
- Present screenshots as the final look; they carry the "made-up bakery, older smrt version" caption.
- Use the parent name as if Tricia were a separate company, or alter "Tricia by HappyVertical" wording.
- Use emojis or stock imagery of people as if they were users.
