// Wires the parts every free BY5 tool shares: the "Share anonymous usage stats" switch,
// the optional webhook, BY5 link and report link stats, install stats, the empty sponsor
// slot and the "How it works" panel. Each part is skipped if its element is
// missing from the page. Same file in every tool.

import { CONFIG } from './config.js';
import {
  initTracking, track, analyticsOn, setAnalyticsOn, gpcOn, forgetTracking, flush, currentAnonId,
} from './track.js';
import { cleanWebhookUrl, webhookPayload, sendWebhook } from './webhook.js';
import { setupOnboarding, forgetOnboarding } from './onboarding.js';
import { openKeyHelp } from './keyhelp.js';

export const WEBHOOK_STORE = `${CONFIG.app}-webhook`;

const byId = (id) => document.getElementById(id);
function lsGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function lsSet(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* ignore */ } }

/** The saved webhook address, or ''. */
export function webhookUrl() { return cleanWebhookUrl(lsGet(WEBHOOK_STORE)) || ''; }

/** Placement and target of a by5.app link, read from its own address. */
export function by5LinkInfo(href) {
  try {
    const u = new URL(href);
    if (u.hostname !== 'by5.app' && !u.hostname.endsWith('.by5.app')) return null;
    const path = u.pathname.replace(/^\/+|\/+$/g, '');
    const target = path === '' ? 'home' : path.split('/')[0].replace(/[^a-z0-9-]/gi, '').slice(0, 30) || 'other';
    const placement = String(u.searchParams.get('utm_content') || 'other').replace(/[^a-z0-9-]/gi, '').slice(0, 30) || 'other';
    return { placement, target };
  } catch {
    return null;
  }
}

function setMsg(text, bad = false) {
  const m = byId('webhook-msg');
  if (!m) return;
  m.textContent = text;
  m.classList.toggle('bad', bad);
}

function showStatsId() {
  const row = byId('stats-id-row');
  const out = byId('stats-id');
  const id = currentAnonId();
  if (out) out.textContent = id;
  if (row) row.hidden = !id;
}

function wireStats() {
  const box = byId('stats-toggle');
  if (!box) return;
  showStatsId();
  const reset = byId('stats-forget');
  if (reset) {
    reset.addEventListener('click', () => {
      forgetTracking();
      showStatsId();
      const out = byId('stats-id-msg');
      if (out) out.textContent = 'Your stats ID was deleted from this browser.';
    });
  }
  const note = byId('stats-gpc');
  if (gpcOn()) {
    box.checked = false;
    box.disabled = true;
    if (note) note.hidden = false;
    return;
  }
  box.checked = analyticsOn();
  box.addEventListener('change', () => {
    setAnalyticsOn(box.checked);
    showStatsId();
  });
}

function wireWebhook() {
  const input = byId('webhook-url');
  if (!input) return;
  input.value = webhookUrl();
  const save = () => {
    const raw = input.value.trim();
    if (!raw) { lsSet(WEBHOOK_STORE, null); setMsg('No webhook set.'); return null; }
    const url = cleanWebhookUrl(raw);
    if (!url) { setMsg('Use a full https:// address, like https://hooks.example.com/abc.', true); input.focus(); return null; }
    lsSet(WEBHOOK_STORE, url);
    input.value = url;
    setMsg('Saved. Each new result will be sent to this address.');
    return url;
  };
  const saveBtn = byId('webhook-save');
  if (saveBtn) saveBtn.addEventListener('click', save);
  const testBtn = byId('webhook-test');
  if (testBtn) {
    testBtn.addEventListener('click', async () => {
      const url = save();
      if (!url) return;
      testBtn.disabled = true;
      setMsg('Sending a test…');
      const out = await sendWebhook(url, webhookPayload({ app: CONFIG.app, version: CONFIG.version, result: { message: 'Test from BY5 free tools' }, test: true }));
      testBtn.disabled = false;
      track('webhook_sent', { success: out.ok, test: true });
      if (!out.ok) setMsg('The test did not go through. Check the address and that it accepts POST requests.', true);
      else if (out.mode === 'no-cors') setMsg('Test sent. That address does not allow browsers to read its answer, so check on your side that it arrived.');
      else setMsg('Test sent and received.');
    });
  }
  const removeBtn = byId('webhook-remove');
  if (removeBtn) removeBtn.addEventListener('click', () => { lsSet(WEBHOOK_STORE, null); input.value = ''; setMsg('Webhook removed.'); });
}

/** Send a finished result to the visitor's webhook, if they set one. Never throws. */
export async function sendToWebhook(result) {
  const url = webhookUrl();
  if (!url) return null;
  try {
    const out = await sendWebhook(url, webhookPayload({ app: CONFIG.app, version: CONFIG.version, result }));
    track('webhook_sent', { success: out.ok });
    return out;
  } catch {
    track('webhook_sent', { success: false });
    return { ok: false, mode: 'failed' };
  }
}

function wireLinks() {
  document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    if (a.classList.contains('report-link')) { track('report_clicked'); return; }
    const info = by5LinkInfo(a.href);
    if (info) { track('by5_link_clicked', info); flush(); }
  }, true);
  // Also count middle-clicks (open in a new tab).
  document.addEventListener('auxclick', (e) => {
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    const info = a && by5LinkInfo(a.href);
    if (info) track('by5_link_clicked', info);
  }, true);
}

function wireInstall() {
  window.addEventListener('beforeinstallprompt', () => track('install_prompt_shown'));
  window.addEventListener('appinstalled', () => track('installed'));
}

function wireSponsorSlot() {
  const slot = byId('sponsor-slot');
  if (slot) slot.hidden = !(CONFIG.ads && CONFIG.ads.enabled);
}

/** Every [data-keyhelp] button opens the step-by-step key helper. */
function wireKeyHelp(saveKey) {
  if (!saveKey) return;
  for (const b of document.querySelectorAll('[data-keyhelp]')) {
    b.hidden = false;
    b.addEventListener('click', (e) => { e.preventDefault(); openKeyHelp({ saveKey }); });
  }
  // Free tries used up: offer the key helper right away.
  window.addEventListener('by5:free-tries-used', (e) => {
    if (!document.querySelector('dialog.keyhelp')) openKeyHelp({ saveKey, reason: e.detail && e.detail.message });
  });
}

/** Start everything. hasKey() tells the "How it works" panel whether a key is saved. */
export function setupExtras({ hasKey = () => true, openSettings = null, saveKey = null } = {}) {
  try {
    initTracking();
    wireStats();
    wireWebhook();
    wireLinks();
    wireInstall();
    wireSponsorSlot();
    wireKeyHelp(saveKey);
    setupOnboarding({ hasKey, openSettings, saveKey });
  } catch { /* extras must never break the app */ }
}

/** Stats for a saved key (never the key itself). */
export function trackKeySaved() { track('key_saved'); }

/** For "Delete all my data": forget the stats ID and queue, the webhook and the "How it works" panel. */
export function forgetExtras() {
  forgetTracking();
  forgetOnboarding();
  lsSet(WEBHOOK_STORE, null);
  showStatsId();
  const input = byId('webhook-url');
  if (input) input.value = '';
}
