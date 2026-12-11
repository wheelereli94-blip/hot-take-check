// Tests for the anonymous usage stats (js/track.js) and error categories (js/errors.js).
// Same file in every free BY5 tool. Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../js/config.js';
import {
  EVENTS, DAILY_CAP, sanitizeProps, countBucket, cleanUrl, referrerDomain, readUtm, firstTouchUtm,
  widthBucket, detectPlatform, trackingAllowed, redact, sourceLine, bumpDaily, buildEvent, buildRequest,
  shareMethod, STORE,
} from '../js/track.js';
import { errorCategory, friendlyError, ERROR_CATEGORIES } from '../js/errors.js';

const CTX = {
  app: CONFIG.app, version: CONFIG.version, distinctId: '0f8fad5b-d9cb-469f-a165-70867728950e',
  url: `${CONFIG.url}?utm_source=x&secret=1#totals`, referrer: 'https://www.google.com/search?q=private+words',
  utm: { utm_source: 'news', utm_campaign: 'dec' }, platform: 'web', width: 390, language: 'en-US', embed: false,
  now: Date.UTC(2026, 11, 11, 12, 0, 0),
};

// Anything that would mean content or personal data got into an event.
const FORBIDDEN = ['$ip', 'email', 'name', 'text', 'prompt', 'caption', 'api_key', 'key', 'vendor', 'amount', 'total', 'location', 'photo', 'file', 'document', 'summary'];

test('config has one place for the PostHog host and public key, and ads start off', () => {
  assert.equal(CONFIG.analytics.host, 'https://us.i.posthog.com');
  assert.match(CONFIG.analytics.key, /^phc_[A-Za-z0-9]{20,}$/);
  assert.equal(CONFIG.ads.enabled, false);
  assert.match(CONFIG.url, new RegExp(`^https://wheelereli94-blip\\.github\\.io/${CONFIG.app}/$`));
  assert.match(CONFIG.version, /^\d+\.\d+\.\d+$/);
});

test('event list stays small (free PostHog allowance is shared with BY5)', () => {
  assert.deepEqual([...EVENTS].sort(), [
    '$exception', 'app_opened', 'by5_link_clicked', 'embed_loaded', 'feature_used', 'first_result', 'install_prompt_shown',
    'installed', 'key_saved', 'report_clicked', 'result_created', 'result_failed', 'result_shared', 'webhook_sent',
  ]);
  assert.equal(DAILY_CAP, 200);
});

test('storage keys use the <app>- prefix', () => {
  assert.equal(STORE.id, `${CONFIG.app}-anon-id`);
  assert.equal(STORE.pref, `${CONFIG.app}-analytics`);
});

test('buildEvent: PostHog shape with coarse properties only', () => {
  const e = buildEvent('result_created', { success: true, mode: 'photo', count: countBucket(3) }, CTX);
  assert.deepEqual(Object.keys(e).sort(), ['distinct_id', 'event', 'properties', 'timestamp']);
  assert.equal(e.event, 'result_created');
  assert.equal(e.distinct_id, CTX.distinctId);
  assert.equal(e.timestamp, '2026-12-11T12:00:00.000Z');
  const p = e.properties;
  assert.equal(p.app, CONFIG.app);
  assert.equal(p.app_version, CONFIG.version);
  assert.equal(p.$current_url, CONFIG.url, 'no query or hash');
  assert.equal(p.$referrer, 'www.google.com', 'referrer is a domain only');
  assert.equal(p.$geoip_disable, true);
  assert.equal(p.$process_person_profile, false);
  assert.equal(p.platform, 'web');
  assert.equal(p.screen, 'xs');
  assert.equal(p.language, 'en-US');
  assert.equal(p.utm_source, 'news');
  assert.equal(p.count, '2-5');
  assert.equal(p.mode, 'photo');
  for (const k of FORBIDDEN) assert.ok(!(k in p), `${k} must never be sent`);
  assert.doesNotMatch(JSON.stringify(e), /private|secret|totals/);
});

