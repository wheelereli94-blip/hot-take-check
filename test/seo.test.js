// Checks the search, AI-assistant, embed, privacy and offline files for this tool.
// Same file in every free BY5 tool (it reads the app name from js/config.js). Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { CONFIG } from '../js/config.js';
import { iframeSnippet } from '../js/embed.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const html = read('index.html');
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const meta = (src, attr, name) => {
  const m = src.match(new RegExp(`<meta[^>]*${attr}="${name.replace(/[$.:]/g, '\\$&')}"[^>]*content="([^"]*)"`, 'i'))
    || src.match(new RegExp(`<meta[^>]*content="([^"]*)"[^>]*${attr}="${name.replace(/[$.:]/g, '\\$&')}"`, 'i'));
  return m ? decode(m[1]) : null;
};
const jsonLd = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

test('title and description: short, plain, free, with no BY5 promotion', () => {
  const title = decode(html.match(/<title>([^<]*)<\/title>/)[1]);
  assert.ok(title.length > 10 && title.length < 60, `title is ${title.length} chars: ${title}`);
  const desc = meta(html, 'name', 'description');
  assert.ok(desc && desc.length <= 155, `description is ${desc && desc.length} chars`);
  assert.match(desc, /free/i);
  assert.doesNotMatch(`${title} ${desc}`, /BY5/);
  assert.match(html, /<html lang="en"/);
});

test('canonical, Open Graph, Twitter card and theme color', () => {
  assert.match(html, new RegExp(`<link rel="canonical" href="${CONFIG.url}">`));
  assert.equal(meta(html, 'property', 'og:url'), CONFIG.url);
  assert.equal(meta(html, 'property', 'og:image'), `${CONFIG.url}og-image.png`);
  assert.equal(meta(html, 'name', 'twitter:card'), 'summary_large_image');
  assert.ok(meta(html, 'name', 'twitter:image').startsWith('https://'));
  assert.ok(meta(html, 'property', 'og:title') && meta(html, 'property', 'og:description'));
  assert.ok(meta(html, 'name', 'theme-color'));
  assert.ok(existsSync(join(ROOT, 'og-image.png')));
});

test('JSON-LD: SoftwareApplication (free, by BY5) and a three-question FAQ', () => {
  const app = jsonLd.find((j) => j['@type'] === 'SoftwareApplication');
  assert.ok(app, 'SoftwareApplication JSON-LD');
  assert.equal(app['@context'], 'https://schema.org');
  assert.equal(app.name, CONFIG.appName);
  assert.equal(app.url, CONFIG.url);
  assert.equal(app.operatingSystem, 'Web, Android');
  assert.match(app.applicationCategory, /Application$/);
  assert.ok(app.description.length > 40);
  assert.equal(app.offers['@type'], 'Offer');
  assert.equal(String(app.offers.price), '0');
  assert.equal(app.offers.priceCurrency, 'USD');
  assert.deepEqual({ type: app.publisher['@type'], name: app.publisher.name, url: app.publisher.url }, { type: 'Organization', name: 'BY5', url: 'https://by5.app/' });
  const faq = jsonLd.find((j) => j['@type'] === 'FAQPage');
  assert.ok(faq, 'FAQPage JSON-LD');
  assert.equal(faq.mainEntity.length, 3);
  const qs = faq.mainEntity.map((q) => q.name).join(' ');
  assert.match(qs, /free/i);
  assert.match(qs, /data/i);
  assert.match(qs, /account/i);
  for (const q of faq.mainEntity) {
    assert.equal(q['@type'], 'Question');
    assert.equal(q.acceptedAnswer['@type'], 'Answer');
    assert.ok(q.acceptedAnswer.text.length > 20);
  }
});

