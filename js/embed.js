// Embed mode: open the tool with ?embed=1 inside an <iframe> on any site.
// The page hides its header and footer, shows a small "Powered by BY5" link, and tells the
// parent page when it is ready, when its height changes and when a result is made:
//   window.parent.postMessage({ source: 'by5-tool', app, type: 'ready'|'resize'|'result', height, summary }, '*')
// summary only ever holds coarse fields (counts, modes, yes/no). Never files, photos,
// document text, AI text or amounts. Same file in every tool.

import { sanitizeProps } from './track.js';
import { by5Link } from './by5-link.js';

export const MESSAGE_SOURCE = 'by5-tool';

/** True when the page address has ?embed=1. */
export function isEmbedMode(search) {
  try { return new URLSearchParams(String(search || '')).get('embed') === '1'; } catch { return false; }
}

/** The message posted to the parent page. */
export function embedMessage(app, type, { height, summary } = {}) {
  const msg = { source: MESSAGE_SOURCE, app: String(app || ''), type };
  if (Number.isFinite(height)) msg.height = Math.max(0, Math.round(height));
  if (summary) msg.summary = sanitizeProps(summary);
  return msg;
}

/** "Powered by BY5" link with embed utm tags. */
export function poweredByUrl(app) {
  return by5Link('/', { utm_source: app, utm_medium: 'embed', utm_campaign: 'free-tools', utm_content: 'embed' });
}

/** The iframe snippet sites copy. */
export function iframeSnippet(url, title) {
  const src = `${String(url).replace(/[?#].*$/, '')}?embed=1`;
  const t = String(title || 'BY5 free tool').replace(/[<>"&]/g, '');
  return `<iframe src="${src}" loading="lazy" style="width:100%;border:0;min-height:640px" title="${t}"></iframe>`;
}

// ---------- runtime ----------

const state = { on: false, app: '', lastHeight: -1, raf: 0 };

function post(type, extra) {
  try {
    if (!state.on || window.parent === window) return;
    window.parent.postMessage(embedMessage(state.app, type, extra), '*');
  } catch { /* parent gone */ }
}

function pageHeight() {
  const d = document.documentElement;
  return Math.ceil(Math.max(d.scrollHeight, document.body ? document.body.scrollHeight : 0));
}

function sendResize() {
  state.raf = 0;
  const h = pageHeight();
  if (Math.abs(h - state.lastHeight) < 2) return;
  state.lastHeight = h;
  post('resize', { height: h });
}

/** Turn on embed mode when ?embed=1. Returns true when on. */
export function setupEmbed({ app, onLoaded } = {}) {
  if (typeof window === 'undefined' || !isEmbedMode(location.search)) return false;
  state.on = true;
  state.app = app;
  document.documentElement.classList.add('embed');
  const link = document.getElementById('powered-by');
  if (link) {
    const a = link.querySelector('a');
    if (a) a.href = poweredByUrl(app);
    link.hidden = false;
  }
  const queue = () => { if (!state.raf) state.raf = requestAnimationFrame(sendResize); };
  try { new ResizeObserver(queue).observe(document.body); } catch { window.addEventListener('resize', queue); }
  post('ready', { height: pageHeight() });
  if (onLoaded) onLoaded();
  return true;
}

/** Tell the parent page a result was made, with coarse fields only. */
export function postEmbedResult(summary = {}) {
  post('result', { height: pageHeight(), summary });
}

export function embedOn() { return state.on; }
