// The service worker stores only the start page as the app shell, so privacy.html and embed.html
// never replace it in the offline cache.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function loadSw() {
  const sandbox = {
    self: { addEventListener: () => {}, location: { origin: 'https://example.github.io', href: 'https://example.github.io/hot-take-check/sw.js' } },
    URL, caches: {}, fetch: () => {},
    module: { exports: {} },
  };
  vm.runInNewContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), sandbox, { filename: 'sw.js' });
  return sandbox.module.exports;
}

test('only the start page is cached as the app shell', () => {
  const { navCacheKey } = loadSw();
  const scope = 'https://example.github.io/hot-take-check/';
  assert.equal(navCacheKey(scope, scope), scope);
  assert.equal(navCacheKey(`${scope}?claim=hello&utm_source=share`, scope), scope);
  assert.equal(navCacheKey(`${scope}index.html`, scope), scope);
  assert.equal(navCacheKey(`${scope}privacy.html`, scope), `${scope}privacy.html`);
  assert.equal(navCacheKey(`${scope}embed.html?x=1`, scope), `${scope}embed.html`);
});
