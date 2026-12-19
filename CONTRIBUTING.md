# Contributing to FB Marketplace Deal Checker

Thanks for your interest in helping out! This is a small, build-step-free Manifest V3 Chrome extension written in plain JavaScript. The extension itself has no bundler and no runtime dependencies. Node is only needed to run the unit tests and the packaging script.

By participating in this project you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## Ways to contribute

- Report bugs or Facebook Marketplace layout changes (see [Reporting issues](#reporting-issues)).
- Pick up an open issue, especially ones labeled [`good first issue`](https://github.com/ColeBallard/FB-Marketplace-Deal-Checker/labels/good%20first%20issue) or [`help wanted`](https://github.com/ColeBallard/FB-Marketplace-Deal-Checker/labels/help%20wanted).
- Improve documentation.
- Suggest new features, such as more marketplaces, more price sources, or other AI providers.

If you want to work on an issue, leave a comment on it first so two people don't duplicate work.

## Project layout

| File | What it does |
| --- | --- |
| `manifest.json` | Extension manifest (Manifest V3). Declares permissions, host permissions, the content script, the background service worker, the popup, and the options page. |
| `listing_extract.js` | Shared Facebook Marketplace selectors and listing extraction (`DealCheckerExtract.extractListingInfo`). Loaded by the content script and reused by the popup. |
| `html.js` | Shared `escapeHtml()` helper for the overlay and popup. |
| `pricing.js` | Pure price parsing, bounds, `dedupeCloseValues`, `computeStats`, and `dealScore` helpers. Imported by the service worker and unit tests. |
| `llm_providers.js` | Provider registry for optional AI condition summaries (OpenAI, Anthropic, Gemini, Ollama). |
| `content_script.js` | Runs on `facebook.com/marketplace/*` pages. Injects the floating **Deal Check** button, reads listing info through the shared extractor, sends a `RUN_DEAL_CHECK` message, and shows the results overlay. |
| `background.js` | Service worker. Fetches Google Shopping, Amazon, and eBay results, computes price stats, optionally asks the selected LLM for a condition summary, and calculates the Deal Score. |
| `popup.html` / `popup.js` | The toolbar popup. Collects listing info from the current tab and supports an optional override search query. |
| `options.html` / `options.js` | Optional AI provider settings stored in `chrome.storage.local`. |
| `styles.css` | Shared styles for the popup and options page. |
| `icon*.png` | Extension icons. |
| `tests/` | Node unit tests (`npm test`). |
| `scripts/package.sh` | Builds a release zip of runtime files only (`npm run package`). |

### How a deal check flows

1. The user clicks the floating **Deal Check** button (handled by `content_script.js`) or **Run** in the popup (handled by `popup.js`).
2. The shared extractor in `listing_extract.js` collects the listing title, parsed price, and description. The floating button sends the description in the `RUN_DEAL_CHECK` payload.
3. `background.js` searches Google Shopping, Amazon, and eBay for the title (or the popup's override query), extracts dollar prices from each results page, and computes best/average/median prices.
4. If an LLM API key is saved (or Ollama is selected), `background.js` asks that provider for a condition summary and a condition factor (0–1). Without a key, a default factor of `0.9` is used. Price comps and Deal Score still run with no key.
5. `dealScore` combines the listing price, market prices, and condition factor into a score from 0 to 100, which is shown in the overlay or popup.

## Development setup

1. **Fork** this repository on GitHub, then clone your fork:
   ```bash
   git clone https://github.com/<your-username>/FB-Marketplace-Deal-Checker.git
   cd FB-Marketplace-Deal-Checker
   ```
2. **Run the unit tests** (Node 18+; no `npm install` required):
   ```bash
   npm test
   ```
3. **Load the extension in Chrome:**
   1. Open `chrome://extensions`.
   2. Turn on **Developer mode** (top-right toggle).
   3. Click **Load unpacked** and select the repository folder (the one containing `manifest.json`).
   4. Pin the extension from the puzzle-piece menu if you like.
4. **(Optional) Add an LLM API key:** right-click the extension icon → **Options**, choose a provider, paste a key if that provider needs one, and click **Save**. Deal checks still run without a key; the condition summary is simply skipped.
5. Open a Facebook Marketplace item page (`facebook.com/marketplace/item/...`) and click the floating **Deal Check** button, or open the popup and click **Run**.
6. **Build a release zip:**
   ```bash
   npm run package
   ```
   This writes `dist/fb-marketplace-deal-checker-v<version>.zip` containing only the extension runtime files.

### Tips while developing

- After editing any file, click the **reload** (↻) button for the extension on `chrome://extensions`, then refresh the Marketplace tab. Content script changes only apply after the page is reloaded.
- To debug `background.js`, click the **service worker** link for the extension on `chrome://extensions` to open its DevTools.
- To debug `content_script.js`, open DevTools on the Marketplace tab.
- To debug the popup, right-click the popup and choose **Inspect**.
- Never commit API keys or other secrets. Keys belong only in the browser's `chrome.storage.local`.

## Branch and pull request workflow

1. Create a branch from `main` using one of these prefixes:
   - `feature/<short-name>` for new features or improvements
   - `bug/<short-name>` for bug fixes (including broken selectors)
2. Make your changes. Keep pull requests focused on one issue where possible.
3. Run `npm test`, then test manually in Chrome with the unpacked extension: run a deal check from the floating button **and** from the popup on at least one Marketplace item page.
4. Push your branch to your fork and open a pull request against `main` in this repository.
5. Fill out the pull request template, link the issue it addresses (for example, `Fixes #12`), and describe how you tested.
6. A maintainer will review your PR. Please respond to review feedback; small follow-up commits are fine.

### Style guidelines

- Match the existing code style (plain JavaScript, 4-space indentation in most files).
- Keep the extension dependency-free unless a dependency has been discussed and agreed in an issue first.
- Update the README if your change affects installation, setup, or user-facing behavior.

## Adding an LLM provider

Condition summaries go through `LLM_PROVIDERS` in `llm_providers.js`. To add a provider:

1. Add an entry with `id`, `name`, `defaultModel`, `requiresKey`, `origins`, and `summarize({ apiKey, model, title, description, baseUrl })`.
2. Return `{ summary, conditionFactor }` and clamp `conditionFactor` to 0–1. On a missing key or a failed call, return `conditionFactor: 0.9`.
3. If the provider needs a new host, add it to `optional_host_permissions` in `manifest.json` and request that origin from `options.js` when the user selects the provider. Do not add `*://*/*`.
4. Add the provider to the selector in `options.html`.
5. Never log or display API keys.

## Reporting issues

Use the issue templates:

- **Bug report** — something doesn't work as expected.
- **Feature request** — an idea for a new capability.
- **Broken Facebook Marketplace selector** — the extension stopped reading the title, price, or description, usually because Facebook changed its page layout.

### Fixing broken Facebook Marketplace selectors

Facebook frequently changes its Marketplace markup. Selectors live in one place: `SELECTORS` in `listing_extract.js`. Both the floating button and the popup use `extractListingInfo()`, so a layout fix only needs to land there.

Each field is an ordered list of fallbacks. The first selector that returns a non-empty value wins. Current fallbacks include:

| Field | Selectors / approach |
| --- | --- |
| Title | `h1 span`, then `h1`, `h2`, `meta[property='og:title']`, then `document.title` |
| Price | `h1 ~ div span`, then product/OG price meta tags, then the first `$` amount in the page text |
| Location | `a[href*='/marketplace/'] span`, then profile/location fallbacks |
| Description | Dedicated description selectors, then the first `span` containing `Price:`, then joined `div, p` text |

To add a fallback, insert the new selector at the front of the matching list in `listing_extract.js` and keep the previous selectors after it.

To report a breakage:

1. Open the **Broken Facebook Marketplace selector** issue template.
2. Include the Marketplace item URL (if it's public), which field failed (title, price, description), whether you used the floating button or the popup, and your browser/version.
3. If possible, open DevTools on the listing, inspect the element showing the title/price, and paste a **sanitized** snippet of the surrounding HTML (remove personal info such as seller names, profile links, and locations).

To fix a breakage:

1. Create a `bug/<short-name>` branch.
2. Find a selector that reliably matches the field on the current layout. Prefer stable attributes (for example `aria-label`, `role`, or semantic elements) over generated class names, which change often.
3. Add the new selector as the first fallback in `listing_extract.js` so older layouts keep working.
4. Run `npm test` and check a deal check from both the floating button and the popup.
5. Test on several listings (different categories and price formats) and open a PR describing what changed.

## Questions

Open an issue with the `question` label, and a maintainer or community member will help.
