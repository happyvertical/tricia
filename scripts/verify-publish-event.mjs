import { appendFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function verifyPublishWorkflowRun(event, repository) {
  const workflowRun = event?.workflow_run;
  if (!workflowRun) {
    throw new Error('A workflow_run event is required to publish a container.');
  }
  if (workflowRun.conclusion !== 'success') {
    throw new Error('Container publication requires a successful CI workflow run.');
  }
  if (workflowRun.event !== 'push') {
    throw new Error('Container publication only accepts CI runs created by a push.');
  }
  if (workflowRun.head_branch !== 'main') {
    throw new Error('Container publication only accepts CI runs for main.');
  }
  if (workflowRun.head_repository?.full_name !== repository) {
    throw new Error('Container publication requires a CI run from this repository.');
  }
  if (typeof workflowRun.head_sha !== 'string' || workflowRun.head_sha.length === 0) {
    throw new Error('Container publication requires the CI run head SHA.');
  }

  return workflowRun.head_sha;
}

function main() {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  const repository = process.env.GITHUB_REPOSITORY;
  if (!eventPath || !repository) {
    throw new Error('GITHUB_EVENT_PATH and GITHUB_REPOSITORY are required.');
  }

  const headSha = verifyPublishWorkflowRun(JSON.parse(readFileSync(eventPath, 'utf8')), repository);
  const outputPath = process.env.GITHUB_OUTPUT;
  if (outputPath) {
    appendFileSync(outputPath, `head-sha=${headSha}\n`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
