// Tests for js/by5-link.js (kept, unused here) and that this app shows no BY5 promotion. Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  by5Link, by5Utm, by5SignupLink, by5FindProLink, by5HomeLink, BY5_ORIGIN, BY5_MEDIUM, BY5_CAMPAIGN,
} from '../js/by5-link.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const REPO = 'hot-take-check';
const UTM = `utm_source=${REPO}&utm_medium=free-app&utm_campaign=free-tools`;

/** All <a> tags in a page that point at by5.app, with &amp; turned back into &. */
function by5Anchors(html) {
  return [...html.matchAll(/<a\b[^>]*href="(https:\/\/by5\.app[^"]*)"[^>]*>/g)]
    .map((m) => ({ tag: m[0], href: m[1].replace(/&amp;/g, '&') }));
}

test('by5Link builds by5.app links with params in order and skips empty ones', () => {
  assert.equal(BY5_ORIGIN, 'https://by5.app');
  assert.equal(by5Link(), 'https://by5.app/');
  assert.equal(by5Link('/register', { plan: 'free' }), 'https://by5.app/register?plan=free');
  assert.equal(by5Link('/x', { a: '1', b: '', c: null, d: undefined, e: ' 2 ' }), 'https://by5.app/x?a=1&e=2');
  assert.equal(by5Link('/x', { q: 'a b&c=d' }), 'https://by5.app/x?q=a%20b%26c%3Dd');
  assert.equal(by5Link('', null), 'https://by5.app/');
});

test('by5Link only ever points at by5.app', () => {
  for (const bad of ['//evil.example', 'https://evil.example', 'evil.example', '/a//b', '/../x', '/x?y=1', '/x#y', '/X']) {
    assert.throws(() => by5Link(bad), /bad path/, bad);
  }
});

test('UTM tags say only which tool and which spot', () => {
  assert.deepEqual(by5Utm(REPO, 'result'), {
    utm_source: REPO, utm_medium: BY5_MEDIUM, utm_campaign: BY5_CAMPAIGN, utm_content: 'result',
  });
  assert.equal(BY5_MEDIUM, 'free-app');
  assert.equal(BY5_CAMPAIGN, 'free-tools');
});

test('sign-up, find-a-pro and home links match the agreed format exactly', () => {
  assert.equal(by5SignupLink(REPO, 'result'), `https://by5.app/register?plan=free&${UTM}&utm_content=result`);
  assert.equal(by5SignupLink(REPO, 'result', 'cleaning'),
    `https://by5.app/register?plan=free&${UTM}&utm_content=result&trade=cleaning`);
  assert.equal(by5FindProLink(REPO, 'result'), `https://by5.app/find-a-pro?${UTM}&utm_content=result`);
  assert.equal(by5HomeLink(REPO, 'footer'), `https://by5.app/?${UTM}&utm_content=footer`);
});

test('hot-take-check shows no BY5 promotion: no by5.app link in index.html outside the privacy page', () => {
  const html = read('index.html');
  assert.deepEqual(by5Anchors(html), [], 'no <a> to by5.app in index.html');
  // Nothing visible links or points to by5.app either (JSON-LD publisher data is not a link).
  const body = html.slice(html.indexOf('<body'));
  assert.doesNotMatch(body, /https?:\/\/(www\.)?by5\.app/);
  for (const line of [/Part of BY5's free tools/i, /Made with BY5/i, /Powered by BY5/i, /See BY5/i, /free to start/i]) {
    assert.doesNotMatch(html, line);
  }
  assert.doesNotMatch(read('js/app.js'), /by5-link|by5HomeLink|by5-footer/);
  assert.doesNotMatch(read('js/card.js'), /by5/i, 'no BY5 mark on the share card');
});

test('the embed page, llms.txt and README carry no BY5 promo link or credit', () => {
  const embedHtml = read('embed.html');
  assert.deepEqual(by5Anchors(embedHtml), []);
  assert.doesNotMatch(embedHtml, /Powered by BY5|Made by BY5|by BY5|\| BY5/);
  assert.doesNotMatch(read('llms.txt'), /https?:\/\/(www\.)?by5\.app|made by BY5/i);
  assert.doesNotMatch(read('README.md'), /Powered by BY5" link|title="Hot Take Check by BY5"/);
});

test('the privacy page keeps BY5 as the legal operator and contact, without a promo link', () => {
  const p = read('privacy.html');
  assert.match(p, /made and operated by BY5 \(<a href="https:\/\/by5\.app\/"[^>]*>by5\.app<\/a>\)/);
  assert.match(p, /<p>BY5, <a href="mailto:info@by5\.app">info@by5\.app<\/a>, <a href="https:\/\/by5\.app\/"/);
  assert.doesNotMatch(p, /Made with BY5|utm_source=/);
  for (const { tag } of by5Anchors(p)) {
    assert.match(tag, /target="_blank"/, tag);
    assert.match(tag, /rel="noopener"/, tag);
  }
});

test('BY5 wording is honest: no claim that this tool is already inside BY5', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /inside BY5|in your BY5|Save this to|included in BY5|comes with BY5/i);
  assert.doesNotMatch(html, /by5-cta[^>]*role="dialog"|alert\(/, 'no pop-ups');
});

test('by5-link.js stays (unused) and precached, so it matches the other tools', () => {
  assert.match(read('sw.js'), /'(\.\/)?js\/by5-link\.js'/);
});
