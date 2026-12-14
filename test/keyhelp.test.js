import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanKey, looksLikeKey, checkGeminiKey, keyCheckMessage } from '../js/keyhelp.js';

const KEY = 'AIza' + 'x'.repeat(35);

test('cleanKey strips spaces, quotes and line breaks people paste', () => {
  assert.equal(cleanKey(` "${KEY}"\n`), KEY);
});

test('looksLikeKey rejects junk before calling Google', () => {
  assert.ok(looksLikeKey(KEY));
  assert.ok(looksLikeKey('AQ.' + 'Ab3_-x'.repeat(8)), 'newer AQ. keys');
  assert.ok(!looksLikeKey('hello'));
  assert.ok(!looksLikeKey(''));
});

test('checkGeminiKey maps Google answers to plain results', async () => {
  const fake = (status) => async () => ({ ok: status === 200, status });
  assert.equal(await checkGeminiKey(KEY, fake(200)), 'ok');
  assert.equal(await checkGeminiKey(KEY, fake(400)), 'bad');
  assert.equal(await checkGeminiKey(KEY, fake(403)), 'bad');
  assert.equal(await checkGeminiKey(KEY, fake(429)), 'quota');
  assert.equal(await checkGeminiKey(KEY, async () => { throw new Error('offline'); }), 'network');
  assert.equal(await checkGeminiKey('nope', fake(200)), 'shape');
});

test('checkGeminiKey sends the key in a header, never in the URL', async () => {
  let seen;
  await checkGeminiKey(KEY, async (url, opts) => { seen = { url, opts }; return { ok: true, status: 200 }; });
  assert.ok(!seen.url.includes(KEY));
  assert.equal(seen.opts.headers['x-goog-api-key'], KEY);
});

test('every result has a message', () => {
  for (const r of ['ok', 'shape', 'bad', 'quota', 'network']) assert.ok(keyCheckMessage(r).length > 10);
});
