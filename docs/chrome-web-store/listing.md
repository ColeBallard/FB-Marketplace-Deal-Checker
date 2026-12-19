# Chrome Web Store listing copy

Paste these fields into the Chrome Web Store Developer Dashboard. Keep the privacy policy URL, permission justifications, and data-use answers consistent with [`PRIVACY.md`](../../PRIVACY.md) and `manifest.json`.

## Store listing

**Store name**

```
Deal Checker for Facebook Marketplace
```

**Short summary** (132 characters max)

```
Compare a Marketplace listing with Google Shopping, Amazon, and eBay prices and get a 0–100 Deal Score.
```

Character count: 103

**Category**

```
Shopping
```

**Language**

```
English
```

**Detailed description**

```
Deal Checker for Facebook Marketplace helps you decide whether a listing is priced fairly before you message the seller.

Open a Facebook Marketplace item page and click the floating Deal Check button, or open the extension popup and click Run. The extension reads the listing title, price, and description, searches public Google Shopping, Amazon, and eBay results, and shows:

• Listing price
• Market average, median, and best price
• Number of price samples and per-site samples
• A Deal Score from 0 to 100

A higher score means the listing looks cheaper than the market prices it found. You can override the search query in the popup if the listing title is too vague.

Price comparisons and the Deal Score work with no API key. If you want an optional AI condition summary, you can add your own key for OpenAI, Anthropic Claude, or Google Gemini, or point the extension at a local Ollama server. Keys stay in Chrome storage on your device and are sent only to the provider you choose.

The extension has no developer backend, no ads, and no analytics. See the privacy policy for details.
```

**Official website / homepage** (optional)

```
https://github.com/ColeBallard/FB-Marketplace-Deal-Checker
```

**Support URL** (optional)

```
https://github.com/ColeBallard/FB-Marketplace-Deal-Checker/issues
```

## Graphic assets

Upload these files from this folder:

| Dashboard field | File | Size | Format |
| --- | --- | --- | --- |
| Screenshot | `screenshot-overlay-1280x800.png` | 1280×800 | 24-bit PNG, no alpha |
| Screenshot | `screenshot-popup-1280x800.png` | 1280×800 | 24-bit PNG, no alpha |
| Screenshot | `screenshot-options-1280x800.png` | 1280×800 | 24-bit PNG, no alpha |
| Small promo tile | `promo-tile-440x280.png` | 440×280 | 24-bit PNG, no alpha |
| Store icon | `../../icon128.png` | 128×128 | PNG |

## Privacy practices tab

### Single purpose

```
This extension has one purpose: help a shopper judge a Facebook Marketplace listing by comparing its price with public market prices and showing a Deal Score. Optional AI condition summaries support that same purpose and are off unless the user enables a provider.
```

### Permission justifications

**`storage`**

```
Stores the user's optional AI provider, model name, Ollama URL, and bring-your-own API key in chrome.storage.local on the device. Nothing is synced to a developer server.
```

**`activeTab`**

```
Lets the popup read the current tab after the user clicks the extension icon, so Deal Check can run on the Marketplace listing the user is viewing.
```

**`scripting`**

```
If the content script is not already present after Facebook's single-page navigation, the popup injects the shared listing extractor into the current tab to read the title, price, and description.
```

**Host permission: `https://*.facebook.com/*`**

```
Facebook Marketplace is a single-page app on facebook.com. Users often open facebook.com, then client-navigate into a Marketplace item, or land on login/share URLs that redirect to Marketplace. The popup needs host access to the current facebook.com tab to message the content script or inject the listing extractor after that navigation.

This host permission was kept as https://*.facebook.com/* after testing a narrower https://*.facebook.com/marketplace/* pattern:
- Chrome documents that the path component of host permissions is ignored, and https://*.facebook.com/marketplace/* still grants the facebook.com host. In a local Chrome 157 check, chrome.permissions.contains returned true for both the broad and marketplace-path patterns under either declaration.
- Content scripts stay limited to Marketplace paths (https://*.facebook.com/marketplace/* and the www/m equivalents). The floating Deal Check button appears on a full Marketplace item load.
- After Facebook-style SPA navigation from facebook.com/ to /marketplace/item/..., the content script is not re-injected, so the floating button is absent. The popup still recovered the listing by injecting the shared extractor with chrome.scripting, which requires host access to the current facebook.com tab. That fallback worked with both host-permission declarations because Chrome ignores the path.
- Narrowing the declared host path would therefore not reduce the actual grant, would contradict Chrome's /* convention for host permissions, and could confuse review. The extension does not read News Feed, Messenger, or other Facebook surfaces except as needed to reach the listing the user asked to check.
```