test('visible, crawlable "What this does" text and noscript text, no BY5 line', () => {
  assert.match(html, /<h2[^>]*>What this does<\/h2>/);
  assert.doesNotMatch(html, /Part of BY5's free tools/);
  assert.match(html, /<noscript>[\s\S]*?\S[\s\S]*?<\/noscript>/);
  assert.match(html, /href="embed\.html"/);
});

test('settings have the stats switch and the webhook field', () => {
  assert.match(html, /id="stats-toggle"[^>]*checked|checked[^>]*id="stats-toggle"/);
  assert.match(html, /Share anonymous usage stats/);
  assert.match(html, /id="stats-gpc"[^>]*hidden/);
  assert.match(html, /<input[^>]*id="webhook-url"[^>]*type="url"|<input[^>]*type="url"[^>]*id="webhook-url"/);
  for (const id of ['webhook-save', 'webhook-test', 'webhook-remove', 'webhook-msg', 'stats-forget', 'stats-id']) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(html, /goes to the address you enter/);
});

test('embed and sponsor pieces are in place, and nothing frame-busts', () => {
  assert.match(html, /<script src="js\/embed-early\.js"><\/script>/);
  assert.doesNotMatch(html, /id="powered-by"/);
  const slot = html.match(/<aside id="sponsor-slot"[^>]*>([\s\S]*?)<\/aside>/);
  assert.ok(slot, 'sponsor slot');
  assert.match(slot[0], /hidden/);
  assert.equal(slot[1].replace(/<!--[\s\S]*?-->/g, '').trim(), '', 'sponsor slot is empty');
  for (const f of readdirSync(join(ROOT, 'js'))) {
    assert.doesNotMatch(read(`js/${f}`), /top\.location|window\.top\s*!==|frameElement/, `${f} must not frame-bust`);
  }
  assert.doesNotMatch(html, /<script[^>]+src="https?:/, 'no third-party scripts');
});

test('page security policy (if any) allows PostHog and webhooks', () => {
  const csp = meta(html, 'http-equiv', 'Content-Security-Policy');
  if (!csp) return;
  assert.match(csp, /connect-src[^;]*https:\/\/us\.i\.posthog\.com/);
  assert.match(csp, /connect-src[^;]*generativelanguage\.googleapis\.com/);
  assert.doesNotMatch(csp, /frame-ancestors/);
});

test('llms.txt follows llmstxt.org and links the right pages', () => {
  const t = read('llms.txt');
  assert.match(t, /^# \S/);
  assert.match(t, /\n> \S/);
  assert.match(t, /\n## /);
  for (const u of [CONFIG.url, `${CONFIG.url}privacy.html`, `${CONFIG.url}embed.html`]) assert.ok(t.includes(u), `llms.txt links ${u}`);
  assert.doesNotMatch(t, /https?:\/\/(www\.)?by5\.app/, 'llms.txt has no BY5 promo link');
  assert.match(t, /info@by5\.app/, 'contact stays');
});

test('sitemap.xml lists the app, privacy and embed pages', () => {
  const s = read('sitemap.xml');
  assert.match(s, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(s, /xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/);
  const locs = [...s.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(locs, [CONFIG.url, `${CONFIG.url}privacy.html`, `${CONFIG.url}embed.html`]);
});

test('embed.html gives the copy-paste iframe and the resize listener', () => {
  const e = read('embed.html');
  const snippet = iframeSnippet(CONFIG.url, CONFIG.appName).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  assert.ok(e.includes(snippet), 'iframe snippet');
  assert.match(e, /by5-tool/);
  assert.match(e, /resize/);
  assert.match(e, new RegExp(`<link rel="canonical" href="${CONFIG.url}embed\\.html">`));
  assert.match(e, /<script type="application\/ld\+json">|<title>/);
});

test('privacy policy describes usage stats and webhooks', () => {
  const p = read('privacy.html');
  assert.match(p, /Effective date: December 11, 2026/);
  assert.match(p, /id="usage-statistics"/);
  assert.match(p, /PostHog/);
  assert.match(p, /Global Privacy Control/);
  assert.match(p, /random/i);
  assert.match(p, /Share anonymous usage stats/);
  assert.match(p, /<h2[^>]*>Webhooks<\/h2>/);
  assert.match(p, /info@by5\.app/);
  assert.doesNotMatch(p, /No (accounts?, )?(no )?ads, no analytics|no analytics|No analytics/);
});

test('Play listing declares exactly what is now collected', () => {
  const l = read('play/listing.md');
  for (const t of ['App activity', 'App info and performance', 'Device or other IDs', 'Analytics', 'PostHog']) assert.ok(l.includes(t), t);
  assert.match(l, /No personal data like name, email or location is collected/);
  assert.doesNotMatch(l, /no analytics|No analytics/);
});

test('service worker precaches every script and the new pages', () => {
  const sw = read('sw.js');
  const list = sw.match(/const (?:APP_SHELL|PRECACHE|ASSETS|SHELL|FILES)[A-Z_]* = \[([\s\S]*?)\];/);
  assert.ok(list, 'precache list');
  const paths = [...list[1].matchAll(/'([^']+)'/g)].map((m) => m[1].replace(/^\.\//, ''));
  for (const f of readdirSync(join(ROOT, 'js'))) assert.ok(paths.includes(`js/${f}`), `js/${f} precached`);
  for (const f of ['embed.html', 'privacy.html', 'llms.txt', 'sitemap.xml']) assert.ok(paths.includes(f), `${f} precached`);
});

test('README explains analytics, embed, webhook and SEO files', () => {
  const r = read('README.md');
  for (const h of ['## Analytics', '## Embed', '## Webhook', '## SEO']) assert.ok(r.includes(h), h);
});