test('sanitizeProps drops free text, content fields, amounts and odd values', () => {
  const out = sanitizeProps({
    method: 'native', success: false, count: 7, heat: 100, big: 101, amount: '12.50', total_cents: 1250,
    vendor: 'Corner Hardware', text: 'my lease says', caption: 'Look at this', email: 'user@example.com', api_key: 'AIzaSyA1234567890abcdefghijk',
    error: 'bad_key', note: 'two words', neg: -1, frac: 1.5, obj: { a: 1 }, BadKey: 'x', file_name: 'a.pdf', photo: 'x',
  });
  assert.deepEqual(out, { method: 'native', success: false, count: 7, heat: 100, error: 'bad_key' });
  assert.deepEqual(sanitizeProps(null), {});
});

test('countBucket groups numbers', () => {
  assert.deepEqual([0, 1, 2, 5, 6, 10, 11, 25, 26, 50, 51, 9999, NaN].map(countBucket),
    ['0', '1', '2-5', '2-5', '6-10', '6-10', '11-25', '11-25', '26-50', '26-50', '51+', '51+', '0']);
});

test('cleanUrl strips query and hash; referrerDomain keeps only the host', () => {
  assert.equal(cleanUrl('https://wheelereli94-blip.github.io/x/index.html?embed=1&utm_source=a#settings'), 'https://wheelereli94-blip.github.io/x/index.html');
  assert.equal(cleanUrl('file:///home/me/index.html'), '');
  assert.equal(cleanUrl('not a url'), '');
  assert.equal(referrerDomain('https://Example.com/path?q=1'), 'example.com');
  assert.equal(referrerDomain('android-app://app.by5.receiptbox/'), 'app.by5.receiptbox');
  assert.equal(referrerDomain(''), '');
});

test('utm tags: read, cleaned, and first touch wins', () => {
  const u = readUtm('?utm_source=fb&utm_medium=social&utm_campaign=<script>&utm_content=a%20b&x=1');
  assert.deepEqual(u, { utm_source: 'fb', utm_medium: 'social', utm_campaign: 'script', utm_content: 'a b' });
  assert.deepEqual(readUtm(''), {});
  assert.deepEqual(firstTouchUtm({ utm_source: 'first' }, { utm_source: 'second' }), { utm_source: 'first' });
  assert.deepEqual(firstTouchUtm(null, { utm_source: 'second' }), { utm_source: 'second' });
  assert.deepEqual(firstTouchUtm({}, {}), {});
});

test('platform and width buckets', () => {
  assert.equal(detectPlatform({ referrer: 'android-app://app.by5.x/' }), 'twa');
  assert.equal(detectPlatform({ remembered: 'twa' }), 'twa');
  assert.equal(detectPlatform({ standalone: true }), 'installed');
  assert.equal(detectPlatform({}), 'web');
  assert.deepEqual([300, 500, 1000, 1600, 0].map(widthBucket), ['xs', 'sm', 'md', 'lg', 'unknown']);
});

test('opt-outs: Global Privacy Control, the switch, blank key, localhost and files', () => {
  const ok = { key: 'phc_x', gpc: false, optOut: false, hostname: 'wheelereli94-blip.github.io', protocol: 'https:' };
  assert.equal(trackingAllowed(ok), true);
  assert.equal(trackingAllowed({ ...ok, gpc: true }), false);
  assert.equal(trackingAllowed({ ...ok, optOut: true }), false);
  assert.equal(trackingAllowed({ ...ok, key: '' }), false);
  assert.equal(trackingAllowed({ ...ok, key: '   ' }), false);
  for (const hostname of ['localhost', '127.0.0.1', '[::1]', 'my-pc.local', '']) assert.equal(trackingAllowed({ ...ok, hostname }), false, hostname);
  assert.equal(trackingAllowed({ ...ok, protocol: 'file:' }), false);
  assert.equal(trackingAllowed(), false);
});

