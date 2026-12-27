import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    computeStats,
    dealScore,
    dedupeCloseValues,
    DEFAULT_ENABLED_PROVIDERS,
    extractDollarPrices,
    filterOutliers,
    getPriceBounds,
    GOOGLE_PRICE_PATTERN,
    isPriceWithinBounds,
    MARKETPLACE_PRICE_PATTERN,
    normalizeEnabledProviders,
    normalizeOutlierFilter,
    parseListingPrice
} from "../pricing.js";

describe("parseListingPrice", () => {
    it("parses currency strings with symbols, commas, and cents", () => {
        assert.equal(parseListingPrice("$1,200"), 1200);
        assert.equal(parseListingPrice("$450.00"), 450);
        assert.equal(parseListingPrice("$1,234.56"), 1234.56);
        assert.equal(parseListingPrice("$ 99"), 99);
        assert.equal(parseListingPrice("$45.00"), 45);
        assert.equal(parseListingPrice("1200"), 1200);
    });

    it("accepts finite positive numbers and rejects invalid values", () => {
        assert.equal(parseListingPrice(799), 799);
        assert.equal(parseListingPrice(0), null);
        assert.equal(parseListingPrice(-10), null);
        assert.equal(parseListingPrice("Free"), null);
        assert.equal(parseListingPrice(""), null);
        assert.equal(parseListingPrice(null), null);
        assert.equal(parseListingPrice(undefined), null);
        assert.equal(parseListingPrice("n/a"), null);
    });
});

describe("price bounds", () => {
    it("uses fallback bounds when no listing price is available", () => {
        assert.deepEqual(getPriceBounds(null), { min: 0.25, max: 1_000_000 });
        assert.equal(isPriceWithinBounds(0.25, getPriceBounds(null)), true);
        assert.equal(isPriceWithinBounds(0.2, getPriceBounds(null)), false);
        assert.equal(isPriceWithinBounds(1_000_000, getPriceBounds(null)), true);
        assert.equal(isPriceWithinBounds(1_000_001, getPriceBounds(null)), false);
    });

    it("keeps scraped prices in a band around the listing price", () => {
        const bounds = getPriceBounds("$1,200");
        assert.equal(bounds.min, 60);
        assert.equal(bounds.max, 24000);
        assert.equal(isPriceWithinBounds(59, bounds), false);
        assert.equal(isPriceWithinBounds(60, bounds), true);
        assert.equal(isPriceWithinBounds(24000, bounds), true);
        assert.equal(isPriceWithinBounds(24001, bounds), false);
    });

    it("extracts dollar amounts and applies bounds", () => {
        const html = "Deal $1,234.56 today, also $ 99 and $45.00 plus $10 and $50,000";
        const prices = extractDollarPrices(html, GOOGLE_PRICE_PATTERN, 1200);
        assert.deepEqual(prices, [99, 1235]);
        const unbounded = extractDollarPrices("Only $45.00 and $1,200", MARKETPLACE_PRICE_PATTERN, null);
        assert.deepEqual(unbounded, [45, 1200]);
    });
});

describe("dedupeCloseValues", () => {
    it("merges values within $15 and keeps distant ones separate", () => {
        assert.deepEqual(dedupeCloseValues([100, 110, 114, 140, 200]), [108, 140, 200]);
        assert.deepEqual(dedupeCloseValues([50, 50, 80]), [50, 80]);
        assert.deepEqual(dedupeCloseValues([]), []);
    });
});

describe("computeStats", () => {
    it("returns null for an empty list", () => {
        assert.equal(computeStats([]), null);
    });

    it("computes best, worst, average, median, and sample count", () => {
        assert.deepEqual(computeStats([100, 200, 300]), {
            best: 100,
            worst: 300,
            avg: 200,
            median: 200,
            sample: 3
        });
        assert.deepEqual(computeStats([100, 200, 300, 400]), {
            best: 100,
            worst: 400,
            avg: 250,
            median: 250,
            sample: 4
        });
    });
});

