// Tests for the links to by5.app (js/by5-link.js) and where this app shows them. Run with: node --test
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

// Every link this app should show, and the file it is in.
const EXPECTED = [
  ['index.html', by5HomeLink(REPO, 'footer')],
  ['privacy.html', by5HomeLink(REPO, 'footer')],
];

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

test('this app shows the expected BY5 links, built the same way as by5-link.js', () => {
  for (const [file, href] of EXPECTED) {
    const hrefs = by5Anchors(read(file)).map((a) => a.href);
    assert.ok(hrefs.includes(href), `${file} links to ${href}\nfound: ${hrefs.join('\n')}`);
  }
});

test('every by5.app link opens in a new tab safely; app links carry this tool\'s UTM tags', () => {
  for (const file of ['index.html', 'privacy.html']) {
    const html = read(file);
    const anchors = by5Anchors(html);
    assert.ok(anchors.length > 0, `${file} has BY5 links`);
    for (const { tag, href } of anchors) {
      assert.match(tag, /target="_blank"/, tag);
      assert.match(tag, /rel="noopener"/, tag);
      if (file === 'index.html') {
        if (href.includes('utm_medium=embed&')) { assert.match(href, /utm_content=embed(&|$)/, href); continue; } // "Powered by BY5" in embed mode
        assert.ok(href.includes(UTM), `${file}: ${href} carries UTM tags`);
        assert.match(href, /utm_content=(result|footer|home|about)(&|$)/, href);
      }
    }
    assert.doesNotMatch(html, /href="https:\/\/by5\.app[^"]*&(?!amp;)/, `${file} writes & as &amp; in BY5 links`);
    const made = [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>Made with BY5<\/a>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
    assert.ok(made.length > 0, `${file} keeps the Made with BY5 link`);
    for (const href of made) assert.equal(href, by5HomeLink(REPO, 'footer'), `${file} Made with BY5 link`);
  }
});

test('BY5 wording is honest: no claim that this tool is already inside BY5', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /inside BY5|in your BY5|Save this to|included in BY5|comes with BY5/i);
  assert.doesNotMatch(html, /by5-cta[^>]*role="dialog"|alert\(/, 'no pop-ups');
});

test('service worker precaches by5-link.js, privacy explains the tags, README mentions the links', () => {
  assert.match(read('sw.js'), /'(\.\/)?js\/by5-link\.js'/);
  assert.match(read('privacy.html'), /Links to by5\.app[^<]*tags that tell BY5 which tool[^<]*nothing about you/);
  assert.match(read('README.md'), /BY5 links/);
  assert.match(read('js/app.js'), /from '\.\/by5-link\.js'/);
});

test('hot-take-check keeps BY5 to the footer credit, the "Part of BY5\'s free tools" line and the embed-only credit, nothing on the result card', () => {
  const html = read('index.html');
  const anchors = by5Anchors(html);
  assert.equal(anchors.length, 3);
  assert.ok(anchors.some((a) => /utm_content=footer/.test(a.href)));
  assert.ok(anchors.some((a) => /utm_content=about/.test(a.href)));
  assert.ok(anchors.some((a) => /utm_medium=embed/.test(a.href)));
  const result = html.slice(html.indexOf('id="result"'), html.indexOf('</section>', html.indexOf('id="result"')));
  assert.doesNotMatch(result, /https:\/\/by5\.app/);
});
