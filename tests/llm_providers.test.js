import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    LLM_PROVIDERS,
    hasOptionalHostPermission,
    migrateLlmSettings,
    parseConditionResponse,
    providerNeedsHostPermission,
    summarizeCondition
} from "../llm_providers.js";
import { readFileSync } from "node:fs";

describe("LLM provider registry", () => {
    it("keeps OpenAI as the default provider and registers Claude, Gemini, and Ollama", () => {
        assert.deepEqual(Object.keys(LLM_PROVIDERS), ["openai", "anthropic", "gemini", "ollama"]);
        assert.equal(LLM_PROVIDERS.openai.defaultModel, "gpt-4o-mini");
        assert.equal(typeof LLM_PROVIDERS.openai.summarize, "function");
        assert.equal(LLM_PROVIDERS.openai.optional, true);
        assert.deepEqual(LLM_PROVIDERS.openai.origins, ["https://api.openai.com/*"]);
        assert.equal(LLM_PROVIDERS.anthropic.optional, true);
        assert.equal(LLM_PROVIDERS.gemini.optional, true);
        assert.equal(LLM_PROVIDERS.ollama.optional, true);
    });

    it("requests OpenAI host access only when a key is saved", () => {
        assert.equal(providerNeedsHostPermission({ provider: "openai", apiKey: "" }), false);
        assert.equal(providerNeedsHostPermission({ provider: "openai", apiKey: "sk-test" }), true);
        assert.equal(providerNeedsHostPermission({ provider: "anthropic", apiKey: "sk-ant" }), true);
        assert.equal(providerNeedsHostPermission({ provider: "gemini", apiKey: "gem-test" }), true);
        assert.equal(providerNeedsHostPermission({ provider: "ollama", apiKey: "" }), true);
    });

    it("treats missing chrome.permissions as granted in unit tests", async () => {
        assert.equal(await hasOptionalHostPermission(["https://api.openai.com/*"]), true);
    });

    it("does not require OpenAI host permission when no API key is set", async () => {
        const originalChrome = globalThis.chrome;
        globalThis.chrome = {
            permissions: {
                contains: async () => false
            }
        };
        try {
            const result = await summarizeCondition({
                provider: "openai",
                apiKey: "",
                title: "Laptop",
                description: "Used"
            });
            assert.equal(result.summary, "(No OpenAI key set)");
            assert.equal(result.conditionFactor, 0.9);
        } finally {
            globalThis.chrome = originalChrome;
        }
    });

    it("skips the OpenAI network call when the optional host permission is missing", async () => {
        const originalChrome = globalThis.chrome;
        const originalFetch = globalThis.fetch;
        let fetched = false;
        globalThis.chrome = {
            permissions: {
                contains: async () => false
            }
        };
        globalThis.fetch = async () => {
            fetched = true;
            throw new Error("fetch should not run without host permission");
        };
        try {
            const result = await summarizeCondition({
                provider: "openai",
                apiKey: "sk-test",
                model: "gpt-4o-mini",
                title: "Laptop",
                description: "Used"
            });
            assert.equal(fetched, false);
            assert.match(result.summary, /host permission not granted/);
            assert.equal(result.conditionFactor, 0.9);
        } finally {
            globalThis.chrome = originalChrome;
            globalThis.fetch = originalFetch;
        }
    });

    it("asks for OpenAI host permission from the options page on save", () => {
        const optionsSource = readFileSync(new URL("../options.js", import.meta.url), "utf8");
        assert.match(optionsSource, /openai:\s*\{[^}]*origins:\s*\["https:\/\/api\.openai\.com\/\*"\]/);
        assert.match(optionsSource, /chrome\.permissions\.request/);
    });

    it("migrates previously saved OpenAI settings", () => {
        const migrated = migrateLlmSettings({
            openai_api_key: "sk-test",
            openai_model: "gpt-4o-mini"
        });
        assert.equal(migrated.provider, "openai");
        assert.equal(migrated.apiKey, "sk-test");
        assert.equal(migrated.model, "gpt-4o-mini");
    });
});

describe("parseConditionResponse", () => {
    it("reads JSON even when the model wraps it in a fence", () => {
        const parsed = parseConditionResponse('```json\n{"summary":"Good condition","condition_factor":0.8}\n```');
        assert.equal(parsed.summary, "Good condition");
        assert.equal(parsed.conditionFactor, 0.8);
    });

    it("clamps condition_factor to 0–1", () => {
        assert.equal(parseConditionResponse('{"summary":"x","condition_factor":1.7}').conditionFactor, 1);
        assert.equal(parseConditionResponse('{"summary":"x","condition_factor":-2}').conditionFactor, 0);
    });
});
