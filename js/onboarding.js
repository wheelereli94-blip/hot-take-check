// First-run "How it works" card: three short steps and a link to get a free Gemini key.
// Shown once, until dismissed. Text comes from CONFIG.onboarding in js/config.js.
// Same file in every tool.

import { CONFIG } from './config.js';
import { openKeyHelp } from './keyhelp.js';

export const ONBOARD_STORE = `${CONFIG.app}-onboarded`;
export const KEY_URL = 'https://aistudio.google.com/apikey';

function seen() { try { return localStorage.getItem(ONBOARD_STORE) === '1'; } catch { return true; } }
function markSeen() { try { localStorage.setItem(ONBOARD_STORE, '1'); } catch { /* ignore */ } }

export function forgetOnboarding() { try { localStorage.removeItem(ONBOARD_STORE); } catch { /* ignore */ } }

/** Should the card show? Not after it was closed once, and not for people who already have a key. */
export function shouldOnboard({ alreadySeen, hasKey, steps }) {
  return !alreadySeen && !hasKey && Array.isArray(steps) && steps.length > 0;
}

export function setupOnboarding({ hasKey = () => true, openSettings = null, saveKey = null } = {}) {
  const cfg = CONFIG.onboarding || {};
  let keyNow = true;
  try { keyNow = Boolean(hasKey()); } catch { keyNow = true; }
  if (!shouldOnboard({ alreadySeen: seen(), hasKey: keyNow, steps: cfg.steps })) return false;
  if (typeof HTMLDialogElement === 'undefined') return false;

  const d = document.createElement('dialog');
  d.className = 'onboard';
  d.setAttribute('aria-labelledby', 'onboard-title');
  const h = document.createElement('h2');
  h.id = 'onboard-title';
  h.textContent = `How ${CONFIG.appName} works`;
  const ol = document.createElement('ol');
  for (const s of cfg.steps.slice(0, 3)) {
    const li = document.createElement('li');
    li.textContent = s;
    ol.append(li);
  }
  const p = document.createElement('p');
  p.className = 'onboard-key';
  const a = document.createElement('a');
  a.href = KEY_URL;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = 'Get a free Gemini key';
  p.append(a, document.createTextNode(cfg.keyNote ? ` ${cfg.keyNote}` : ' (takes about a minute with a Google account).'));
  const row = document.createElement('div');
  row.className = 'onboard-actions';
  const done = document.createElement('button');
  done.type = 'button';
  done.className = `${cfg.buttonClass || 'onboard-btn'} primary`;
  done.textContent = 'Got it';
  row.append(done);
  if (openSettings || saveKey) {
    const add = document.createElement('button');
    add.type = 'button';
    add.className = cfg.buttonClass || 'onboard-btn';
    add.textContent = 'Add my key';
    add.addEventListener('click', () => { markSeen(); d.close(); if (saveKey) openKeyHelp({ saveKey }); else openSettings(); });
    row.append(add);
  }
  d.append(h, ol, p, row);
  done.addEventListener('click', () => { markSeen(); d.close(); });
  d.addEventListener('cancel', markSeen);
  d.addEventListener('close', () => { d.remove(); });
  document.body.append(d);
  try { d.showModal(); done.focus(); } catch { d.remove(); return false; }
  return true;
}
