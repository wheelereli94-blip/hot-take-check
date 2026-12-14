// Anonymous usage stats for BY5's free tools. The same file is used in every tool.
//
// What it sends: a short list of coarse events (see EVENTS) to PostHog, which processes
// them for BY5. Each event carries a random ID made on this device, the app name and
// version, the page address without its ?query or #hash, the referring site's domain,
// first-visit utm_* tags, the platform (web, installed or Android app), a screen-width
// bucket and the browser language.
//
// What it never sends: files, photos, document text, captions, prompts, AI results,
// the Gemini key, names, emails, amounts, store names or location. Property values must
// be short coarse tokens (no spaces), so free text cannot slip through.
//
// Turned off when: the visitor switches off "Share anonymous usage stats", the browser
// sends Global Privacy Control, the page runs on localhost or from a file, or the key
// in js/config.js is blank. No cookies, no fingerprinting, no session recording,
// no autocapture. Every error is swallowed so stats can never break the app.

import { CONFIG } from './config.js';

export const EVENTS = new Set([
  'app_opened', 'key_saved', 'first_result', 'result_created', 'result_shared', 'result_failed',
  'install_prompt_shown', 'installed', 'by5_link_clicked', 'embed_loaded', 'webhook_sent',
  'report_clicked', 'feature_used', '$exception',
]);
export const DAILY_CAP = 200;
export const FLUSH_AT = 20;
export const FLUSH_DELAY_MS = 15_000;
export const MAX_ERRORS_PER_SESSION = 5;
export const ERROR_MESSAGE_MAX = 200;
export const LIB_NAME = 'by5-free-tools';

// Property names that could only ever hold personal or content data. Never sent.
const FORBIDDEN_KEY = /(^|_)(key|apikey|token|secret|password|email|phone|name|text|prompt|caption|vendor|store|amount|total|price|cents|dollars|location|lat|lng|lon|address|photo|image|file|document|content|message|ip)(_|$)/i;
// A coarse value: a short token with no spaces, like "native", "bad_key" or "2-5".
const TOKEN = /^[a-z0-9][a-z0-9_.:+-]{0,39}$/i;
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0', '']);

// ---------- pure helpers (tested) ----------

/** Keep only safe coarse properties: booleans, small whole numbers and short tokens. */
export function sanitizeProps(props) {
  const out = {};
  if (!props || typeof props !== 'object') return out;
  for (const [k, v] of Object.entries(props)) {
    if (typeof k !== 'string' || !/^[a-z][a-z0-9_]{0,39}$/.test(k) || FORBIDDEN_KEY.test(k)) continue;
    if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100) out[k] = v;
    else if (typeof v === 'string' && TOKEN.test(v)) out[k] = v;
  }
  return out;
}

/** Group a count so exact numbers are never sent: 0, 1, 2-5, 6-10, 11-25, 26-50, 51+. */
export function countBucket(n) {
  const x = Number(n);
  if (!Number.isFinite(x) || x <= 0) return '0';
  if (x < 2) return '1';
  if (x <= 5) return '2-5';
  if (x <= 10) return '6-10';
  if (x <= 25) return '11-25';
  if (x <= 50) return '26-50';
  return '51+';
}

/** Page address with no ?query and no #hash. '' if it isn't a web address. */
export function cleanUrl(href) {
  try {
    const u = new URL(String(href));
    if (!/^https?:$/.test(u.protocol)) return '';
    return `${u.origin}${u.pathname}`;
  } catch {
    return '';
  }
}

/** Just the domain of the referring page, or '' (no path, no query). */
export function referrerDomain(ref) {
  try {
    return ref ? new URL(String(ref)).hostname.toLowerCase() : '';
  } catch {
    return '';
  }
}

/** utm_* tags from a landing page ?query, cleaned to short plain values. */
export function readUtm(search) {
  const out = {};
  let params;
  try { params = new URLSearchParams(String(search || '')); } catch { return out; }
  for (const k of UTM_KEYS) {
    const v = String(params.get(k) || '').replace(/[^A-Za-z0-9_.+~ -]/g, '').trim().slice(0, 64);
    if (v) out[k] = v;
  }
  return out;
}

