async function activeTabExec(fn, args = []) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('No active tab');
    return await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: fn,
        args
    });
}


function collectOnPage() {
    // Same logic as content_script's getListingInfo
    const title = document.querySelector('h1, h2')?.innerText || document.title;
    const priceText = document.body.innerText.match(/\$\s?([0-9]{1,3}(?:,[0-9]{3})?(?:\.[0-9]{2})?)/)?.[0] || '';
    const price = (() => {
        const m = priceText.match(/\$\s?([0-9]{1,3}(?:,[0-9]{3})?(?:\.[0-9]{2})?)/);
        return m ? parseFloat(m[1].replace(/,/g, '')) : null;
    })();
    const desc = [...document.querySelectorAll('div,p')].map(n => n.innerText).join('\n').slice(0, 1500);
    return { title, price, description: desc };
}


function render(out, data) {
    const { title, price, query, stats, ai, score, providers } = data;
    out.innerHTML = `
<div class="blk">
<div class="ttl">${escapeHtml(title)}</div>
<div>Listing: <b>$${price || '?'} </b></div>
${stats?.avg ? `<div>Market avg: <b>$${stats.avg}</b> (best $${stats.best}, n=${stats.sample})</div>` : '<div>No market prices found</div>'}
<div>Deal Score: <b>${score}</b></div>
<details><summary>Condition (AI)</summary><div>${escapeHtml(ai?.summary || '')}</div></details>
<details><summary>Providers</summary>${providers.map(p => `<div><b>${p.provider}:</b> ${p.prices.slice(0, 6).map(x => `$${x}`).join(', ')}</div>`).join('')}</details>
</div>`;
}


function escapeHtml(s) {
    return String(s || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}


document.getElementById('run').addEventListener('click', async () => {
    const out = document.getElementById('out');
    out.textContent = 'Working…';
    try {
        const [{ result }] = await activeTabExec(collectOnPage);
        if (!result?.title || !result?.price) throw new Error('Could not read title/price from page');
        const qOverride = document.getElementById('query').value.trim();


        const payload = {
            type: 'RUN_DEAL_CHECK',
            payload: { title: result.title, price: result.price, description: result.description, queryOverride: qOverride || undefined }
        };
        const res = await chrome.runtime.sendMessage(payload);
        if (!res?.ok) throw new Error('Deal check failed');


        render(out, { title: result.title, price: result.price, ...res.data });
    } catch (e) {
        out.textContent = e.message;
    }
});