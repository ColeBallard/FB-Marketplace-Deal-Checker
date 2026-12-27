# Deal Checker for Facebook Marketplace (MV3)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue.svg)](manifest.json)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Good first issues](https://img.shields.io/github/issues/ColeBallard/FB-Marketplace-Deal-Checker/good%20first%20issue?label=good%20first%20issues)](https://github.com/ColeBallard/FB-Marketplace-Deal-Checker/labels/good%20first%20issue)

A Chrome extension that adds a one-click **Deal Check** for Facebook Marketplace listings. It reads the listing's title and price, searches the web (Google Shopping, Amazon, and eBay) to estimate market prices, optionally asks an LLM to summarize the item's condition, and produces a **Deal Score** from 0 to 100 so you can quickly tell whether a listing is under, at, or above market.

**Price comps and Deal Score work out of the box with no API key.** Adding an LLM API key is completely optional and only used for AI condition summaries.

Privacy policy: [PRIVACY.md](PRIVACY.md)

![Deal Check popup](docs/images/popup.png)

![Deal Check overlay on a Marketplace listing](docs/images/overlay.png)

![Options page](docs/images/options.png)

## Features

- Works on Facebook Marketplace pages (`facebook.com/marketplace/...`).
- Adds a floating **Deal Check** button to the page; you can also run a check from the extension popup.
- Collects prices from Google Shopping, Amazon, and eBay search results and combines them.
- Shows the best, average, and median market price, the number of price samples, and per-provider price samples.
- Calculates a **Deal Score** (0–100) based on how the listing price compares with the market average and best price, scaled by the AI-rated condition.
- Popup lets you override the search query (for example, to search for a more specific model).
- Options page to enable/disable individual price sources (Google Shopping, Amazon, eBay), choose optional outlier filtering (Off, IQR, or Trimmed mean), and configure an optional AI provider (OpenAI by default, plus Anthropic Claude, Google Gemini, or local Ollama). All settings are stored locally in `chrome.storage.local`.
- Plain JavaScript with no build step and no runtime dependencies.

## Install (Developer Mode)

The extension isn't published to the Chrome Web Store yet, so install it unpacked:

1. Download or clone this repository:
   ```bash
   git clone https://github.com/ColeBallard/FB-Marketplace-Deal-Checker.git
   ```
2. Open `chrome://extensions`.
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the repository folder (the folder containing `manifest.json`).
5. Optionally pin the extension from the puzzle-piece menu in the toolbar.

You can also download a release zip from GitHub Releases, unzip it, and load the unpacked folder.

## Setup: Price sources, outlier filtering, and AI API key (optional)

All three price sources (**Google Shopping**, **Amazon**, and **eBay**) are enabled by default and outlier filtering defaults to **Off**, so results match default behavior out of the box.

- **Price sources (`enabled_providers`):** uncheck any source in **Options** to stop fetching it and omit it from provider price samples. If every source is disabled, a Deal Check reports a clear error asking you to re-enable at least one source.
- **Outlier filtering (`outlier_filter`):** choose how scraped prices are cleaned before market statistics and the Deal Score are calculated:
  - **Off** (default): keeps all in-bounds prices.
  - **IQR**: removes prices below `Q1 − 1.5 × IQR` or above `Q3 + 1.5 × IQR` (when at least 4 samples are present).
  - **Trimmed mean**: drops 10% from each end of the sorted samples (at least 1 from each end when 4 or more samples are present).
  Keyword-based accessory/parts title filtering is left as a follow-up so provider parsers do not depend on fragile title scraping.

Price comparisons and the Deal Score do **not** require an API key. Without a key, deal checks still run and a default condition factor of 90% is used.

1. Right-click the extension icon and choose **Options**, or open the popup and click **Options: AI provider (optional)**.
2. Leave the provider on **OpenAI**, or choose Anthropic (Claude), Google Gemini, or Ollama.
3. Optionally paste an API key. The field is masked by default; use **Show** if you need to check what you entered. Ollama does not need a key.
4. Optionally enter a model name (OpenAI defaults to `gpt-4o-mini`).
5. Click **Save**. If you entered a key (or selected Ollama), Chrome asks for optional host access to that provider. Keys and models are stored locally in your browser with `chrome.storage.local` and are only sent to the selected provider.

See [PRIVACY.md](PRIVACY.md) for what the extension reads, stores, and sends.

## Usage

1. Open a Facebook Marketplace item page (for example, `facebook.com/marketplace/item/...`).
2. Click the floating **Deal Check** button in the bottom-right corner, **or** click the extension icon and then **Run** in the popup.
3. In the popup, you can optionally fill in **Override query** to search for different terms than the listing title.
4. Review the results: listing price, market average/median/best, AI condition summary, condition factor, Deal Score, and the price samples from each provider.

## How it works

- **`listing_extract.js`** holds the shared Facebook Marketplace selectors and listing extraction used by both entry points.
- **`content_script.js`** runs on Marketplace pages, injects the floating button, reads the listing info from the page, and shows the results overlay.
- **`popup.js`** asks the content script (or injects the shared extractor) for listing info and runs a check, optionally with an override query.
- **`background.js`** (the service worker) fetches the Google Shopping, Amazon, and eBay search pages (allowed by the extension's `host_permissions`), extracts dollar prices, computes price statistics, optionally calls the selected LLM for a condition summary, and calculates the Deal Score.
- **`options.js`** saves the optional AI provider, API key, and model to `chrome.storage.local`.

### Deal Score

Starting from 50, the score goes up when the listing is cheaper than the market average and down when it's more expensive (for example, 20% below average gives 70). It gets a +10 bonus if the listing price is at or below the best market price found, is clamped to 0–100, and is then scaled by the condition factor: `score × (0.6 + 0.4 × condition_factor)`. If no market prices are found, the score is 50.

## Development

```bash
npm test
npm run package
```

`npm test` runs the Node unit tests with no extra packages. `npm run package` writes `dist/fb-marketplace-deal-checker-v0.1.0.zip` with only the extension runtime files.

## Known limitations

- Price extraction keeps scraped market prices that fall within bounds based on the listing price when one is available (about 5% to 20× that price), or a general fallback range of $0.25–$1,000,000 when no listing price can be read. Extreme outliers can still be dropped.
- Facebook changes its Marketplace layout often, which can break the selectors used to read listings. Please report breakages with the **Broken Facebook Marketplace selector** issue template.
- Price sources are scraped from search result pages, which can change or block automated requests.

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for how to set up the extension, how its files fit together, the branch/PR workflow, how to run tests, and how to report or fix broken Facebook Marketplace selectors.

Good places to start:

- Issues labeled [good first issue](https://github.com/ColeBallard/FB-Marketplace-Deal-Checker/labels/good%20first%20issue)
- Issues labeled [help wanted](https://github.com/ColeBallard/FB-Marketplace-Deal-Checker/labels/help%20wanted)

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md) in all project spaces.

## Privacy

The extension has no developer backend, analytics, or ads. Details are in the [privacy policy](PRIVACY.md). Chrome Web Store listing copy and image assets live in [`docs/chrome-web-store/`](docs/chrome-web-store/).

## License

This project is licensed under the [MIT License](LICENSE).
