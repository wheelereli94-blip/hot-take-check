// Free tries: with no key of their own, people get a few AI calls a day on BY5's key,
// through the BY5 free-tries server (CONFIG.freeTriesUrl). Same file in every tool.
// The tool builds its normal Gemini request; aiFetch sends it to the server instead of to Google.

import { CONFIG } from './config.js';

/** Stand-in "key" meaning "use free tries". Never sent anywhere. */
export const FREE_KEY = 'by5-free-tries';

export function freeTriesOn() { return Boolean(CONFIG.freeTriesUrl); }

/** The user's own key if they have one, else the free-tries stand-in (when free tries are on), else ''. */
export function keyOrFreeTries(userKey) {
  const k = String(userKey || '').trim();
  return k || (freeTriesOn() ? FREE_KEY : '');
}

/** Pure. Turns a Google request into a free-tries request (no key, tool name added). */
export function toFreeTries(url, init = {}, base = CONFIG.freeTriesUrl, tool = CONFIG.app) {
  const path = new URL(url).pathname; // /v1beta/models/<model>:generateContent
  const headers = { ...(init.headers || {}) };
  delete headers['x-goog-api-key'];
  headers['x-by5-tool'] = tool;
  return { url: `${String(base).replace(/\/$/, '')}${path}`, init: { ...init, headers } };
}

/** fetch() for Gemini calls: own key goes straight to Google; the stand-in goes to free tries. */
export function aiFetch(url, init = {}) {
  const key = init.headers && init.headers['x-goog-api-key'];
  if (key !== FREE_KEY) return fetch(url, init);
  if (!freeTriesOn()) return Promise.resolve(new Response(JSON.stringify({ error: { code: 401, message: 'Add your free Gemini key in Settings first.' } }), { status: 401 }));
  const r = toFreeTries(url, init);
  return fetch(r.url, r.init).then(async (res) => {
    if (res.status === 429 || res.status === 503) {
      let message = 'Free tries are used up for today. Add your own free Gemini key to keep going.';
      try { message = (await res.clone().json()).error.message || message; } catch { /* keep default */ }
      try { window.dispatchEvent(new CustomEvent('by5:free-tries-used', { detail: { message } })); } catch { /* not in a browser */ }
    }
    return res;
  });
}
