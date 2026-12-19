// LLM provider registry for optional AI condition summaries.
// OpenAI is the default. Additional providers can be added by registering
// another entry on LLM_PROVIDERS with summarize({ apiKey, model, title, description, baseUrl }).

export const CONDITION_SYSTEM_PROMPT =
    "You are a concise evaluator of used electronics condition. Extract any key specs (CPU, GPU, RAM, storage, display), note defects/wear, and rate overall condition 0-1 where 1 is like-new. Output JSON with keys: summary, condition_factor (0-1).";

export const NO_KEY_RESULT = { summary: "(No OpenAI key set)", conditionFactor: 0.9 };
export const FAIL_RESULT_OPENAI = { summary: "(OpenAI summarization failed)", conditionFactor: 0.9 };

export function buildUserPrompt(title, description) {
    return `TITLE: ${title}\nDESCRIPTION: ${description || "(none)"}\nReturn only JSON.`;
}

export function clampConditionFactor(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0.9;
    return Math.max(0, Math.min(1, n));
}

export function parseConditionResponse(text) {
    const raw = String(text || "").trim();
    const unfenced = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
    const match = unfenced.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(match ? match[0] : unfenced || "{}");
    return {
        summary: parsed.summary || "(no summary)",
        conditionFactor: clampConditionFactor(parsed.condition_factor)
    };
}

function missingKeyResult(providerName) {
    if (providerName === "OpenAI") return { ...NO_KEY_RESULT };
    return { summary: `(No ${providerName} key set)`, conditionFactor: 0.9 };
}

function failedResult(providerName) {
    if (providerName === "OpenAI") return { ...FAIL_RESULT_OPENAI };
    return { summary: `(${providerName} summarization failed)`, conditionFactor: 0.9 };
}

async function readJson(resp) {
    const data = await resp.json();
    if (!resp.ok) {
        const message = data?.error?.message || data?.error || `HTTP ${resp.status}`;
        throw new Error(String(message));
    }
    return data;
}

