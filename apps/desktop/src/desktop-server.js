import { Buffer } from 'node:buffer';
import {
  SUPPORT_PAGE_CSS,
  SUPPORT_PAGE_HTML,
  SUPPORT_PAGE_JS,
  WIDGET_CSS,
  WIDGET_INJECT_HTML,
  WIDGET_JS,
} from './desktop-ui.js';
import { buildHelpDiagnosticsText, HELP_DISCUSSIONS_URL, HELP_ISSUES_URL } from './product-kit.js';

const MAX_SMALL_JSON_BYTES = 64 * 1024;
const MAX_REPORT_JSON_BYTES = 12 * 1024 * 1024;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function json(res, status, body) {
  const payload = Buffer.from(JSON.stringify(body), 'utf8');
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': String(payload.byteLength),
  });
  res.end(payload);
}

function staticText(res, contentType, text) {
  const payload = Buffer.from(text, 'utf8');
  res.writeHead(200, {
    'content-type': `${contentType}; charset=utf-8`,
    'cache-control': 'no-store',
    'content-length': String(payload.byteLength),
  });
  res.end(payload);
}

function isLoopbackHostHeader(hostHeader) {
  if (!hostHeader) return true;
  try {
    const url = new URL(`http://${hostHeader}`);
    return LOOPBACK_HOSTS.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function isSameOriginBrowserRequest(req) {
  if (!isLoopbackHostHeader(req.headers.host)) return false;

  const fetchSite = req.headers['sec-fetch-site'];
  if (typeof fetchSite === 'string' && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return false;
  }

  const origin = req.headers.origin;
  if (typeof origin === 'string') {
    try {
      const originUrl = new URL(origin);
      if (originUrl.protocol !== 'http:' || !LOOPBACK_HOSTS.has(originUrl.hostname.toLowerCase())) {
        return false;
      }
      if (req.headers.host) {
        const hostUrl = new URL(`http://${req.headers.host}`);
        if (originUrl.port !== hostUrl.port) return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}

async function readJsonBody(req, maxBytes) {
  const contentType = req.headers['content-type'] ?? '';
  const mediaType = String(contentType).split(';', 1)[0].trim().toLowerCase();
  if (mediaType !== 'application/json') {
    throw new HttpError(415, 'unsupported_media_type', 'Expected application/json');
  }

  const declared = Number(req.headers['content-length'] ?? '');
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new HttpError(413, 'payload_too_large', 'Request body exceeds limit');
  }

  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    total += buf.byteLength;
    if (total > maxBytes) {
      throw new HttpError(413, 'payload_too_large', 'Request body exceeds limit');
    }
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks, total).toString('utf8');
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'invalid_json', 'Invalid JSON request body');
  }
}

function shouldInjectWidget(req, pathname) {
  if ((req.method ?? 'GET').toUpperCase() !== 'GET') return false;
  if (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/_app/') ||
    pathname.startsWith('/_desktop/') ||
    pathname.startsWith('/setup')
  ) {
    return false;
  }
  const accept = String(req.headers.accept ?? '');
  return accept.includes('text/html');
}

function wrapHtmlForWidget(res) {
  const origWriteHead = res.writeHead.bind(res);
  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);

  let mode = 'undecided';
  let writeHeadCalled = false;
  let statusCode = 200;
  let statusMessage;
  let headersObj = {};
  const chunks = [];

  function headerValue(headers, name) {
    const target = name.toLowerCase();
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === target) return v;
    }
    return undefined;
  }

  function isHtmlResponse(extraHeaders = {}) {
    const code = statusCode;
    const ct = String(
      headerValue(extraHeaders, 'content-type') ?? res.getHeader('content-type') ?? '',
    ).toLowerCase();
    const ce = headerValue(extraHeaders, 'content-encoding') ?? res.getHeader('content-encoding');
    return code === 200 && ct.startsWith('text/html') && !ce;
  }

  function toBuffer(chunk, encoding) {
    if (Buffer.isBuffer(chunk)) return chunk;
    if (chunk instanceof Uint8Array) {
      return Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    }
    if (ArrayBuffer.isView(chunk)) {
      return Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    }
    return Buffer.from(String(chunk), typeof encoding === 'string' ? encoding : 'utf8');
  }

  function stripContentLength(headers) {
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === 'content-length') {
        delete headers[key];
      }
    }
    if (typeof res.removeHeader === 'function') {
      res.removeHeader('content-length');
    }
  }

  function sendHead(bodyLength) {
    if (bodyLength !== undefined) {
      stripContentLength(headersObj);
      headersObj['content-length'] = String(bodyLength);
    }
    if (writeHeadCalled) {
      if (statusMessage !== undefined) {
        origWriteHead(statusCode, statusMessage, headersObj);
      } else {
        origWriteHead(statusCode, headersObj);
      }
    } else if (bodyLength !== undefined && typeof res.setHeader === 'function') {
      res.setHeader('content-length', String(bodyLength));
    }
  }

  res.writeHead = (code, ...args) => {
    writeHeadCalled = true;
    statusCode = code;
    let rawHeaders;
    if (typeof args[0] === 'string') {
      statusMessage = args[0];
      rawHeaders = args[1];
    } else {
      rawHeaders = args[0];
    }
    headersObj =
      rawHeaders && typeof rawHeaders === 'object' && !Array.isArray(rawHeaders)
        ? { ...rawHeaders }
        : {};

    if (isHtmlResponse(headersObj)) {
      mode = 'buffer';
      return res;
    }

    mode = 'passthrough';
    return origWriteHead(code, ...args);
  };

  res.write = (chunk, encoding, callback) => {
    if (mode === 'passthrough') {
      return origWrite(chunk, encoding, callback);
    }
    if (mode === 'undecided') {
      statusCode = res.statusCode;
      if (isHtmlResponse()) {
        mode = 'buffer';
      } else {
        mode = 'passthrough';
        return origWrite(chunk, encoding, callback);
      }
    }
    chunks.push(toBuffer(chunk, encoding));
    if (typeof encoding === 'function') encoding();
    else if (typeof callback === 'function') callback();
    return true;
  };

  res.end = (chunk, encoding, callback) => {
    let cb = callback;
    if (typeof chunk === 'function') {
      cb = chunk;
      chunk = undefined;
    } else if (typeof encoding === 'function') {
      cb = encoding;
      encoding = undefined;
    }

    if (mode === 'undecided') {
      statusCode = res.statusCode;
      mode = isHtmlResponse() ? 'buffer' : 'passthrough';
    }

    if (mode === 'passthrough') {
      return origEnd(chunk, encoding, cb);
    }

    if (chunk !== undefined) {
      chunks.push(toBuffer(chunk, encoding));
    }

    const originalBuf = Buffer.concat(chunks);
    const html = originalBuf.toString('utf8');
    const idx = html.lastIndexOf('</body>');
    const outputBuf =
      idx === -1
        ? originalBuf
        : Buffer.from(`${html.slice(0, idx)}${WIDGET_INJECT_HTML}${html.slice(idx)}`, 'utf8');

    sendHead(outputBuf.byteLength);
    return origEnd(outputBuf, cb);
  };
}

