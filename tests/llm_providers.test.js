import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    LLM_PROVIDERS,
    migrateLlmSettings,
    parseConditionResponse
} from "../llm_providers.js";

describe("LLM provider registry", () => {
    it("keeps OpenAI as the default provider and registers Claude, Gemini, and Ollama", () => {
        assert.deepEqual(Object.keys(LLM_PROVIDERS), ["openai", "anthropic", "gemini", "ollama"]);
        assert.equal(LLM_PROVIDERS.openai.defaultModel, "gpt-4o-mini");
        assert.equal(typeof LLM_PROVIDERS.openai.summarize, "function");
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
