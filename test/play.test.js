// Checks the Google Play files (privacy page, Bubblewrap config, store graphics). Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const REPO = 'hot-take-check';
const ORIGIN = 'https://wheelereli94-blip.github.io';

function pngSize(p) {
  const b = readFileSync(join(ROOT, p));
  assert.equal(b.toString('latin1', 1, 4), 'PNG', `${p} is a PNG`);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

test('privacy page exists, is linked from the footer and is precached', () => {
  const page = read('privacy.html');
  assert.match(page, /Effective date: December 11, 2026/);
  assert.match(page, /mailto:info@by5\.app/);
  assert.match(page, /https:\/\/ai\.google\.dev\/gemini-api\/terms/);
  assert.match(page, /https:\/\/policies\.google\.com\/privacy/);
  assert.match(page, /<link rel="stylesheet" href="styles\.css">/);
  assert.doesNotMatch(page, /<script/);
  assert.match(read('index.html'), /<a href="privacy\.html">Privacy/);
  assert.ok(read('sw.js').includes("'privacy.html'"), 'privacy.html is in the service worker list');
});

test('Bubblewrap config points at the live site', () => {
  const t = JSON.parse(read('android/twa-manifest.json'));
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(t.packageId, `app.by5.${REPO.replace(/-/g, '')}`);
  assert.equal(t.host, 'wheelereli94-blip.github.io');
  assert.equal(t.startUrl, `/${REPO}/`);
  assert.equal(t.fullScopeUrl, `${ORIGIN}/${REPO}/`);
  assert.equal(t.webManifestUrl, `${ORIGIN}/${REPO}/manifest.webmanifest`);
  for (const k of ['iconUrl', 'maskableIconUrl']) {
    assert.ok(t[k].startsWith(`${ORIGIN}/${REPO}/icons/`), k);
    assert.ok(existsSync(join(ROOT, t[k].slice(`${ORIGIN}/${REPO}/`.length))), `${k} file exists`);
  }
  assert.equal(t.name, m.name);
  assert.ok(t.launcherName.length <= 12);
  assert.equal(t.themeColor.toLowerCase(), m.theme_color.toLowerCase());
  assert.equal(t.backgroundColor.toLowerCase(), m.background_color.toLowerCase());
  assert.equal(t.display, 'standalone');
  assert.equal(t.orientation, 'portrait');
  assert.equal(t.fallbackType, 'customtabs');
  assert.equal(t.enableNotifications, false);
  assert.equal(t.appVersion, '1.0.0');
  assert.equal(t.appVersionCode, 1);
  assert.deepEqual(t.signingKey, { path: './android.keystore', alias: 'android' });
  assert.deepEqual(t.fingerprints, []);
  assert.ok(!existsSync(join(ROOT, 'android/android.keystore')), 'no signing key in the repo');
  assert.match(read('android/.gitignore'), /\*\.keystore/);
});

test('store graphics have the sizes Google Play asks for', () => {
  assert.deepEqual(pngSize('play/icon-512.png'), [512, 512]);
  assert.deepEqual(pngSize('play/feature-graphic.png'), [1024, 500]);
  assert.ok(existsSync(join(ROOT, 'play/listing.md')));
});