export function createDesktopRequestHandler({ shellHandler, runtime, injectSupportWidget = true }) {
  return async function handleDesktopRequest(req, res) {
    const method = (req.method ?? 'GET').toUpperCase();
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const pathname = url.pathname;

    if (pathname.startsWith('/_desktop/') || pathname.startsWith('/api/desktop/')) {
      if (!isSameOriginBrowserRequest(req)) {
        return json(res, 403, { error: 'Forbidden', code: 'forbidden' });
      }

      try {
        if (pathname === '/_desktop/support' && method === 'GET') {
          return staticText(res, 'text/html', SUPPORT_PAGE_HTML);
        }
        if (pathname === '/_desktop/support.css' && method === 'GET') {
          return staticText(res, 'text/css', SUPPORT_PAGE_CSS);
        }
        if (pathname === '/_desktop/support.js' && method === 'GET') {
          return staticText(res, 'application/javascript', SUPPORT_PAGE_JS);
        }
        if (pathname === '/_desktop/widget.css' && method === 'GET') {
          return staticText(res, 'text/css', WIDGET_CSS);
        }
        if (pathname === '/_desktop/widget.js' && method === 'GET') {
          return staticText(res, 'application/javascript', WIDGET_JS);
        }

        if (pathname === '/api/desktop/status' && method === 'GET') {
          const [sendErrorReports, supportStatus] = await Promise.all([
            runtime.optInStore.isEnabled(),
            runtime.support.api.status().catch(() => ({ enabled: false })),
          ]);
          const diagnostics = runtime.update.diagnostics();
          return json(res, 200, {
            relayUrl: runtime.relayUrl,
            sendErrorReports: sendErrorReports === true,
            supportEnabled: supportStatus.enabled === true,
            update: runtime.update.snapshot(),
            diagnostics,
            help: {
              discussionsUrl: HELP_DISCUSSIONS_URL,
              issuesUrl: HELP_ISSUES_URL,
              diagnosticsText: buildHelpDiagnosticsText(diagnostics),
            },
          });
        }

        if (pathname === '/api/desktop/privacy') {
          if (method === 'GET') {
            return json(res, 200, {
              sendErrorReports: (await runtime.optInStore.isEnabled()) === true,
            });
          }
          if (method === 'POST') {
            const body = await readJsonBody(req, MAX_SMALL_JSON_BYTES);
            if (!body || typeof body !== 'object' || typeof body.sendErrorReports !== 'boolean') {
              throw new HttpError(400, 'invalid_input', 'sendErrorReports must be a boolean');
            }
            const saved = await runtime.optInStore.setEnabled(body.sendErrorReports);
            return json(res, 200, { sendErrorReports: saved });
          }
          throw new HttpError(405, 'method_not_allowed', 'Method not allowed');
        }

        if (pathname === '/api/desktop/updates/check' && method === 'POST') {
          await readJsonBody(req, MAX_SMALL_JSON_BYTES).catch((err) => {
            if (err instanceof HttpError && err.status === 415) return {};
            throw err;
          });
          const snapshot = await runtime.update.check();
          return json(res, 200, snapshot);
        }

        if (pathname === '/api/desktop/support/report' && method === 'POST') {
          const body = await readJsonBody(req, MAX_REPORT_JSON_BYTES);
          if (!body || typeof body !== 'object') {
            throw new HttpError(400, 'invalid_input', 'Invalid report payload');
          }
          if (typeof body.description !== 'string' || !body.description.trim()) {
            throw new HttpError(400, 'invalid_input', 'Description is required');
          }
          const result = await runtime.support.report({
            category: body.category ?? 'bug',
            description: body.description,
            ...(typeof body.subject === 'string' && body.subject.trim()
              ? { subject: body.subject.trim() }
              : {}),
            ...(body.screenshot && typeof body.screenshot === 'object'
              ? { screenshot: body.screenshot }
              : {}),
          });
          return json(res, 201, result);
        }

        if (pathname === '/api/desktop/support/requests' && method === 'GET') {
          const result = await runtime.support.api.list();
          return json(res, 200, result);
        }

        const detailMatch = /^\/api\/desktop\/support\/requests\/([^/]+)$/.exec(pathname);
        if (detailMatch && method === 'GET') {
          const submissionId = decodeURIComponent(detailMatch[1]);
          const result = await runtime.support.api.get(submissionId);
          return json(res, 200, result);
        }

        const replyMatch = /^\/api\/desktop\/support\/requests\/([^/]+)\/reply$/.exec(pathname);
        if (replyMatch && method === 'POST') {
          const submissionId = decodeURIComponent(replyMatch[1]);
          const body = await readJsonBody(req, MAX_SMALL_JSON_BYTES);
          if (
            !body ||
            typeof body !== 'object' ||
            typeof body.body !== 'string' ||
            !body.body.trim()
          ) {
            throw new HttpError(400, 'invalid_input', 'Reply text is required');
          }
          const result = await runtime.support.api.reply(submissionId, body.body);
          return json(res, 200, result);
        }

        throw new HttpError(404, 'not_found', 'Not found');
      } catch (error) {
        if (error instanceof HttpError) {
          return json(res, error.status, { error: error.message, code: error.code });
        }
        const status =
          error && typeof error === 'object' && typeof error.status === 'number'
            ? error.status
            : 502;
        const code =
          error && typeof error === 'object' && typeof error.code === 'string'
            ? error.code
            : 'support_error';
        const message =
          error instanceof Error ? error.message : 'Unable to complete desktop support request';
        return json(res, status, { error: message, code });
      }
    }

    if (injectSupportWidget && shouldInjectWidget(req, pathname)) {
      wrapHtmlForWidget(res);
    }

    return shellHandler(req, res);
  };
}
