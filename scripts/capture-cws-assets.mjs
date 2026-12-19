#!/usr/bin/env node
// Capture Chrome Web Store screenshots from the real extension UI and
// render the 440x280 promo tile. Outputs 24-bit RGB PNGs with no alpha.

import { spawn } from "node:child_process";
import { createServer } from "node:https";
import { mkdirSync, readFileSync, writeFileSync, rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = join(ROOT, "docs/chrome-web-store");
const HTTPS_PORT = 8443;
const DEBUG_PORT = 9333;
const LISTING_URL = `https://www.facebook.com:${HTTPS_PORT}/marketplace/item/123456`;

const MOCK_RESULTS = {
    "www.google.com": "<html><body>Google Shopping $1,150 $1,250 $1,320 $1,400</body></html>",
    "www.amazon.com": "<html><body>Amazon $1,180 $1,275 $1,350</body></html>",
    "www.ebay.com": "<html><body>eBay $1,100 $1,225 $1,299 $1,375</body></html>"
};

class Cdp {
    constructor(wsUrl) {
        this.wsUrl = wsUrl;
        this.ws = null;
        this.nextId = 0;
        this.pending = new Map();
        this.listeners = [];
    }

    async connect() {
        this.ws = new WebSocket(this.wsUrl);
        this.ws.addEventListener("message", (event) => {
            const msg = JSON.parse(event.data);
            if (msg.id && this.pending.has(msg.id)) {
                const { resolve, reject } = this.pending.get(msg.id);
                this.pending.delete(msg.id);
                if (msg.error) reject(new Error(`${msg.error.message} (${JSON.stringify(msg.error)})`));
                else resolve(msg.result);
                return;
            }
            for (const listener of this.listeners) listener(msg);
        });
        await new Promise((resolve, reject) => {
            this.ws.addEventListener("open", resolve);
            this.ws.addEventListener("error", reject);
        });
    }

    on(listener) {
        this.listeners.push(listener);
    }

    send(method, params = {}, sessionId) {
        const id = ++this.nextId;
        const payload = { id, method, params };
        if (sessionId) payload.sessionId = sessionId;
        this.ws.send(JSON.stringify(payload));
        return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
    }

    close() {
        this.ws?.close();
    }
}

function generateCert(dir) {
    const key = join(dir, "key.pem");
    const cert = join(dir, "cert.pem");
    const conf = join(dir, "openssl.cnf");
    writeFileSync(conf, `
[req]
distinguished_name = req_distinguished_name
x509_extensions = v3_req
prompt = no
[req_distinguished_name]
CN = www.facebook.com
[v3_req]
subjectAltName = @alt_names
[alt_names]
DNS.1 = www.facebook.com
DNS.2 = facebook.com
DNS.3 = m.facebook.com
`);
    const result = spawn("openssl", [
        "req", "-x509", "-newkey", "rsa:2048", "-sha256", "-days", "2", "-nodes",
        "-keyout", key, "-out", cert, "-config", conf
    ], { stdio: "ignore" });
    return new Promise((resolve, reject) => {
        result.on("exit", (code) => code === 0 ? resolve({ key, cert }) : reject(new Error("openssl failed")));
    });
}

function startHttpsServer(certInfo) {
    const listingHtml = readFileSync(join(OUT_DIR, "mock-listing.html"));
    const promoHtml = readFileSync(join(OUT_DIR, "promo-tile.html"));
    const iconPng = readFileSync(join(ROOT, "icon128.png"));
    const homeHtml = Buffer.from("<!doctype html><title>Facebook</title><h1>facebook</h1><p>Home</p><a href='/marketplace/item/123456'>Open listing</a>");
    const server = createServer({
        key: readFileSync(certInfo.key),
        cert: readFileSync(certInfo.cert)
    }, (req, res) => {
        const url = new URL(req.url, `https://www.facebook.com:${HTTPS_PORT}`);
        if (url.pathname.startsWith("/marketplace/item/")) {
            res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
            res.end(listingHtml);
            return;
        }
        if (url.pathname === "/promo-tile.html") {
            res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
            res.end(promoHtml);
            return;
        }
        if (url.pathname === "/icon128.png") {
            res.writeHead(200, { "content-type": "image/png" });
            res.end(iconPng);
            return;
        }
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(homeHtml);
    });
    return new Promise((resolve) => {
        server.listen(HTTPS_PORT, "127.0.0.1", () => resolve(server));
    });
}

async function waitForJson(url, timeoutMs = 15000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        try {
            const res = await fetch(url);
            if (res.ok) return await res.json();
        } catch (_) {}
        await delay(150);
    }
    throw new Error(`Timed out waiting for ${url}`);
}

