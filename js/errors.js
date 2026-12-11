// Sorts any error from the AI call into one coarse category, for friendly messages and for
// the result_failed stat. Only the category is ever sent, never the message. Same file in every tool.

export const ERROR_CATEGORIES = ['no_key', 'bad_key', 'quota', 'network', 'blocked', 'parse', 'model', 'server', 'other'];

const KIND_MAP = [
  [/^(no-key|no_key|nokey)$/, 'no_key'],
  [/^(key|bad-key|bad_key|http-401|http-403)$/, 'bad_key'],
  [/^(rate|rate-limit|rate_limit|quota|http-429)$/, 'quota'],
  [/^(network|timeout|offline|abort)$/, 'network'],
  [/^(blocked|safety)$/, 'blocked'],
  [/^(parse|format|bad-json|bad_json|empty|json)$/, 'parse'],
  [/^(model|http-404)$/, 'model'],
  [/^(server|http-5\d\d)$/, 'server'],
];

/** 'bad_key', 'quota', 'network', 'blocked', 'parse', 'model', 'server', 'no_key' or 'other'. */
export function errorCategory(err) {
  const kind = String((err && (err.kind || err.code || err.category)) || '').toLowerCase();
  for (const [re, cat] of KIND_MAP) if (re.test(kind)) return cat;
  const msg = String((err && err.message) || err || '').toLowerCase();
  if (!msg) return 'other';
  if (/add (your|a) (free )?(gemini |google ai |api )?key|no key/.test(msg)) return 'no_key';
  if (/rate limit|too many requests|quota|resource_exhausted|limit for now/.test(msg)) return 'quota';
  if (/key (did not|didn't) work|refused this key|turned down this key|api key|key not valid/.test(msg)) return 'bad_key';
  if (/internet|could not reach|network|offline|took too long|timed? ?out/.test(msg)) return 'network';
  if (/blocked|safety/.test(msg)) return 'blocked';
  if (/model name|model was not found/.test(msg)) return 'model';
  if (/busy|having trouble|is down|server/.test(msg)) return 'server';
  if (/format|unreadable|could not be read|empty answer|no answer|sent back nothing|parse|json/.test(msg)) return 'parse';
  return 'other';
}

/** A plain message for a category, for places that have no message of their own. */
export function friendlyError(category) {
  switch (category) {
    case 'no_key': return 'Add your free Gemini key in Settings first. You can get one at aistudio.google.com/apikey.';
    case 'bad_key': return 'Your Gemini key did not work. Check it in Settings, or make a new free key at aistudio.google.com/apikey.';
    case 'quota': return 'Your free Gemini key hit Google\'s rate limit for now. Wait a minute and try again.';
    case 'network': return 'Could not reach Google. Check your internet connection and try again.';
    case 'blocked': return 'Google blocked this request for safety reasons. Try different wording or a different photo.';
    case 'parse': return 'The AI answer came back in a strange format. Please try again.';
    case 'model': return 'That model name was not found. Check the model in Settings, or reset it.';
    case 'server': return 'Google\'s AI service is busy right now. Try again in a little while.';
    default: return 'Something went wrong. Please try again.';
  }
}
