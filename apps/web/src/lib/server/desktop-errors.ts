import { randomUUID } from 'node:crypto';
import type { ProductEnv } from '@happyvertical/smrt-product-kit';
import { readEnvValue } from '@happyvertical/smrt-product-kit';
import type {
  DesktopErrorFrame,
  DesktopErrorReport,
} from '@happyvertical/smrt-product-kit/desktop';
import { SERVER_DSN_VARIABLE } from '@happyvertical/smrt-product-kit/errors';

export const MAX_DESKTOP_ERROR_BYTES = 32 * 1024;
const MAX_EXCEPTIONS = 8;
const MAX_FRAMES = 100;
const MAX_TYPE_LENGTH = 128;
const MAX_STRING_LENGTH = 256;
const REDACTED_VALUE = '[redacted]';

const ROOT_KEYS = new Set(['exception']);
const EXCEPTION_CONTAINER_KEYS = new Set(['values']);
const EXCEPTION_KEYS = new Set(['type', 'value', 'stacktrace']);
const STACKTRACE_KEYS = new Set(['frames']);
const FRAME_KEYS = new Set(['filename', 'function', 'lineno', 'colno', 'in_app']);
// biome-ignore lint/suspicious/noControlCharactersInRegex: intentionally rejects control characters
const CONTROL_CHARS = /[\x00-\x1f\x7f]/;

export interface DesktopErrorRateLimiterOptions {
  maxPerIp?: number;
  windowMs?: number;
  now?: () => number;
}

export type DesktopErrorRateLimiter = (ip: string | undefined) => number | null;

/** Fixed-window per-IP rate limiter. Returns Retry-After seconds when limited, else null. */
export function createDesktopErrorRateLimiter(
  options: DesktopErrorRateLimiterOptions = {},
): DesktopErrorRateLimiter {
  const maxPerIp = options.maxPerIp ?? 20;
  const windowMs = options.windowMs ?? 60_000;
  const now = options.now ?? (() => Date.now());
  const buckets = new Map<string, { count: number; resetAt: number }>();

  return (ip) => {
    const at = now();
    if (buckets.size > 10_000) {
      for (const [k, v] of buckets) {
        if (v.resetAt <= at) buckets.delete(k);
      }
    }
    const key = ip ? `ip:${ip}` : 'global';
    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= at) {
      buckets.set(key, { count: 1, resetAt: at + windowMs });
      return null;
    }
    existing.count += 1;
    if (existing.count > maxPerIp) {
      return Math.max(1, Math.ceil((existing.resetAt - at) / 1000));
    }
    return null;
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasOnlyKeys(obj: Record<string, unknown>, allowed: ReadonlySet<string>): boolean {
  return Object.keys(obj).every((key) => allowed.has(key));
}

const NODE_BUILTIN_FILENAME = /^node:[A-Za-z0-9_]+$/;

function isBasenameOnly(name: string): boolean {
  if (name.length === 0 || name.length > MAX_STRING_LENGTH) return false;
  if (CONTROL_CHARS.test(name)) return false;
  if (name === '.' || name === '..') return false;
  if (NODE_BUILTIN_FILENAME.test(name)) return true;
  return !name.includes('/') && !name.includes('\\') && !name.includes(':');
}

function validateFrame(raw: unknown): DesktopErrorFrame | null {
  if (!isPlainObject(raw) || !hasOnlyKeys(raw, FRAME_KEYS)) return null;
  const frame: DesktopErrorFrame = {};

  if (raw.filename !== undefined) {
    if (typeof raw.filename !== 'string' || !isBasenameOnly(raw.filename)) return null;
    frame.filename = raw.filename;
  }
  if (raw.function !== undefined) {
    if (
      typeof raw.function !== 'string' ||
      raw.function.length === 0 ||
      raw.function.length > MAX_STRING_LENGTH ||
      CONTROL_CHARS.test(raw.function)
    ) {
      return null;
    }
    frame.function = raw.function;
  }
  if (raw.lineno !== undefined) {
    if (typeof raw.lineno !== 'number' || !Number.isInteger(raw.lineno) || raw.lineno < 0) {
      return null;
    }
    frame.lineno = raw.lineno;
  }
  if (raw.colno !== undefined) {
    if (typeof raw.colno !== 'number' || !Number.isInteger(raw.colno) || raw.colno < 0) {
      return null;
    }
    frame.colno = raw.colno;
  }
  if (raw.in_app !== undefined) {
    if (typeof raw.in_app !== 'boolean') return null;
    frame.in_app = raw.in_app;
  }

  return frame;
}

/**
 * Validate and rebuild a strict redacted `DesktopErrorReport`.
 * Rejects unredacted messages, path-bearing filenames, extra metadata,
 * request/user/breadcrumb fields, and unexpected keys.
 */
export function validateDesktopErrorReport(input: unknown): DesktopErrorReport | null {
  if (!isPlainObject(input) || !hasOnlyKeys(input, ROOT_KEYS)) return null;
  if (!isPlainObject(input.exception) || !hasOnlyKeys(input.exception, EXCEPTION_CONTAINER_KEYS)) {
    return null;
  }
  const { values } = input.exception;
  if (!Array.isArray(values) || values.length === 0 || values.length > MAX_EXCEPTIONS) {
    return null;
  }

  const sanitizedValues: DesktopErrorReport['exception']['values'] = [];
  for (const item of values) {
    if (!isPlainObject(item) || !hasOnlyKeys(item, EXCEPTION_KEYS)) return null;
    if (
      typeof item.type !== 'string' ||
      item.type.length === 0 ||
      item.type.length > MAX_TYPE_LENGTH ||
      CONTROL_CHARS.test(item.type)
    ) {
      return null;
    }
    if (item.value !== REDACTED_VALUE) {
      return null;
    }

    let stacktrace: { frames: DesktopErrorFrame[] } | undefined;
    if (item.stacktrace !== undefined) {
      if (!isPlainObject(item.stacktrace) || !hasOnlyKeys(item.stacktrace, STACKTRACE_KEYS)) {
        return null;
      }
      if (!Array.isArray(item.stacktrace.frames) || item.stacktrace.frames.length > MAX_FRAMES) {
        return null;
      }
      const frames: DesktopErrorFrame[] = [];
      for (const rawFrame of item.stacktrace.frames) {
        const frame = validateFrame(rawFrame);
        if (!frame) return null;
        frames.push(frame);
      }
      stacktrace = { frames };
    }

    sanitizedValues.push({
      type: item.type,
      value: REDACTED_VALUE,
      ...(stacktrace ? { stacktrace } : {}),
    });
  }

  return { exception: { values: sanitizedValues } };
}

export interface ParsedGlitchTipDsn {
  envelopeUrl: string;
  sentryKey: string;
}

/** Parse a Sentry/GlitchTip DSN into its envelope endpoint and public key. */
export function parseGlitchTipDsn(dsn: string): ParsedGlitchTipDsn | null {
  let url: URL;
  try {
    url = new URL(dsn);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!url.username || url.search || url.hash) return null;

  const segments = url.pathname.split('/').filter(Boolean);
  const projectId = segments.pop();
  if (!projectId || !/^[A-Za-z0-9_-]+$/.test(projectId)) return null;
  const prefix = segments.length > 0 ? `/${segments.join('/')}` : '';

  return {
    envelopeUrl: `${url.origin}${prefix}/api/${projectId}/envelope/`,
    sentryKey: decodeURIComponent(url.username),
  };
}

export function buildSentryEnvelope(report: DesktopErrorReport, now = () => Date.now()): string {
  const eventId = randomUUID().replaceAll('-', '');
  const nowMs = now();
  const header = JSON.stringify({
    event_id: eventId,
    sent_at: new Date(nowMs).toISOString(),
  });
  const itemHeader = JSON.stringify({ type: 'event' });
  const payload = JSON.stringify({
    event_id: eventId,
    timestamp: Math.floor(nowMs / 1000),
    platform: 'javascript',
    level: 'error',
    exception: report.exception,
  });
  return `${header}\n${itemHeader}\n${payload}\n`;
}

class PayloadTooLargeError extends Error {}

async function readBoundedText(request: Request, maxBytes: number): Promise<string> {
  if (!request.body) {
    return await request.text();
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          throw new PayloadTooLargeError('Desktop error payload exceeds limit');
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...headers,
    },
  });
}