**Host permission: `https://www.google.com/*`**

```
The service worker fetches public Google Shopping search results for the listing title (or the user's override query) and extracts prices. No Google account data is requested.
```

**Host permission: `https://www.amazon.com/*`**

```
The service worker fetches public Amazon search results for the listing title (or the user's override query) and extracts prices. No Amazon account data is requested.
```

**Host permission: `https://www.ebay.com/*`**

```
The service worker fetches public eBay search results for the listing title (or the user's override query) and extracts prices. No eBay account data is requested.
```

**Optional host permission: `https://api.openai.com/*`**

```
Requested only if the user saves an OpenAI API key. Used to send the listing title and description to OpenAI for an optional condition summary. Price comps and Deal Score work without this permission.
```

**Optional host permission: `https://api.anthropic.com/*`**

```
Requested only if the user selects Anthropic Claude and saves an API key. Used to send the listing title and description to Anthropic for an optional condition summary.
```

**Optional host permission: `https://generativelanguage.googleapis.com/*`**

```
Requested only if the user selects Google Gemini and saves an API key. Used to send the listing title and description to Gemini for an optional condition summary.
```

**Optional host permission: `http://localhost/*`**

```
Requested only if the user selects local Ollama. Used to send the listing title and description to an Ollama server running on the user's own computer.
```

**Optional host permission: `http://127.0.0.1/*`**

```
Same as localhost: requested only if the user selects local Ollama, so the extension can reach the user's local Ollama server at 127.0.0.1.
```

### Remote code

**Are you using remote code?**

```
No, I am not using remote code.
```

Justification if a notes field is shown:

```
All JavaScript is packaged in the extension. The extension fetches HTML search pages and optional JSON API responses; it does not download or execute remote scripts. Manifest V3 service worker, popup, options page, and content scripts are local files.
```

### Data usage disclosures

Check these collection categories:

| Category | Disclose? | Why |
| --- | --- | --- |
| Personally identifiable information | No | The extension does not collect names, emails, phone numbers, or account IDs. |
| Health information | No | Not used. |
| Financial and payment information | No | Listing and market prices are product prices, not the user's payment or financial account data. |
| Authentication information | Yes | Optional bring-your-own API keys are stored locally and sent only to the AI provider the user selected. |
| Personal communications | No | Facebook messages are not read. |
| Location | No | The extension may display a listing location already shown on the page; it does not collect device location. |
| Web history | No | The extension does not collect browsing history. Deal Check runs only on the Marketplace listing the user asks to check. |
| User activity | No | No clickstream, analytics, or telemetry. |
| Website content | Yes | When the user runs Deal Check, the extension reads the listing title, price, and description, and reads public price text from Google Shopping, Amazon, and eBay search results. |

If the dashboard uses a single "website content" explanation field:

```
When the user runs Deal Check, the extension reads the Facebook Marketplace listing title, price, and description on the page they are viewing. It also reads public search-result pages from Google Shopping, Amazon, and eBay to extract comparable prices. If the user enables an optional AI provider, the listing title and description are sent directly to that provider for a condition summary. Data is used only to show market prices and a Deal Score. It is not sold, used for ads, or sent to the developer.
```

### Limited use certifications

Certify all of the following:

- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

Approved transfer note, if asked:

```
Listing title and description are sent to OpenAI, Anthropic, Google Gemini, or the user's local Ollama server only when the user enables that optional AI provider. That transfer is necessary to provide the condition-summary part of the Deal Check feature. Search queries are sent to Google, Amazon, and eBay only to fetch public price results.
```

### Privacy policy URL

```
https://github.com/ColeBallard/FB-Marketplace-Deal-Checker/blob/main/PRIVACY.md
```

This URL is valid after `PRIVACY.md` is merged to `main`. Until then, reviewers can also read the same file on the pull-request branch.

## Notes for the submitter

- Upload the packaged runtime zip from `npm run package`. That zip excludes `docs/`, `PRIVACY.md`, tests, and other non-runtime files.
- The extension name in `manifest.json` matches the store name above.
- Do not claim affiliation with Facebook, Meta, Google, Amazon, eBay, OpenAI, Anthropic, or Ollama.
