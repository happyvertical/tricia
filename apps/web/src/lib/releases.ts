/** Reads Tricia's releases from GitHub so the site needs no rebuild when one is published. */
export const REPO = 'happyvertical/tricia';
export const RELEASES_URL = `https://github.com/${REPO}/releases`;
export const RELEASES_API = `https://api.github.com/repos/${REPO}/releases?per_page=30`;
/**
 * The desktop workflow publishes every signed build to one rolling prerelease with this tag and
 * replaces its files in place. It carries the installers and the update feed (latest.json) and is
 * not a versioned release. Versioned releases with notes are created by hand after a build (see
 * docs/releasing.md).
 */
export const ROLLING_TAG = 'desktop-latest';
export const ROLLING_API = `https://api.github.com/repos/${REPO}/releases/tags/${ROLLING_TAG}`;

export interface ReleaseAsset {
  name: string;
  /** ISO time GitHub last updated the asset; the rolling build keeps its release date. */
  updatedAt: string;
  url: string;
  size: number;
  /** "sha256:..." when GitHub reports it. */
  digest: string | null;
}

export interface Release {
  tag: string;
  name: string;
  url: string;
  publishedAt: string;
  prerelease: boolean;
  body: string;
  assets: ReleaseAsset[];
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const isGitHubUrl = (v: string) => /^https:\/\/github\.com\//.test(v);

export interface ReleaseFeed {
  /** Versioned releases with notes, newest first. */
  versioned: Release[];
  /** The rolling build that holds the installers, if a signed build has been published. */
  rolling: Release | null;
}

/** Validates the GitHub API payload. Drafts and malformed entries are dropped. */
export function parseReleases(json: unknown): ReleaseFeed {
  if (!Array.isArray(json)) return { versioned: [], rolling: null };
  const releases: Release[] = [];
  let rolling: Release | null = null;
  for (const raw of json) {
    if (typeof raw !== 'object' || raw === null) continue;
    const r = raw as Record<string, unknown>;
    const tag = str(r.tag_name);
    const url = str(r.html_url);
    if (!tag || r.draft === true || !isGitHubUrl(url)) continue;
    const assets: ReleaseAsset[] = [];
    for (const a of Array.isArray(r.assets) ? r.assets : []) {
      if (typeof a !== 'object' || a === null) continue;
      const asset = a as Record<string, unknown>;
      const downloadUrl = str(asset.browser_download_url);
      if (!str(asset.name) || !isGitHubUrl(downloadUrl)) continue;
      assets.push({
        name: str(asset.name),
        url: downloadUrl,
        updatedAt: str(asset.updated_at),
        size: typeof asset.size === 'number' ? asset.size : 0,
        digest: str(asset.digest) || null,
      });
    }
    const entry: Release = {
      tag,
      name: str(r.name) || tag,
      url,
      publishedAt: str(r.published_at),
      prerelease: r.prerelease === true,
      body: str(r.body),
      assets,
    };
    if (tag === ROLLING_TAG) rolling = entry;
    else releases.push(entry);
  }
  releases.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return { versioned: releases, rolling };
}

/** Reads the version out of an installer name such as Tricia_0.1.0_aarch64.dmg, if it has one. */
export function versionOf(assets: ReleaseAsset[]): string | null {
  for (const a of assets) {
    if (!installerLabel(a.name)) continue;
    const m = /[_-]v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?)[_.-]/.exec(a.name);
    if (m) return m[1];
  }
  return null;
}

/** When the rolling build's files were last replaced (its release date never changes). */
export function buildDate(release: Release): string {
  return (
    release.assets
      .map((a) => a.updatedAt)
      .sort()
      .at(-1) || release.publishedAt
  );
}

export async function fetchReleases(fetchFn: typeof fetch = fetch): Promise<ReleaseFeed> {
  const headers = { accept: 'application/vnd.github+json' };
  const [list, rollingRes] = await Promise.all([
    fetchFn(RELEASES_API, { headers }),
    fetchFn(ROLLING_API, { headers }),
  ]);
  if (!list.ok) throw new Error(`GitHub responded ${list.status}`);
  if (!rollingRes.ok && rollingRes.status !== 404)
    throw new Error(`GitHub responded ${rollingRes.status}`);
  const feed = parseReleases(await list.json());
  // The rolling release is created once and then only updated, so it can fall off the first page
  // of the list. Read it directly by tag.
  const direct = rollingRes.ok ? parseReleases([await rollingRes.json()]).rolling : null;
  return { versioned: feed.versioned, rolling: direct ?? feed.rolling };
}

