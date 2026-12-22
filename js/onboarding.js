// "How it works": three short steps in a closed panel at the top of the page. It never covers the app
// (people were met by a full-screen card before they could tap anything). Shown until "Hide this" is tapped.
// Text comes from CONFIG.onboarding in js/config.js. Same file in every tool.

import { CONFIG } from './config.js';
import { openKeyHelp } from './keyhelp.js';

export const ONBOARD_STORE = `${CONFIG.app}-onboarded`;
export const KEY_URL = 'https://aistudio.google.com/apikey';

function seen() { try { return localStorage.getItem(ONBOARD_STORE) === '1'; } catch { return true; } }
function markSeen() { try { localStorage.setItem(ONBOARD_STORE, '1'); } catch { /* ignore */ } }

export function forgetOnboarding() { try { localStorage.removeItem(ONBOARD_STORE); } catch { /* ignore */ } }

/** Should the panel show? Not after it was hidden once, and not for people who already have a key. */
export function shouldOnboard({ alreadySeen, hasKey, steps }) {
  return !alreadySeen && !hasKey && Array.isArray(steps) && steps.length > 0;
}

export function setupOnboarding({ hasKey = () => true, openSettings = null, saveKey = null } = {}) {
  const cfg = CONFIG.onboarding || {};
  let keyNow = true;
  try { keyNow = Boolean(hasKey()); } catch { keyNow = true; }
  if (!shouldOnboard({ alreadySeen: seen(), hasKey: keyNow, steps: cfg.steps })) return false;
  const main = document.querySelector('main');
  if (!main) return false;

  const d = document.createElement('details');
  d.className = 'howto no-print';
  const summary = document.createElement('summary');
  summary.textContent = 'How it works';
  const ol = document.createElement('ol');
  for (const s of cfg.steps.slice(0, 3)) {
    const li = document.createElement('li');
    li.textContent = s;
    ol.append(li);
  }
  const p = document.createElement('p');
  const a = document.createElement('a');
  a.href = KEY_URL;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = 'Get a free Gemini key';
  p.append(a, document.createTextNode(cfg.keyNote ? `. ${cfg.keyNote}` : ' (takes about a minute with a Google account).'));
  const row = document.createElement('div');
  row.className = 'onboard-actions';
  if (openSettings || saveKey) {
    const add = document.createElement('button');
    add.type = 'button';
    add.className = cfg.buttonClass || 'onboard-btn';
    add.textContent = 'Add my key';
    add.addEventListener('click', () => { if (saveKey) openKeyHelp({ saveKey }); else openSettings(); });
    row.append(add);
  }
  const hide = document.createElement('button');
  hide.type = 'button';
  hide.className = cfg.buttonClass || 'onboard-btn';
  hide.textContent = 'Hide this';
  hide.addEventListener('click', () => { markSeen(); d.remove(); });
  row.append(hide);
  d.append(summary, ol, p, row);
  main.prepend(d);
  return true;
}
