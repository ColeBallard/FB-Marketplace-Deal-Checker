const PROVIDERS = {
    googleShopping: {
        name: "Google Shopping",
        buildUrl: (q) => `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(q)}`,
        parse: async (html) => {
            // Parse prices like $1,234.56 from Shopping results
            const prices = [...html.matchAll(/\$\s?([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{2})?)/g)]
                .map((m) => parseFloat(m[1].replace(/,/g, "")))
                .filter((v) => !isNaN(v) && v > 20 && v < 10000); // sanity bounds for laptops
            return dedupeCloseValues(prices);
        }
    },
    amazon: {
        name: "Amazon",
        buildUrl: (q) => `https://www.amazon.com/s?k=${encodeURIComponent(q)}`,
        parse: async (html) => {
            const prices = [...html.matchAll(/\$\s?([0-9]{1,3}(?:,[0-9]{3})?(?:\.[0-9]{2})?)/g)]
                .map((m) => parseFloat(m[1].replace(/,/g, "")))
                .filter((v) => !isNaN(v) && v > 20 && v < 10000);
            return dedupeCloseValues(prices);
        }
    },
    ebay: {
        name: "eBay",
        buildUrl: (q) => `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(q)}`,
        parse: async (html) => {
            const prices = [...html.matchAll(/\$\s?([0-9]{1,3}(?:,[0-9]{3})?(?:\.[0-9]{2})?)/g)]
                .map((m) => parseFloat(m[1].replace(/,/g, "")))
                .filter((v) => !isNaN(v) && v > 20 && v < 10000);
            return dedupeCloseValues(prices);
        }
    }
};


function dedupeCloseValues(arr, tol = 15) {
    // Collapse prices within +/- tol dollars of each other
    const sorted = [...new Set(arr)].sort((a, b) => a - b);
    const buckets = [];
    for (const v of sorted) {
        const b = buckets.find((x) => Math.abs(x.avg - v) <= tol);
        if (b) {
            b.items.push(v);
            b.avg = b.items.reduce((s, x) => s + x, 0) / b.items.length;
        } else {
            buckets.push({ items: [v], avg: v });
        }
    }
    return buckets.map((b) => Math.round(b.avg));
}


async function fetchText(url) {
    const res = await fetch(url, { credentials: "omit" });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.text();
}


async function getPricesFromProviders(query, providers = Object.keys(PROVIDERS)) {
    const results = [];
    for (const key of providers) {
        const p = PROVIDERS[key];
        try {
            const html = await fetchText(p.buildUrl(query));
            const prices = await p.parse(html);
            if (prices.length) results.push({ provider: p.name, prices });
        } catch (e) {
            // swallow per‑provider errors
            console.warn("Provider error:", p.name, e.message);
        }
    }
    // Flatten
    const all = results.flatMap((r) => r.prices);
    return { results, allPrices: all };
}

function computeStats(prices) {
    if (!prices.length) return null;
    const best = Math.min(...prices);
    const worst = Math.max(...prices);
    const avg = Math.round(prices.reduce((s, x) => s + x, 0) / prices.length);
    const median = (() => {
        const s = [...prices].sort((a, b) => a - b);
        const mid = Math.floor(s.length / 2);
        return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
    })();
    return { best, worst, avg, median, sample: prices.length };
}


async function summarizeConditionWithOpenAI({ apiKey, model, title, description }) {
    if (!apiKey) return { summary: "(No OpenAI key set)", conditionFactor: 0.9 };
    const sys = `You are a concise evaluator of used electronics condition. Extract any key specs (CPU, GPU, RAM, storage, display), note defects/wear, and rate overall condition 0-1 where 1 is like-new. Output JSON with keys: summary, condition_factor (0-1).`;
    const user = `TITLE: ${title}\nDESCRIPTION: ${description || "(none)"}\nReturn only JSON.`;


    try {
        const resp = await fetch("https://api.openai.com/v1/chat/completions", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model: model || "gpt-4o-mini",
                messages: [
                    { role: "system", content: sys },
                    { role: "user", content: user }
                ],
                temperature: 0.2
            })
        });
        const data = await resp.json();
        const text = data?.choices?.[0]?.message?.content || "{}";
        const parsed = JSON.parse(text);
        return {
            summary: parsed.summary || "(no summary)",
            conditionFactor: Math.max(0, Math.min(1, Number(parsed.condition_factor) || 0.9))
        };
    } catch (e) {
        console.warn("OpenAI error:", e.message);
        return { summary: "(OpenAI summarization failed)", conditionFactor: 0.9 };
    }
}

function dealScore({ listingPrice, marketAvg, marketBest, conditionFactor }) {
    // Baseline score from how far below/above market avg the listing is.
    // If listing <= best, big boost. Penalize above avg. Condition scales score.
    if (!marketAvg) return 50;
    const delta = marketAvg - listingPrice; // positive if cheaper than avg
    const pct = delta / marketAvg; // e.g., 0.2 means 20% below avg
    let score = 50 + 100 * pct; // 20% below avg → 70 score
    if (marketBest && listingPrice <= marketBest) score += 10; // beats the best seen
    score = Math.max(0, Math.min(100, score));
    // Condition factor is 0-1, blend it
    score = Math.round(score * (0.6 + 0.4 * conditionFactor));
    return Math.max(0, Math.min(100, score));
}


chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    (async () => {
        if (msg.type === "RUN_DEAL_CHECK") {
            const { title, price, description, queryOverride } = msg.payload;
            const { apiKey, model } = await chrome.storage.local.get(["openai_api_key", "openai_model"]);
            const query = queryOverride || title;


            const { results, allPrices } = await getPricesFromProviders(query);
            const stats = computeStats(allPrices) || { best: null, avg: null, median: null, worst: null, sample: 0 };


            const ai = await summarizeConditionWithOpenAI({ apiKey, model, title, description });


            const score = dealScore({
                listingPrice: price,
                marketAvg: stats.avg,
                marketBest: stats.best,
                conditionFactor: ai.conditionFactor
            });


            sendResponse({ ok: true, data: { query, providers: results, stats, ai, score } });
        }
    })();
    return true; // async
});