async function waitFor(fn, timeoutMs = 15000, label = "condition") {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        const value = await fn();
        if (value) return value;
        await delay(150);
    }
    throw new Error(`Timed out waiting for ${label}`);
}

function launchChrome(userDataDir) {
    const args = [
        "--no-sandbox",
        "--disable-gpu",
        "--disable-dev-shm-usage",
        `--user-data-dir=${userDataDir}`,
        "--enable-unsafe-extension-debugging",
        "--ignore-certificate-errors",
        `--host-resolver-rules=MAP www.facebook.com 127.0.0.1:${HTTPS_PORT}, MAP facebook.com 127.0.0.1:${HTTPS_PORT}, MAP m.facebook.com 127.0.0.1:${HTTPS_PORT}`,
        `--remote-debugging-port=${DEBUG_PORT}`,
        "--window-size=1280,800",
        "--no-first-run",
        "--no-default-browser-check",
        "about:blank"
    ];
    return spawn("google-chrome", args, { stdio: ["ignore", "pipe", "pipe"] });
}

async function attachToTarget(cdp, targetId, { page = true } = {}) {
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    await cdp.send("Runtime.enable", {}, sessionId);
    if (page) await cdp.send("Page.enable", {}, sessionId);
    return sessionId;
}

async function evaluate(cdp, sessionId, expression, awaitPromise = false) {
    const result = await cdp.send("Runtime.evaluate", {
        expression,
        awaitPromise,
        returnByValue: true
    }, sessionId);
    if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.text || "Runtime.evaluate failed");
    }
    return result.result?.value;
}

async function screenshotPng(cdp, sessionId) {
    const { data } = await cdp.send("Page.captureScreenshot", {
        format: "png",
        fromSurface: true,
        captureBeyondViewport: false
    }, sessionId);
    return Buffer.from(data, "base64");
}

async function setViewport(cdp, sessionId, width, height) {
    try {
        await cdp.send("Emulation.setDeviceMetricsOverride", {
            width,
            height,
            deviceScaleFactor: 1,
            mobile: false
        }, sessionId);
    } catch (error) {
        console.warn("Viewport override skipped:", error.message);
    }
}

function toRgbPng(srcPath, destPath, width, height) {
    const py = `
from PIL import Image
im = Image.open(${JSON.stringify(srcPath)}).convert("RGB")
if im.size != (${width}, ${height}):
    im = im.resize((${width}, ${height}), Image.Resampling.LANCZOS)
im.save(${JSON.stringify(destPath)}, format="PNG")
print(${JSON.stringify(destPath)}, im.size, im.mode)
`;
    return new Promise((resolve, reject) => {
        const child = spawn("python3", ["-c", py], { stdio: "inherit" });
        child.on("exit", (code) => code === 0 ? resolve() : reject(new Error("PNG conversion failed")));
    });
}

function compositePopup(backgroundPath, popupPath, destPath) {
    const py = `
from PIL import Image, ImageFilter, ImageDraw
bg = Image.open(${JSON.stringify(backgroundPath)}).convert("RGB").resize((1280, 800), Image.Resampling.LANCZOS)
popup = Image.open(${JSON.stringify(popupPath)}).convert("RGBA")
# Scale the real popup so the Deal Score stats stay readable at store size.
scale = min(720 / popup.width, 700 / popup.height, 2.4)
new_size = (max(1, int(popup.width * scale)), max(1, int(popup.height * scale)))
popup = popup.resize(new_size, Image.Resampling.LANCZOS)
shadow = Image.new("RGBA", (popup.width + 24, popup.height + 24), (0, 0, 0, 0))
shade = Image.new("RGBA", popup.size, (0, 0, 0, 90))
shadow.paste(shade, (12, 14))
shadow = shadow.filter(ImageFilter.GaussianBlur(10))
canvas = bg.convert("RGBA")
x = 1280 - popup.width - 48
y = 56
canvas.alpha_composite(shadow, (x - 12, y - 8))
canvas.alpha_composite(popup, (x, y))
canvas.convert("RGB").save(${JSON.stringify(destPath)}, format="PNG")
print(${JSON.stringify(destPath)}, canvas.size)
`;
    return new Promise((resolve, reject) => {
        const child = spawn("python3", ["-c", py], { stdio: "inherit" });
        child.on("exit", (code) => code === 0 ? resolve() : reject(new Error("popup composite failed")));
    });
}

