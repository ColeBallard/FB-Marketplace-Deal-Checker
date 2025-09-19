document.addEventListener('DOMContentLoaded', async () => {
    const { openai_api_key, openai_model } = await chrome.storage.local.get(["openai_api_key", "openai_model"]);
    if (openai_api_key) document.getElementById('apiKey').value = openai_api_key;
    if (openai_model) document.getElementById('model').value = openai_model;
});


document.getElementById('save').addEventListener('click', async () => {
    const apiKey = document.getElementById('apiKey').value.trim();
    const model = document.getElementById('model').value.trim();
    await chrome.storage.local.set({ openai_api_key: apiKey, openai_model: model || 'gpt-4o-mini' });
    const msg = document.getElementById('msg');
    msg.textContent = 'Saved! Stored locally in chrome.storage.';
    setTimeout(() => msg.textContent = '', 2000);
});