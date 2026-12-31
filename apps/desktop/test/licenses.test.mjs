import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

// The installer bundles app/build/** only, so the licence files must be in the build output.
const read = (name) => readFileSync(new URL(`../build/licenses/${name}`, import.meta.url), 'utf8');

describe('bundled licences', () => {
  it("ships Tricia's LICENSE in the build output", () => {
    assert.match(read('LICENSE'), /MIT License/);
  });
  it("ships the builder snapshot's original MIT notice", () => {
    assert.equal(
      read('SMRT-LICENSE'),
      readFileSync(new URL('../builder/LICENSE', import.meta.url), 'utf8'),
    );
  });
  it('ships the third-party notices in the build output', () => {
    const notices = read('THIRD_PARTY_NOTICES.md');
    assert.match(notices, /Third-party notices/);
    assert.match(notices, /\| gsap\s+\|/);
  });
});
