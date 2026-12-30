// Check the tools/list response from an authorized synthetic owner. Read only
// public tool metadata. Never echo the response, which may come from a server
// with a larger, tenant-specific catalog.
import { readFileSync } from 'node:fs';

const workflows = {
  get_workspace: [],
  run_report: ['reportId'],
  start_workbook_import: ['file'],
  get_import_review: ['importId'],
  revise_import: ['importId', 'revision', 'note'],
};

function sameNames(names, expected) {
  return (
    Array.isArray(names) &&
    names.length === expected.length &&
    expected.every((name) => names.includes(name))
  );
}

function checkWorkbook(tool) {
  const file = tool.inputSchema.properties.file;
  const fields = ['download_url', 'file_id', 'mime_type', 'file_name'];
  if (
    !sameNames(tool._meta?.['openai/fileParams'], ['file']) ||
    file?.type !== 'object' ||
    !sameNames(file.required, ['download_url', 'file_id']) ||
    !fields.every((key) => file.properties?.[key]?.type === 'string')
  ) {
    throw new Error('start_workbook_import must accept a ChatGPT file reference.');
  }
}

export function checkTools(response) {
  const result = response?.result ?? response;
  const tools = result?.tools;
  if (
    response?.error ||
    result?.nextCursor ||
    !Array.isArray(tools) ||
    !sameNames(
      tools.map((tool) => tool?.name),
      Object.keys(workflows),
    )
  ) {
    throw new Error('Expected the complete five-tool Tricia Cloud catalog.');
  }
  for (const tool of tools) {
    const { name, description, annotations, inputSchema } = tool;
    const fields = workflows[name];
    const readOnly = !['start_workbook_import', 'revise_import'].includes(name);
    if (
      typeof description !== 'string' ||
      !description.trim() ||
      inputSchema?.type !== 'object' ||
      !sameNames(inputSchema.required ?? [], fields) ||
      !sameNames(Object.keys(inputSchema.properties ?? {}), fields) ||
      fields.some((key) => key !== 'file' && inputSchema.properties[key]?.type !== 'string')
    ) {
      throw new Error(`Check the description and input schema for ${name}.`);
    }
    if (
      annotations?.readOnlyHint !== readOnly ||
      typeof annotations.destructiveHint !== 'boolean' ||
      (readOnly && annotations.destructiveHint) ||
      annotations.openWorldHint !== (name === 'start_workbook_import')
    ) {
      throw new Error(`Check the declared effects for ${name}.`);
    }
    if (name === 'start_workbook_import') checkWorkbook(tool);
  }
}

if (import.meta.main) {
  try {
    if (process.argv.length !== 3)
      throw new Error('Usage: node scripts/chatgpt/check-tools.mjs TOOLS_LIST.json');
    checkTools(JSON.parse(readFileSync(process.argv[2], 'utf8')));
    console.log('Tricia Cloud tool names, inputs and declared effects match the plugin.');
  } catch (error) {
    console.error(
      error.constructor === Error && !error.code
        ? error.message
        : 'Could not read the tool catalog.',
    );
    process.exitCode = 1;
  }
}