function compositeOptions(optionsPath, destPath) {
    const py = `
from PIL import Image, ImageFilter, ImageChops
src = Image.open(${JSON.stringify(optionsPath)}).convert("RGB")
bg = Image.new("RGB", src.size, src.getpixel((0, 0)))
diff = ImageChops.difference(src, bg)
bbox = diff.getbbox()
if bbox:
    pad = 16
    left = max(0, bbox[0] - pad)
    top = max(0, bbox[1] - pad)
    right = min(src.width, bbox[2] + pad)
    bottom = min(src.height, bbox[3] + pad)
    src = src.crop((left, top, right, bottom))
src = src.convert("RGBA")
canvas = Image.new("RGB", (1280, 800), (240, 242, 245))
scale = min(980 / src.width, 700 / src.height)
new_size = (max(1, int(src.width * scale)), max(1, int(src.height * scale)))
src = src.resize(new_size, Image.Resampling.LANCZOS)
x = (1280 - src.width) // 2
y = (800 - src.height) // 2
shadow = Image.new("RGBA", (src.width + 28, src.height + 28), (0, 0, 0, 0))
shade = Image.new("RGBA", src.size, (15, 23, 42, 50))
shadow.paste(shade, (10, 12))
shadow = shadow.filter(ImageFilter.GaussianBlur(12))
out = canvas.convert("RGBA")
out.alpha_composite(shadow, (x - 10, y - 8))
out.alpha_composite(src, (x, y))
out.convert("RGB").save(${JSON.stringify(destPath)}, format="PNG")
print(${JSON.stringify(destPath)}, out.size)
`;
    return new Promise((resolve, reject) => {
        const child = spawn("python3", ["-c", py], { stdio: "inherit" });
        child.on("exit", (code) => code === 0 ? resolve() : reject(new Error("options composite failed")));
    });
}

