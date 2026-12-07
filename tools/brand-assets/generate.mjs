// Regenerates the raster brand assets and the logo set in apps/web/static from the favicon mark.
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
    <div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:32px;color:${MUTED}">Desktop beta &middot; tricia.happyvertical.com</div>
  </div>`,
);

// Logo set: apps/web/static/brand/tricia-{icon,full}-{light,dark,mono,mono-reversed}.{svg,png}.
// light is for light backgrounds, dark for dark backgrounds, mono is one colour (black) on
// transparent, mono-reversed is the same in white. The wordmark is live text in the site's serif
// stack (Charter, Iowan Old Style, Palatino, Georgia), so the SVG wordmark renders in whichever
// of those the viewer has; the PNGs are rendered here and fixed.
const SERIF = "Charter,'Iowan Old Style','Palatino Linotype','Book Antiqua',Georgia,serif";
const GLYPH = 'M8 10h16M16 10v14';
const variants = {
  light: { tile: GREEN, glyph: PAPER, word: INK },
  dark: { tile: '#6fd9be', glyph: '#0d1511', word: '#e5efe9' },
  mono: { tile: '#000000', word: '#000000', knockout: true },
  'mono-reversed': { tile: '#ffffff', word: '#ffffff', knockout: true },
};
const tileMarkup = (id, v, size) => {
  const k = size / 32;
  if (v.knockout) {
    return `<mask id="${id}"><rect width="${size}" height="${size}" fill="#fff"/><path d="${GLYPH}" transform="scale(${k})" stroke="#000" stroke-width="3.5" stroke-linecap="round" fill="none"/></mask><rect width="${size}" height="${size}" rx="${6 * k}" fill="${v.tile}" mask="url(#${id})"/>`;
  }
  return `<rect width="${size}" height="${size}" rx="${6 * k}" fill="${v.tile}"/><path d="${GLYPH}" transform="scale(${k})" stroke="${v.glyph}" stroke-width="3.5" stroke-linecap="round" fill="none"/>`;
};
const iconSvg = (v) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120" role="img" aria-label="Tricia"><title>Tricia</title>${tileMarkup('k', v, 120)}</svg>\n`;
const fullSvg = (v) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 120" width="440" height="120" role="img" aria-label="Tricia"><title>Tricia</title>${tileMarkup('k', v, 120)}<text x="152" y="88" font-family="${SERIF}" font-size="86" font-weight="700" letter-spacing="0.9" fill="${v.word}">Tricia</text></svg>\n`;
const brandDir = join(out, 'brand');
mkdirSync(brandDir, { recursive: true });
const brandPng = (name, svgText, width, height) => {
  const html = join(work, `${name}.html`);
  writeFileSync(
    html,
    `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0;width:${width}px;height:${height}px;overflow:hidden;background:transparent}svg{display:block;width:${width}px;height:${height}px}</style>${svgText}`,
  );
  execFileSync(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--window-size=${width},${height}`,
      '--default-background-color=00000000',
      `--screenshot=${join(brandDir, `${name}.png`)}`,
      `file://${html}`,
    ],
    { stdio: 'ignore' },
  );
};
for (const [name, v] of Object.entries(variants)) {
  writeFileSync(join(brandDir, `tricia-icon-${name}.svg`), iconSvg(v));
  writeFileSync(join(brandDir, `tricia-full-${name}.svg`), fullSvg(v));
  brandPng(`tricia-icon-${name}`, iconSvg(v), 512, 512);
  brandPng(`tricia-full-${name}`, fullSvg(v), 1320, 360);
}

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
