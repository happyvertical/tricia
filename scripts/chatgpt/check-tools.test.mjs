import assert from 'node:assert/strict';
import test from 'node:test';
import { checkTools } from './check-tools.mjs';

const str = { type: 'string' };
function tool(name, properties, write = false) {
  return {
    name,
    description: 'Synthetic tool for checking the plugin contract',
    inputSchema: { type: 'object', properties, required: Object.keys(properties) },
    annotations: {
      readOnlyHint: !write,
      destructiveHint: false,
      openWorldHint: name === 'start_workbook_import',
    },
  };
}

function snapshot() {
  const file = {
    type: 'object',
    required: ['download_url', 'file_id'],
    properties: { download_url: str, file_id: str, mime_type: str, file_name: str },
  };
  return {
    tools: [
      tool('get_workspace', {}),
      tool('run_report', { reportId: str }),
      {
        ...tool('start_workbook_import', { file }, true),
        _meta: { 'openai/fileParams': ['file'] },
      },
      tool('get_import_review', { importId: str }),
      tool('revise_import', { importId: str, revision: str, note: str }, true),
    ],
  };
}

test('accepts a complete tool list or JSON-RPC response independent of order', () => {
  const result = snapshot();
  checkTools(result);
  result.tools.reverse();
  checkTools({ jsonrpc: '2.0', id: 1, result });
});

test('rejects incomplete or expanded catalogs, drifted inputs and undisclosed effects', () => {
  for (const change of [
    (t) => t.pop(),
    (t) => t.push(tool('approve', {})),
    (t) => {
      t[4] = t[0];
    },
    (t) => {
      t[0].inputSchema.properties.tenant = str;
    },
    (t) => {
      t[1].annotations.destructiveHint = true;
    },
    (t) => {
      t[1].annotations.openWorldHint = true;
    },
    (t) => {
      delete t[1].annotations;
    },
    (t) => {
      t[2].annotations.openWorldHint = false;
    },
    (t) => {
      delete t[2]._meta;
    },
    (t) => {
      delete t[2].inputSchema.properties.file.properties.mime_type;
    },
    (t) => t[2].inputSchema.properties.file.required.push('file_name'),
    (t) => {
      t[2].annotations.readOnlyHint = true;
    },
    (t) => t[4].inputSchema.required.pop(),
    (t) => {
      t[1].inputSchema.properties.reportId = { type: 'integer' };
    },
    (t) => {
      t[3].inputSchema.properties.importId = { type: 'number' };
    },
    (t) => {
      t[4].inputSchema.properties.revision = { type: 'integer' };
    },
    (t) => {
      t[4].inputSchema.properties.note = { type: 'array' };
    },
  ]) {
    const result = snapshot();
    change(result.tools);
    assert.throws(() => checkTools(result), /catalog|schema|effects|reference/);
  }
  assert.throws(() => checkTools({ ...snapshot(), nextCursor: 'more' }), /catalog/);
});
