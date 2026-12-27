const PROVIDER_DEFAULTS = {
    openai: { model: "gpt-4o-mini", origins: ["https://api.openai.com/*"], requiresKey: true },
    anthropic: { model: "claude-3-5-haiku-latest", origins: ["https://api.anthropic.com/*"], requiresKey: true },
    gemini: { model: "gemini-2.0-flash", origins: ["https://generativelanguage.googleapis.com/*"], requiresKey: true },
    ollama: { model: "llama3.2", origins: ["http://localhost/*", "http://127.0.0.1/*"], requiresKey: false }
};

const PRICE_SOURCE_INPUTS = [
    { key: "googleShopping", id: "sourceGoogleShopping" },
    { key: "amazon", id: "sourceAmazon" },
    { key: "ebay", id: "sourceEbay" }
];

const OUTLIER_FILTERS = ["off", "iqr", "trimmed"];

function selectedProvider() {
    return document.getElementById("provider").value || "openai";
}

function syncProviderUi() {
    const provider = selectedProvider();
    const defaults = PROVIDER_DEFAULTS[provider];
    document.getElementById("ollamaBlock").hidden = provider !== "ollama";
    document.getElementById("keyBlock").hidden = provider === "ollama";
    document.getElementById("model").placeholder = defaults.model;
}

async function loadSettings() {
    const stored = await chrome.storage.local.get([
        "llm_provider",
        "llm_api_key",
        "llm_model",
        "openai_api_key",
        "openai_model",
        "anthropic_api_key",
        "anthropic_model",
        "gemini_api_key",
        "gemini_model",
        "ollama_model",
        "ollama_base_url",
        "enabled_providers",
        "outlier_filter"
    ]);
    const provider = PROVIDER_DEFAULTS[stored.llm_provider] ? stored.llm_provider : "openai";
    document.getElementById("provider").value = provider;
    const keyByProvider = {
        openai: stored.openai_api_key,
        anthropic: stored.anthropic_api_key,
        gemini: stored.gemini_api_key
    };
    const modelByProvider = {
        openai: stored.openai_model,
        anthropic: stored.anthropic_model,
        gemini: stored.gemini_model,
        ollama: stored.ollama_model
    };
    document.getElementById("apiKey").value = stored.llm_api_key || keyByProvider[provider] || "";
    document.getElementById("model").value = stored.llm_model || modelByProvider[provider] || "";
    document.getElementById("ollamaBaseUrl").value = stored.ollama_base_url || "http://127.0.0.1:11434";
    const enabled = Array.isArray(stored.enabled_providers)
        ? new Set(stored.enabled_providers)
        : new Set(PRICE_SOURCE_INPUTS.map((s) => s.key));
    for (const source of PRICE_SOURCE_INPUTS) {
        document.getElementById(source.id).checked = enabled.has(source.key);
    }
    const outlierFilter = OUTLIER_FILTERS.includes(stored.outlier_filter) ? stored.outlier_filter : "off";
    document.getElementById("outlierFilter").value = outlierFilter;
    syncProviderUi();
}

async function ensureProviderPermission(provider, apiKey) {
    const defaults = PROVIDER_DEFAULTS[provider];
    const origins = defaults.origins;
    if (!origins.length) return true;
    // Price comps work with no key. Only ask for the optional AI host when the
    // user is actually enabling that provider.
    if (defaults.requiresKey && !apiKey) return true;
    const already = await chrome.permissions.contains({ origins });
    if (already) return true;
    return await chrome.permissions.request({ origins });
}

document.addEventListener("DOMContentLoaded", loadSettings);
document.getElementById("provider").addEventListener("change", syncProviderUi);

document.getElementById("toggleApiKey").addEventListener("click", () => {
    const input = document.getElementById("apiKey");
    const toggle = document.getElementById("toggleApiKey");
    const showing = input.type === "password";
    input.type = showing ? "text" : "password";
    toggle.setAttribute("aria-pressed", showing ? "true" : "false");
    toggle.setAttribute("aria-label", showing ? "Hide API key" : "Show API key");
    toggle.textContent = showing ? "Hide" : "Show";
});

document.getElementById("save").addEventListener("click", async () => {
    const provider = selectedProvider();
    const apiKey = document.getElementById("apiKey").value.trim();
    const model = document.getElementById("model").value.trim() || PROVIDER_DEFAULTS[provider].model;
    const ollamaBaseUrl = document.getElementById("ollamaBaseUrl").value.trim() || "http://127.0.0.1:11434";
    const msg = document.getElementById("msg");

    const granted = await ensureProviderPermission(provider, apiKey);
    if (!granted) {
        msg.textContent = "Permission for that provider was not granted. Price comps still work without it.";
        return;
    }

    const enabledProviders = PRICE_SOURCE_INPUTS
        .filter((source) => document.getElementById(source.id).checked)
        .map((source) => source.key);
    const rawOutlierFilter = document.getElementById("outlierFilter").value;
    const outlierFilter = OUTLIER_FILTERS.includes(rawOutlierFilter) ? rawOutlierFilter : "off";

    const update = {
        llm_provider: provider,
        llm_api_key: apiKey,
        llm_model: model,
        ollama_base_url: ollamaBaseUrl,
        enabled_providers: enabledProviders,
        outlier_filter: outlierFilter
    };
    if (provider === "openai") {
        update.openai_api_key = apiKey;
        update.openai_model = model;
    } else if (provider === "anthropic") {
        update.anthropic_api_key = apiKey;
        update.anthropic_model = model;
    } else if (provider === "gemini") {
        update.gemini_api_key = apiKey;
        update.gemini_model = model;
    } else if (provider === "ollama") {
        update.ollama_model = model;
    }

    await chrome.storage.local.set(update);
    msg.textContent = enabledProviders.length
        ? "Saved! Stored locally in chrome.storage."
        : "Saved! No price sources are enabled — enable at least one before running a Deal Check.";
    setTimeout(() => { msg.textContent = ""; }, 2000);
});
