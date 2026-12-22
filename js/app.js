// UI wiring for Hot Take Check.
import {
  seasonOptions, cleanTake, buildCopyText, addToHistory, clampHeat, MAX_TAKE_LENGTH,
  readIncomingClaim, hasIncomingParams, buildClaimLink, buildShareText, slimHistory, timeAgo, normalizeResult,
} from './logic.js';
import { checkTake, DEFAULT_MODEL, RETIRED_MODELS } from './gemini.js';
import { SAMPLE_TAKE, SAMPLE_SEASON, SAMPLE_RESULT } from './sample.js';
import { drawCard, canvasToBlob, VERDICT_COLORS } from './card.js';
import { reportMailto } from './report-link.js';
import { CONFIG } from './config.js';
import { track, trackResult, trackShare } from './track.js';
import { errorCategory } from './errors.js';
import { referralUrl } from './referral.js';
import { setupEmbed, postEmbedResult } from './embed.js';
import { keyOrFreeTries } from './freetries.js';
import { openKeyHelp } from './keyhelp.js';
import { setupExtras, sendToWebhook, trackKeySaved } from './extras.js';

const STORE = {
  key: 'htc.apiKey',
  model: 'htc.model',
  search: 'htc.useSearch',
  history: 'htc.history',
};

const EXAMPLES = [
  'He is the greatest shooter of all time and it is not close',
  'Big men do not matter in modern basketball',
  'Defense wins championships',
  'The midrange jumper is a bad shot',
  'This year\'s MVP race is already over',
];

const $ = (id) => document.getElementById(id);
const els = {
  form: $('take-form'), take: $('take'), count: $('take-count'), examples: $('examples'), season: $('season'),
  checkBtn: $('check-btn'), keyHint: $('key-hint'), openSettings: $('open-settings'), status: $('status'),
  result: $('result'), staleNote: $('stale-note'), verdict: $('verdict'), heatNum: $('heat-num'),
  heatMeter: $('heat-meter'), heatBar: $('heat-bar'), ruling: $('ruling'), unsureNote: $('unsure-note'),
  statsFor: $('stats-for'), statsAgainst: $('stats-against'), realAnswer: $('real-answer'),
  reportResult: $('report-result'),
  canvas: $('card'), shareBtn: $('share-btn'), downloadBtn: $('download-btn'), copyBtn: $('copy-btn'),
  sourcesWrap: $('sources-wrap'), sources: $('sources'), suggestionsWrap: $('suggestions-wrap'), suggestions: $('suggestions'),
  history: $('history'), historyEmpty: $('history-empty'), clearHistory: $('clear-history'),
  settingsDetails: $('settings-details'), apiKey: $('api-key'), toggleKey: $('toggle-key'), model: $('model'),
  useSearch: $('use-search'), saveSettings: $('save-settings'), forgetKey: $('forget-key'), settingsMsg: $('settings-msg'),
};


// ---- storage helpers (localStorage can throw in private modes) ----
function load(key, fallback) {
  try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, value); return true; } catch { return false; }
}
function remove(key) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}
function loadHistory() {
  try { const v = JSON.parse(load(STORE.history, '[]')); return Array.isArray(v) ? v : []; } catch { return []; }
}
/** Saves history; if storage is full, drops bulky fields, then older checks, until it fits. */
function saveHistory(list) {
  if (save(STORE.history, JSON.stringify(list))) return;
  const slim = slimHistory(list);
  for (let n = slim.length; n > 0; n = Math.floor(n / 2)) {
    if (save(STORE.history, JSON.stringify(slim.slice(0, n)))) return;
  }
}

const settings = () => ({
  apiKey: load(STORE.key, ''),
  model: (RETIRED_MODELS.includes(load(STORE.model, '')) ? '' : load(STORE.model, '')) || DEFAULT_MODEL,
  useSearch: load(STORE.search, 'true') !== 'false',
});

let current = null; // { take, result, seasonLabel, sources, suggestionsHtml, searched, searchFellBack }

// ---- setup ----
const SEASONS = seasonOptions();
for (const s of SEASONS) {
  const opt = document.createElement('option');
  opt.value = s.value;
  opt.textContent = s.label;
  els.season.append(opt);
}

for (const ex of EXAMPLES) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.textContent = ex;
  b.addEventListener('click', () => {
    els.take.value = ex;
    updateCount();
    els.take.focus();
  });
  els.examples.append(b);
}

function updateCount() {
  els.count.textContent = `${els.take.value.length} / ${MAX_TAKE_LENGTH}`;
}
els.take.addEventListener('input', updateCount);

