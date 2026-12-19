# Contributing to FB Marketplace Deal Checker

Thanks for your interest in helping out! This is a small, build-step-free Manifest V3 Chrome extension written in plain JavaScript, so it's easy to get started: no bundler, no package manager, no dependencies to install.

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
| `content_script.js` | Runs on `facebook.com/marketplace/*` pages. Injects the floating **Deal Check** button, reads the listing title/price/details from the page (`getListingInfo`), sends a `RUN_DEAL_CHECK` message to the background worker, and shows the results overlay (`showOverlay`). |
| `background.js` | Service worker. Defines the price providers (`PROVIDERS`: Google Shopping, Amazon, eBay), fetches and parses prices from their search pages, computes price stats (`computeStats`), asks OpenAI to summarize the item's condition (`summarizeConditionWithOpenAI`), and calculates the **Deal Score** (`dealScore`). |
| `popup.html` / `popup.js` | The toolbar popup. Runs a deal check on the current tab (via `chrome.scripting.executeScript`) and supports an optional override search query. |
| `options.html` / `options.js` | The options page where users save their OpenAI API key and model name to `chrome.storage.local` (`openai_api_key`, `openai_model`). |
| `styles.css` | Shared styles for the popup and options page. |
| `icon*.png` | Extension icons. |

### How a deal check flows

1. The user clicks the floating **Deal Check** button (handled by `content_script.js`) or **Run** in the popup (handled by `popup.js`).
2. The listing title, price, and description are collected from the page and sent as a `RUN_DEAL_CHECK` message.
3. `background.js` searches Google Shopping, Amazon, and eBay for the title (or the popup's override query), extracts dollar prices from each results page, and computes best/average/median prices.
4. If an OpenAI API key is saved, `background.js` asks OpenAI for a condition summary and a condition factor (0–1). Without a key, a default factor of `0.9` is used.
5. `dealScore` combines the listing price, market prices, and condition factor into a score from 0 to 100, which is shown in the overlay or popup.

## Development setup

1. **Fork** this repository on GitHub, then clone your fork:
   ```bash
   git clone https://github.com/<your-username>/FB-Marketplace-Deal-Checker.git
   cd FB-Marketplace-Deal-Checker
   ```
2. **Load the extension in Chrome:**
   1. Open `chrome://extensions`.
   2. Turn on **Developer mode** (top-right toggle).
   3. Click **Load unpacked** and select the repository folder (the one containing `manifest.json`).
   4. Pin the extension from the puzzle-piece menu if you like.
3. **(Optional) Add an OpenAI API key:** right-click the extension icon → **Options** (or use the Options link in the popup), paste your key, optionally set a model (default `gpt-4o-mini`), and click **Save**. Deal checks still run without a key; the condition summary is simply skipped.
4. Open a Facebook Marketplace item page (`facebook.com/marketplace/item/...`) and click the floating **Deal Check** button, or open the popup and click **Run**.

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
3. Test manually in Chrome with the unpacked extension: run a deal check from the floating button **and** from the popup on at least one Marketplace item page.
4. Push your branch to your fork and open a pull request against `main` in this repository.
5. Fill out the pull request template, link the issue it addresses (for example, `Fixes #12`), and describe how you tested.
6. A maintainer will review your PR. Please respond to review feedback; small follow-up commits are fine.

### Style guidelines

- Match the existing code style (plain JavaScript, 4-space indentation in most files).
- Keep the extension dependency-free unless a dependency has been discussed and agreed in an issue first.
- Update the README if your change affects installation, setup, or user-facing behavior.

## Reporting issues

Use the issue templates:

- **Bug report** — something doesn't work as expected.
- **Feature request** — an idea for a new capability.
- **Broken Facebook Marketplace selector** — the extension stopped reading the title, price, or description, usually because Facebook changed its page layout.

### Fixing broken Facebook Marketplace selectors

Facebook frequently changes its Marketplace markup, and the selectors in this extension are intentionally simple, so they can break without warning.

Current selectors (see `getListingInfo` in `content_script.js`):

| Field | Selector / approach |
| --- | --- |
| Title | `h1 span` |
| Price | `h1 ~ div span` |
| Location | `a[href*='/marketplace/'] span` |
| Details | The first `span` whose text includes `Price:` |

The popup uses its own, separate extraction logic in `collectOnPage` in `popup.js` (`h1, h2` for the title and the first `$` amount in the page text for the price), so a layout change may affect one entry point and not the other.

To report a breakage:

1. Open the **Broken Facebook Marketplace selector** issue template.
2. Include the Marketplace item URL (if it's public), which field failed (title, price, description), whether you used the floating button or the popup, and your browser/version.
3. If possible, open DevTools on the listing, inspect the element showing the title/price, and paste a **sanitized** snippet of the surrounding HTML (remove personal info such as seller names, profile links, and locations).

To fix a breakage:

1. Create a `bug/<short-name>` branch.
2. Find a selector that reliably matches the field on the current layout. Prefer stable attributes (for example `aria-label`, `role`, or semantic elements) over generated class names, which change often.
3. Where practical, add a fallback: try the new selector first, then the previous one, so older layouts keep working.
4. Check both `content_script.js` and `popup.js` and keep their behavior consistent.
5. Test on several listings (different categories and price formats) and open a PR describing what changed.

## Questions

Open an issue with the `question` label, and a maintainer or community member will help.
