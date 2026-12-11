// Regenerates Tricia's brand assets from her face (face.mjs) and the monochrome palette:
// the web favicon, touch and app icons, share cards, the logo set in apps/web/static/brand, and
// the desktop app's icons in apps/desktop/icons.
// Dev-only: needs Google Chrome or Chromium (set CHROME_BIN to override) and, for the macOS
// .icns, Apple's iconutil. No npm dependencies.
//   node tools/brand-assets/generate.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SECONDARY_LINE, SITE_URL, TAGLINE } from '../../apps/web/src/lib/site.ts';
import {
  FACE_HEIGHT,
  FACE_WIDTH,
  faceIn100,
  faceMarkup,
  leafT,
  lockup,
  MONO,
  MONO_DARK,
  MONO_LIGHT,
  SANS,
  SERIF,
} from './face.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const web = join(root, 'apps', 'web', 'static');
const brand = join(web, 'brand');
const desktop = join(root, 'apps', 'desktop', 'icons');

// Browser-tab favicon (16 to 48 px): the leaf t, the owner's pick (#36), because her face is a
// smudge at 16 px. Set TRICIA_FAVICON=face for her face instead.
const FAVICON = process.env.TRICIA_FAVICON ?? 'leaf';

const chrome = [
  process.env.CHROME_BIN,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].find((p) => p && existsSync(p));
if (!chrome) throw new Error('Chrome or Chromium not found; set CHROME_BIN');

const work = mkdtempSync(join(tmpdir(), 'tricia-brand-'));
let n = 0;

/** Screenshot `body` (HTML) at width by height to `file`, transparent unless `bg` is given. */
function render(file, width, height, body, { bg = 'transparent' } = {}) {
  const html = join(work, `${n++}.html`);
  writeFileSync(
    html,
    `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0;width:${width}px;height:${height}px;overflow:hidden;background:${bg}}svg{display:block}</style>${body}`,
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
      `--screenshot=${file}`,
      `file://${html}`,
    ],
    { stdio: 'ignore' },
  );
}

const svgDoc = (w, h, inner, label = 'Tricia') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${label}"><title>${label}</title>${inner}</svg>\n`;
const sized = (svg, w, h) =>
  svg.replace(/ width="[^"]+" height="[^"]+"/, ` width="${w}" height="${h}"`);

// The app icon (icon-AA): her face in light lines on the dark ground, in a rounded tile. The
// owner picked the dark ground for both themes. `rx` 0 gives a full-bleed square for platforms
// that mask the icon themselves.
const tile = (id, { rx = 19.5 } = {}) =>
  `<clipPath id="${id}-c"><rect width="100" height="100" rx="${rx}"/></clipPath>` +
  `<rect width="100" height="100" rx="${rx}" fill="${MONO_DARK.bg}"/>` +
  `<g clip-path="url(#${id}-c)">${faceIn100({ color: MONO_DARK.line, id })}</g>`;
const appIcon = svgDoc(100, 100, tile('t'));
const leafIcon = svgDoc(
  100,
  100,
  `<rect width="100" height="100" rx="18.75" fill="${MONO_DARK.bg}"/>${leafT({ color: MONO_DARK.line })}`,
);
const faviconSvg = FAVICON === 'leaf' ? leafIcon : appIcon;

// The logo set (logo-AB): the face alone (`icon`) and the face beside the name (`full`), no
// ring, no tile. light is for light backgrounds, dark for dark ones; mono is black, and
// mono-reversed white, on transparent.
const variants = {
  light: { face: MONO_LIGHT.line, word: MONO_LIGHT.ink },
  dark: { face: MONO_DARK.line, word: MONO_DARK.ink },
  mono: { face: '#000000', word: '#000000' },
  'mono-reversed': { face: '#ffffff', word: '#ffffff' },
};
const markSvg = (v) => svgDoc(100, 100, faceIn100({ color: v.face, id: 'm' }));
// The name starts 126.67 after the face box; the 400 width leaves room for Georgia, which is
// about 18% wider than Charter.
const fullSvg = (v) => svgDoc(400, 100, lockup({ face: v.face, word: v.word, id: 'f' }));

// Avatar (avatar-P): her face in a ringed circle, light lines on the dark ground.
const avatar = svgDoc(
  100,
  100,
  `<clipPath id="a-c"><circle cx="50" cy="50" r="48.5"/></clipPath>` +
    `<circle cx="50" cy="50" r="48.5" fill="${MONO_DARK.bg}" stroke="${MONO_DARK.line}" stroke-width="3"/>` +
    `<g clip-path="url(#a-c)"><g transform="translate(3 5) scale(0.94)">${faceIn100({ color: MONO_DARK.line, id: 'a' })}</g></g>`,
);

// Share card (og-I, redrawn without the ring): the lockup centred, the copy below.
const og = (
  t,
) => `<div style="box-sizing:border-box;width:1200px;height:630px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(ellipse 95% 75% at 68% 42%, ${t.glow}, transparent 70%), ${t.bg};font-family:${SANS}">
  <div style="display:flex;align-items:center;gap:45px;margin-bottom:40px">
    <svg viewBox="0 0 100 100" width="170" height="170">${faceIn100({ color: t.line, id: 'o' })}</svg>
    <span style="font:700 122px/1 ${SERIF};letter-spacing:1.3px;color:${t.ink};transform:translateY(4px)">Tricia</span>
  </div>
  <p style="font-size:54px;line-height:68px;text-align:center;margin:0 0 18px;color:${t.ink};max-width:15em;text-wrap:balance">${TAGLINE}</p>
  <p style="font-size:32px;font-weight:600;margin:0 0 40px;color:${t.line}">${SECONDARY_LINE}</p>
  <p style="font:22px ${MONO};letter-spacing:.5px;margin:0;color:${t.muted}">${new URL(SITE_URL).host}</p>
</div>`;

