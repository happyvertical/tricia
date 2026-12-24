import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runInNewContext } from 'node:vm';
import {
  describeUpdate,
  SUPPORT_PAGE_JS,
  WIDGET_CSS,
  WIDGET_INJECT_HTML,
  WIDGET_JS,
} from '../src/desktop-ui.js';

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

describe('legacy Support & Privacy link', () => {
  it('exposes a plain link and uses document flow', () => {
    assert.match(
      WIDGET_INJECT_HTML,
      /<a[^>]+href="\/_desktop\/support"[^>]*>Report a problem<\/a>/,
    );
    assert.doesNotMatch(WIDGET_CSS, /position:\s*(fixed|absolute)|z-index/);
  });

  it('mounts after load and reuses the link when the main is replaced', () => {
    const link = { parentElement: null };
    function host() {
      return {
        moves: 0,
        closest: () => null,
        prepend(node) {
          this.moves += 1;
          node.parentElement = this;
        },
        append(node) {
          this.prepend(node);
        },
      };
    }
    const body = host();
    let main = host();
    let shell = null;
    link.parentElement = body;
    const frames = [];
    let load;
    let mutate;
    runInNewContext(WIDGET_JS, {
      document: {
        body,
        readyState: 'loading',
        getElementById: () => shell,
        querySelector: (selector) => (selector === 'main' ? main : link),
      },
      window: {
        addEventListener: (_name, listener) => {
          load = listener;
        },
      },
      MutationObserver: class {
        constructor(listener) {
          mutate = listener;
        }
        observe() {}
      },
      requestAnimationFrame: (callback) => frames.push(callback),
    });
    assert.equal(frames.length, 0);
    load();
    frames.shift()();
    assert.equal(link.parentElement, main);
    shell = host();
    let hydrated = false;
    shell.closest = () => ({ hasAttribute: (name) => name === 'data-motion' && hydrated });
    mutate();
    mutate();
    assert.equal(frames.length, 1);
    frames.shift()();
    assert.equal(link.parentElement, body);
    hydrated = true;
    mutate();
    frames.shift()();
    assert.equal(link.parentElement, shell);
    mutate();
    frames.shift()();
    assert.equal(shell.moves, 1);
    shell = null;
    main = null;
    mutate();
    frames.shift()();
    assert.equal(link.parentElement, body);
  });
});