/** First touch wins: keep the utm tags from the first visit that had any. */
export function firstTouchUtm(stored, current) {
  if (stored && typeof stored === 'object' && Object.keys(stored).length) return stored;
  return current && Object.keys(current).length ? current : {};
}

/** Screen width group instead of an exact size. */
export function widthBucket(w) {
  const x = Number(w);
  if (!Number.isFinite(x) || x <= 0) return 'unknown';
  if (x < 400) return 'xs';
  if (x < 768) return 'sm';
  if (x < 1200) return 'md';
  return 'lg';
}

/** 'twa' when opened by the Android app, 'installed' for a home-screen app, else 'web'. */
export function detectPlatform({ referrer = '', standalone = false, remembered = '' } = {}) {
  if (remembered === 'twa' || String(referrer).startsWith('android-app://')) return 'twa';
  return standalone ? 'installed' : 'web';
}

/** True only when every switch allows stats. */
export function trackingAllowed({ key, gpc, optOut, hostname, protocol } = {}) {
  if (!String(key || '').trim()) return false;
  if (gpc === true || optOut === true) return false;
  if (protocol && !/^https?:$/.test(protocol)) return false;
  const host = String(hostname || '').toLowerCase();
  if (LOCAL_HOSTS.has(host) || host.endsWith('.local') || host.endsWith('.localhost')) return false;
  return true;
}

