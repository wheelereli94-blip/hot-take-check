// Step-by-step "get your free Gemini key" helper with a live key check.
// Same file in every tool. The key is only sent to Google, and only saved on this device.

import { CONFIG } from './config.js';

export const KEY_PAGE = 'https://aistudio.google.com/apikey';
const MODELS_URL = 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1';

export const KEY_STEPS = [
  'Open Google AI Studio with the button below. It opens in a new tab.',
  'Sign in with any Google account and accept the terms if asked.',
  'Tap "Create API key". If it asks for a project, pick "Create API key in new project".',
  'Copy the key (it starts with AIza or AQ.), come back here and paste it below.',
];

/** Pure. Cleans what people paste: spaces, quotes, line breaks. */
export function cleanKey(raw) {
  return String(raw || '').replace(/[\s"'`]/g, '');
}

/** Pure. Quick shape check before calling Google. */
export function looksLikeKey(key) {
  return /^[A-Za-z0-9._-]{30,200}$/.test(key);
}

/** Pure. What to tell people for each check result. */
export function keyCheckMessage(result) {
  switch (result) {
    case 'ok': return 'Your key works. It is saved on this device only.';
    case 'shape': return 'That does not look like a Gemini key. Copy the whole key from AI Studio, with no spaces.';
    case 'bad': return 'Google did not accept that key. Copy it again from AI Studio and paste it here.';
    case 'quota': return 'The key is real, but Google says it is out of free uses for now. It is saved; try again later.';
    default: return 'Could not reach Google to check the key. It is saved; check your connection and try again.';
  }
}

/** Ask Google if the key works. Returns 'ok' | 'shape' | 'bad' | 'quota' | 'network'. */
export async function checkGeminiKey(raw, fetchImpl = globalThis.fetch) {
  const key = cleanKey(raw);
  if (!looksLikeKey(key)) return 'shape';
  try {
    const res = await fetchImpl(MODELS_URL, { headers: { 'x-goog-api-key': key } });
    if (res.ok) return 'ok';
    if (res.status === 429) return 'quota';
    if (res.status === 400 || res.status === 401 || res.status === 403) return 'bad';
    return 'network';
  } catch {
    return 'network';
  }
}

/** Opens the helper. saveKey(key) stores it the way this tool already does. */
export function openKeyHelp({ saveKey, onDone = null, reason = '' } = {}) {
  if (typeof saveKey !== 'function' || typeof HTMLDialogElement === 'undefined') {
    window.open(KEY_PAGE, '_blank', 'noopener');
    return false;
  }
  const d = document.createElement('dialog');
  d.className = 'onboard keyhelp';
  d.setAttribute('aria-labelledby', 'keyhelp-title');
  const h = document.createElement('h2');
  h.id = 'keyhelp-title';
  h.textContent = 'Get your free Gemini key';
  const intro = document.createElement('p');
  intro.textContent = reason || `${CONFIG.appName} uses Google's Gemini AI. A key is free and takes about a minute.`;
  const ol = document.createElement('ol');
  for (const s of KEY_STEPS) { const li = document.createElement('li'); li.textContent = s; ol.append(li); }
  const open = document.createElement('a');
  open.href = KEY_PAGE; open.target = '_blank'; open.rel = 'noopener noreferrer';
  open.className = `${CONFIG.onboarding?.buttonClass || 'onboard-btn'} keyhelp-open-studio`;
  open.textContent = 'Open Google AI Studio';
  const label = document.createElement('label');
  label.htmlFor = 'keyhelp-input'; label.textContent = 'Paste your key';
  const input = document.createElement('input');
  input.id = 'keyhelp-input'; input.type = 'text'; input.autocomplete = 'off'; input.spellcheck = false;
  input.setAttribute('autocapitalize', 'off'); input.placeholder = 'Paste the key here';
  const status = document.createElement('p');
  status.className = 'keyhelp-status'; status.setAttribute('role', 'status');
  const note = document.createElement('p');
  note.className = 'keyhelp-note';
  note.textContent = 'Your key stays on this device. On Google\'s free tier, Google may use what you send to improve its products.';
  const row = document.createElement('div');
  row.className = 'onboard-actions';
  const btn = CONFIG.onboarding?.buttonClass || 'onboard-btn';
  const check = document.createElement('button');
  check.type = 'button'; check.className = `${btn} primary`; check.textContent = 'Check and save';
  const close = document.createElement('button');
  close.type = 'button'; close.className = btn; close.textContent = 'Close';
  row.append(check, close);
  d.append(h, intro, ol, open, label, input, status, note, row);

  check.addEventListener('click', async () => {
    const key = cleanKey(input.value);
    check.disabled = true; status.textContent = 'Checking with Google...';
    const result = await checkGeminiKey(key);
    if (result !== 'shape' && result !== 'bad') { try { saveKey(key); } catch { /* the tool's own save shows errors */ } }
    status.textContent = keyCheckMessage(result);
    check.disabled = false;
    if (result === 'ok') { check.textContent = 'Done'; check.onclick = () => d.close(); }
  });
  close.addEventListener('click', () => d.close());
  d.addEventListener('close', () => { d.remove(); if (onDone) onDone(); });
  document.body.append(d);
  try { d.showModal(); input.focus(); } catch { d.remove(); return false; }
  return true;
}