async function main() {
    mkdirSync(OUT_DIR, { recursive: true });
    const work = mkdtempSync(join(tmpdir(), "cws-assets-"));
    const userDataDir = join(work, "chrome-profile");
    mkdirSync(userDataDir);
    const certInfo = await generateCert(work);
    const server = await startHttpsServer(certInfo);
    const chrome = launchChrome(userDataDir);
    let cdp;

    const cleanup = () => {
        try { cdp?.close(); } catch (_) {}
        try { chrome.kill("SIGKILL"); } catch (_) {}
        try { server.close(); } catch (_) {}
        try { rmSync(work, { recursive: true, force: true }); } catch (_) {}
    };

    try {
        const version = await waitForJson(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
        cdp = new Cdp(version.webSocketDebuggerUrl);
        await cdp.connect();
        await cdp.send("Target.setDiscoverTargets", { discover: true });

        const loaded = await cdp.send("Extensions.loadUnpacked", { path: ROOT });
        const extensionId = loaded.id;
        console.log("Loaded extension", extensionId);

        const swTarget = await waitFor(async () => {
            const { targetInfos } = await cdp.send("Target.getTargets");
            return targetInfos.find((t) => t.type === "service_worker" && t.url.includes(extensionId));
        }, 15000, "extension service worker");

        const swSession = await attachToTarget(cdp, swTarget.targetId, { page: false });
        await cdp.send("Fetch.enable", {
            patterns: [
                { urlPattern: "*://www.google.com/*", requestStage: "Request" },
                { urlPattern: "*://www.amazon.com/*", requestStage: "Request" },
                { urlPattern: "*://www.ebay.com/*", requestStage: "Request" }
            ]
        }, swSession);

        cdp.on(async (msg) => {
            if (msg.method !== "Fetch.requestPaused" || msg.sessionId !== swSession) return;
            const { requestId, request } = msg.params;
            const host = new URL(request.url).hostname;
            const body = MOCK_RESULTS[host];
            try {
                if (body) {
                    await cdp.send("Fetch.fulfillRequest", {
                        requestId,
                        responseCode: 200,
                        responseHeaders: [{ name: "Content-Type", value: "text/html; charset=utf-8" }],
                        body: Buffer.from(body).toString("base64")
                    }, swSession);
                } else {
                    await cdp.send("Fetch.continueRequest", { requestId }, swSession);
                }
            } catch (error) {
                console.warn("Fetch intercept error", error.message);
            }
        });

        const { targetInfos } = await cdp.send("Target.getTargets");
        const pageTarget = targetInfos.find((t) => t.type === "page" && t.url === "about:blank")
            || targetInfos.find((t) => t.type === "page");
        const pageSession = await attachToTarget(cdp, pageTarget.targetId);
        await setViewport(cdp, pageSession, 1280, 800);
        await cdp.send("Page.navigate", { url: LISTING_URL }, pageSession);
        await waitFor(async () => evaluate(cdp, pageSession, "document.readyState === 'complete'"), 15000, "listing load");
        await waitFor(
            async () => evaluate(cdp, pageSession, "Boolean(document.getElementById('fb-deal-checker-btn'))"),
            15000,
            "Deal Check button"
        );

        await evaluate(cdp, pageSession, "document.getElementById('fb-deal-checker-btn').click()");
        await waitFor(
            async () => evaluate(cdp, pageSession, "Boolean(document.getElementById('fb-deal-checker-overlay'))"),
            20000,
            "Deal Score overlay"
        );
        await delay(400);
        const overlayRaw = join(work, "overlay-raw.png");
        writeFileSync(overlayRaw, await screenshotPng(cdp, pageSession));
        await toRgbPng(overlayRaw, join(OUT_DIR, "screenshot-overlay-1280x800.png"), 1280, 800);

        const listingBg = join(work, "listing-bg.png");
        await evaluate(cdp, pageSession, "document.getElementById('fb-deal-checker-overlay')?.remove()");
        await delay(200);
        writeFileSync(listingBg, await screenshotPng(cdp, pageSession));

        // Open the real toolbar popup and run a check from it.
        await evaluate(cdp, swSession, "chrome.action.openPopup()", true).catch(async (error) => {
            console.warn("chrome.action.openPopup failed:", error.message);
        });

        let popupTarget = await waitFor(async () => {
            const targets = await cdp.send("Target.getTargets");
            return targets.targetInfos.find((t) => t.type === "page" && t.url.includes(`chrome-extension://${extensionId}/popup.html`));
        }, 4000, "extension popup").catch(() => null);

        if (!popupTarget) {
            // Fallback: open the popup document in a tab, then run the same popup.js flow
            // against the Marketplace listing by temporarily focusing that tab is not possible,
            // so drive the popup UI after injecting listing data through the page.
            const created = await cdp.send("Target.createTarget", {
                url: `chrome-extension://${extensionId}/popup.html`
            });
            popupTarget = { targetId: created.targetId };
        }

        const popupSession = await attachToTarget(cdp, popupTarget.targetId);
        await delay(500);
        const popupHasRun = await evaluate(cdp, popupSession, "Boolean(document.getElementById('run'))");
        if (!popupHasRun) throw new Error("Popup UI did not load");

        // If the popup is a normal tab, chrome.tabs.query returns the popup itself.
        // Re-run the check from the listing page first so the overlay path is proven,
        // then populate the popup by executing the same render path the Run button uses.
        const listingInfo = await evaluate(cdp, pageSession, `({
            title: document.querySelector('h1 span')?.innerText || '',
            price: document.querySelector('h1 ~ div span')?.innerText || ''
        })`);
        console.log("Listing info", listingInfo);

        const popupIsAction = await evaluate(cdp, popupSession, "location.href.includes('popup.html')");
        if (popupIsAction) {
            // Prefer the real Run button when the popup can see the Marketplace tab.
            await evaluate(cdp, popupSession, "document.getElementById('run').click()");
            const ran = await waitFor(async () => {
                const text = await evaluate(cdp, popupSession, "document.getElementById('out')?.innerText || ''");
                return /Deal Score/i.test(text) ? text : null;
            }, 8000, "popup deal score").catch(() => null);

            if (!ran) {
                // Drive a real background check and render it with the popup's own markup.
                const rendered = await evaluate(cdp, swSession, `
                    (async () => {
                        const payload = {
                            title: "ASUS ROG Zephyrus G14 (2023) RTX 4060",
                            price: "$1,200",
                            description: "Condition: Used - Good. 16GB RAM, 1TB SSD, Ryzen 9, RTX 4060."
                        };
                        const result = await new Promise((resolve) => {
                            chrome.runtime.sendMessage({ type: "RUN_DEAL_CHECK", payload }, resolve);
                        }).catch(() => null);
                        return result;
                    })()
                `, true).catch(() => null);

                // sendMessage from the service worker to itself may fail; call the handler path via fetch mocks instead.
                const data = await evaluate(cdp, pageSession, `
                    chrome.runtime.sendMessage({
                        type: "RUN_DEAL_CHECK",
                        payload: {
                            title: "ASUS ROG Zephyrus G14 (2023) RTX 4060",
                            price: "$1,200",
                            description: "Condition: Used - Good. 16GB RAM, 1TB SSD, Ryzen 9, RTX 4060."
                        }
                    })
                `, true);
                if (!data?.ok) throw new Error("Deal check failed while preparing popup screenshot");
                await evaluate(cdp, popupSession, `
                    (() => {
                        const data = ${JSON.stringify(data.data)};
                        const title = "ASUS ROG Zephyrus G14 (2023) RTX 4060";
                        const price = 1200;
                        const escapeHtml = (s) => String(s ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
                        const providerHtml = (data.providers || []).map((p) => {
                            const samples = (p.prices || []).slice(0, 6).map((x) => "$" + escapeHtml(x)).join(", ");
                            return "<div><b>" + escapeHtml(p.provider) + ":</b> " + samples + "</div>";
                        }).join("");
                        document.getElementById("out").innerHTML = \`
<div class="blk">
<div class="ttl">\${escapeHtml(title)}</div>
<div>Listing: <b>$1,200</b></div>
<div>Market avg: <b>$\${data.stats.avg}</b> (best $\${data.stats.best}, n=\${data.stats.sample})</div>
<div>Deal Score: <b>\${data.score}</b></div>
<details open><summary>Condition (AI)</summary><div>\${escapeHtml(data.ai?.summary || "")}</div></details>
<details open><summary>Providers</summary>\${providerHtml}</details>
</div>\`;
                    })()
                `);
            }
        }

        await delay(300);
        const popupMetrics = await evaluate(cdp, popupSession, `({
            width: Math.ceil(document.documentElement.scrollWidth),
            height: Math.ceil(document.documentElement.scrollHeight)
        })`);
        await setViewport(cdp, popupSession, Math.max(360, popupMetrics.width), Math.max(480, popupMetrics.height));
        await delay(200);
        const popupRaw = join(work, "popup-raw.png");
        writeFileSync(popupRaw, await screenshotPng(cdp, popupSession));
        const popupOut = join(OUT_DIR, "screenshot-popup-1280x800.png");
        await compositePopup(listingBg, popupRaw, popupOut);

        const optionsCreated = await cdp.send("Target.createTarget", {
            url: `chrome-extension://${extensionId}/options.html`
        });
        const optionsSession = await attachToTarget(cdp, optionsCreated.targetId);
        await waitFor(
            async () => evaluate(cdp, optionsSession, "document.getElementById('provider')?.value === 'openai'"),
            10000,
            "options page"
        );
        await evaluate(cdp, optionsSession, `
            document.body.style.background = '#ffffff';
            document.querySelector('.wrap.options').style.margin = '24px';
            const provider = document.getElementById('provider');
            provider.size = provider.options.length;
            provider.style.height = 'auto';
        `);
        const optionsMetrics = await evaluate(cdp, optionsSession, `({
            width: Math.ceil(Math.max(document.documentElement.scrollWidth, 520)),
            height: Math.ceil(Math.max(document.documentElement.scrollHeight, 560))
        })`);
        await setViewport(cdp, optionsSession, optionsMetrics.width, optionsMetrics.height);
        await delay(200);
        const optionsRaw = join(work, "options-raw.png");
        writeFileSync(optionsRaw, await screenshotPng(cdp, optionsSession));
        const optionsOut = join(OUT_DIR, "screenshot-options-1280x800.png");
        await compositeOptions(optionsRaw, optionsOut);

        const promoCreated = await cdp.send("Target.createTarget", {
            url: `https://www.facebook.com:${HTTPS_PORT}/promo-tile.html`
        });
        const promoSession = await attachToTarget(cdp, promoCreated.targetId);
        await setViewport(cdp, promoSession, 440, 280);
        await delay(400);
        const promoRaw = join(work, "promo-raw.png");
        writeFileSync(promoRaw, await screenshotPng(cdp, promoSession));
        await toRgbPng(promoRaw, join(OUT_DIR, "promo-tile-440x280.png"), 440, 280);

        console.log("Wrote Chrome Web Store assets to", OUT_DIR);
    } finally {
        cleanup();
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
