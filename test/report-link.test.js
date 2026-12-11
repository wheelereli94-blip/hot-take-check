// Tests for the "Report this result" email link. Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reportMailto, reportBody, shortResultText, REPORT_EMAIL, REPORT_MAX_RESULT_CHARS } from '../js/report-link.js';

const APP = 'Hot Take Check';

function parse(href) {
  assert.ok(href.startsWith(`mailto:${REPORT_EMAIL}?`), href);
  const params = new URLSearchParams(href.slice(href.indexOf('?') + 1));
  return { subject: params.get('subject'), body: params.get('body') };
}

test('report link goes to info@by5.app with the app name in the subject', () => {
  assert.equal(REPORT_EMAIL, 'info@by5.app');
  const { subject, body } = parse(reportMailto(APP));
  assert.equal(subject, `Report: ${APP} result`);
  assert.match(body, /What was wrong with the AI result\?/);
  assert.match(body, /do not paste your API key/);
  assert.doesNotMatch(body, /The AI result \(edit/, 'no result section when no result is given');
});

test('report link encodes spaces and new lines safely (no raw spaces, & or line breaks)', () => {
  const href = reportMailto(APP, 'A & B\nC = D?');
  assert.doesNotMatch(href.slice('mailto:'.length), /[\s]/);
  assert.equal(href.split('&').length, 2, 'only the one & between subject and body');
  assert.match(href, /%0D%0A/);
  assert.match(parse(href).body, /A & B\r\nC = D\?/);
});

test('short AI result text is included and can be read back', () => {
  const { body } = parse(reportMailto(APP, '  Verdict: FALSE  '));
  assert.match(body, /The AI result \(edit or delete anything before you send\):\r\nVerdict: FALSE$/);
});

test('long AI result text is capped at about 500 characters', () => {
  const long = 'x'.repeat(5000);
  const short = shortResultText(long);
  assert.equal(Array.from(short).length, REPORT_MAX_RESULT_CHARS);
  assert.ok(short.endsWith('…'));
  const { body } = parse(reportMailto(APP, long));
  assert.ok(body.length < REPORT_MAX_RESULT_CHARS + 400, `body is short (${body.length})`);
  assert.equal(shortResultText('🔥'.repeat(600)).length, (REPORT_MAX_RESULT_CHARS - 1) * 2 + 1, 'emoji are not cut in half');
});

test('key-like strings never go into the email', () => {
  const key = 'AIzaSyA1234567890abcdefghijklmnopqrstu';
  const href = reportMailto(APP, `result ${key} end`);
  assert.ok(!href.includes(key));
  assert.ok(!decodeURIComponent(href).includes(key));
  assert.match(parse(href).body, /result \[removed\] end/);
});

test('empty or odd input still gives a working link', () => {
  assert.equal(parse(reportMailto('', null)).subject, 'Report: App result');
  assert.equal(parse(reportMailto(` ${APP}\n`)).subject, `Report: ${APP} result`);
  assert.equal(shortResultText(undefined), '');
  assert.equal(reportBody(), reportBody(''));
});

test('the app shows the report link, privacy mentions it and the service worker precaches it', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  assert.match(read('index.html'), /Report this result/);
  assert.match(read('js/app.js'), /import \{ reportMailto \} from '\.\/report-link\.js';/);
  assert.match(read('js/app.js'), /reportMailto\('Hot Take Check'/);
  assert.match(read('privacy.html'), /Report this result[\s\S]*mailto:info@by5\.app[\s\S]*only with what you choose to send/);
  assert.match(read('play/listing.md'), /Done: a \*\*Report this result\*\* link/);
  assert.doesNotMatch(read('play/listing.md'), /no in-app report button/);
  assert.match(read('sw.js'), /'(\.\/)?js\/report-link\.js'/);
});

test('on-screen text, tags, manifest, README and Play files say basketball, not the league name', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  for (const f of ['index.html', 'manifest.webmanifest', 'README.md', 'play/listing.md', 'privacy.html']) {
    assert.doesNotMatch(read(f), /\bNBA\b/, `${f} should not name the league`);
  }
  const html = read('index.html');
  assert.match(html, /<title>Hot Take Check: Free Basketball Take Checker \| BY5<\/title>/);
  assert.match(html, /Type a basketball hot take\./);
  assert.match(html, /Not affiliated with any league or team\./);
  assert.match(read('README.md'), /Not affiliated with any league or team\./);
  // The examples the app shows on screen are neutral too.
  const examples = read('js/app.js').match(/const EXAMPLES = \[([\s\S]*?)\];/)[1];
  assert.doesNotMatch(examples, /\bNBA\b/);
});

test('a non-basketball take gets a ruling worded without the league name', async () => {
  const { buildPrompt } = await import('../js/logic.js');
  const { system } = buildPrompt('Pizza is good', 'all-time history');
  assert.match(system, /say in the ruling that it is not a basketball take\./);
});