// Stats, webhook settings, intro card and embed mode. Runs before the address bar is tidied
// below, so first-touch utm tags and ?embed=1 are read first.
setupExtras({
  hasKey: () => Boolean(settings().apiKey),
  openSettings: () => { els.settingsDetails.open = true; els.apiKey.focus(); },
  saveKey,
});
setupEmbed({ app: CONFIG.app, onLoaded: () => track('embed_loaded') });

// A claim can arrive in the address: ?claim= (a shared link back to the app) or
// ?title=&text=&url= (Android "Share to" Hot Take Check). Fill the box, then tidy the address bar.
const incoming = readIncomingClaim(location.search);
if (incoming) {
  els.take.value = incoming;
  updateCount();
}
if (hasIncomingParams(location.search)) {
  try { window.history.replaceState(null, '', location.pathname + location.hash); } catch { /* ignore */ }
}

function refreshSettingsUI() {
  const s = settings();
  els.apiKey.value = s.apiKey;
  els.model.value = s.model;
  els.useSearch.checked = s.useSearch;
  els.keyHint.hidden = Boolean(keyOrFreeTries(s.apiKey));
}
refreshSettingsUI();

els.openSettings.addEventListener('click', (e) => {
  e.preventDefault();
  els.settingsDetails.open = true;
  els.apiKey.focus();
});

els.toggleKey.addEventListener('click', () => {
  const show = els.apiKey.type === 'password';
  els.apiKey.type = show ? 'text' : 'password';
  els.toggleKey.textContent = show ? 'Hide' : 'Show';
  els.toggleKey.setAttribute('aria-pressed', String(show));
});

els.saveSettings.addEventListener('click', () => {
  const key = els.apiKey.value.trim();
  const model = els.model.value.trim().replace(/^models\//, '') || DEFAULT_MODEL;
  const ok = (key ? save(STORE.key, key) : (remove(STORE.key), true))
    && save(STORE.model, model)
    && save(STORE.search, String(els.useSearch.checked));
  els.settingsMsg.textContent = ok ? 'Saved on this device.' : 'Could not save (your browser may block storage).';
  if (ok && key) trackKeySaved();
  refreshSettingsUI();
});

els.forgetKey.addEventListener('click', () => {
  remove(STORE.key);
  refreshSettingsUI();
  els.settingsMsg.textContent = 'Key removed from this device.';
});

// ---- status ----
function setStatus(text, type = '') {
  if (!text) { els.status.hidden = true; els.status.textContent = ''; return; }
  els.status.hidden = false;
  els.status.className = `status ${type}`;
  els.status.textContent = text;
}

// ---- rendering ----
function renderStats(ul, stats) {
  ul.replaceChildren();
  if (!stats.length) {
    const li = document.createElement('li');
    li.textContent = 'No solid numbers found.';
    ul.append(li);
    return;
  }
  for (const s of stats) {
    const li = document.createElement('li');
    const strong = document.createElement('strong');
    strong.textContent = s.stat;
    li.append(strong);
    if (s.meaning) {
      const span = document.createElement('span');
      span.textContent = s.meaning;
      li.append(span);
    }
    ul.append(li);
  }
}

function renderSources(sources, suggestionsHtml) {
  els.sources.replaceChildren();
  for (const src of sources) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = src.uri;
    a.textContent = src.title;
    a.target = '_blank';
    a.rel = 'noopener noreferrer nofollow';
    li.append(a);
    els.sources.append(li);
  }
  els.suggestionsWrap.hidden = !suggestionsHtml;
  // Google's search suggestions HTML is shown in a sandboxed frame (no scripts) so it cannot touch this page.
  els.suggestions.srcdoc = suggestionsHtml ? `<!doctype html><base target="_blank"><body style="margin:0;background:transparent">${suggestionsHtml}</body>` : '';
  els.sourcesWrap.hidden = !sources.length && !suggestionsHtml;
}

function selectedSize() {
  return document.querySelector('input[name="card-size"]:checked')?.value || 'tall';
}

// The PNG is made as soon as the card is drawn, so Share can run straight from the tap
// (iPhone Safari refuses to open the share sheet after a long wait inside the click).
let cardFile = null;
let cardToken = 0;
function prepareCardFile() {
  const token = ++cardToken;
  cardFile = null;
  canvasToBlob(els.canvas)
    .then((blob) => { if (token === cardToken) cardFile = new File([blob], fileName(), { type: 'image/png' }); })
    .catch(() => { /* Share falls back to text, Download makes the image itself */ });
}

function redrawCard() {
  if (!current) return;
  drawCard(els.canvas, {
    take: current.take, result: current.result, seasonLabel: current.seasonLabel, size: selectedSize(),
    sources: current.sources || [], searched: current.searched !== false,
  });
  prepareCardFile();
}