export const LLM_PROVIDERS = {
    openai: {
        id: "openai",
        name: "OpenAI",
        defaultModel: "gpt-4o-mini",
        requiresKey: true,
        origins: ["https://api.openai.com/*"],
        optional: true,
        async summarize({ apiKey, model, title, description }) {
            if (!apiKey) return missingKeyResult("OpenAI");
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
                            { role: "system", content: CONDITION_SYSTEM_PROMPT },
                            { role: "user", content: buildUserPrompt(title, description) }
                        ],
                        temperature: 0.2
                    })
                });
                const data = await readJson(resp);
                const text = data?.choices?.[0]?.message?.content || "{}";
                return parseConditionResponse(text);
            } catch (e) {
                console.warn("OpenAI error:", e.message);
                return failedResult("OpenAI");
            }
        }
    },
    anthropic: {
        id: "anthropic",
        name: "Anthropic (Claude)",
        defaultModel: "claude-3-5-haiku-latest",
        requiresKey: true,
        origins: ["https://api.anthropic.com/*"],
        optional: true,
        async summarize({ apiKey, model, title, description }) {
            if (!apiKey) return missingKeyResult("Anthropic");
            try {
                const resp = await fetch("https://api.anthropic.com/v1/messages", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "x-api-key": apiKey,
                        "anthropic-version": "2023-06-01",
                        "anthropic-dangerous-direct-browser-access": "true"
                    },
                    body: JSON.stringify({
                        model: model || "claude-3-5-haiku-latest",
                        max_tokens: 400,
                        temperature: 0.2,
                        system: CONDITION_SYSTEM_PROMPT,
                        messages: [{ role: "user", content: buildUserPrompt(title, description) }]
                    })
                });
                const data = await readJson(resp);
                const text = data?.content?.find((part) => part.type === "text")?.text || "{}";
                return parseConditionResponse(text);
            } catch (e) {
                console.warn("Anthropic error:", e.message);
                return failedResult("Anthropic");
            }
        }
    },
    gemini: {
        id: "gemini",
        name: "Google Gemini",
        defaultModel: "gemini-2.0-flash",
        requiresKey: true,
        origins: ["https://generativelanguage.googleapis.com/*"],
        optional: true,
        async summarize({ apiKey, model, title, description }) {
            if (!apiKey) return missingKeyResult("Gemini");
            try {
                const chosen = encodeURIComponent(model || "gemini-2.0-flash");
                const resp = await fetch(
                    `https://generativelanguage.googleapis.com/v1beta/models/${chosen}:generateContent?key=${encodeURIComponent(apiKey)}`,
                    {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            systemInstruction: { parts: [{ text: CONDITION_SYSTEM_PROMPT }] },
                            contents: [{ role: "user", parts: [{ text: buildUserPrompt(title, description) }] }],
                            generationConfig: { temperature: 0.2 }
                        })
                    }
                );
                const data = await readJson(resp);
                const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "{}";
                return parseConditionResponse(text);
            } catch (e) {
                console.warn("Gemini error:", e.message);
                return failedResult("Gemini");
            }
        }
    },
    ollama: {
        id: "ollama",
        name: "Ollama (local)",
        defaultModel: "llama3.2",
        requiresKey: false,
        origins: ["http://localhost/*", "http://127.0.0.1/*"],
        optional: true,
        async summarize({ model, title, description, baseUrl }) {
            const root = String(baseUrl || "http://127.0.0.1:11434").replace(/\/+$/, "");
            try {
                const resp = await fetch(`${root}/api/chat`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        model: model || "llama3.2",
                        stream: false,
                        messages: [
                            { role: "system", content: CONDITION_SYSTEM_PROMPT },
                            { role: "user", content: buildUserPrompt(title, description) }
                        ]
                    })
                });
                const data = await readJson(resp);
                const text = data?.message?.content || "{}";
                return parseConditionResponse(text);
            } catch (e) {
                console.warn("Ollama error:", e.message);
                return failedResult("Ollama");
            }
        }
    }
};

export function getProvider(id) {
    return LLM_PROVIDERS[id] || LLM_PROVIDERS.openai;
}

export function migrateLlmSettings(stored = {}) {
    const provider = LLM_PROVIDERS[stored.llm_provider] ? stored.llm_provider : "openai";
    const perProviderKey = {
        openai: stored.openai_api_key,
        anthropic: stored.anthropic_api_key,
        gemini: stored.gemini_api_key,
        ollama: stored.ollama_api_key
    };
    const perProviderModel = {
        openai: stored.openai_model,
        anthropic: stored.anthropic_model,
        gemini: stored.gemini_model,
        ollama: stored.ollama_model
    };
    const apiKey = stored.llm_api_key || perProviderKey[provider] || "";
    const model = stored.llm_model || perProviderModel[provider] || getProvider(provider).defaultModel;
    return {
        provider,
        apiKey,
        model,
        ollamaBaseUrl: stored.ollama_base_url || "http://127.0.0.1:11434"
    };
}

export async function hasOptionalHostPermission(origins = []) {
    if (!origins.length) return true;
    try {
        if (typeof chrome === "undefined" || !chrome.permissions?.contains) return true;
        return await chrome.permissions.contains({ origins });
    } catch (_) {
        return false;
    }
}

export function providerNeedsHostPermission({ provider, apiKey }) {
    const selected = getProvider(provider);
    if (!selected.origins?.length) return false;
    if (selected.requiresKey && !apiKey) return false;
    return true;
}

export async function summarizeCondition({ provider, apiKey, model, title, description, baseUrl }) {
    const selected = getProvider(provider);
    if (providerNeedsHostPermission({ provider: selected.id, apiKey })) {
        const allowed = await hasOptionalHostPermission(selected.origins);
        if (!allowed) {
            return {
                summary: `(${selected.name} host permission not granted)`,
                conditionFactor: 0.9
            };
        }
    }
    return selected.summarize({ apiKey, model, title, description, baseUrl });
}