test('redact removes keys, emails, long numbers and URL queries, and caps length', () => {
  const r = redact('Failed AIzaSyA1234567890abcdefghijklmnop for someone@example.com at https://x.com/a?token=abc#h card 4111 1111 1111 1111 id 0123456789abcdef0123456789abcdef');
  assert.doesNotMatch(r, /AIza|someone@|token=|4111|0123456789abcdef/);
  assert.match(r, /\[key\]/);
  assert.match(r, /\[email\]/);
  assert.match(r, /https:\/\/x\.com\/a/);
  assert.match(r, /\[number\]/);
  assert.ok(redact('x'.repeat(500)).length <= 200);
  assert.equal(redact('TypeError: a is undefined'), 'TypeError: a is undefined');
  assert.equal(sourceLine('https://wheelereli94-blip.github.io/x/js/app.js?v=2', 41), 'app.js:41');
  assert.equal(sourceLine('', 3), '');
});

test('$exception events carry type, cleaned message and file:line only', () => {
  const e = buildEvent('$exception', { type: 'TypeError', message: 'oops for user@example.org', source: 'app.js:9', stack: 'secret' }, CTX);
  assert.equal(e.properties.$exception_type, 'TypeError');
  assert.equal(e.properties.$exception_message, 'oops for [email]');
  assert.equal(e.properties.$exception_source, 'app.js:9');
  assert.ok(!('stack' in e.properties));
});

test('daily cap: 200 events per device per day, then nothing until tomorrow', () => {
  let stored = null;
  let allowed = 0;
  for (let i = 0; i < 250; i += 1) {
    const r = bumpDaily(stored, '2026-12-11');
    stored = r.stored;
    if (r.allowed) allowed += 1;
  }
  assert.equal(allowed, 200);
  assert.equal(bumpDaily(stored, '2026-12-12').allowed, true);
  assert.equal(bumpDaily('garbage', '2026-12-11').count, 1);
});

test('buildRequest: single event to /i/v0/e/, batches to /batch/, with the public key', () => {
  const one = buildEvent('app_opened', {}, CTX);
  const r1 = buildRequest([one], { host: 'https://us.i.posthog.com/', key: 'phc_test' });
  assert.equal(r1.url, 'https://us.i.posthog.com/i/v0/e/');
  const b1 = JSON.parse(r1.body);
  assert.deepEqual(Object.keys(b1).sort(), ['api_key', 'distinct_id', 'event', 'properties', 'timestamp']);
  assert.equal(b1.api_key, 'phc_test');
  const r2 = buildRequest([one, one], { host: 'https://us.i.posthog.com', key: 'phc_test' });
  assert.equal(r2.url, 'https://us.i.posthog.com/batch/');
  assert.equal(JSON.parse(r2.body).batch.length, 2);
});

test('shareMethod maps share outcomes', () => {
  assert.equal(shareMethod('shared'), 'native');
  assert.equal(shareMethod('copied'), 'copy');
  assert.equal(shareMethod('downloaded'), 'download');
  assert.equal(shareMethod('cancelled'), '');
  assert.equal(shareMethod('failed'), '');
});

test('errorCategory sorts errors from every tool into a few categories', () => {
  assert.equal(errorCategory({ kind: 'bad-key' }), 'bad_key');
  assert.equal(errorCategory({ kind: 'key' }), 'bad_key');
  assert.equal(errorCategory({ code: 'http-429' }), 'quota');
  assert.equal(errorCategory({ kind: 'rate-limit' }), 'quota');
  assert.equal(errorCategory({ kind: 'timeout' }), 'network');
  assert.equal(errorCategory({ kind: 'blocked' }), 'blocked');
  assert.equal(errorCategory({ code: 'bad-json' }), 'parse');
  assert.equal(errorCategory({ code: 'http-503' }), 'server');
  assert.equal(errorCategory({ code: 'no-key' }), 'no_key');
  assert.equal(errorCategory(new Error('Too many requests for now (rate limit). Wait a minute and try again.')), 'quota');
  assert.equal(errorCategory(new Error('Your Gemini key did not work. Check it in Settings.')), 'bad_key');
  assert.equal(errorCategory(new Error('Could not reach Google. Check your internet connection.')), 'network');
  assert.equal(errorCategory(new Error('Google blocked this request.')), 'blocked');
  assert.equal(errorCategory(new Error('???')), 'other');
  assert.equal(errorCategory(null), 'other');
  for (const c of ERROR_CATEGORIES) assert.ok(friendlyError(c).length > 10);
  assert.match(friendlyError('quota'), /rate limit/);
});

