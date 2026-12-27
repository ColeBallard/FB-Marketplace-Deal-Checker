const escapeHtml = globalThis.DealCheckerHtml?.escapeHtml || ((s) => String(s ?? ""));

function formatPrice(value) {
    const n = typeof value === "number" ? value : Number(String(value ?? "").replace(/[^0-9.]/g, ""));
    if (!Number.isFinite(n) || n <= 0) return "?";
    return n.toLocaleString("en-US", {
        minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
        maximumFractionDigits: 2
    });
}

async function getActiveTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error("No active tab");
    return tab;
}

async function collectListing(tab) {
    try {
        const res = await chrome.tabs.sendMessage(tab.id, { type: "GET_LISTING_INFO" });
        if (res?.ok && res.data) return res.data;
    } catch (_) {
        // Content script may not be injected yet; fall through to scripting.
    }

    await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["listing_extract.js"]
    });
    const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => globalThis.DealCheckerExtract.extractListingInfo()
    });
    return result;
}

function render(out, data) {
    const { title, price, stats, ai, score, providers, outliersRemoved } = data;
    const providerHtml = (providers || []).map((p) => {
        const samples = (p.prices || []).slice(0, 6).map((x) => `$${escapeHtml(x)}`).join(", ");
        return `<div><b>${escapeHtml(p.provider)}:</b> ${samples}</div>`;
    }).join("");

    out.innerHTML = `
<div class="blk">
<div class="ttl">${escapeHtml(title)}</div>
<div>Listing: <b>$${escapeHtml(formatPrice(price))}</b></div>
${stats?.avg ? `<div>Market avg: <b>$${escapeHtml(stats.avg)}</b> (best $${escapeHtml(stats.best)}, n=${escapeHtml(stats.sample)}${outliersRemoved > 0 ? `, ${escapeHtml(outliersRemoved)} outlier${outliersRemoved === 1 ? "" : "s"} removed` : ""})</div>` : "<div>No market prices found</div>"}
<div>Deal Score: <b>${escapeHtml(score)}</b></div>
<details><summary>Condition (AI)</summary><div>${escapeHtml(ai?.summary || "")}</div></details>
<details><summary>Providers</summary>${providerHtml}</details>
</div>`;
}

document.getElementById("run").addEventListener("click", async () => {
    const out = document.getElementById("out");
    out.textContent = "Working…";
    try {
        const tab = await getActiveTab();
        const result = await collectListing(tab);
        if (!result?.title) throw new Error("Could not read the listing title from this page");
        if (result.price == null) {
            throw new Error("Could not parse the listing price. Open a Marketplace item page and try again.");
        }
        const qOverride = document.getElementById("query").value.trim();

        const res = await chrome.runtime.sendMessage({
            type: "RUN_DEAL_CHECK",
            payload: {
                title: result.title,
                price: result.price,
                description: result.description,
                queryOverride: qOverride || undefined
            }
        });
        if (!res?.ok) throw new Error(res?.error || "Deal check failed");

        render(out, { title: result.title, price: result.price, ...res.data });
    } catch (e) {
        out.textContent = e.message;
    }
});
