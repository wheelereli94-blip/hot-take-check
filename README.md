# Hot Take Check

**Live:** https://hot-take-check.eli-4c5.workers.dev/ (Cloudflare Workers static assets, free plan). Cloudflare redeploys on every push to `main` (`wrangler.jsonc`; `.assetsignore` keeps tests and build files off the site).

Type a basketball hot take. Get a verdict card — **TRUE / MOSTLY TRUE / DEBATABLE / MOSTLY FALSE / FALSE** with a 0–100 **heat** score — plus the best stats for and against, ready to post in replies and group chats.

Not affiliated with any league or team. Text only: no team logos, league logos or player photos.

## What it does

- Checks your take with Google Gemini, using Google Search grounding so the stats are current.
- Shows the verdict, heat score (how bold the take is), a one-line ruling, 3 stats for, 3 stats against, and "the real answer".
- Lists the source links Google returned for the search.
- Draws a shareable card (1080×1350 or 1080×1080) that also says how many web sources the numbers came from. Share it in one tap, download the PNG, or copy the result as text.
- Keeps your last 30 checks on your device.

## New in this version

- **Install it like an app.** Add it to your home screen; it opens full screen and loads even with no signal (checking a take still needs internet).
- **Share into it.** On Android, once installed, share a post or link from another app to **Hot Take Check** and the text lands in the take box.
- **Share out in one tap.** **Share** sends the card image (where the phone allows it) with the verdict and a link back. If your browser has no share sheet, it copies the text and link and saves the image instead.
- **Links that pre-fill.** A shared link like `.../hot-take-check/?claim=Defense%20wins%20championships` opens the app with that take filled in, so friends can check it themselves. The link carries only the take, never the verdict.
- **Honest cards.** The card shows how many web sources Google returned and the top one, or says when no search was used.
- **Link previews.** Posting the app's link shows a title, a short description and a preview image.
- **History.** Your last 30 checks stay on your device with how long ago you ran them; re-checking the same take replaces the old one. **Clear all** removes them.
- **Phone-friendly.** Big tap targets, fits 360px-wide phones, respects the notch and home bar when installed, and follows your phone's light or dark setting.

## Install on your phone

- **iPhone (Safari):** open the site, tap the **Share** button, then **Add to Home Screen**.
- **Android (Chrome):** open the site, tap the **⋮** menu, then **Install app** (or **Add to Home screen**).

After you install it on Android, **Hot Take Check** shows up in the share menu of other apps.

## How to use

1. Get a free Gemini API key at <https://aistudio.google.com/apikey> and paste it in **Settings**.
2. Type a take (or tap an example) and pick a time frame.
3. Tap **Check it**, then share the card or copy the text.

## Privacy

- No accounts, and no tracking beyond anonymous usage stats you can turn off.
- Your key is saved only in your browser's localStorage and sent only to Google's Gemini API (`generativelanguage.googleapis.com`).
- Your take is sent to Google to be checked: straight there with your own key, or on a free try through BY5's free-tries server, which passes it to Google and keeps no copy. **On the free tier, Google may use what you send to improve its products.** See Google's terms for details.
- Your history (last 30 checks) stays in your browser's localStorage. Use **Clear all** to delete it, and **Remove key** to delete the key.
- The offline cache (service worker) stores only the app's own files. Calls to Google are never cached.

- **No BY5 promotion:** this tool shows no BY5 links, credits or "Powered by" lines, in the app, the embed, the share card or llms.txt (a test checks this). BY5 is named only as the operator and contact on the privacy page and in data-handling notes. `js/by5-link.js` is kept, unused, so it stays the same as in the other tools.

## Google Search grounding: what we found (checked December 2026)

Sources: <https://ai.google.dev/gemini-api/docs/google-search> and <https://ai.google.dev/gemini-api/docs/pricing>

