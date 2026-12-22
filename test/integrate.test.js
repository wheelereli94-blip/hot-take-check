// Tests for embed mode, the webhook, referral links and BY5 link stats.
// Same file in every free BY5 tool. Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONFIG } from '../js/config.js';
import * as embed from '../js/embed.js';
const { isEmbedMode, embedMessage, iframeSnippet, MESSAGE_SOURCE } = embed;
import { cleanWebhookUrl, webhookPayload, sendWebhook, scrubKeys } from '../js/webhook.js';
import { referralUrl, isReferralUrl } from '../js/referral.js';
import { by5LinkInfo } from '../js/extras.js';
import { shouldOnboard } from '../js/onboarding.js';

test('embed mode turns on only with ?embed=1', () => {
  assert.equal(isEmbedMode('?embed=1'), true);
  assert.equal(isEmbedMode('?a=b&embed=1'), true);
  assert.equal(isEmbedMode('?embed=0'), false);
  assert.equal(isEmbedMode(''), false);
});

test('embed messages carry only coarse summary fields', () => {
  const m = embedMessage(CONFIG.app, 'result', { height: 812.4, summary: { count: '2-5', success: true, text: 'secret words', amount: '12.00', flags: 3 } });
  assert.deepEqual(m, { source: MESSAGE_SOURCE, app: CONFIG.app, type: 'result', height: 812, summary: { count: '2-5', success: true, flags: 3 } });
  assert.deepEqual(embedMessage('x', 'ready'), { source: 'by5-tool', app: 'x', type: 'ready' });
});

test('embed mode has no "Powered by BY5" link in this tool', () => {
  assert.equal(embed.poweredByUrl, undefined);
  assert.doesNotMatch(readFileSync(new URL('../js/embed.js', import.meta.url), 'utf8'), /by5-link|powered-by/);
});

test('iframe snippet', () => {
  assert.equal(iframeSnippet(CONFIG.url, 'Tool <x>'),
    `<iframe src="${CONFIG.url}?embed=1" loading="lazy" style="width:100%;border:0;min-height:640px" title="Tool x"></iframe>`);
});

test('webhook address must be a full https address', () => {
  assert.equal(cleanWebhookUrl(' https://hooks.example.com/abc?x=1 '), 'https://hooks.example.com/abc?x=1');
  for (const bad of ['', 'http://hooks.example.com/a', 'ftp://x.com', 'https://localhost/a', 'https://user:secret@example.com/a', 'https://intranet/a', 'javascript:alert(1)', 'https://x.com/a b', 'not a url', `https://x.com/${'a'.repeat(2100)}`, 'https://x.com/?k=AIzaSyA1234567890abcdefghijk']) {
    assert.equal(cleanWebhookUrl(bad), null, bad);
  }
});

test('webhook payload: app, version, time and the result, never a key', () => {
  const p = webhookPayload({ app: CONFIG.app, version: CONFIG.version, now: Date.UTC(2026, 11, 11), result: { a: 1, apiKey: 'AIzaSyA1234567890abcdefghijk', note: 'key AIzaSyA1234567890abcdefghijk', list: ['x', { key: 'k' }], fn: () => 1 } });
  assert.deepEqual(p, { app: CONFIG.app, version: CONFIG.version, created_at: '2026-12-11T00:00:00.000Z', result: { a: 1, note: 'key [removed]', list: ['x', {}], fn: null } });
  assert.equal(webhookPayload({ app: 'a', version: '1', result: {}, test: true }).test, true);
  assert.deepEqual(scrubKeys('plain'), 'plain');
});

test('sendWebhook posts JSON, falls back to no-cors, and refuses bad addresses', async () => {
  const calls = [];
  const ok = await sendWebhook('https://hooks.example.com/a', { a: 1 }, async (url, init) => { calls.push({ url, init }); return { ok: true, status: 200 }; });
  assert.deepEqual(ok, { ok: true, mode: 'cors', status: 200 });
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(calls[0].init.body, '{"a":1}');
  let n = 0;
  const fb = await sendWebhook('https://hooks.example.com/a', { a: 1 }, async (url, init) => { n += 1; if (init.mode === 'cors') throw new TypeError('Failed to fetch'); return { ok: false, status: 0, type: 'opaque' }; });
  assert.deepEqual(fb, { ok: true, mode: 'no-cors' });
  assert.equal(n, 2);
  const bad = await sendWebhook('http://x.com', {}, async () => { throw new Error('should not be called'); });
  assert.deepEqual(bad, { ok: false, mode: 'invalid' });
  const down = await sendWebhook('https://x.com/a', {}, async () => { throw new TypeError('offline'); });
  assert.deepEqual(down, { ok: false, mode: 'failed' });
});

test('referral links add share utm tags to the public address', () => {
  const u = referralUrl(`${CONFIG.url}?old=1#x`, CONFIG.app);
  assert.equal(u, `${CONFIG.url}?utm_source=share&utm_medium=${CONFIG.app}&utm_campaign=referral`);
  assert.equal(isReferralUrl(u), true);
  assert.equal(isReferralUrl(CONFIG.url), false);
  assert.equal(referralUrl('nope', 'a'), 'nope');
});

test('BY5 link stats read placement and target from the link itself', () => {
  assert.deepEqual(by5LinkInfo('https://by5.app/register?plan=free&utm_content=result'), { placement: 'result', target: 'register' });
  assert.deepEqual(by5LinkInfo('https://by5.app/?utm_content=footer'), { placement: 'footer', target: 'home' });
  assert.deepEqual(by5LinkInfo('https://by5.app/find-a-pro'), { placement: 'other', target: 'find-a-pro' });
  assert.equal(by5LinkInfo('https://example.com/?utm_content=x'), null);
  assert.equal(by5LinkInfo('https://by5.app.evil.com/'), null);
  assert.equal(by5LinkInfo('mailto:info@by5.app'), null);
});

test('"How it works" panel shows until hidden, only without a key', () => {
  const steps = CONFIG.onboarding.steps;
  assert.equal(steps.length, 3);
  assert.equal(shouldOnboard({ alreadySeen: false, hasKey: false, steps }), true);
  assert.equal(shouldOnboard({ alreadySeen: true, hasKey: false, steps }), false);
  assert.equal(shouldOnboard({ alreadySeen: false, hasKey: true, steps }), false);
  assert.equal(shouldOnboard({ alreadySeen: false, hasKey: false, steps: [] }), false);
});

test('nothing covers the app on a first visit: "How it works" is a panel, not a pop-up', () => {
  const src = readFileSync(new URL('../js/onboarding.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /showModal|createElement\('dialog'\)/);
});