export interface DesktopErrorRelayOptions {
  env?: ProductEnv;
  fetch?: typeof fetch;
  rateLimit?: DesktopErrorRateLimiter;
  now?: () => number;
}

export function createDesktopErrorRelayHandler(options: DesktopErrorRelayOptions = {}) {
  const rateLimit = options.rateLimit ?? createDesktopErrorRateLimiter({ now: options.now });
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const now = options.now ?? (() => Date.now());

  return async function handleDesktopErrorRelay(
    request: Request,
    clientIp?: string,
  ): Promise<Response> {
    if (request.method !== 'POST') {
      return json(405, { error: 'Method not allowed', code: 'method_not_allowed' });
    }

    const retryAfter = rateLimit(clientIp);
    if (retryAfter !== null) {
      return json(
        429,
        { error: 'Too many error reports; please try again shortly', code: 'rate_limited' },
        { 'retry-after': String(retryAfter) },
      );
    }

    const contentType = request.headers.get('content-type') ?? '';
    const mediaType = contentType.split(';', 1)[0]?.trim().toLowerCase() ?? '';
    if (mediaType !== 'application/json') {
      return json(415, { error: 'Expected application/json', code: 'unsupported_media_type' });
    }

    const declaredLength = Number(request.headers.get('content-length') ?? '');
    if (Number.isFinite(declaredLength) && declaredLength > MAX_DESKTOP_ERROR_BYTES) {
      return json(413, { error: 'Report too large', code: 'payload_too_large' });
    }

    let rawText: string;
    try {
      rawText = await readBoundedText(request, MAX_DESKTOP_ERROR_BYTES);
    } catch (error) {
      if (error instanceof PayloadTooLargeError) {
        return json(413, { error: 'Report too large', code: 'payload_too_large' });
      }
      return json(400, { error: 'Unreadable request body', code: 'invalid_body' });
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      return json(400, { error: 'Invalid JSON body', code: 'invalid_json' });
    }

    const report = validateDesktopErrorReport(parsedJson);
    if (!report) {
      return json(400, { error: 'Invalid desktop error report', code: 'invalid_report' });
    }

    const dsn = options.env ? readEnvValue(options.env, SERVER_DSN_VARIABLE) : undefined;
    if (!dsn) {
      return json(202, { accepted: true, forwarded: false });
    }

    const target = parseGlitchTipDsn(dsn);
    if (!target) {
      return json(503, { error: 'Error reporting is misconfigured', code: 'relay_unavailable' });
    }

    const envelope = buildSentryEnvelope(report, now);
    try {
      const response = await fetchImpl(target.envelopeUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/x-sentry-envelope',
          'x-sentry-auth': `Sentry sentry_version=7, sentry_client=tricia-desktop-relay/1.0, sentry_key=${target.sentryKey}`,
        },
        body: envelope,
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) {
        return json(502, { error: 'Error relay unavailable', code: 'upstream_error' });
      }
      return json(202, { accepted: true, forwarded: true });
    } catch {
      return json(502, { error: 'Error relay unavailable', code: 'upstream_error' });
    }
  };
}
