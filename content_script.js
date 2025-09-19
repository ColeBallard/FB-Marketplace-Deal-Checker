(function () {
    // Inject a floating action button on FB Marketplace item pages
    const BTN_ID = "fb-deal-checker-btn";


    function getListingInfo() {
        let title = "";
        let price = "";
        let location = "";
        let details = "";

        // Title
        const titleEl = document.querySelector("h1 span");
        if (titleEl) title = titleEl.innerText.trim();

        // Price
        const priceEl = document.querySelector("h1 ~ div span");
        if (priceEl) price = priceEl.innerText.trim();

        // Location
        const locationEl = document.querySelector("a[href*='/marketplace/'] span");
        if (locationEl) location = locationEl.innerText.trim();

        // Details (grab the long span that has multiple fields)
        const spanEls = Array.from(document.querySelectorAll("span"));
        const detailsEl = spanEls.find(s => s.innerText.includes("Price:"));
        if (detailsEl) details = detailsEl.innerText.trim();

        return { title, price, location, details };
    }



    function injectButton() {
        if (document.getElementById(BTN_ID)) return;
        const btn = document.createElement('button');
        btn.id = BTN_ID;
        btn.textContent = 'Deal Check';
        Object.assign(btn.style, {
            position: 'fixed',
            right: '16px',
            bottom: '16px',
            zIndex: 999999,
            padding: '10px 14px',
            borderRadius: '999px',
            border: 'none',
            background: '#1877F2',
            color: 'white',
            fontWeight: '600',
            boxShadow: '0 8px 20px rgba(0,0,0,0.2)',
            cursor: 'pointer'
        });
        btn.addEventListener('click', runDealCheck);
        document.body.appendChild(btn);
    }


    async function runDealCheck() {
        const { title, price, description } = getListingInfo();
        if (!title || !price) {
            alert('Could not extract title/price from this page. Open the item detail page and try again.');
            return;
        }
        const res = await chrome.runtime.sendMessage({
            type: 'RUN_DEAL_CHECK',
            payload: { title, price, description }
        });
        if (!res?.ok) return alert('Deal check failed.');


        const { data } = res;
        showOverlay({ title, price, ...data });
    }


    function showOverlay({ title, price, query, providers, stats, ai, score }) {
        const overlay = document.createElement('div');
        Object.assign(overlay.style, {
            position: 'fixed',
            right: '16px',
            bottom: '72px',
            width: '360px',
            maxHeight: '70vh',
            overflow: 'auto',
            background: 'white',
            color: '#111',
            borderRadius: '16px',
            boxShadow: '0 16px 40px rgba(0,0,0,0.25)',
            padding: '14px',
            zIndex: 999999
        });

        overlay.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
      <div style="font-weight:700;font-size:16px;line-height:1.2;">Deal Check</div>
      <button id="deal-close" style="border:none;background:transparent;font-size:18px;cursor:pointer">✕</button>
    </div>
    <div style="margin-top:8px;font-size:13px;color:#444;">${title}</div>
    <div style="margin-top:6px;font-size:13px;">Listing price: <b>$${price}</b></div>
    <div style="margin-top:6px;font-size:13px;">Query used: <code>${escapeHtml(query)}</code></div>
    <hr/>
    ${stats?.avg ? `
      <div style="font-size:13px;">Market avg: <b>$${stats.avg}</b> (median $${stats.median}, best $${stats.best}, n=${stats.sample})</div>
    ` : `<div style="font-size:13px;color:#b00;">No market prices found.</div>`}
    <div style="margin-top:8px;font-size:13px;">Condition (AI): ${escapeHtml(ai?.summary || '')}</div>
    <div style="margin-top:10px;font-size:13px;">Condition factor: <b>${Math.round((ai?.conditionFactor || 0.9) * 100)}%</b></div>
    <div style="margin-top:10px;font-size:22px;font-weight:800;">Deal Score: ${score}/100</div>
    <details style="margin-top:8px;">
      <summary style="cursor:pointer;">Provider price samples</summary>
      <div style="font-size:12px;margin-top:6px;">
        ${providers.map(p => `<div><b>${p.provider}:</b> ${p.prices.slice(0, 8).map(x => `$${x}`).join(', ')}${p.prices.length > 8 ? '…' : ''}</div>`).join('')}
      </div>
    </details>
  `;

        // Attach close button handler
        overlay.querySelector('#deal-close').addEventListener('click', () => overlay.remove());

        document.body.appendChild(overlay);
    }

    function escapeHtml(s) {
        return String(s || '')
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;');
    }


    const observer = new MutationObserver(() => injectButton());
    observer.observe(document.documentElement, { childList: true, subtree: true });
    injectButton();
})();