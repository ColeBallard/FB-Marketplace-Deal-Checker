// Pure pricing, stats, and Deal Score helpers.
// Loaded by the MV3 service worker (ES module) and by Node unit tests.

export const FALLBACK_PRICE_BOUNDS = { min: 0.25, max: 1_000_000 };
export const RELATIVE_MIN_RATIO = 0.05;
export const RELATIVE_MAX_RATIO = 20;

export const GOOGLE_PRICE_PATTERN = /\$\s?([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{2})?)/g;
export const MARKETPLACE_PRICE_PATTERN = /\$\s?([0-9]{1,3}(?:,[0-9]{3})?(?:\.[0-9]{2})?)/g;

/**
 * Parse a listing price from a number or display string.
 * Accepts values like 1200, "$1,200", "$450.00", and "$ 99".
 * Returns null for missing, free, or otherwise unparseable prices.
 */
export function parseListingPrice(value) {
    if (typeof value === "number") {
        return Number.isFinite(value) && value > 0 ? value : null;
    }
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^free$/i.test(trimmed)) return null;
    const match = trimmed.replace(/,/g, "").match(/([0-9]+(?:\.[0-9]+)?)/);
    if (!match) return null;
    const parsed = parseFloat(match[1]);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function formatListingPrice(value) {
    const parsed = parseListingPrice(value);
    if (parsed == null) return "?";
    return parsed.toLocaleString("en-US", {
        minimumFractionDigits: Number.isInteger(parsed) ? 0 : 2,
        maximumFractionDigits: 2
    });
}

export function getPriceBounds(listingPrice) {
    const parsed = parseListingPrice(listingPrice);
    if (parsed == null) return { ...FALLBACK_PRICE_BOUNDS };
    const min = Math.max(FALLBACK_PRICE_BOUNDS.min, parsed * RELATIVE_MIN_RATIO);
    const max = Math.min(
        FALLBACK_PRICE_BOUNDS.max,
        Math.max(parsed * RELATIVE_MAX_RATIO, min)
    );
    return { min, max };
}

export function isPriceWithinBounds(value, bounds) {
    return Number.isFinite(value) && value >= bounds.min && value <= bounds.max;
}

export function extractDollarPrices(html, pattern, listingPrice) {
    const bounds = getPriceBounds(listingPrice);
    const prices = [...String(html || "").matchAll(pattern)]
        .map((m) => parseFloat(m[1].replace(/,/g, "")))
        .filter((v) => isPriceWithinBounds(v, bounds));
    return dedupeCloseValues(prices);
}

export function dedupeCloseValues(arr, tol = 15) {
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

export function computeStats(prices) {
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

export function dealScore({ listingPrice, marketAvg, marketBest, conditionFactor }) {
    const price = parseListingPrice(listingPrice);
    if (!marketAvg) return 50;
    if (price == null) return 50;
    const delta = marketAvg - price;
    const pct = delta / marketAvg;
    let score = 50 + 100 * pct;
    if (marketBest && price <= marketBest) score += 10;
    score = Math.max(0, Math.min(100, score));
    const factor = Number.isFinite(conditionFactor) ? conditionFactor : 0.9;
    score = Math.round(score * (0.6 + 0.4 * factor));
    return Math.max(0, Math.min(100, score));
}
