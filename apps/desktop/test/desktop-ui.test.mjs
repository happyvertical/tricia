import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { describeUpdate, SUPPORT_PAGE_JS } from '../src/desktop-ui.js';

describe('support page update status', () => {
  it('describes every status in plain language', () => {
    assert.match(describeUpdate({ currentVersion: '0.1.0', status: 'up_to_date' }), /up to date/);
    assert.match(
      describeUpdate({
        currentVersion: '0.1.0',
        status: 'update_available',
        latestVersion: '0.2.0',
      }),
      /update available: version 0\.2\.0/,
    );
    assert.match(describeUpdate({ currentVersion: '0.1.0', status: 'unknown' }), /could not reach/);
    assert.match(
      describeUpdate({ currentVersion: '0.1.0', status: 'not_checked' }),
      /not checked yet/,
    );
    assert.equal(describeUpdate(null), 'Update status unavailable.');
    assert.doesNotMatch(
      describeUpdate({ currentVersion: '0.1.0', status: 'up_to_date' }),
      /not_checked|status:/,
    );
  });

  it('serves a syntactically valid script that checks on load and hides the form without a relay', () => {
    assert.doesNotThrow(() => new Function(SUPPORT_PAGE_JS));
    assert.match(SUPPORT_PAGE_JS, /function describeUpdate/);
    assert.match(SUPPORT_PAGE_JS, /runUpdateCheck\(\)/);
    assert.match(SUPPORT_PAGE_JS, /setRelayAvailable\(false\)/);
  });
});
