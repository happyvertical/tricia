// Tricia's face: the owner's line drawing, traced to vector (source/tricia-face.svg), with the
// leaf sprig removed (source/tricia-face-noleaf.svg) and two finishing repairs:
//   - the strand redrawn where the leaf was now meets the traced strand on its tangent and runs
//     230 units down over it, so the join has no kink;
//   - the two hair strands the trace crops flat at its bottom edge taper to points, like her
//     left curl.
// Everything else is the trace as drawn. Geometry is in the trace's 3942 by 4000 space.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, 'source', 'tricia-face-noleaf.svg'), 'utf8');

export const FACE_WIDTH = 3942;
export const FACE_HEIGHT = 4000;

const LEAF_CUT = source.match(/<clipPath id="noleaf"><path clip-rule="evenodd" d="([^"]+)"/)[1];
const allPaths = [...source.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
// The four traced outlines; the noleaf file's last two paths are the old strand and its patch.
const TRACE = allPaths.slice(0, 4);
const PATCH = allPaths[5];

const STRAND =
  'M1265 1370C1262 1420 1259 1470 1259 1530C1259 1610 1262 1690 1268 1765' +
  'C1272 1815 1279.5 1900 1296.1 2000C1308.6 2075 1322.4 2150 1333.8 2225';
const STRAND_WIDTH = 97;
// The traced strands are hidden below y 3618 and replaced by tapered tails that start at y 3590
// on the traced edges and tangents, so the overlap hides the seam.
const TAIL_CUT = 'M1360 3618H1700V4100H1360Z M800 3618H1300V4100H800Z';
const TAILS =
  'M1534.4 3590C1515.3 3680 1490 3870 1440 3955C1570 3860 1618.3 3680 1635.1 3590Z' +
  'M1117.5 3590C1084 3690 1000 3870 860 3950C1060 3900 1190.7 3690 1219.3 3590Z';

/**
 * The face as SVG markup in its own 3942 by 4000 space. `id` prefixes the clip-path ids so the
 * face can appear more than once in one document.
 */
export function faceMarkup({ color = 'currentColor', id = 'tf' } = {}) {
  return (
    `<clipPath id="${id}-leaf"><path clip-rule="evenodd" d="${LEAF_CUT}"/></clipPath>` +
    `<clipPath id="${id}-tail"><path clip-rule="evenodd" d="M-200 -200H4200V4200H-200Z${TAIL_CUT}"/></clipPath>` +
    `<g fill="${color}">` +
    `<g clip-path="url(#${id}-tail)"><g clip-path="url(#${id}-leaf)">${TRACE.map((d) => `<path d="${d}"/>`).join('')}</g></g>` +
    `<path d="${TAILS}"/>` +
    `<path d="${STRAND}" stroke="${color}" stroke-width="${STRAND_WIDTH}" fill="none"/>` +
    `<path d="${PATCH}"/>` +
    `</g>`
  );
}

/**
 * The face fitted into a 100 by 100 box at (x, y), scaled by `scale` (100 * scale px square).
 * Matches the review pack's placement: translate(0.72 0) scale(0.025).
 */
export function faceIn100({ x = 0, y = 0, scale = 1, color, id } = {}) {
  return `<g transform="translate(${x} ${y}) scale(${scale})"><g transform="translate(0.72 0) scale(0.025)">${faceMarkup({ color, id })}</g></g>`;
}

export const SERIF = "Charter,'Iowan Old Style','Palatino Linotype','Book Antiqua',Georgia,serif";
export const SANS = "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";
export const MONO = "ui-monospace,'SF Mono',Menlo,Consolas,monospace";

/**
 * logo-AB: the face (no ring) beside the bold serif name. The face box is 100 * scale square at
 * (x, y); the name's baseline and size follow the review pack's proportions.
 */
export function lockup({ x = 0, y = 0, scale = 1, face, word, id, font = SERIF } = {}) {
  return (
    faceIn100({ x, y, scale, color: face, id }) +
    `<text x="${(x + 126.67 * scale).toFixed(2)}" y="${(y + 73.33 * scale).toFixed(2)}" font-family="${font}" font-size="${(71.67 * scale).toFixed(2)}" font-weight="700" letter-spacing="${(0.75 * scale).toFixed(3)}" fill="${word}">Tricia</text>`
  );
}

/** The leaf t (review option icon-Z), drawn in a 100 by 100 box. */
export function leafT({ color }) {
  return (
    `<g transform="translate(50 50) scale(0.78) translate(-50 -48.5)">` +
    `<path d="M49 6C53 20 52.5 36 49.5 50C46.5 63 44.5 73 47.5 81C50.5 90 61 93 71 86" stroke="${color}" stroke-width="11" stroke-linecap="round" fill="none"/>` +
    `<path d="M49.0 37.0 Q30.2 24.7 8.0 38.0 Q30.9 50.2 49.0 37.0ZM54.0 36.0 Q73.6 46.5 94.0 31.0 Q70.4 21.0 54.0 36.0Z" stroke="${color}" stroke-width="3" stroke-linejoin="round" fill="${color}"/>` +
    `</g>`
  );
}

/** Monochrome palette (review round 9, scheme `monochrome`). */
export const MONO_LIGHT = {
  bg: '#fafafa',
  surface: '#fdfdfd',
  ink: '#111111',
  muted: '#575757',
  line: '#1a1a1a',
  rule: '#bdbdbd',
  border: '#a3a3a3',
  glow: 'rgba(26,26,26,0.09)',
};
export const MONO_DARK = {
  bg: '#111111',
  surface: '#1f1f1f',
  ink: '#ededed',
  muted: '#ababab',
  line: '#e6e6e6',
  rule: '#4a4a4a',
  border: '#636363',
  glow: 'rgba(230,230,230,0.09)',
};