function renderResult(entry) {
  current = entry;
  const { result } = entry;
  els.result.hidden = false;
  els.verdict.textContent = result.verdict;
  els.verdict.style.color = VERDICT_COLORS[result.verdict] || '#facc15';
  const heat = clampHeat(result.heat);
  els.heatNum.textContent = `${heat}/100`;
  els.heatBar.style.width = `${heat}%`;
  els.heatMeter.setAttribute('aria-valuenow', String(heat));
  els.ruling.textContent = result.ruling || '';
  els.unsureNote.hidden = !result.unsure;
  renderStats(els.statsFor, result.statsFor);
  renderStats(els.statsAgainst, result.statsAgainst);
  els.realAnswer.textContent = result.realAnswer || 'No short answer given.';

  if (entry.searchFellBack) {
    els.staleNote.textContent = 'Google Search is not available for this key or model, so this was checked without it. Stats may be out of date.';
    els.staleNote.hidden = false;
  } else if (!entry.searched) {
    els.staleNote.textContent = 'Search is off. Stats may be out of date.';
    els.staleNote.hidden = false;
  } else {
    els.staleNote.hidden = true;
  }

  renderSources(entry.sources || [], entry.suggestionsHtml || '');
  redrawCard();
  // Play AI content policy: "Report this result" opens an email draft with this take and the
  // AI's verdict (capped, editable before sending). Never the API key.
  els.reportResult.href = reportMailto('Hot Take Check', [
    `Take: ${entry.take}`,
    `Verdict: ${result.verdict} (heat ${heat}/100)`,
    result.ruling ? `Ruling: ${result.ruling}` : '',
    result.realAnswer ? `Real answer: ${result.realAnswer}` : '',
  ].filter(Boolean).join('\n'));
}

// ---- history ----
function renderHistory() {
  const list = loadHistory();
  els.history.replaceChildren();
  els.historyEmpty.hidden = list.length > 0;
  for (const item of list) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    const v = document.createElement('span');
    v.className = 'h-verdict';
    const when = timeAgo(item.at);
    v.textContent = `${item.result?.verdict ?? ''}, Heat ${clampHeat(item.result?.heat)}${when ? `, ${when}` : ''}`;
    v.style.color = VERDICT_COLORS[item.result?.verdict] || '';
    const t = document.createElement('span');
    t.className = 'h-take';
    t.textContent = item.take;
    b.append(v, t);
    b.addEventListener('click', () => {
      renderResult(item);
      els.take.value = item.take;
      updateCount();
      els.result.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    li.append(b);
    els.history.append(li);
  }
}
renderHistory();

els.clearHistory.addEventListener('click', () => {
  if (!loadHistory().length) return;
  if (!window.confirm('Clear all saved checks on this device?')) return;
  remove(STORE.history);
  renderHistory();
});

// ---- sample (no key needed) ----
$('sample-btn').addEventListener('click', () => {
  els.take.value = SAMPLE_TAKE;
  renderResult({ take: SAMPLE_TAKE, result: normalizeResult(SAMPLE_RESULT), seasonLabel: SAMPLE_SEASON, searched: true, sources: [], sample: true });
  setStatus(keyOrFreeTries(settings().apiKey) ? 'This is a saved sample result. Tap Check it to check your own take.' : 'This is a saved sample result. Add your free key in Settings to check your own take.', 'info');
  track('feature_used', { feature: 'sample' });
  els.result.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

// ---- check ----
/** Save a key from the step-by-step helper, the same way Settings does. */
function saveKey(key) { els.apiKey.value = key; els.saveSettings.click(); }

els.form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const take = cleanTake(els.take.value);
  if (!take) { setStatus('Type a take first.', 'error'); els.take.focus(); return; }
  const s = settings();
  const apiKey = keyOrFreeTries(s.apiKey);
  if (!apiKey) {
    openKeyHelp({ saveKey, reason: 'To check your own take, add a free Gemini key. It takes about a minute, and your take stays here.' });
    return;
  }
  const season = SEASONS.find((x) => x.value === els.season.value) || SEASONS[0];
  els.checkBtn.disabled = true;
  setStatus(s.useSearch ? 'Checking the numbers (searching for current stats)…' : 'Checking the numbers…', 'loading');
  try {
    const out = await checkTake({ apiKey, model: s.model, take, seasonText: season.prompt, useSearch: s.useSearch });
    const entry = {
      take,
      result: out.result,
      seasonLabel: season.label,
      sources: out.grounding.sources,
      suggestionsHtml: out.grounding.suggestionsHtml,
      searched: out.searched,
      searchFellBack: out.searchFellBack,
      at: Date.now(),
    };
    renderResult(entry);
    saveHistory(addToHistory(loadHistory(), entry));
    renderHistory();
    setStatus(out.searchFellBack ? 'Done. Search was not available, so this was checked without it.' : '');
    afterCheck(entry);
    els.result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    track('result_failed', { kind: 'check', error: errorCategory(err) });
    setStatus(err?.message || 'Something went wrong. Try again.', 'error');
    if (err?.kind === 'key' || err?.kind === 'model') els.settingsDetails.open = true;
  } finally {
    els.checkBtn.disabled = false;
  }
});

// Stats get the verdict level and heat only, never the take. The webhook gets the take and the
// verdict the person sees; embed hosts get the verdict and heat.
function verdictToken(v) {
  return String(v || '').toLowerCase().replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '') || 'unknown';
}
function afterCheck(entry) {
  const r = entry.result || {};
  const heat = Math.max(0, Math.min(100, Math.round(Number(r.heat) || 0)));
  trackResult({ kind: 'check', verdict: verdictToken(r.verdict), heat: Math.round(heat / 10) * 10, searched: Boolean(entry.searched) });
  sendToWebhook({
    type: 'check',
    take: entry.take,
    time_frame: entry.seasonLabel,
    verdict: r.verdict,
    heat,
    ruling: r.ruling,
    real_answer: r.realAnswer,
    stats_for: r.statsFor,
    stats_against: r.statsAgainst,
    searched: Boolean(entry.searched),
  });
  postEmbedResult({ kind: 'check', verdict: verdictToken(r.verdict), heat });
}

