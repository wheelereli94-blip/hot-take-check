// UI wiring for Hot Take Check.
import { seasonOptions, cleanTake, buildCopyText, addToHistory, clampHeat, MAX_TAKE_LENGTH } from './logic.js';
import { checkTake, DEFAULT_MODEL } from './gemini.js';
import { drawCard, canvasToBlob, VERDICT_COLORS } from './card.js';

const STORE = {
  key: 'htc.apiKey',
  model: 'htc.model',
  search: 'htc.useSearch',
  history: 'htc.history',
};

const EXAMPLES = [
  'He is the greatest shooter of all time and it is not close',
  'Big men do not matter in the modern NBA',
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

const settings = () => ({
  apiKey: load(STORE.key, ''),
  model: load(STORE.model, '') || DEFAULT_MODEL,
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

function refreshSettingsUI() {
  const s = settings();
  els.apiKey.value = s.apiKey;
  els.model.value = s.model;
  els.useSearch.checked = s.useSearch;
  els.keyHint.hidden = Boolean(s.apiKey);
}
refreshSettingsUI();
if (!settings().apiKey) els.settingsDetails.open = true;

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

function redrawCard() {
  if (!current) return;
  drawCard(els.canvas, { take: current.take, result: current.result, seasonLabel: current.seasonLabel, size: selectedSize() });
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
  els.shareBtn.hidden = !(navigator.canShare && navigator.share);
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
    v.textContent = `${item.result?.verdict ?? ''} · Heat ${clampHeat(item.result?.heat)}`;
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
  remove(STORE.history);
  renderHistory();
});

// ---- check ----
els.form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const take = cleanTake(els.take.value);
  if (!take) { setStatus('Type a take first.', 'error'); els.take.focus(); return; }
  const s = settings();
  if (!s.apiKey) {
    setStatus('Add your free Gemini key in Settings first.', 'error');
    els.settingsDetails.open = true;
    els.apiKey.focus();
    return;
  }
  const season = SEASONS.find((x) => x.value === els.season.value) || SEASONS[0];
  els.checkBtn.disabled = true;
  setStatus(s.useSearch ? 'Checking the numbers (searching for current stats)…' : 'Checking the numbers…', 'loading');
  try {
    const out = await checkTake({ apiKey: s.apiKey, model: s.model, take, seasonText: season.prompt, useSearch: s.useSearch });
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
    save(STORE.history, JSON.stringify(addToHistory(loadHistory(), entry)));
    renderHistory();
    setStatus(out.searchFellBack ? 'Done. Search was not available, so this was checked without it.' : '');
    els.result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    setStatus(err?.message || 'Something went wrong. Try again.', 'error');
    if (err?.kind === 'key' || err?.kind === 'model') els.settingsDetails.open = true;
  } finally {
    els.checkBtn.disabled = false;
  }
});

// ---- card + sharing ----
document.querySelectorAll('input[name="card-size"]').forEach((r) => r.addEventListener('change', redrawCard));

function fileName() {
  return `hot-take-check-${selectedSize()}.png`;
}

els.downloadBtn.addEventListener('click', async () => {
  if (!current) return;
  try {
    const blob = await canvasToBlob(els.canvas);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName();
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } catch (err) {
    setStatus(err.message, 'error');
  }
});

els.shareBtn.addEventListener('click', async () => {
  if (!current) return;
  try {
    const blob = await canvasToBlob(els.canvas);
    const file = new File([blob], fileName(), { type: 'image/png' });
    const text = `${current.result.verdict} (Heat ${clampHeat(current.result.heat)}): "${current.take}"`;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Hot Take Check', text });
    } else {
      await navigator.share({ title: 'Hot Take Check', text: buildCopyText(current.take, current.result, { seasonLabel: current.seasonLabel }) });
    }
  } catch (err) {
    if (err?.name !== 'AbortError') setStatus('Sharing did not work here. Try Download PNG instead.', 'error');
  }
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
  const text = buildCopyText(current.take, current.result, { seasonLabel: current.seasonLabel, sources: current.sources || [] });
  const ok = await copyText(text);
  els.copyBtn.textContent = ok ? 'Copied!' : 'Copy failed';
  setTimeout(() => { els.copyBtn.textContent = 'Copy as text'; }, 1800);
});
