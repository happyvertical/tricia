// Regenerates the raster brand assets in apps/web/static from the favicon mark.
// Dev-only: needs Google Chrome or Chromium (set CHROME_BIN to override). No npm dependencies.
//   node tools/brand-assets/generate.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'apps', 'web', 'static');

// Palette from apps/web/src/app.css (light theme) and favicon.svg.
const GREEN = '#0b6a5a';
const PAPER = '#f3f6f4';
const BG = '#f1f5f2';
const INK = '#12201b';
const MUTED = '#475750';

const chrome = [
  process.env.CHROME_BIN,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].find((p) => p && existsSync(p));
if (!chrome) throw new Error('Chrome or Chromium not found; set CHROME_BIN');

const work = mkdtempSync(join(tmpdir(), 'tricia-brand-'));

const mark = (size, { rounded = true, inset = 0 } = {}) => {
  const scale = (size - inset * 2) / 32;
  return `<g transform="translate(${inset} ${inset}) scale(${scale})">
    <rect width="32" height="32" rx="${rounded ? 6 : 0}" fill="${GREEN}"/>
    <path d="M8 10h16M16 10v14" stroke="${PAPER}" stroke-width="3.5" stroke-linecap="round" fill="none"/>
  </g>`;
};

function render(name, width, height, body, { transparent = false } = {}) {
  const html = join(work, `${name}.html`);
  writeFileSync(
    html,
    `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0;width:${width}px;height:${height}px;overflow:hidden;background:${transparent ? 'transparent' : BG}}</style>${body}`,
  );
  const png = join(out, name);
  execFileSync(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--window-size=${width},${height}`,
      ...(transparent ? ['--default-background-color=00000000'] : []),
      `--screenshot=${png}`,
      `file://${html}`,
    ],
    { stdio: 'ignore' },
  );
}

const svg = (size, inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="display:block">${inner}</svg>`;

mkdirSync(out, { recursive: true });

// Rounded "any" icons keep transparent corners; apple-touch and maskable are full-bleed (OS masks them).
for (const size of [16, 32, 48, 192, 512]) {
  render(size >= 192 ? `icon-${size}.png` : `.ico-${size}.png`, size, size, svg(size, mark(size)), {
    transparent: true,
  });
}
render('apple-touch-icon.png', 180, 180, svg(180, mark(180, { rounded: false })));
// Maskable: full-bleed green with the glyph inside the central 80% safe zone.
render(
  'icon-maskable-512.png',
  512,
  512,
  svg(
    512,
    `<rect width="512" height="512" fill="${GREEN}"/><g transform="translate(76.8 76.8) scale(${358.4 / 32})"><path d="M8 10h16M16 10v14" stroke="${PAPER}" stroke-width="3.5" stroke-linecap="round" fill="none"/></g>`,
  ),
);

// Social card, exactly 1200x630. Contrast: INK on BG and MUTED on BG are both above WCAG AA 4.5:1.
render(
  'og.png',
  1200,
  630,
  `<div style="box-sizing:border-box;width:1200px;height:630px;padding:84px 96px;background:${BG};display:flex;flex-direction:column;justify-content:center;gap:28px;font-family:Charter,'Iowan Old Style','Palatino Linotype',Georgia,serif">
    <div style="display:flex;align-items:center;gap:36px">
      ${svg(160, mark(160))}
      <div style="font-size:132px;font-weight:700;line-height:1;color:${INK};letter-spacing:0.01em">Tricia</div>
    </div>
    <div style="font-size:50px;line-height:1.25;color:${INK};max-width:980px">An app that builds itself from the spreadsheets you already run on.</div>
    <div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:32px;color:${MUTED}">In development, not released yet &middot; tricia.happyvertical.com</div>
  </div>`,
);

// favicon.ico: PNG-compressed entries (16, 32, 48).
const sizes = [16, 32, 48];
const pngs = sizes.map((s) => readFileSync(join(out, `.ico-${s}.png`)));
const header = Buffer.alloc(6);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const dir = sizes.map((s, i) => {
  const e = Buffer.alloc(16);
  e[0] = s;
  e[1] = s;
  e.writeUInt16LE(1, 4);
  e.writeUInt16LE(32, 6);
  e.writeUInt32LE(pngs[i].length, 8);
  e.writeUInt32LE(offset, 12);
  offset += pngs[i].length;
  return e;
});
writeFileSync(join(out, 'favicon.ico'), Buffer.concat([header, ...dir, ...pngs]));

for (const s of sizes) rmSync(join(out, `.ico-${s}.png`));
rmSync(work, { recursive: true, force: true });
console.log('brand assets written to', out);
