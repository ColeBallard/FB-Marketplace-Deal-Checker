import {
    GOOGLE_PRICE_PATTERN,
    MARKETPLACE_PRICE_PATTERN,
    computeStats,
    dealScore,
    extractDollarPrices,
    parseListingPrice
} from "./pricing.js";
import { migrateLlmSettings, summarizeCondition } from "./llm_providers.js";

const PROVIDERS = {
    googleShopping: {
        name: "Google Shopping",
        buildUrl: (q) => `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(q)}`,
        parse: async (html, listingPrice) => {
            return extractDollarPrices(html, GOOGLE_PRICE_PATTERN, listingPrice);
        }
    },
    amazon: {
        name: "Amazon",
        buildUrl: (q) => `https://www.amazon.com/s?k=${encodeURIComponent(q)}`,
        parse: async (html, listingPrice) => {
            return extractDollarPrices(html, MARKETPLACE_PRICE_PATTERN, listingPrice);
        }
    },
    ebay: {
        name: "eBay",
        buildUrl: (q) => `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(q)}`,
        parse: async (html, listingPrice) => {
            return extractDollarPrices(html, MARKETPLACE_PRICE_PATTERN, listingPrice);
        }
    }
};

async function fetchText(url) {
    const res = await fetch(url, { credentials: "omit" });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.text();
}

async function getPricesFromProviders(query, listingPrice, providers = Object.keys(PROVIDERS)) {
    const results = [];
    for (const key of providers) {
        const p = PROVIDERS[key];
        try {
            const html = await fetchText(p.buildUrl(query));
            const prices = await p.parse(html, listingPrice);
            if (prices.length) results.push({ provider: p.name, prices });
        } catch (e) {
            console.warn("Provider error:", p.name, e.message);
        }
    }
    const all = results.flatMap((r) => r.prices);
    return { results, allPrices: all };
}

async function loadStoredLlmSettings() {
    const stored = await chrome.storage.local.get([
        "llm_provider",
        "llm_api_key",
        "llm_model",
        "openai_api_key",
        "openai_model",
        "anthropic_api_key",
        "anthropic_model",
        "gemini_api_key",
        "gemini_model",
        "ollama_api_key",
        "ollama_model",
        "ollama_base_url"
    ]);
    return migrateLlmSettings(stored);
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    (async () => {
        if (msg.type === "RUN_DEAL_CHECK") {
            const { title, price, description, queryOverride } = msg.payload || {};
            const listingPrice = parseListingPrice(price);
            if (!title) {
                sendResponse({ ok: false, error: "Could not read the listing title from this page." });
                return;
            }
            if (listingPrice == null) {
                sendResponse({
                    ok: false,
                    error: "Could not parse the listing price. Open the item detail page and try again."
                });
                return;
            }

            const settings = await loadStoredLlmSettings();
            const query = queryOverride || title;
            const { results, allPrices } = await getPricesFromProviders(query, listingPrice);
            const stats = computeStats(allPrices) || { best: null, avg: null, median: null, worst: null, sample: 0 };
            const ai = await summarizeCondition({
                provider: settings.provider,
                apiKey: settings.apiKey,
                model: settings.model,
                title,
                description,
                baseUrl: settings.ollamaBaseUrl
            });
            const score = dealScore({
                listingPrice,
                marketAvg: stats.avg,
                marketBest: stats.best,
                conditionFactor: ai.conditionFactor
            });

            sendResponse({
                ok: true,
                data: { query, providers: results, stats, ai, score, listingPrice }
            });
        }
    })();
    return true;
});