- The app calls `POST https://generativelanguage.googleapis.com/v1beta/models/MODEL:generateContent` with `"tools": [{"google_search": {}}]` and reads `candidates[0].groundingMetadata` (`groundingChunks[].web.uri/title`, `webSearchQueries`, `searchEntryPoint.renderedContent`). The search docs page now mainly shows a newer `interactions` endpoint (citations as `url_citation` annotations), but this app uses `generateContent` as specified; if Google retires `groundingMetadata` there, `js/logic.js#extractGrounding` is the one place to update.
- **Free tier:** the pricing page lists Search grounding as **"Not available"** on the free tier for Gemini 3 models, including **Gemini 3.1 Flash-Lite** (the default model here). Gemini 2.5 Flash and 2.5 Flash-Lite list grounding as free up to 500 requests per day on the free tier.
- **Paid tier:** Gemini 3 models get 5,000 grounded search queries per month free (shared across Gemini 3), then $14 per 1,000 search queries; one prompt can trigger several queries.
- The default model is `gemini-flash-latest` (Google's alias for its current Flash model). Google stopped serving `gemini-2.5-flash` to new keys in Dec 2026 (404), so the old default broke every check; saved settings with a retired model now fall back to the default. If search isn't allowed on a free key, the app retries **without** search and shows "Stats may be out of date".
- The docs do not say whether JSON mode (`responseSchema`) works together with search on all models, so with search on the app asks for strict JSON in the prompt and parses it defensively. With search off it uses `responseMimeType: application/json`.
- Google's terms ask apps to show the search suggestions it returns; the app shows `searchEntryPoint.renderedContent` in a sandboxed frame under the sources.

## Google Play

This app can also ship on Google Play as a Trusted Web Activity (TWA): a small Android app that opens the live site
(<https://hot-take-check.eli-4c5.workers.dev/>) full screen in Chrome, with no browser bar.

- `android/twa-manifest.json`: the [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) config. Package name
  `app.by5.hottakecheck`, launcher name "Hot Take", version 1.0.0 (code 1).
- `android/.gitignore`: keeps signing keys and build outputs out of git.
- `play/listing.md`: store listing draft (name, descriptions, content rating, Data safety and App access answers, screenshot list).
- `play/icon-512.png` and `play/feature-graphic.png`: store graphics. Redraw with `python3 tools/make-play-images.py`.
- `privacy.html`: the privacy policy (linked in the footer; use its live address in Play Console).

The build happens **after the site is public**, because Bubblewrap downloads the icons from the live site and the
Android app checks `https://hot-take-check.eli-4c5.workers.dev/.well-known/assetlinks.json` (a `.well-known/assetlinks.json` file in this repo) to open without a browser bar. Then, on a computer with Node:

1. `npm i -g @bubblewrap/cli`
2. In `android/`, create your own signing key (keep the file and its passwords safe; they are never committed):
   `keytool -genkeypair -v -keystore android.keystore -alias android -keyalg RSA -keysize 2048 -validity 10000`
3. In `android/`: `bubblewrap update --skipVersionUpgrade` (creates the Android project from `twa-manifest.json`),
   then `bubblewrap build`. Upload `app-release-bundle.aab` in Play Console.
4. In Play Console, open App integrity, copy the app signing key's SHA-256 fingerprint and paste it into
   `.well-known/assetlinks.json` in the user-site repo for `app.by5.hottakecheck`.

Bubblewrap's Android template targets API level 36, which Google Play requires for new apps (`twa-manifest.json` has no
target SDK setting; `minSdkVersion` is Bubblewrap's default, 24). For each new release, raise `appVersionCode` and
`appVersionName` (for example with `bubblewrap update`).

## Run locally

It is a static site with no build step. ES modules need a local web server (opening the file directly will not work):

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

Tests (no installs, Node 20+):

```sh
node --test
```

## Files

- `index.html`, `styles.css` — the page.
- `js/app.js` — UI wiring, settings, history, share/download/copy.
- `js/gemini.js` — the Gemini API call, with retry without search.
- `js/card.js` — draws the verdict card on a canvas.
- `js/logic.js` — pure logic (prompt, parsing, heat clamp, sources, copy/share text, shared-link parsing, history) with tests in `test/`.
- `manifest.webmanifest`, `sw.js`, `icons/` — install to home screen, share target and offline cache. Bump `VERSION` in `sw.js` when you change the app's files.
- `og-image.png` — the link-preview image (1200×630).
- `tools/make-images.py` — redraws the PNG icons and the preview image with Pillow (`python3 tools/make-images.py`).
- `.nojekyll` — tells GitHub Pages to serve the files as they are.

## License

MIT. See [LICENSE](LICENSE).

## Analytics

Anonymous usage stats go to PostHog (the same project BY5 uses) by plain `fetch`/`sendBeacon` calls in
`js/track.js`, with no PostHog script or SDK. Events: `app_opened`, `key_saved`, `first_result`,
`result_created`, `result_shared`, `result_failed`, `install_prompt_shown`, `installed`,
`by5_link_clicked` (never fires here: this tool has no BY5 links), `embed_loaded`, `webhook_sent`, `report_clicked` and `$exception` (errors, at most 5 a
session). Each carries a random ID stored on the device (`hot-take-check-anon-id`), the app name and version, the page
address without query or hash, the referring domain, first-touch `utm_*` tags, platform (`web`, `installed` or
`twa`), a screen-width group and the browser language. Property values must be short tokens, so free text,
file contents, AI results, amounts and the Gemini key can't be sent. At most 200 events per device per day,
batched and sent when the page is hidden or every 20 events. No cookies, autocapture or session recording.

- **Turn it off for one person:** uncheck **Share anonymous usage stats** in Settings (stored as `hot-take-check-analytics` = `off`).
  Browsers that send Global Privacy Control are never tracked, and neither is `localhost` or a `file:` page.
- **Turn it off everywhere or move it:** edit `analytics.host` and `analytics.key` in `js/config.js`. A blank key turns
  stats off. The key is PostHog's public client-side project key, made to be shipped in front-end code.
- **Sponsor slot:** `ads: { enabled: false }` in `js/config.js` and an empty, hidden `<aside id="sponsor-slot">` below
  results. No ad code is loaded. Update `privacy.html` and the Play Data safety form before turning it on.

## Embed

Any site can show the tool in an iframe with `?embed=1`; see `embed.html` for the copy-paste code:

```html
<iframe src="https://hot-take-check.eli-4c5.workers.dev/?embed=1" loading="lazy" style="width:100%;border:0;min-height:640px" title="Hot Take Check"></iframe>
```

Embed mode hides the header and footer (no BY5 credit is shown). The page posts
`{ source: 'by5-tool', app, type: 'ready' | 'resize' | 'result', height, summary }` to the parent window; `summary`
only holds coarse fields (the heat score range and verdict level, never your take or the AI's words).

## Webhook

In Settings, people can add their own https webhook address and press **Send test**. After each result the app
POSTs `{ app, version, created_at, result }` as JSON to that address (falling back to a `no-cors` request when the
address doesn't allow browser requests). It sends the check you see: your take, the time frame, the verdict, heat score, ruling, stats for and against and the sources list. The Gemini key is never sent. Code: `js/webhook.js`.

## SEO and AI visibility

- `index.html` has a plain title and description, a canonical link, Open Graph and Twitter tags, `SoftwareApplication`
  and `FAQPage` JSON-LD, a visible "What this does" section and `<noscript>` text.
- `llms.txt` describes the tool for AI assistants (llmstxt.org format), and `sitemap.xml` lists the app, privacy and
  embed pages. `robots.txt` lives at the site root, not here.
- `test/seo.test.js` checks all of this.