/** Blank out keys, emails, long numbers and URL queries, keep file:line, cap the length. */
export function redact(message, max = ERROR_MESSAGE_MAX) {
  let s = String(message ?? '');
  s = s.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[key]');
  s = s.replace(/\b(phc|sk|pk|ghp|gho|xox[abp])[-_][0-9A-Za-z_-]{8,}/g, '[key]');
  s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]');
  s = s.replace(/(https?:\/\/[^\s?#'"]*)[?#][^\s'")]*/g, '$1');
  s = s.replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[id]');
  s = s.replace(/\d[\d ,.-]{5,}\d/g, '[number]');
  s = s.replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** 'app.js:12' from a script address and line number. */
export function sourceLine(filename, lineno) {
  const file = cleanUrl(filename).split('/').pop() || '';
  if (!file) return '';
  const line = Number.isInteger(lineno) && lineno > 0 ? `:${lineno}` : '';
  return `${file}${line}`;
}

/** Daily counter. Returns { day, count, allowed } and the new stored string. */
export function bumpDaily(stored, today, cap = DAILY_CAP) {
  let day = today;
  let count = 0;
  try {
    const s = JSON.parse(stored || 'null');
    if (s && s.d === today && Number.isInteger(s.n)) count = s.n;
  } catch { /* start over */ }
  if (count >= cap) return { day, count, allowed: false, stored: JSON.stringify({ d: day, n: count }) };
  count += 1;
  return { day, count, allowed: true, stored: JSON.stringify({ d: day, n: count }) };
}

/** The properties every event carries. */
export function baseProps(ctx) {
  const props = {
    app: ctx.app,
    app_version: ctx.version,
    $current_url: cleanUrl(ctx.url),
    $referrer: referrerDomain(ctx.referrer),
    $referring_domain: referrerDomain(ctx.referrer),
    platform: ctx.platform || 'web',
    screen: widthBucket(ctx.width),
    language: String(ctx.language || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 16),
    embed: Boolean(ctx.embed),
    $lib: LIB_NAME,
    $geoip_disable: true,
    $process_person_profile: false,
    ...(ctx.utm || {}),
  };
  return props;
}

/** One PostHog event: { event, distinct_id, properties, timestamp }. */
export function buildEvent(name, props, ctx) {
  const extra = name === '$exception' ? exceptionProps(props) : sanitizeProps(props);
  return {
    event: name,
    distinct_id: ctx.distinctId,
    properties: { ...extra, ...baseProps(ctx) },
    timestamp: (ctx.now ? new Date(ctx.now) : new Date()).toISOString(),
  };
}

function exceptionProps(p = {}) {
  return {
    $exception_type: String(p.type || 'Error').replace(/[^A-Za-z0-9_$]/g, '').slice(0, 40) || 'Error',
    $exception_message: redact(p.message),
    $exception_source: String(p.source || '').replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 80),
  };
}

/** Request for PostHog: one event goes to /i/v0/e/, several go to /batch/. */
export function buildRequest(events, { host, key }) {
  const base = String(host || '').replace(/\/+$/, '');
  if (events.length === 1) {
    const e = events[0];
    return { url: `${base}/i/v0/e/`, body: JSON.stringify({ api_key: key, event: e.event, distinct_id: e.distinct_id, properties: e.properties, timestamp: e.timestamp }) };
  }
  return { url: `${base}/batch/`, body: JSON.stringify({ api_key: key, batch: events }) };
}

/** Map a share outcome from the app to the share method we report. */
export function shareMethod(outcome) {
  if (outcome === 'shared' || outcome === 'native' || outcome === 'files') return 'native';
  if (outcome === 'copied' || outcome === 'copy') return 'copy';
  if (outcome === 'downloaded' || outcome === 'download' || outcome === 'saved') return 'download';
  return '';
}

// ---------- runtime (browser only) ----------

const appId = CONFIG.app;
export const STORE = {
  id: `${appId}-anon-id`,
  pref: `${appId}-analytics`,
  utm: `${appId}-utm`,
  day: `${appId}-analytics-day`,
  first: `${appId}-first-result`,
  opened: `${appId}-opened`,
  platform: `${appId}-platform`,
};

const rt = { started: false, queue: [], timer: null, errors: 0, ctx: null };

function ls(k, v) {
  try {
    if (v === undefined) return localStorage.getItem(k);
    if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
  } catch { /* storage off */ }
  return null;
}
function ss(k, v) {
  try {
    if (v === undefined) return sessionStorage.getItem(k);
    if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v);
  } catch { /* storage off */ }
  return null;
}

/** Global Privacy Control sent by the browser. */
export function gpcOn() {
  try { return typeof navigator !== 'undefined' && navigator.globalPrivacyControl === true; } catch { return false; }
}

/** The visitor's own switch (true unless they turned it off). */
export function analyticsOn() { return ls(STORE.pref) !== 'off'; }

export function setAnalyticsOn(on) {
  ls(STORE.pref, on ? null : 'off');
  if (!on) { rt.queue = []; clearTimeout(rt.timer); }
}

export function trackingActive() {
  try {
    return trackingAllowed({
      key: CONFIG.analytics && CONFIG.analytics.key,
      gpc: gpcOn(),
      optOut: !analyticsOn(),
      hostname: location.hostname,
      protocol: location.protocol,
    });
  } catch {
    return false;
  }
}

function anonId() {
  let id = ls(STORE.id);
  if (!id || !/^[0-9a-f-]{16,64}$/i.test(id)) {
    try { id = crypto.randomUUID(); } catch { id = `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`; }
    ls(STORE.id, id);
  }
  return id;
}

function context() {
  const standalone = (() => {
    try { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch { return false; }
  })();
  const platform = detectPlatform({ referrer: document.referrer, standalone, remembered: ss(STORE.platform) || '' });
  if (platform === 'twa') ss(STORE.platform, 'twa');
  let stored = null;
  try { stored = JSON.parse(ls(STORE.utm) || 'null'); } catch { stored = null; }
  const utm = firstTouchUtm(stored, readUtm(location.search));
  if (Object.keys(utm).length && !stored) ls(STORE.utm, JSON.stringify(utm));
  let embed = false;
  try { embed = new URLSearchParams(location.search).get('embed') === '1'; } catch { /* no */ }
  return {
    app: CONFIG.app,
    version: CONFIG.version,
    url: location.href,
    referrer: document.referrer,
    utm,
    platform,
    width: (window.screen && window.screen.width) || window.innerWidth,
    language: navigator.language,
    embed,
  };
}

/** Start stats: listeners, app_opened once per session and error reporting. Safe to call twice. */
export function initTracking() {
  if (rt.started || typeof window === 'undefined') return;
  rt.started = true;
  try {
    // Read first-touch utm tags and the embed flag now, before the app tidies its address bar.
    if (!rt.ctx && trackingActive()) rt.ctx = context();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
    window.addEventListener('pagehide', flush);
    window.addEventListener('error', (e) => {
      if (!e || e.message === 'Script error.' || !e.message) return;
      trackError(e.error && e.error.name, e.message, sourceLine(e.filename, e.lineno));
    });
    window.addEventListener('unhandledrejection', (e) => {
      const r = e && e.reason;
      trackError(r && r.name, r && r.message ? r.message : String(r), '');
    });
    if (!ss(STORE.opened)) { ss(STORE.opened, '1'); track('app_opened'); }
  } catch { /* never break the app */ }
}

/** Queue one event. Unknown names are dropped. Never throws, never blocks. */
export function track(name, props = {}) {
  try {
    if (!EVENTS.has(name) || !trackingActive()) return;
    const today = new Date().toISOString().slice(0, 10);
    const day = bumpDaily(ls(STORE.day), today);
    ls(STORE.day, day.stored);
    if (!day.allowed) return;
    if (!rt.ctx) rt.ctx = context();
    rt.queue.push(buildEvent(name, props, { ...rt.ctx, url: location.href, distinctId: anonId() }));
    if (rt.queue.length >= FLUSH_AT) flush();
    else if (!rt.timer) rt.timer = setTimeout(flush, FLUSH_DELAY_MS);
  } catch { /* swallow */ }
}

/** A finished result: result_created every time, plus first_result the very first time. */
export function trackResult(props = {}) {
  track('result_created', { success: true, ...props });
  if (ls(STORE.first) !== '1' && trackingActive()) {
    ls(STORE.first, '1');
    track('first_result', props);
  }
}

/** A share outcome ('shared', 'copied', 'downloaded'). Cancelled or failed shares are not sent. */
export function trackShare(outcome, props = {}) {
  const method = shareMethod(outcome);
  if (method) track('result_shared', { method, ...props });
}

/** Report an error type, a cleaned message and file:line. At most 5 per session. */
export function trackError(type, message, source) {
  try {
    if (rt.errors >= MAX_ERRORS_PER_SESSION) return;
    rt.errors += 1;
    track('$exception', { type: type || 'Error', message, source });
  } catch { /* swallow */ }
}

/** Send what is queued, with sendBeacon (falls back to fetch keepalive). */
export function flush() {
  try {
    clearTimeout(rt.timer);
    rt.timer = null;
    if (!rt.queue.length) return;
    const events = rt.queue.splice(0, rt.queue.length);
    if (!trackingActive()) return;
    const { url, body } = buildRequest(events, CONFIG.analytics);
    let sent = false;
    try { sent = Boolean(navigator.sendBeacon && navigator.sendBeacon(url, body)); } catch { sent = false; }
    if (!sent) {
      fetch(url, { method: 'POST', body, keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
    }
  } catch { /* swallow */ }
}

/** The random stats ID on this device, or '' (does not make one). */
export function currentAnonId() {
  const id = ls(STORE.id);
  return id && /^[0-9a-f-]{16,64}$/i.test(id) ? id : '';
}

/** Forget this device's stats data: random ID, queue, utm tags and counters (the off switch is kept). */
export function forgetTracking() {
  rt.queue = [];
  clearTimeout(rt.timer);
  rt.timer = null;
  for (const k of [STORE.id, STORE.utm, STORE.day, STORE.first]) ls(k, null);
  for (const k of [STORE.opened, STORE.platform]) ss(k, null);
}
