import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

async function loadBackgroundHandler({ storageData, fetchImpl }) {
    let listener = null;
    const originalChrome = globalThis.chrome;
    const originalFetch = globalThis.fetch;
    globalThis.chrome = {
        storage: {
            local: {
                get: async (keys) => {
                    const out = {};
                    for (const k of keys) {
                        if (Object.hasOwn(storageData, k)) out[k] = storageData[k];
                    }
                    return out;
                }
            }
        },
        permissions: {
            contains: async () => false
        },
        runtime: {
            onMessage: {
                addListener: (fn) => {
                    listener = fn;
                }
            }
        }
    };
    globalThis.fetch = fetchImpl;

    const moduleUrl = new URL(`../background.js?t=${Date.now()}-${Math.random()}`, import.meta.url);
    await import(moduleUrl.href);

    return {
        send: (msg) =>
            new Promise((resolve) => {
                listener(msg, {}, resolve);
            }),
        restore: () => {
            globalThis.chrome = originalChrome;
            globalThis.fetch = originalFetch;
        }
    };
}

describe("background RUN_DEAL_CHECK source toggles and outlier filtering", () => {
    it("fetches all three providers by default with outlier filtering off", async () => {
        const fetched = [];
        const env = await loadBackgroundHandler({
            storageData: {},
            fetchImpl: async (url) => {
                fetched.push(url);
                return { ok: true, text: async () => "<span>$100.00</span><span>$120.00</span>" };
            }
        });
        try {
            const res = await env.send({
                type: "RUN_DEAL_CHECK",
                payload: { title: "Widget", price: 100, description: "Good" }
            });
            assert.equal(res.ok, true);
            assert.equal(fetched.length, 3);
            assert.ok(fetched.some((u) => u.includes("google.com")));
            assert.ok(fetched.some((u) => u.includes("amazon.com")));
            assert.ok(fetched.some((u) => u.includes("ebay.com")));
            assert.deepEqual(
                res.data.providers.map((p) => p.provider),
                ["Google Shopping", "Amazon", "eBay"]
            );
            assert.equal(res.data.outlierFilter, "off");
            assert.equal(res.data.outliersRemoved, 0);
        } finally {
            env.restore();
        }
    });

    it("only fetches enabled providers and excludes disabled ones from results", async () => {
        const fetched = [];
        const env = await loadBackgroundHandler({
            storageData: { enabled_providers: ["ebay"] },
            fetchImpl: async (url) => {
                fetched.push(url);
                return { ok: true, text: async () => "<span>$200.00</span>" };
            }
        });
        try {
            const res = await env.send({
                type: "RUN_DEAL_CHECK",
                payload: { title: "Camera", price: 180, description: "Clean" }
            });
            assert.equal(res.ok, true);
            assert.equal(fetched.length, 1);
            assert.ok(fetched[0].includes("ebay.com"));
            assert.deepEqual(
                res.data.providers.map((p) => p.provider),
                ["eBay"]
            );
        } finally {
            env.restore();
        }
    });

    it("returns a clear error without fetching when all sources are disabled", async () => {
        const fetched = [];
        const env = await loadBackgroundHandler({
            storageData: { enabled_providers: [] },
            fetchImpl: async (url) => {
                fetched.push(url);
                return { ok: true, text: async () => "" };
            }
        });
        try {
            const res = await env.send({
                type: "RUN_DEAL_CHECK",
                payload: { title: "Camera", price: 180, description: "Clean" }
            });
            assert.equal(res.ok, false);
            assert.match(res.error, /No price sources enabled/);
            assert.equal(fetched.length, 0);
        } finally {
            env.restore();
        }
    });

    it("applies IQR outlier filtering before computing stats and reports removed count", async () => {
        const pages = {
            google: "<span>$10.00</span><span>$100.00</span>",
            amazon: "<span>$120.00</span><span>$140.00</span>",
            ebay: "<span>$160.00</span><span>$900.00</span>"
        };
        const env = await loadBackgroundHandler({
            storageData: { outlier_filter: "iqr" },
            fetchImpl: async (url) => {
                const key = url.includes("google.com")
                    ? "google"
                    : url.includes("amazon.com")
                        ? "amazon"
                        : "ebay";
                return { ok: true, text: async () => pages[key] };
            }
        });
        try {
            const res = await env.send({
                type: "RUN_DEAL_CHECK",
                payload: { title: "Headphones", price: 120, description: "Like new" }
            });
            assert.equal(res.ok, true);
            assert.equal(res.data.outlierFilter, "iqr");
            assert.equal(res.data.outliersRemoved, 2);
            assert.deepEqual(res.data.stats, {
                best: 100,
                worst: 160,
                avg: 130,
                median: 130,
                sample: 4
            });
        } finally {
            env.restore();
        }
    });
});

describe("options page controls for price sources and outlier filtering", () => {
    it("declares source checkboxes checked by default and outlier filter options", () => {
        const html = readFileSync(new URL("../options.html", import.meta.url), "utf8");
        assert.match(html, /id="sourceGoogleShopping"[^>]*checked/);
        assert.match(html, /id="sourceAmazon"[^>]*checked/);
        assert.match(html, /id="sourceEbay"[^>]*checked/);
        assert.match(html, /id="outlierFilter"/);
        assert.match(html, /value="off"/);
        assert.match(html, /value="iqr"/);
        assert.match(html, /value="trimmed"/);
    });

    it("loads and persists enabled_providers and outlier_filter in chrome.storage.local", () => {
        const source = readFileSync(new URL("../options.js", import.meta.url), "utf8");
        assert.match(source, /"enabled_providers"/);
        assert.match(source, /"outlier_filter"/);
        assert.match(source, /enabled_providers:\s*enabledProviders/);
        assert.match(source, /outlier_filter:\s*outlierFilter/);
    });
});
