(function () {
    const BTN_ID = "fb-deal-checker-btn";
    const OVERLAY_ID = "fb-deal-checker-overlay";
    const extract = globalThis.DealCheckerExtract;
    const escapeHtml = globalThis.DealCheckerHtml?.escapeHtml || ((s) => String(s ?? ""));

    function formatPrice(value) {
        const parsed = extract.parseListingPrice(value);
        if (parsed == null) return "?";
        return parsed.toLocaleString("en-US", {
            minimumFractionDigits: Number.isInteger(parsed) ? 0 : 2,
            maximumFractionDigits: 2
        });
    }

    function getListingInfo() {
        return extract.extractListingInfo(document);
    }

    function injectButton() {
        if (!extract.isMarketplaceItemPage(location.href)) return;
        if (document.getElementById(BTN_ID)) return;
        const btn = document.createElement("button");
        btn.id = BTN_ID;
        btn.textContent = "Deal Check";
        Object.assign(btn.style, {
            position: "fixed",
            right: "16px",
            bottom: "16px",
            zIndex: 999999,
            padding: "10px 14px",
            borderRadius: "999px",
            border: "none",
            background: "#1877F2",
            color: "white",
            fontWeight: "600",
            boxShadow: "0 8px 20px rgba(0,0,0,0.2)",
            cursor: "pointer"
        });
        btn.addEventListener("click", runDealCheck);
        document.body.appendChild(btn);
    }

    async function runDealCheck() {
        const { title, price, description } = getListingInfo();
        if (!title) {
            alert("Could not extract the listing title from this page. Open the item detail page and try again.");
            return;
        }
        if (price == null) {
            alert("Could not parse the listing price. If the item is free or the price is missing, Deal Score cannot be calculated.");
            return;
        }
        const res = await chrome.runtime.sendMessage({
            type: "RUN_DEAL_CHECK",
            payload: { title, price, description }
        });
        if (!res?.ok) {
            alert(res?.error || "Deal check failed.");
            return;
        }

        const { data } = res;
        showOverlay({ title, price, ...data });
    }

    function showOverlay({ title, price, query, providers, stats, ai, score, outliersRemoved }) {
        document.getElementById(OVERLAY_ID)?.remove();
        const overlay = document.createElement("div");
        overlay.id = OVERLAY_ID;
        Object.assign(overlay.style, {
            position: "fixed",
            right: "16px",
            bottom: "72px",
            width: "360px",
            maxHeight: "70vh",
            overflow: "auto",
            background: "white",
            color: "#111",
            borderRadius: "16px",
            boxShadow: "0 16px 40px rgba(0,0,0,0.25)",
            padding: "14px",
            zIndex: 999999
        });

        const providerHtml = (providers || []).map((p) => {
            const samples = (p.prices || []).slice(0, 8).map((x) => `$${escapeHtml(x)}`).join(", ");
            const more = (p.prices || []).length > 8 ? "…" : "";
            return `<div><b>${escapeHtml(p.provider)}:</b> ${samples}${more}</div>`;
        }).join("");

        overlay.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
      <div style="font-weight:700;font-size:16px;line-height:1.2;">Deal Check</div>
      <button id="deal-close" style="border:none;background:transparent;font-size:18px;cursor:pointer">✕</button>
    </div>
    <div style="margin-top:8px;font-size:13px;color:#444;">${escapeHtml(title)}</div>
    <div style="margin-top:6px;font-size:13px;">Listing price: <b>$${escapeHtml(formatPrice(price))}</b></div>
    <div style="margin-top:6px;font-size:13px;">Query used: <code>${escapeHtml(query)}</code></div>
    <hr/>
    ${stats?.avg ? `
      <div style="font-size:13px;">Market avg: <b>$${escapeHtml(stats.avg)}</b> (median $${escapeHtml(stats.median)}, best $${escapeHtml(stats.best)}, n=${escapeHtml(stats.sample)}${outliersRemoved > 0 ? `, ${escapeHtml(outliersRemoved)} outlier${outliersRemoved === 1 ? "" : "s"} removed` : ""})</div>
    ` : `<div style="font-size:13px;color:#b00;">No market prices found.</div>`}
    <div style="margin-top:8px;font-size:13px;">Condition (AI): ${escapeHtml(ai?.summary || "")}</div>
    <div style="margin-top:10px;font-size:13px;">Condition factor: <b>${Math.round((ai?.conditionFactor || 0.9) * 100)}%</b></div>
    <div style="margin-top:10px;font-size:22px;font-weight:800;">Deal Score: ${escapeHtml(score)}/100</div>
    <details style="margin-top:8px;">
      <summary style="cursor:pointer;">Provider price samples</summary>
      <div style="font-size:12px;margin-top:6px;">
        ${providerHtml}
      </div>
    </details>
  `;

        overlay.querySelector("#deal-close").addEventListener("click", () => overlay.remove());
        document.body.appendChild(overlay);
    }

    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
        if (msg?.type === "GET_LISTING_INFO") {
            sendResponse({ ok: true, data: getListingInfo() });
        }
    });

    const observer = new MutationObserver(() => injectButton());
    observer.observe(document.documentElement, { childList: true, subtree: true });
    injectButton();
})();