/** Write an .ico from PNG files (PNG-compressed entries). */
function ico(file, pngFiles) {
  const pngs = pngFiles.map(({ size, path }) => ({ size, data: readFileSync(path) }));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = 6 + 16 * pngs.length;
  const dir = pngs.map(({ size, data }) => {
    const e = Buffer.alloc(16);
    e[0] = size >= 256 ? 0 : size;
    e[1] = size >= 256 ? 0 : size;
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    return e;
  });
  writeFileSync(file, Buffer.concat([header, ...dir, ...pngs.map((p) => p.data)]));
}

const tmp = (name) => join(work, name);
mkdirSync(brand, { recursive: true });
mkdirSync(desktop, { recursive: true });

// --- Web: favicon, touch and app icons.
writeFileSync(join(web, 'favicon.svg'), faviconSvg);
const icoSizes = [16, 32, 48];
for (const s of icoSizes) render(tmp(`fav-${s}.png`), s, s, sized(faviconSvg, s, s));
ico(
  join(web, 'favicon.ico'),
  icoSizes.map((size) => ({ size, path: tmp(`fav-${size}.png`) })),
);
for (const s of [192, 512]) render(join(web, `icon-${s}.png`), s, s, sized(appIcon, s, s));
// Apple touch and maskable icons are full bleed: the platform rounds or masks them.
render(
  join(web, 'apple-touch-icon.png'),
  180,
  180,
  svgDoc(180, 180, `<g transform="scale(1.8)">${tile('p', { rx: 0 })}</g>`),
);
// Maskable: the face inside the safe zone, a circle of radius 40% at the centre. A 56% square
// keeps even its corners (39.6% out) inside it.
render(
  join(web, 'icon-maskable-512.png'),
  512,
  512,
  svgDoc(
    512,
    512,
    `<rect width="512" height="512" fill="${MONO_DARK.bg}"/>${faceIn100({ x: 112.64, y: 112.64, scale: 2.8672, color: MONO_DARK.line, id: 'k' })}`,
  ),
);

// --- Web: share cards. og.png is the light card the site's meta tags name.
render(join(web, 'og.png'), 1200, 630, og(MONO_LIGHT));
render(join(brand, 'tricia-og-light.png'), 1200, 630, og(MONO_LIGHT));
render(join(brand, 'tricia-og-dark.png'), 1200, 630, og(MONO_DARK));

// --- Brand set.
writeFileSync(
  join(brand, 'tricia-face.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FACE_WIDTH} ${FACE_HEIGHT}" role="img" aria-label="Tricia"><title>Tricia</title>${faceMarkup({ id: 'tf' })}</svg>\n`,
);
writeFileSync(join(brand, 'tricia-app-icon.svg'), appIcon);
render(join(brand, 'tricia-app-icon.png'), 1024, 1024, sized(appIcon, 1024, 1024));
writeFileSync(join(brand, 'tricia-avatar.svg'), avatar);
render(join(brand, 'tricia-avatar.png'), 512, 512, sized(avatar, 512, 512));
for (const [name, v] of Object.entries(variants)) {
  writeFileSync(join(brand, `tricia-icon-${name}.svg`), markSvg(v));
  writeFileSync(join(brand, `tricia-full-${name}.svg`), fullSvg(v));
  render(join(brand, `tricia-icon-${name}.png`), 512, 512, sized(markSvg(v), 512, 512));
  render(join(brand, `tricia-full-${name}.png`), 1600, 400, sized(fullSvg(v), 1600, 400));
}

// --- Desktop app icons (smrt-desktop.json `icons`). The PNGs and .ico are the full rounded tile;
// the macOS .icns sits on Apple's icon grid (824 of 1024, centred) so it matches other Dock icons.
for (const [file, s] of [
  ['32x32.png', 32],
  ['128x128.png', 128],
  ['icon.png', 512],
]) {
  render(join(desktop, file), s, s, sized(appIcon, s, s));
}
const winSizes = [16, 24, 32, 48, 64, 256];
for (const s of winSizes) render(tmp(`win-${s}.png`), s, s, sized(appIcon, s, s));
ico(
  join(desktop, 'icon.ico'),
  winSizes.map((size) => ({ size, path: tmp(`win-${size}.png`) })),
);
const macIcon = (s) =>
  svgDoc(
    s,
    s,
    `<g transform="translate(${s * 0.0977} ${s * 0.0977}) scale(${(s * 0.8047) / 100})">${tile('i', { rx: 22.5 })}</g>`,
  );
const iconset = join(work, 'icon.iconset');
mkdirSync(iconset);
for (const s of [16, 32, 128, 256, 512]) {
  render(join(iconset, `icon_${s}x${s}.png`), s, s, macIcon(s));
  render(join(iconset, `icon_${s}x${s}@2x.png`), s * 2, s * 2, macIcon(s * 2));
}
execFileSync('iconutil', ['-c', 'icns', iconset, '-o', join(desktop, 'icon.icns')]);

rmSync(work, { recursive: true, force: true });
console.log(`brand assets written (favicon: ${FAVICON})`);
