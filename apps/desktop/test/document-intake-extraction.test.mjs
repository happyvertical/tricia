import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createSDKExtractionAdapter } from '@happyvertical/smrt-ingestion/server';

// Document intake proof: the published extraction adapter, run as a host
// would run it, with PDF text extraction only. No ocr, speech or vision
// provider is configured, so nothing can reach a model or the network.

const guardUrl = new URL('./support/network-guard.mjs', import.meta.url);

// Smallest valid PDF with one page per entry; an entry of '' has no text.
function pdf(pages) {
  const objects = [];
  const add = (body) => objects.push(body) && objects.length;
  const catalog = add('');
  const tree = add('');
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const kids = pages.map((text) => {
    const stream = text ? `BT /F1 18 Tf 72 700 Td (${text}) Tj ET` : '';
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    return add(
      `<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 612 792] ` +
        `/Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`,
    );
  });
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${tree} 0 R >>`;
  objects[tree - 1] = `<< /Type /Pages /Count ${kids.length} /Kids [${kids
    .map((id) => `${id} 0 R`)
    .join(' ')}] >>`;
  let out = '%PDF-1.4\n';
  const offsets = objects.map((body, index) => {
    const at = out.length;
    out += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const at of offsets) out += `${String(at).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\n`;
  out += `startxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, 'latin1'));
}

const limits = {
  maxBytes: 1_000_000,
  maxPages: 5,
  maxPixels: 10_000_000,
  maxOutputBytes: 100_000,
  timeoutMs: 60_000,
  maxTokens: 1_000,
  workerHeapMb: 512,
};

function request(bytes) {
  return {
    evidence: {
      id: 'evidence-1',
      partId: 'part-1',
      parentEvidenceId: null,
      mediaType: 'application/pdf',
      contentHash: createHash('sha256').update(bytes).digest('hex'),
      byteLength: bytes.byteLength,
      filename: 'intake.pdf',
    },
    bytes,
    limits,
    configurationRevision: 'tricia-intake-1',
  };
}

describe('document intake extraction (PDF text only, OCR off)', () => {
  let scratch;
  let log;
  let previousOptions;
  const blocked = [];
  const connect = net.Socket.prototype.connect;

  before(() => {
    scratch = mkdtempSync(join(tmpdir(), 'tricia-intake-'));
    log = join(scratch, 'net.log');
    previousOptions = process.env.NODE_OPTIONS;
    process.env.TRICIA_NET_GUARD_LOG = log;
    process.env.NODE_OPTIONS = [previousOptions, `--import=${fileURLToPath(guardUrl)}`]
      .filter(Boolean)
      .join(' ');
    // Parent-process guard; the child carries the same one via NODE_OPTIONS.
    net.Socket.prototype.connect = function guarded(...args) {
      const first = Array.isArray(args[0]) ? args[0][0] : args[0];
      const host = first && typeof first === 'object' ? first.host : undefined;
      if (host && !/^(localhost|::1|127\.)/.test(host)) blocked.push(host);
      return connect.apply(this, args);
    };
  });

  after(() => {
    net.Socket.prototype.connect = connect;
    if (previousOptions === undefined) delete process.env.NODE_OPTIONS;
    else process.env.NODE_OPTIONS = previousOptions;
    delete process.env.TRICIA_NET_GUARD_LOG;
    rmSync(scratch, { recursive: true, force: true });
  });

  const adapter = () =>
    createSDKExtractionAdapter({
      pdf: {
        provider: 'unpdf',
        identity: { provider: 'unpdf', model: 'none', version: '1' },
      },
      nativeMemoryIsolation: 'host-enforced',
    });

  const noNetwork = () => {
    assert.deepEqual(blocked, []);
    const lines = existsSync(log) ? readFileSync(log, 'utf8') : '';
    assert.match(lines, /^loaded$/m, 'the guard ran in the extraction child');
    assert.doesNotMatch(lines, /blocked/);
  };

  it('returns embedded text per page', async () => {
    const result = await adapter().extract(
      request(pdf(['Invoice 4417 total 120.50', 'Second page text'])),
    );
    assert.equal(result.status, 'complete');
    assert.deepEqual(result.errors, []);
    assert.equal(result.segments.length, 2);
    assert.match(result.segments[0].text, /Invoice 4417 total 120\.50/);
    assert.deepEqual(result.segments[0].location, { kind: 'page', page: 1 });
    assert.match(result.segments[1].text, /Second page text/);
    assert.equal(result.automaticActionEligible, false);
    assert.equal(result.segments[0].provenance.provider, 'unpdf');
    noNetwork();
  });

  it('reports a page without embedded text instead of running OCR', async () => {
    const result = await adapter().extract(request(pdf([''])));
    assert.equal(result.segments.length, 0);
    assert.notEqual(result.status, 'complete');
    assert.deepEqual(result.errors, [
      { category: 'unsupported_type', location: { kind: 'page', page: 1 } },
    ]);
    // No OCR provider was configured, so none was attempted or recorded.
    assert.deepEqual(
      result.capabilities.map((c) => c.provider),
      ['unpdf'],
    );
    noNetwork();
  });
});
