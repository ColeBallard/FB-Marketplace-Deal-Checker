// Shared Facebook Marketplace listing extraction.
// Classic script loaded before content_script.js (and injectable from the popup).
// Selectors are ordered fallbacks: the first non-empty match wins.
(function (root) {
    const SELECTORS = {
        title: [
            "h1 span",
            "h1",
            "h2",
            "[data-testid='marketplace-pdp-title']",
            "meta[property='og:title']"
        ],
        price: [
            "h1 ~ div span",
            "[data-testid='marketplace-pdp-price']",
            "meta[property='product:price:amount']",
            "meta[property='og:price:amount']"
        ],
        location: [
            "a[href*='/marketplace/'] span",
            "a[href*='/marketplace/profile'] span",
            "[data-testid='marketplace-pdp-location']"
        ],
        description: [
            "[data-testid='marketplace-pdp-description']",
            "div[data-ad-preview='message']"
        ]
    };

    function parseListingPrice(value) {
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

    function textOf(el) {
        if (!el) return "";
        if (el.getAttribute) {
            const content = el.getAttribute("content");
            if (content && String(content).trim()) return String(content).trim();
        }
        return String(el.innerText || el.textContent || "").trim();
    }

    function looksLikePrice(text) {
        if (!text) return false;
        if (/^free$/i.test(text.trim())) return true;
        return /\$/.test(text) || parseListingPrice(text) != null;
    }

    function firstSelectorText(doc, selectors, predicate) {
        for (const selector of selectors) {
            try {
                const el = doc.querySelector(selector);
                const text = textOf(el);
                if (text && (!predicate || predicate(text))) return text;
            } catch (_) {
                // Invalid selectors should not break extraction.
            }
        }
        return "";
    }

    function firstBodyPrice(doc) {
        const bodyText = doc.body?.innerText || "";
        const match = bodyText.match(/\$\s?[0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{2})?/);
        return match ? match[0] : "";
    }

    function extractDescription(doc) {
        const fromSelectors = firstSelectorText(doc, SELECTORS.description);
        if (fromSelectors) return fromSelectors.slice(0, 4000);

        const spans = Array.from(doc.querySelectorAll ? doc.querySelectorAll("span") : []);
        const detailsEl = spans.find((s) => String(s.innerText || s.textContent || "").includes("Price:"));
        if (detailsEl) {
            const details = textOf(detailsEl);
            if (details) return details.slice(0, 4000);
        }

        const blocks = Array.from(doc.querySelectorAll ? doc.querySelectorAll("div,p") : []);
        const joined = blocks.map((n) => n.innerText || n.textContent || "").join("\n").trim();
        return joined.slice(0, 1500);
    }

    function cleanTitle(title, doc) {
        let value = String(title || "").trim();
        if (!value && doc.title) value = String(doc.title).trim();
        return value.replace(/\s*[|\-–]\s*Facebook.*$/i, "").trim();
    }

    function extractListingInfo(doc = typeof document !== "undefined" ? document : null) {
        if (!doc) {
            return { title: "", price: null, priceText: "", description: "", location: "" };
        }

        const title = cleanTitle(firstSelectorText(doc, SELECTORS.title), doc);
        let priceText = firstSelectorText(doc, SELECTORS.price, looksLikePrice);
        if (!priceText) priceText = firstBodyPrice(doc);
        const price = parseListingPrice(priceText);
        const location = firstSelectorText(doc, SELECTORS.location);
        const description = extractDescription(doc);

        return { title, price, priceText, description, location };
    }

    function isMarketplaceItemPage(url = typeof location !== "undefined" ? location.href : "") {
        try {
            const parsed = new URL(url, "https://www.facebook.com");
            return /\/marketplace\/item\//.test(parsed.pathname);
        } catch (_) {
            return /\/marketplace\/item\//.test(String(url || ""));
        }
    }

    root.DealCheckerExtract = {
        SELECTORS,
        extractListingInfo,
        parseListingPrice,
        isMarketplaceItemPage
    };
})(typeof globalThis !== "undefined" ? globalThis : this);
