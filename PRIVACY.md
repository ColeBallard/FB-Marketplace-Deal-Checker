# Privacy Policy

**Deal Checker for Facebook Marketplace**  
Last updated: December 19, 2026

This policy describes how the Deal Checker for Facebook Marketplace Chrome extension handles information. The extension is open source. You can read the code at [https://github.com/ColeBallard/FB-Marketplace-Deal-Checker](https://github.com/ColeBallard/FB-Marketplace-Deal-Checker).

## Summary

Deal Checker helps you judge whether a Facebook Marketplace listing is priced fairly. It does this on your computer, in your browser. The developer does not run a backend for this extension, does not collect analytics, does not show ads, and does not sell data.

## What the extension reads

When you click **Deal Check** on a Facebook Marketplace item page, or click **Run** in the extension popup, the extension reads listing details that are already visible on that page:

- Title
- Price
- Description

It reads those fields only to run the deal check you asked for. It does not read your Facebook messages, friends list, or other Facebook pages for this feature. Content scripts are limited to Facebook Marketplace URLs.

## Price comparisons

To estimate a market price, the extension fetches public search-result pages from:

- Google Shopping (`https://www.google.com`)
- Amazon (`https://www.amazon.com`)
- eBay (`https://www.ebay.com`)

Those requests send the search query (the listing title, or the override query you type in the popup). They do not send your name, Facebook account, or API keys. The extension extracts dollar amounts from the returned pages and calculates a Deal Score in the browser.

## What is stored on your device

The extension uses Chrome’s `chrome.storage.local` to keep settings on your device, including:

- Optional AI provider choice
- Optional API keys you paste (bring-your-own-key)
- Optional model names
- Optional local Ollama base URL

These values stay in your browser profile. They are not uploaded to a developer server. You can clear them by removing the saved key on the Options page, or by uninstalling the extension.

## Optional AI condition summaries

Price comparisons and the Deal Score work with no API key. If you choose to enable an AI provider, the extension sends the listing title and description **directly from your browser** to the provider you selected:

- OpenAI (`https://api.openai.com`)
- Anthropic Claude (`https://api.anthropic.com`)
- Google Gemini (`https://generativelanguage.googleapis.com`)
- Ollama running on your own machine (`http://localhost` or `http://127.0.0.1`)

The developer never receives that listing text or your API key. Each AI provider processes the request under its own terms and privacy policy. Host access for these providers is optional and is requested only when you save that provider in Options.

If you do not save an API key (or do not grant the optional host permission), the extension skips the AI summary and still shows market prices and a Deal Score.

## What the developer does not do

- No developer-operated backend or account system
- No telemetry, analytics, crash reporting, or advertising
- No sale, rental, or sharing of personal data
- No use of listing data for credit, lending, or ads

## Chrome Web Store Limited Use

The use of information received from this extension adheres to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements. Listing text is used only to provide the Deal Check feature you request. It is transferred to a third party only when you enable an optional AI provider, and only to that provider, to produce the condition summary.

## Your choices

- Use Deal Check with no AI provider and no API key
- Choose whether to save a bring-your-own API key
- Deny or later revoke optional host permissions for AI providers in Chrome
- Uninstall the extension to remove locally stored settings

## Contact

Questions about this policy can be filed as a GitHub issue on the project repository: [https://github.com/ColeBallard/FB-Marketplace-Deal-Checker/issues](https://github.com/ColeBallard/FB-Marketplace-Deal-Checker/issues).
