import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const exists = (p) => existsSync(new URL(`../${p}`, import.meta.url));

test('manifest installs from the app folder and accepts shares', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.start_url, './');
  assert.equal(m.scope, './');
  assert.equal(m.display, 'standalone');
  assert.ok(m.name && m.short_name);
  for (const icon of m.icons) {
    assert.ok(!icon.src.startsWith('/'), `${icon.src} should be relative`);
    assert.ok(exists(icon.src), `${icon.src} missing`);
  }
  assert.ok(m.icons.some((i) => i.sizes === '192x192'));
  assert.ok(m.icons.some((i) => i.sizes === '512x512'));
  assert.equal(m.share_target.action, './');
  assert.equal(m.share_target.method, 'GET');
  assert.deepEqual(m.share_target.params, { title: 'title', text: 'text', url: 'url' });
});

test('service worker precaches existing files by relative path and skips Gemini', () => {
  const sw = read('sw.js');
  const shell = JSON.parse(/const SHELL = (\[[\s\S]*?\]);/.exec(sw)[1].replace(/'/g, '"').replace(/,\s*\]/, ']'));
  assert.ok(shell.includes('./'));
  for (const p of shell) {
    assert.ok(!p.startsWith('/'), `${p} should be relative`);
    if (p !== './') assert.ok(exists(p), `${p} missing`);
  }
  assert.match(sw, /const VERSION = 'htc-v\d+'/);
  assert.match(sw, /generativelanguage\.googleapis\.com'\) return;/);
});

test('page links the manifest, previews and every element the app uses', () => {
  const html = read('index.html');
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/);
  assert.match(html, /property="og:image" content="https:\/\/[^"]+\/og-image\.png"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.ok(exists('og-image.png'));
  assert.match(html, /href="https:\/\/by5\.app\/\?utm_source=hot-take-check[^"]*" target="_blank" rel="noopener">Made with BY5</);
  const ids = [...read('js/app.js').matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1]);
  assert.ok(ids.length > 20);
  for (const id of ids) assert.match(html, new RegExp(`id="${id}"`), `#${id} missing from index.html`);
  assert.match(read('js/app.js'), /serviceWorker\.register\('\.\/sw\.js'/);
});
