document.addEventListener('DOMContentLoaded', async () => {
    const { openai_api_key, openai_model } = await chrome.storage.local.get(["openai_api_key", "openai_model"]);
    if (openai_api_key) document.getElementById('apiKey').value = openai_api_key;
    if (openai_model) document.getElementById('model').value = openai_model;
});


document.getElementById('toggleApiKey').addEventListener('click', () => {
    const input = document.getElementById('apiKey');
    const toggle = document.getElementById('toggleApiKey');
    const showing = input.type === 'password';
    input.type = showing ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', showing ? 'true' : 'false');
    toggle.setAttribute('aria-label', showing ? 'Hide API key' : 'Show API key');
    toggle.textContent = showing ? 'Hide' : 'Show';
});


document.getElementById('save').addEventListener('click', async () => {
    const apiKey = document.getElementById('apiKey').value.trim();
    const model = document.getElementById('model').value.trim();
    await chrome.storage.local.set({ openai_api_key: apiKey, openai_model: model || 'gpt-4o-mini' });
    const msg = document.getElementById('msg');
    msg.textContent = 'Saved! Stored locally in chrome.storage.';
    setTimeout(() => msg.textContent = '', 2000);
});