import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const workflowDirectory = new URL('../.github/workflows/', import.meta.url);
const desktopWorkflow = readFileSync(new URL('desktop.yml', workflowDirectory), 'utf8');
const releaseDispatch = "github.event_name == 'workflow_dispatch' && inputs.release";
const smrtWorkflow = 'happyvertical/smrt/.github/workflows/desktop-consumer-build.yml';
const reviewedPin = '5bf61ceed75af91537694a94674cca0373d1e653';

test('GitHub workflows select Ubuntu locally and use only the reviewed SMRT workflow pin', () => {
  const reusableCalls = [];
  for (const filename of readdirSync(workflowDirectory).filter((name) => /\.ya?ml$/.test(name))) {
    const workflow = readFileSync(new URL(filename, workflowDirectory), 'utf8');
    for (const [, runner] of workflow.matchAll(
      /^[ \t]+['"]?runs-on['"]?[ \t]*:[ \t]*([^\r\n]*)/gm,
    )) {
      assert.equal(
        runner.trim(),
        'ubuntu-latest',
        `${filename} must use an approved runner selector`,
      );
    }
    for (const [, call] of workflow.matchAll(/^ {4}['"]?uses['"]?[ \t]*:[ \t]*(\S+)/gm)) {
      reusableCalls.push({ filename, call });
    }
  }
  assert.deepEqual(reusableCalls, [
    { filename: 'desktop.yml', call: `${smrtWorkflow}@${reviewedPin}` },
  ]);
});

test('a signed release stops before invoking the reusable build or uploading installer aliases', () => {
  const [, guard] =
    desktopWorkflow.match(/^ {2}release-capacity:\n([\s\S]*?)(?=^ {2}desktop:)/m) ?? [];
  assert.ok(guard, 'desktop release needs a capacity gate');
  assert.doesNotMatch(desktopWorkflow, /^\s+id-token:\s*write$/m);
  assert.ok(guard.includes(`if: ${releaseDispatch}`), 'gate must fail for every signed dispatch');
  const [, script] = guard.match(/^ {8}run: \|\n((?: {10}.*\n)+)/m) ?? [];
  assert.ok(script, 'capacity failure must be executable');
  const result = spawnSync('bash', ['-e', '-c', script], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /::error::.*qualify.*Nomad/i);

  assert.match(
    desktopWorkflow,
    /^ {2}desktop:\n {4}needs: release-capacity\n {4}if: \$\{\{ !cancelled\(\) && \(needs\.release-capacity\.result == 'success' \|\| !inputs\.release\) \}\}$/m,
  );
  assert.match(desktopWorkflow, /^ {2}stable-names:\n {4}needs: desktop\n/m);
  assert.ok(
    desktopWorkflow.includes(`if: ${releaseDispatch} && needs.desktop.result == 'success'`),
    'alias uploads must require a signed dispatch and successful reusable build',
  );
});

test('the desktop build uses Linux for verification and preserves all release targets', () => {
  const linux = 'x86_64-unknown-linux-gnu';
  const platforms = `aarch64-apple-darwin,${linux},x86_64-pc-windows-gnu`;
  assert.ok(
    desktopWorkflow.includes(`targets: \${{ ${releaseDispatch} && '${platforms}' || '${linux}' }}`),
  );
  assert.ok(desktopWorkflow.includes(`release: \${{ ${releaseDispatch} }}`));
});

test('installer alias uploads start only after all release installers have been staged', (t) => {
  const [, script] =
    desktopWorkflow.split(/^ {2}stable-names:$/m)[1].match(/^ {8}run: \|\n((?: {10}.*\n)+)/m) ?? [];
  assert.ok(script, 'alias upload script must be executable');

  const tmp = mkdtempSync(join(tmpdir(), 'tricia-alias-test-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const ghStub = `
    gh() {
      case "$2" in
        download)
          if [[ "$MISSING_WINDOWS" == 1 && "$5" == *windows* ]]; then return 1; fi
          filename="$(printf '%s' "$5" | tr '*' '1')"
          touch "$7/$filename"
          ;;
        upload)
          shift 3
          for asset in "$@"; do
            if [[ "$asset" != --clobber ]]; then basename "$asset"; fi
          done
          ;;
        *) return 2 ;;
      esac
    }
  `;
  const command = ghStub + script.replace(/^ {10}/gm, '');
  const run = (missingWindows) =>
    spawnSync('bash', ['-c', command], {
      env: { ...process.env, TMPDIR: tmp, MISSING_WINDOWS: missingWindows },
      encoding: 'utf8',
    });

  const complete = run('0');
  assert.equal(complete.status, 0, complete.stderr);
  assert.equal(
    complete.stdout.trim(),
    'Tricia-macos-arm64.dmg\nTricia-linux-x64.deb\nTricia-windows-x64-setup.exe',
  );

  const incomplete = run('1');
  assert.equal(incomplete.status, 1);
  assert.equal(incomplete.stdout, '', 'a missing installer must block every alias upload');
});
