import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// WCAG 2.2 AA: 4.5:1 for text, 3:1 for the borders that identify controls.
const css = readFileSync(new URL('../app.css', import.meta.url), 'utf8');

function tokens(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})\b/g)) out[m[1]] = m[2];
  return out;
}

const light = tokens(css.slice(0, css.indexOf('@media (prefers-color-scheme: dark)')));
const darkStart = css.indexOf('@media (prefers-color-scheme: dark)');
const dark = { ...light, ...tokens(css.slice(darkStart, css.indexOf('*,', darkStart))) };

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const text: Array<[string, string, string]> = [
  ['ink', 'bg', 'body text'],
  ['ink', 'paper', 'text on cards'],
  ['muted', 'bg', 'secondary text'],
  ['muted', 'paper', 'secondary text on cards'],
  ['muted', 'head', 'secondary text on table heads'],
  ['accent', 'bg', 'links'],
  ['accent', 'paper', 'links on cards'],
  ['accent', 'head', 'links on table heads'],
  ['mark-ink', 'mark', 'stage badge and notes'],
  ['on-accent', 'accent', 'primary button text'],
  ['ink', 'mark', 'text on notes'],
];
const nonText: Array<[string, string, string]> = [
  ['accent', 'bg', 'primary button fill'],
  ['control', 'bg', 'button border'],
  ['control', 'paper', 'button border on cards'],
  ['mark-edge', 'mark', 'badge and note edge'],
  ['mark-edge', 'bg', 'badge and note edge on the page'],
];

describe.each([
  ['light', light],
  ['dark', dark],
] as const)('%s palette meets WCAG AA', (_name, t) => {
  it.each(text)('%s on %s is at least 4.5:1 (%s)', (fg, bg) => {
    expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5);
  });
  it.each(nonText)('%s against %s is at least 3:1 (%s)', (fg, bg) => {
    expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(3);
  });
});

describe('logo colours', () => {
  // tools/brand-assets/face.mjs: MONO_LIGHT and MONO_DARK.
  it('has readable face lines and wordmark on their intended background', () => {
    expect(contrast('#1a1a1a', light.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#111111', light.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#e6e6e6', dark.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#ededed', dark.bg)).toBeGreaterThanOrEqual(4.5);
  });
});
