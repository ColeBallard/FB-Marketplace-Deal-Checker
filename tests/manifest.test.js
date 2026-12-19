import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));

describe("manifest.json", () => {
    it("is Manifest V3 with tight host permissions", () => {
        assert.equal(manifest.manifest_version, 3);
        assert.equal(manifest.version, "0.1.0");
        const hosts = [...(manifest.host_permissions || []), ...(manifest.optional_host_permissions || [])];
        assert.equal(hosts.includes("*://*/*"), false);
        assert.equal(hosts.includes("<all_urls>"), false);
        assert.equal(manifest.name, "Deal Checker for Facebook Marketplace");
        assert.equal(manifest.host_permissions.includes("https://api.openai.com/*"), false);
        assert.ok(manifest.optional_host_permissions.includes("https://api.openai.com/*"));
        assert.ok(manifest.optional_host_permissions.includes("https://api.anthropic.com/*"));
        assert.ok(manifest.optional_host_permissions.includes("https://generativelanguage.googleapis.com/*"));
        assert.ok(manifest.host_permissions.includes("https://*.facebook.com/*"));
    });

    it("loads shared content scripts before content_script.js", () => {
        assert.deepEqual(manifest.content_scripts[0].js, [
            "html.js",
            "listing_extract.js",
            "content_script.js"
        ]);
    });
});
