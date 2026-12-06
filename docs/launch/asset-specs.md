# Asset specs

Every item here is **not produced**. Each needs a running app, an AI account connection, a design tool or ergot. Use made-up data only (no real business, no real emails; the seed owner uses an example.com address).

## 1. UI screenshots, 2x and 4K, light and dark

Status: not produced. Existing screenshots are 1280x800 light only, smrt 0.62.0, assistant off, no workbook import.

Data: reuse `tools/screenshots/seed.json` (Birch Lane Bakery: Customers, Orders with calculated Total, Sales by customer and Sales by month reports). Capture from a fresh app shell with an empty private data folder.

Sizes: 2x = 2560x1600 (device scale factor 2 of 1280x800); 4K = 3840x2400 (scale 3) or 3840x2160 for 16:9. Each in light and dark (the site and app follow `prefers-color-scheme`). PNG, sRGB, no cursor, no dev banners.

Shot list (each in light, dark, 2x, 4K):

1. Home with the assistant panel, AI account connected, a harmless prompt visible.
2. Import page with the bakery workbook chosen (needs a prepared .xlsx; not in the repo).
3. Import review: proposed tables, row counts, proof, "Formulas not translated" if any.
4. Orders list with calculated Total.
5. Order form showing the calculated Total and its formula.
6. Sales by customer report, chart and table.
7. Draft review listing what it would add.
8. Approval card with Approve and Deny.
9. History with Undo this change.

Checks: no setup link in any frame; no real addresses; crop or caption notes "invented data".

## 2. Silent workflow clips, 16:9 and 9:16

Status: not produced. No audio; captions only. 1920x1080 and 1080x1920, 30 fps, H.264 MP4, 6-12 s each, loop-friendly. Record the app at 1280x800 light first, re-record in dark if wanted.

Signature moments:

1. Workbook in, draft out: choose the .xlsx, see proposed tables, row counts and the proof.
2. A calculated total: edit quantity, total updates, formula visible.
3. Report: open Sales by customer, switch Chart to Table, Download CSV.
4. Approval: draft review, then the Approve card, then publish.
5. Undo: History, press Undo this change, the list reverts.

For 9:16, crop to the relevant panel and scale up; do not letterbox the full desktop view.

## 3. Ergot end-card and caption style

Status: not produced. Notes for the ergot video tool:

- End card: "Tricia by HappyVertical", the URL `tricia.happyvertical.com`, and "Open source. Not released yet." until a release exists, then the version and platforms.
- Colours and type from [brand-usage.md](brand-usage.md): bg #f1f5f2 or #0d1511, ink text, accent for the URL, serif for the title, sans for captions.
- Captions: sentence case, plain words, 1 line of up to about 42 characters, 1-2 s per line, sized for mobile reading. Describe the action ("Total updates when quantity changes"), no claims, no emojis.
- Always add "Made-up bakery data" on the first and last frame.
- No music requirement; if used, licence must be recorded.

## 4. Templates and sizes

Status: not produced. Needs design tool (Pencil or similar). Brand tokens only.

| Template           | Size      | Notes                                                                                                                                        |
| ------------------ | --------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Square post        | 1080x1080 | 1:1 feed; keep text inside 80 px margins                                                                                                     |
| Portrait post      | 1080x1350 | 4:5; margins 80 px                                                                                                                           |
| Story/Short        | 1080x1920 | 9:16; keep text and logo out of top 250 px and bottom 340 px (proposed safe zones; verify against each platform's current guide, unverified) |
| Landscape / video  | 1920x1080 | 16:9; title safe margin 96 px                                                                                                                |
| Display ad         | 300x250   | proposal only; no spend without owner say-so                                                                                                 |
| Leaderboard        | 728x90    | proposal only                                                                                                                                |
| Mobile banner      | 320x50    | proposal only                                                                                                                                |
| Social share image | 1200x630  | for the site's link previews; not requested but useful                                                                                       |

Each template: light and dark variant, mark plus "Tricia by HappyVertical", one headline, one screenshot or illustration, editable text layers.

## 5. Demo video and GIF storyboard (about 60 s, silent, captioned)

Status: not produced. Needs the AI account connected and a real recorded session.

| Time    | Scene                                                     | Caption                                                          |
| ------- | --------------------------------------------------------- | ---------------------------------------------------------------- |
| 0-5 s   | Bakery spreadsheet in a sheet app (invented data)         | "Your business runs on a spreadsheet."                           |
| 5-15 s  | Import page, choose workbook, proposed tables and proof   | "Tricia proposes the tables and checks them against your sheet." |
| 15-25 s | Orders list and form, calculated Total                    | "Real lists and forms. The total works itself out."              |
| 25-35 s | Sales by customer report, Table, Download CSV             | "Reports, with CSV download."                                    |
| 35-48 s | Ask the assistant for a field; draft review; Approve card | "Changes wait in a draft. Risky ones wait for you."              |
| 48-55 s | History, Undo this change                                 | "Changes are kept. The latest can usually be undone."            |
| 55-60 s | End card                                                  | "Tricia by HappyVertical. Open source." plus status line         |

GIF cut: scenes 3 and 5 only, under 10 s, under 5 MB, 1280 px wide.