// ---- card + sharing ----
document.querySelectorAll('input[name="card-size"]').forEach((r) => r.addEventListener('change', redrawCard));

function fileName() {
  return `hot-take-check-${selectedSize()}.png`;
}

async function downloadCard() {
  if (!current) return false;
  try {
    const blob = cardFile || await canvasToBlob(els.canvas);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName();
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return true;
  } catch (err) {
    setStatus(err?.message || 'Could not make the image.', 'error');
    return false;
  }
}

els.downloadBtn.addEventListener('click', () => { downloadCard().then((ok) => { if (ok) trackShare('downloaded', { what: 'card' }); }); });

function claimLink() {
  // Adds the referral tags so BY5 can count visits from shared links (nothing about the sharer).
  const link = new URL(buildClaimLink(location.href, current.take));
  const tags = new URL(referralUrl(link.origin + link.pathname, CONFIG.app));
  for (const [k, v] of tags.searchParams) link.searchParams.set(k, v);
  return link.href;
}

// No share sheet (or it failed): copy the text with the link and save the image instead.
async function shareFallback(text) {
  const copied = await copyText(text);
  const saved = await downloadCard();
  if (copied || saved) trackShare(saved ? 'downloaded' : 'copied', { what: 'card' });
  if (copied && saved) setStatus('Copied the verdict and link, and saved the card image. Paste and attach it anywhere.');
  else if (copied) setStatus('Copied the verdict and link. Paste it anywhere.');
  else if (saved) setStatus('Saved the card image.');
  else setStatus('Sharing did not work here. Try Copy as text instead.', 'error');
}

// No awaits before navigator.share: it must run in the same tap.
els.shareBtn.addEventListener('click', () => {
  if (!current) return;
  const text = buildShareText(current.take, current.result, claimLink());
  if (typeof navigator.share !== 'function') { shareFallback(text); return; }
  let sharing;
  try {
    if (cardFile && typeof navigator.canShare === 'function' && navigator.canShare({ files: [cardFile] })) {
      sharing = navigator.share({ files: [cardFile], title: 'Hot Take Check', text });
    } else {
      sharing = navigator.share({ title: 'Hot Take Check', text });
    }
  } catch (err) {
    sharing = Promise.reject(err);
  }
  Promise.resolve(sharing).then(() => trackShare('shared', { what: 'card' }), (err) => {
    if (err?.name !== 'AbortError') shareFallback(text);
  });
});

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

els.copyBtn.addEventListener('click', async () => {
  if (!current) return;
  const text = buildCopyText(current.take, current.result, { seasonLabel: current.seasonLabel, sources: current.sources || [], link: claimLink() });
  const ok = await copyText(text);
  els.copyBtn.textContent = ok ? 'Copied!' : 'Copy failed';
  if (ok) trackShare('copied', { what: 'text' });
  setTimeout(() => { els.copyBtn.textContent = 'Copy as text'; }, 1800);
});

// ---- install / offline (optional: the app works the same without it) ----
if ('serviceWorker' in navigator) {
  const register = () => navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => { /* not available here */ });
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
