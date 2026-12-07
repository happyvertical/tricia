import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  installerLabel,
  parseNotes,
  parseReleases,
  RELEASES_URL,
  ROLLING_TAG,
  versionOf,
} from './releases';

const release = (over: Record<string, unknown>) => ({
  tag_name: 'v0.1.0',
  name: 'Tricia 0.1.0',
  html_url: 'https://github.com/happyvertical/tricia/releases/tag/v0.1.0',
  published_at: '2026-12-10T10:00:00Z',
  draft: false,
  prerelease: false,
  body: '',
  assets: [],
  ...over,
});

describe('parseReleases', () => {
  it('returns nothing for a missing or malformed payload', () => {
    expect(parseReleases(null)).toEqual({ versioned: [], rolling: null });
    expect(parseReleases({ message: 'rate limited' }).versioned).toEqual([]);
    expect(parseReleases([null, 3, 'x']).versioned).toEqual([]);
  });

  it('separates the rolling build from versioned releases and drops drafts and foreign links', () => {
    const out = parseReleases([
      release({ tag_name: ROLLING_TAG, prerelease: true }),
      release({ tag_name: 'v0.0.9', draft: true }),
      release({ tag_name: 'v0.0.8', html_url: 'https://evil.example/x' }),
      release({}),
    ]);
    expect(out.versioned.map((r) => r.tag)).toEqual(['v0.1.0']);
    expect(out.rolling?.tag).toBe(ROLLING_TAG);
  });

  it('has no rolling build until one is published', () => {
    expect(parseReleases([release({})]).rolling).toBeNull();
  });

  it('sorts newest first and keeps only GitHub download links', () => {
    const { versioned } = parseReleases([
      release({ tag_name: 'v0.1.0', published_at: '2026-12-01T00:00:00Z' }),
      release({
        tag_name: 'v0.2.0',
        published_at: '2026-12-09T00:00:00Z',
        assets: [
          {
            name: 'Tricia.dmg',
            size: 2048,
            digest: 'sha256:abc',
            browser_download_url:
              'https://github.com/happyvertical/tricia/releases/download/v0.2.0/Tricia.dmg',
          },
          { name: 'bad.dmg', browser_download_url: 'https://evil.example/bad.dmg' },
        ],
      }),
    ]);
    expect(versioned.map((r) => r.tag)).toEqual(['v0.2.0', 'v0.1.0']);
    expect(versioned[0].assets).toHaveLength(1);
    expect(versioned[0].assets[0].digest).toBe('sha256:abc');
  });
});

describe('versionOf', () => {
  const asset = (name: string) => ({ name, url: 'https://github.com/x', size: 1, digest: null });
  it('reads the version from an installer name', () => {
    expect(versionOf([asset('latest.json'), asset('Tricia_0.1.0_aarch64.dmg')])).toBe('0.1.0');
    expect(versionOf([asset('tricia_1.2.3-beta.1_amd64.AppImage')])).toBe('1.2.3-beta.1');
  });
  it('returns null when no installer carries one', () => {
    expect(versionOf([asset('Tricia.dmg'), asset('Tricia_0.1.0.dmg.sig')])).toBeNull();
  });
});

describe('installerLabel', () => {
  it('labels installers by platform and ignores signatures and feeds', () => {
    expect(installerLabel('Tricia_0.1.0_aarch64.dmg')).toBe('macOS (Apple silicon)');
    expect(installerLabel('tricia_0.1.0_amd64.AppImage')).toBe('Linux (x64)');
    expect(installerLabel('tricia_0.1.0_amd64.deb')).toBe('Linux (x64)');
    expect(installerLabel('Tricia.dmg.sig')).toBeNull();
    expect(installerLabel('latest.json')).toBeNull();
    expect(installerLabel('SHA256SUMS.txt')).toBeNull();
  });
});

describe('parseNotes', () => {
  it('splits headings, lists and paragraphs and never produces markup', () => {
    const blocks = parseNotes(
      '## 0.1.0 - 2026-12-10\n\n### Added\n- one\n- two\n\nSome <script>alert(1)</script> text\nwraps.\n',
    );
    expect(blocks).toEqual([
      { kind: 'heading', text: '0.1.0 - 2026-12-10' },
      { kind: 'heading', text: 'Added' },
      { kind: 'list', items: ['one', 'two'] },
      { kind: 'paragraph', text: 'Some <script>alert(1)</script> text wraps.' },
    ]);
  });
});

describe('helpers', () => {
  it('formats sizes and links to the releases page', () => {
    expect(formatBytes(5 * 1024 ** 2)).toBe('5.0 MB');
    expect(formatBytes(2048)).toBe('2 KB');
    expect(RELEASES_URL).toBe('https://github.com/happyvertical/tricia/releases');
  });
});
