// "Send results to my webhook": an optional address the visitor types in Settings.
// After a result, the app POSTs { app, version, created_at, result } to that address, and only
// there. Only the result the visitor sees is sent (never files, photos, document text or the key).
// Same file in every tool.

export const WEBHOOK_TIMEOUT_MS = 15_000;
const KEY_LIKE = /AIza[0-9A-Za-z_-]{10,}/g;

/** Clean, https-only webhook address, or null. No user:password@, no spaces, needs a real host name. */
export function cleanWebhookUrl(raw) {
  const s = String(raw ?? '').trim();
  if (!s || s.length > 2000 || /\s/.test(s)) return null;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  const host = u.hostname.toLowerCase();
  if (!host.includes('.') || host.endsWith('.') || host === 'localhost') return null;
  if (KEY_LIKE.test(s)) { KEY_LIKE.lastIndex = 0; return null; }
  return u.toString();
}

/** Remove anything that looks like a Gemini key from every string in a value, just in case. */
export function scrubKeys(value, depth = 0) {
  if (depth > 6) return null;
  if (typeof value === 'string') return value.replace(KEY_LIKE, '[removed]');
  if (Array.isArray(value)) return value.map((v) => scrubKeys(v, depth + 1));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (/^(api_?key|apikey|key)$/i.test(k)) continue;
      out[k] = scrubKeys(v, depth + 1);
    }
    return out;
  }
  return typeof value === 'number' || typeof value === 'boolean' || value === null ? value : null;
}

/** The JSON body sent to the webhook. */
export function webhookPayload({ app, version, result, now = new Date(), test = false }) {
  const body = {
    app: String(app || ''),
    version: String(version || ''),
    created_at: new Date(now).toISOString(),
    result: scrubKeys(result ?? {}),
  };
  if (test) body.test = true;
  return body;
}

/**
 * POST the payload. Tries a normal JSON request first; if the address doesn't allow
 * cross-site requests (CORS), sends it again as no-cors text, which still delivers it
 * but can't report the answer. Resolves { ok, mode }.
 */
export async function sendWebhook(url, payload, fetchImpl = globalThis.fetch) {
  const target = cleanWebhookUrl(url);
  if (!target) return { ok: false, mode: 'invalid' };
  const body = JSON.stringify(payload);
  const withTimeout = async (init) => {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), WEBHOOK_TIMEOUT_MS) : null;
    try {
      return await fetchImpl(target, { ...init, signal: ctl ? ctl.signal : undefined });
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
  try {
    const res = await withTimeout({ method: 'POST', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'application/json' }, body });
    return { ok: Boolean(res && res.ok), mode: 'cors', status: res ? res.status : 0 };
  } catch (err) {
    if (err && err.name === 'AbortError') return { ok: false, mode: 'timeout' };
    try {
      await withTimeout({ method: 'POST', mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'text/plain' }, body });
      return { ok: true, mode: 'no-cors' };
    } catch {
      return { ok: false, mode: 'failed' };
    }
  }
}
