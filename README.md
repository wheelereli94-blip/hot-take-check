# Hot Take Check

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

- No server, no accounts, no tracking. The page runs fully in your browser.
- Your key is saved only in your browser's localStorage and sent only to Google's Gemini API (`generativelanguage.googleapis.com`).
- Your take is sent to Google to be checked. **On the free tier, Google may use what you send to improve its products.** See Google's terms for details.
- Your history (last 30 checks) stays in your browser's localStorage. Use **Clear all** to delete it, and **Remove key** to delete the key.
- The offline cache (service worker) stores only the app's own files. Calls to Google are never cached.

- **BY5 links:** the only BY5 link is the small "Made with BY5" footer credit (no link on the result card). It carries UTM tags that say only which tool and spot the click came from (built in `js/by5-link.js`).

## Google Search grounding: what we found (checked December 2026)

Sources: <https://ai.google.dev/gemini-api/docs/google-search> and <https://ai.google.dev/gemini-api/docs/pricing>

- The app calls `POST https://generativelanguage.googleapis.com/v1beta/models/MODEL:generateContent` with `"tools": [{"google_search": {}}]` and reads `candidates[0].groundingMetadata` (`groundingChunks[].web.uri/title`, `webSearchQueries`, `searchEntryPoint.renderedContent`). The search docs page now mainly shows a newer `interactions` endpoint (citations as `url_citation` annotations), but this app uses `generateContent` as specified; if Google retires `groundingMetadata` there, `js/logic.js#extractGrounding` is the one place to update.
- **Free tier:** the pricing page lists Search grounding as **"Not available"** on the free tier for Gemini 3 models, including **Gemini 3.1 Flash-Lite** (the default model here). Gemini 2.5 Flash and 2.5 Flash-Lite list grounding as free up to 500 requests per day on the free tier.
- **Paid tier:** Gemini 3 models get 5,000 grounded search queries per month free (shared across Gemini 3), then $14 per 1,000 search queries; one prompt can trigger several queries.
- The default model is `gemini-2.5-flash`, because its free tier includes search (up to 500 requests a day). Gemini 3 models do not include search on the free tier; if you switch to one with a free key, the app retries **without** search and shows "Stats may be out of date".
- The docs do not say whether JSON mode (`responseSchema`) works together with search on all models, so with search on the app asks for strict JSON in the prompt and parses it defensively. With search off it uses `responseMimeType: application/json`.
- Google's terms ask apps to show the search suggestions it returns; the app shows `searchEntryPoint.renderedContent` in a sandboxed frame under the sources.

## Google Play

This app can also ship on Google Play as a Trusted Web Activity (TWA): a small Android app that opens the live site
(<https://wheelereli94-blip.github.io/hot-take-check/>) full screen in Chrome, with no browser bar.

- `android/twa-manifest.json`: the [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) config. Package name
  `app.by5.hottakecheck`, launcher name "Hot Take", version 1.0.0 (code 1).
- `android/.gitignore`: keeps signing keys and build outputs out of git.
- `play/listing.md`: store listing draft (name, descriptions, content rating, Data safety and App access answers, screenshot list).
- `play/icon-512.png` and `play/feature-graphic.png`: store graphics. Redraw with `python3 tools/make-play-images.py`.
- `privacy.html`: the privacy policy (linked in the footer; use its live address in Play Console).

The build happens **after the site is public**, because Bubblewrap downloads the icons from the live site and the
Android app checks `https://wheelereli94-blip.github.io/.well-known/assetlinks.json` (in the
`wheelereli94-blip.github.io` repo) to open without a browser bar. Then, on a computer with Node:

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