describe("dealScore", () => {
    it("returns 50 when there is no market average", () => {
        assert.equal(dealScore({ listingPrice: 100, marketAvg: null, marketBest: 90, conditionFactor: 0.9 }), 50);
    });

    it("scores a listing 20% below average", () => {
        // 50 + 100*0.2 = 70; round(70 * (0.6 + 0.4*1)) = 70
        assert.equal(dealScore({
            listingPrice: 80,
            marketAvg: 100,
            marketBest: 70,
            conditionFactor: 1
        }), 70);
    });

    it("adds a +10 bonus when the listing is at or below the best market price", () => {
        // 20% below avg → 70, plus 10 → 80, condition 1 keeps 80
        assert.equal(dealScore({
            listingPrice: 80,
            marketAvg: 100,
            marketBest: 80,
            conditionFactor: 1
        }), 80);
    });

    it("clamps the score to 0–100", () => {
        const high = dealScore({ listingPrice: 1, marketAvg: 100, marketBest: 1, conditionFactor: 1 });
        const low = dealScore({ listingPrice: 1000, marketAvg: 100, marketBest: 50, conditionFactor: 1 });
        assert.equal(high, 100);
        assert.equal(low, 0);
        assert.ok(high <= 100 && low >= 0);
    });

    it("parses string listing prices such as $1,200 instead of producing NaN", () => {
        const score = dealScore({
            listingPrice: "$1,200",
            marketAvg: 1500,
            marketBest: 1100,
            conditionFactor: 0.9
        });
        assert.equal(Number.isFinite(score), true);
        assert.ok(score >= 0 && score <= 100);
        // 20% below avg → 70, no best bonus, then round(70 * 0.96) = 67
        assert.equal(score, 67);
    });

    it("returns 50 instead of NaN when the listing price cannot be parsed", () => {
        const score = dealScore({
            listingPrice: "Free",
            marketAvg: 100,
            marketBest: 80,
            conditionFactor: 0.9
        });
        assert.equal(score, 50);
        assert.equal(Number.isNaN(score), false);
    });
});

describe("normalizeEnabledProviders", () => {
    it("defaults to all providers when unset or non-array", () => {
        assert.deepEqual(normalizeEnabledProviders(undefined), DEFAULT_ENABLED_PROVIDERS);
        assert.deepEqual(normalizeEnabledProviders(null), DEFAULT_ENABLED_PROVIDERS);
        assert.deepEqual(normalizeEnabledProviders("amazon"), DEFAULT_ENABLED_PROVIDERS);
    });

    it("dedupes, drops unknown keys, and preserves an explicit empty list", () => {
        assert.deepEqual(normalizeEnabledProviders(["ebay", "unknown", "ebay"]), ["ebay"]);
        assert.deepEqual(normalizeEnabledProviders([]), []);
    });
});

describe("normalizeOutlierFilter", () => {
    it("accepts valid modes and defaults invalid values to off", () => {
        assert.equal(normalizeOutlierFilter("off"), "off");
        assert.equal(normalizeOutlierFilter("iqr"), "iqr");
        assert.equal(normalizeOutlierFilter("trimmed"), "trimmed");
        assert.equal(normalizeOutlierFilter("bogus"), "off");
        assert.equal(normalizeOutlierFilter(undefined), "off");
    });
});

describe("filterOutliers", () => {
    it("leaves prices untouched when mode is off or sample size is under 4", () => {
        assert.deepEqual(filterOutliers([10, 100, 110, 900], "off"), {
            prices: [10, 100, 110, 900],
            removed: 0
        });
        assert.deepEqual(filterOutliers([10, 100, 900], "iqr"), {
            prices: [10, 100, 900],
            removed: 0
        });
        assert.deepEqual(filterOutliers([10, 100, 900], "trimmed"), {
            prices: [10, 100, 900],
            removed: 0
        });
    });

    it("removes extreme low and high outliers with IQR while keeping normal values", () => {
        assert.deepEqual(filterOutliers([10, 100, 105, 110, 115, 900], "iqr"), {
            prices: [100, 105, 110, 115],
            removed: 2
        });
        assert.deepEqual(filterOutliers([100, 105, 110, 115, 120], "iqr"), {
            prices: [100, 105, 110, 115, 120],
            removed: 0
        });
        assert.deepEqual(filterOutliers([100, 100, 100, 100], "iqr"), {
            prices: [100, 100, 100, 100],
            removed: 0
        });
    });

    it("drops a symmetric fraction from both ends with trimmed mode", () => {
        assert.deepEqual(filterOutliers([10, 100, 110, 900], "trimmed"), {
            prices: [100, 110],
            removed: 2
        });
        const twenty = Array.from({ length: 20 }, (_, i) => (i + 1) * 10);
        const trimmed = filterOutliers(twenty, "trimmed");
        assert.equal(trimmed.removed, 4);
        assert.equal(trimmed.prices[0], 30);
        assert.equal(trimmed.prices.at(-1), 180);
    });
});
