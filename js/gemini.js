// Calls the Google Gemini REST API from the browser with the visitor's own key.
import { aiFetch } from './freetries.js';
import { buildPrompt, getResponseText, extractGrounding, blockedReason, classifyApiError, parseModelText } from './logic.js';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
// Google retired gemini-2.5-flash for new keys (Dec 2026: 404 "no longer available to new users").
// The "latest" alias follows Google's current Flash model, so the default can't go stale again.
// If search isn't allowed on a free key, checkTake retries without it and the UI says so.
export const DEFAULT_MODEL = 'gemini-flash-latest';
/** Saved model names Google no longer serves; treated as "use the default". */
export const RETIRED_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
const TIMEOUT_MS = 90000;

export class CheckError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}

async function callOnce({ apiKey, model, take, seasonText, useSearch }) {
  const { system, user } = buildPrompt(take, seasonText, { useSearch });
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig: {},
  };
  if (useSearch) {
    // JSON mode is not allowed with search on every model, so the prompt asks for JSON instead.
    body.tools = [{ google_search: {} }];
  } else {
    body.generationConfig.responseMimeType = 'application/json';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await aiFetch(`${API_BASE}${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw new CheckError('timeout', 'This took too long. Try again.');
    throw new CheckError('network', 'Could not reach Google. Check your internet connection and try again.');
  } finally {
    clearTimeout(timer);
  }

  let json = null;
  try { json = await res.json(); } catch { /* non-JSON body */ }

  if (!res.ok) {
    const { kind, message } = classifyApiError(res.status, json, useSearch);
    throw new CheckError(kind, message);
  }

  const blocked = blockedReason(json);
  if (blocked) throw new CheckError('blocked', blocked);

  const parsed = parseModelText(getResponseText(json));
  if (!parsed.ok) throw new CheckError('parse', parsed.error);

  return { result: parsed.result, grounding: useSearch ? extractGrounding(json) : { sources: [], queries: [], suggestionsHtml: '' } };
}

/**
 * Runs a check. If search is on but not available for this key/model,
 * retries once without search and marks the result so the UI can say so.
 */
export async function checkTake({ apiKey, model = DEFAULT_MODEL, take, seasonText, useSearch = true }) {
  if (!apiKey) throw new CheckError('key', 'Add your free Gemini key in Settings first.');
  if (useSearch) {
    try {
      const out = await callOnce({ apiKey, model, take, seasonText, useSearch: true });
      return { ...out, searched: true, searchFellBack: false };
    } catch (err) {
      if (err?.kind !== 'grounding') throw err;
      const out = await callOnce({ apiKey, model, take, seasonText, useSearch: false });
      return { ...out, searched: false, searchFellBack: true };
    }
  }
  const out = await callOnce({ apiKey, model, take, seasonText, useSearch: false });
  return { ...out, searched: false, searchFellBack: false };
}
