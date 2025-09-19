# FB Marketplace Deal Checker (MV3)

This Chrome extension adds a one‑click "Deal Check" for Facebook Marketplace listings. It extracts the listing title/price/description, searches the web (Google Shopping + Amazon + eBay) to estimate market prices, asks OpenAI to summarize the condition, and produces a Deal Score so you can quickly tell if a listing is under, at, or above market.

## Features
- Works on Facebook Marketplace item pages (e.g., `facebook.com/marketplace/item/...`).
- Injects a small floating button and also works via the extension popup.
- Scrapes prices from: Google Shopping (primary), Amazon (fallback), eBay (fallback).
- Computes: Best price, Average price, and a **Deal Score** (0–100) factoring your listing price and the AI-read condition.
- Options page to save your OpenAI API Key (stored locally using `chrome.storage.local`).
- Lightweight, no third‑party services required. You can add custom providers if you want.

## Install (Developer Mode)
1. Clone the repo.
2. Open **chrome://extensions** → toggle **Developer mode** (top right) → **Load unpacked** → select the repo folder.
3. Pin the extension if you like. Click the icon → **Options** → paste your OpenAI key.
4. Open a Facebook Marketplace item page. Click the floating **Deal Check** button (or the extension icon) to run.

## How it works (high level)
- **content_script** collects listing info from the FB page.
- **background** service worker performs cross‑origin fetches to search pages (allowed via `host_permissions`), parses prices, calls OpenAI for an condition/grade, then computes a Deal Score.
- **popup** displays a compact analysis + allows a manual query.


---