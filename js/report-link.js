// Builds the "Report this result" email link (Google Play AI-Generated Content policy).
// Pure: no DOM, no network. The link only opens the visitor's own email app with a draft
// they can edit or cancel. It never carries an API key, files, photos or document text.

export const REPORT_EMAIL = 'info@by5.app';
export const REPORT_MAX_RESULT_CHARS = 500;

// Anything that looks like a Google API key is blanked, just in case it ever ends up in a result.
const KEY_PATTERN = /AIza[0-9A-Za-z_-]{20,}/g;

/** Trim, drop key-like strings and cap the AI result at REPORT_MAX_RESULT_CHARS characters. */
export function shortResultText(text, max = REPORT_MAX_RESULT_CHARS) {
  const clean = String(text ?? '')
    .replace(KEY_PATTERN, '[removed]')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const chars = Array.from(clean); // count by character so emoji are never cut in half
  if (chars.length <= max) return clean;
  return `${chars.slice(0, max - 1).join('').trimEnd()}…`;
}

/** Body of the report email: what to describe, plus the short AI result if one is given. */
export function reportBody(resultText = '') {
  const lines = [
    'What was wrong with the AI result? (for example: offensive, harmful, hateful, or badly wrong)',
    '',
    '',
    'Please do not paste your API key, documents or photos into this email.',
  ];
  const result = shortResultText(resultText);
  if (result) lines.push('', 'The AI result (edit or delete anything before you send):', result);
  return lines.join('\n');
}

/** mailto: link to info@by5.app with subject "Report: <App name> result" and a short prefilled body. */
export function reportMailto(appName, resultText = '') {
  const name = String(appName ?? '').replace(/\s+/g, ' ').trim() || 'App';
  const subject = `Report: ${name} result`;
  const body = reportBody(resultText).replace(/\n/g, '\r\n');
  return `mailto:${REPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