// ---------- runtime with a fake browser ----------

function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}

test('runtime: queues, batches, honors the switch, GPC and the daily cap, and forgets', async () => {
  const beacons = [];
  const nav = { language: 'en-US', globalPrivacyControl: false, sendBeacon: (url, body) => { beacons.push({ url, body: JSON.parse(body) }); return true; } };
  const saved = {};
  for (const k of ['localStorage', 'sessionStorage', 'location', 'navigator', 'document', 'window']) saved[k] = Object.getOwnPropertyDescriptor(globalThis, k);
  const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  def('localStorage', fakeStorage());
  def('sessionStorage', fakeStorage());
  def('location', { hostname: 'wheelereli94-blip.github.io', protocol: 'https:', href: `${CONFIG.url}?utm_source=flyer&embed=0#x`, search: '?utm_source=flyer&embed=0' });
  def('navigator', nav);
  def('document', { referrer: '', addEventListener() {}, visibilityState: 'visible' });
  def('window', { matchMedia: () => ({ matches: false }), screen: { width: 1300 }, addEventListener() {} });
  try {
    const t = await import(`../js/track.js?runtime=${Date.now()}`);
    t.track('result_created', { mode: 'x', text: 'never sent' });
    t.track('not_an_event');
    t.flush();
    assert.equal(beacons.length, 1);
    assert.equal(beacons[0].url, 'https://us.i.posthog.com/i/v0/e/');
    const ev = beacons[0].body;
    assert.equal(ev.event, 'result_created');
    assert.equal(ev.properties.$current_url, CONFIG.url);
    assert.equal(ev.properties.utm_source, 'flyer');
    assert.equal(ev.properties.screen, 'lg');
    assert.ok(!('text' in ev.properties));
    const id = localStorage.getItem(`${CONFIG.app}-anon-id`);
    assert.match(id, /^[0-9a-f-]{36}$/);
    assert.equal(ev.distinct_id, id);
    assert.equal(JSON.parse(localStorage.getItem(`${CONFIG.app}-utm`)).utm_source, 'flyer');

    // The switch.
    t.setAnalyticsOn(false);
    assert.equal(localStorage.getItem(`${CONFIG.app}-analytics`), 'off');
    t.track('key_saved'); t.flush();
    assert.equal(beacons.length, 1);
    t.setAnalyticsOn(true);

    // Global Privacy Control.
    nav.globalPrivacyControl = true;
    t.track('key_saved'); t.flush();
    assert.equal(beacons.length, 1);
    nav.globalPrivacyControl = false;

    // Batches of 20 and a cap of 200 a day (1 already used today).
    for (let i = 0; i < 260; i += 1) t.track('result_shared', { method: 'copy' });
    t.flush();
    const sent = beacons.slice(1).reduce((n, b) => n + (b.body.batch ? b.body.batch.length : 1), 0);
    assert.equal(sent, 199);
    assert.ok(beacons.slice(1).every((b) => !b.body.batch || b.body.batch.length <= 20));
    assert.ok(beacons.slice(1).some((b) => b.url.endsWith('/batch/')));

    // Errors are capped at 5 per session.
    localStorage.removeItem(`${CONFIG.app}-analytics-day`);
    const before = beacons.length;
    for (let i = 0; i < 8; i += 1) t.trackError('TypeError', `bad ${i} AIzaSyA1234567890abcdefghijk`, 'app.js:1');
    t.flush();
    const errs = beacons.slice(before).flatMap((b) => (b.body.batch ? b.body.batch : [b.body]));
    assert.equal(errs.length, 5);
    assert.ok(errs.every((e) => e.event === '$exception' && !/AIza/.test(e.properties.$exception_message)));

    // Forget.
    t.forgetTracking();
    assert.equal(localStorage.getItem(`${CONFIG.app}-anon-id`), null);
    assert.equal(localStorage.getItem(`${CONFIG.app}-utm`), null);
  } finally {
    for (const [k, d] of Object.entries(saved)) {
      if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k];
    }
  }
});
