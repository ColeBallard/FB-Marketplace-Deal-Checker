# FB Marketplace Deal Checker (MV3)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue.svg)](manifest.json)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Good first issues](https://img.shields.io/github/issues/ColeBallard/FB-Marketplace-Deal-Checker/good%20first%20issue?label=good%20first%20issues)](https://github.com/ColeBallard/FB-Marketplace-Deal-Checker/labels/good%20first%20issue)

A Chrome extension that adds a one-click **Deal Check** for Facebook Marketplace listings. It reads the listing's title and price, searches the web (Google Shopping, Amazon, and eBay) to estimate market prices, optionally asks OpenAI to summarize the item's condition, and produces a **Deal Score** from 0 to 100 so you can quickly tell whether a listing is under, at, or above market.

## Features

- Works on Facebook Marketplace pages (`facebook.com/marketplace/...`).
- Adds a floating **Deal Check** button to the page; you can also run a check from the extension popup.
- Collects prices from Google Shopping, Amazon, and eBay search results and combines them.
- Shows the best, average, and median market price, the number of price samples, and per-provider price samples.
- Calculates a **Deal Score** (0–100) based on how the listing price compares with the market average and best price, scaled by the AI-rated condition.
- Popup lets you override the search query (for example, to search for a more specific model).
- Options page to save your own OpenAI API key and model name, stored locally in `chrome.storage.local`.
- Plain JavaScript with no build step and no dependencies.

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

## Setup: OpenAI API key (optional)

The OpenAI key is only used to summarize the listing's condition. Without a key, deal checks still run and a default condition factor of 90% is used.

1. Right-click the extension icon and choose **Options**, or open the popup and click **Options: OpenAI key & model**.
2. Paste your OpenAI API key into **OpenAI API Key**. The field is masked by default; use **Show** if you need to check what you entered.
3. Optionally enter a model name in **Model** (defaults to `gpt-4o-mini`).
4. Click **Save**. The key and model are stored locally in your browser with `chrome.storage.local` and are only sent to the OpenAI API.

## Usage

1. Open a Facebook Marketplace item page (for example, `facebook.com/marketplace/item/...`).
2. Click the floating **Deal Check** button in the bottom-right corner, **or** click the extension icon and then **Run** in the popup.
3. In the popup, you can optionally fill in **Override query** to search for different terms than the listing title.
4. Review the results: listing price, market average/median/best, AI condition summary, condition factor, Deal Score, and the price samples from each provider.

## How it works

- **`content_script.js`** runs on Marketplace pages, injects the floating button, reads the listing info from the page, and shows the results overlay.
- **`popup.js`** reads the listing info from the current tab and runs a check, optionally with an override query.
- **`background.js`** (the service worker) fetches the Google Shopping, Amazon, and eBay search pages (allowed by the extension's `host_permissions`), extracts dollar prices, computes price statistics, calls OpenAI for a condition summary and condition factor, and calculates the Deal Score.
- **`options.js`** saves the OpenAI API key and model to `chrome.storage.local`.

### Deal Score

Starting from 50, the score goes up when the listing is cheaper than the market average and down when it's more expensive (for example, 20% below average gives 70). It gets a +10 bonus if the listing price is at or below the best market price found, is clamped to 0–100, and is then scaled by the condition factor: `score × (0.6 + 0.4 × condition_factor)`. If no market prices are found, the score is 50.

## Known limitations

- Price extraction keeps scraped market prices that fall within bounds based on the listing price when one is available (about 5% to 20× that price), or a general fallback range of $0.25–$1,000,000 when no listing price can be read. Extreme outliers can still be dropped.
- Facebook changes its Marketplace layout often, which can break the selectors used to read listings. Please report breakages with the **Broken Facebook Marketplace selector** issue template.
- Price sources are scraped from search result pages, which can change or block automated requests.

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for how to set up the extension, how its files fit together, the branch/PR workflow, and how to report or fix broken Facebook Marketplace selectors.

Good places to start:

- Issues labeled [good first issue](https://github.com/ColeBallard/FB-Marketplace-Deal-Checker/labels/good%20first%20issue)
- Issues labeled [help wanted](https://github.com/ColeBallard/FB-Marketplace-Deal-Checker/labels/help%20wanted)

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md) in all project spaces.

## License

This project is licensed under the [MIT License](LICENSE).
