import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createFakeDocument, loadClassicScript } from "./helpers.js";

const extract = loadClassicScript("../listing_extract.js", "DealCheckerExtract");

describe("listing extraction", () => {
    it("uses primary selectors and parses a string price", () => {
        const doc = createFakeDocument({
            selectors: {
                "h1 span": "ThinkPad T14 Gen 2",
                "h1 ~ div span": "$1,200",
                "a[href*='/marketplace/'] span": "Austin, TX"
            },
            spans: ["Price: $1,200 Condition: Used - Good 16GB RAM"]
        });
        const info = extract.extractListingInfo(doc);
        assert.equal(info.title, "ThinkPad T14 Gen 2");
        assert.equal(info.price, 1200);
        assert.equal(info.location, "Austin, TX");
        assert.match(info.description, /16GB RAM/);
    });

    it("falls back to h1/h2, body price text, and block description", () => {
        const doc = createFakeDocument({
            selectors: {
                h1: "Vintage road bike"
            },
            bodyText: "Listed for $450.00 in Denver",
            blocks: ["Seller notes: recently tuned, minor scratches on the frame."]
        });
        const info = extract.extractListingInfo(doc);
        assert.equal(info.title, "Vintage road bike");
        assert.equal(info.price, 450);
        assert.match(info.description, /recently tuned/);
    });

    it("returns a null price when the listing is free or unparseable", () => {
        const doc = createFakeDocument({
            selectors: {
                "h1 span": "Free moving boxes",
                "h1 ~ div span": "Free"
            }
        });
        const info = extract.extractListingInfo(doc);
        assert.equal(info.price, null);
    });

    it("detects Marketplace item pages", () => {
        assert.equal(extract.isMarketplaceItemPage("https://www.facebook.com/marketplace/item/123"), true);
        assert.equal(extract.isMarketplaceItemPage("https://www.facebook.com/marketplace/"), false);
    });
});
