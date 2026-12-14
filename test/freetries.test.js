import test from 'node:test';
import assert from 'node:assert/strict';
import { FREE_KEY, toFreeTries, keyOrFreeTries, freeTriesOn } from '../js/freetries.js';
import { CONFIG } from '../js/config.js';

test('toFreeTries drops the key header and names the tool', () => {
  const r = toFreeTries('https://generativelanguage.googleapis.com/v1beta/models/m:generateContent',
    { method: 'POST', headers: { 'x-goog-api-key': FREE_KEY, 'Content-Type': 'application/json' } }, 'https://free.example/', 'tool-x');
  assert.equal(r.url, 'https://free.example/v1beta/models/m:generateContent');
  assert.equal(r.init.headers['x-goog-api-key'], undefined);
  assert.equal(r.init.headers['x-by5-tool'], 'tool-x');
  assert.equal(r.init.method, 'POST');
});

test('own key always wins; stand-in only when free tries are on', () => {
  assert.equal(keyOrFreeTries(' mykey '), 'mykey');
  assert.equal(keyOrFreeTries(''), freeTriesOn() ? FREE_KEY : '');
  assert.equal(freeTriesOn(), Boolean(CONFIG.freeTriesUrl));
});