/** Human label for an installer asset, or null for files that are not installers. */
export function installerLabel(name: string): string | null {
  const n = name.toLowerCase();
  if (/\.(sig|minisig|json|txt|sha256|sha512)$/.test(n) || n.includes('checksum')) return null;
  if (/\.dmg$/.test(n) || /\.app\.tar\.gz$/.test(n)) return 'macOS (Apple silicon)';
  if (/\.appimage$/.test(n) || /\.deb$/.test(n) || /\.rpm$/.test(n) || /\.tar\.gz$/.test(n))
    return 'Linux (x64)';
  return null;
}

export interface Platform {
  id: string;
  label: string;
  /** What the visitor needs to know to pick this file. */
  detail: string;
  /** Matches the installer's file name, whatever version it carries. */
  suffix: string;
  /** navigator.userAgent test used to highlight the visitor's platform. */
  ua: RegExp;
}

/** One entry per platform. Add `x86_64-pc-windows-msvc.msi` here when Windows builds ship. */
export const PLATFORMS: Platform[] = [
  {
    id: 'macos',
    label: 'macOS',
    detail: 'Apple silicon Macs only (.dmg)',
    suffix: 'aarch64-apple-darwin.dmg',
    ua: /Macintosh|Mac OS X/i,
  },
  {
    id: 'linux',
    label: 'Linux',
    detail: 'x64, Debian or Ubuntu (.deb)',
    suffix: 'x86_64-unknown-linux-gnu.deb',
    ua: /Linux|X11/i,
  },
];

/** The installer in a release that belongs to a platform, matched by file-name suffix. */
export function assetFor(release: Release | null, platform: Platform): ReleaseAsset | null {
  return release?.assets.find((a) => a.name.endsWith(platform.suffix)) ?? null;
}

/** Which platform the visitor is on, if it is one we ship. Android reports Linux, so skip it. */
export function detectPlatform(userAgent: string): Platform | null {
  if (/Android|iPhone|iPad|iPod/i.test(userAgent)) return null;
  return PLATFORMS.find((p) => p.ua.test(userAgent)) ?? null;
}

/** Reads just the rolling build, which is all the download page needs. */
export async function fetchRolling(fetchFn: typeof fetch = fetch): Promise<Release | null> {
  const res = await fetchFn(ROLLING_API, { headers: { accept: 'application/vnd.github+json' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub responded ${res.status}`);
  return parseReleases([await res.json()]).rolling;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

export type NoteBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'paragraph'; text: string };

/**
 * Splits release notes (GitHub markdown) into plain blocks. Everything is rendered as text, never
 * as HTML, so release bodies cannot inject markup into the page.
 */
const plain = (t: string) =>
  t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)').replace(/(\*\*|__|`)/g, '');

export function parseNotes(body: string): NoteBlock[] {
  const blocks: NoteBlock[] = [];
  let list: string[] | null = null;
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) blocks.push({ kind: 'paragraph', text: plain(para.join(' ')) });
    para = [];
  };
  const flushList = () => {
    if (list) blocks.push({ kind: 'list', items: list.map(plain) });
    list = null;
  };
  for (const line of body.replace(/\r\n?/g, '\n').split('\n')) {
    const text = line.trim();
    const heading = /^#{1,6}\s+(.*)$/.exec(text);
    const item = /^[-*]\s+(.*)$/.exec(text);
    if (heading) {
      flushPara();
      flushList();
      blocks.push({ kind: 'heading', text: plain(heading[1]) });
    } else if (item) {
      flushPara();
      list ??= [];
      list.push(item[1]);
    } else if (text === '') {
      flushPara();
      flushList();
    } else {
      flushList();
      para.push(text);
    }
  }
  flushPara();
  flushList();
  return blocks;
}
