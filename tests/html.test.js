import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadClassicScript } from "./helpers.js";

const { escapeHtml } = loadClassicScript("../html.js", "DealCheckerHtml");

describe("escapeHtml", () => {
    it("escapes markup characters so listing text cannot inject HTML", () => {
        assert.equal(escapeHtml(`<img src=x onerror=alert(1)>`), "&lt;img src=x onerror=alert(1)&gt;");
        assert.equal(escapeHtml(`Tom & Jerry`), "Tom &amp; Jerry");
        assert.equal(escapeHtml(`"quoted"`), "&quot;quoted&quot;");
        assert.equal(escapeHtml(`O'Reilly`), "O&#39;Reilly");
    });

    it("returns an empty string for nullish values", () => {
        assert.equal(escapeHtml(null), "");
        assert.equal(escapeHtml(undefined), "");
    });

    it("leaves ordinary listing titles unchanged", () => {
        assert.equal(escapeHtml("ASUS ROG Zephyrus G14"), "ASUS ROG Zephyrus G14");
    });
});
