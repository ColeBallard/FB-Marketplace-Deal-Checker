import { readFileSync } from "node:fs";

const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
const errors = [];

if (manifest.manifest_version !== 3) {
    errors.push("manifest_version must be 3");
}
if (!manifest.background?.service_worker) {
    errors.push("background.service_worker is required");
}
if (manifest.background?.type !== "module") {
    errors.push("background.type must be module");
}

const hostPermissions = manifest.host_permissions || [];
const optionalHosts = manifest.optional_host_permissions || [];
const allHosts = [...hostPermissions, ...optionalHosts];
if (allHosts.some((host) => host === "*://*/*" || host === "<all_urls>")) {
    errors.push("host permissions must not include *://*/* or <all_urls>");
}

const requiredHosts = [
    "https://*.facebook.com/*",
    "https://www.google.com/*",
    "https://www.amazon.com/*",
    "https://www.ebay.com/*"
];
for (const host of requiredHosts) {
    if (!hostPermissions.includes(host)) {
        errors.push(`missing host permission: ${host}`);
    }
}

const optionalHostsRequired = [
    "https://api.openai.com/*",
    "https://api.anthropic.com/*",
    "https://generativelanguage.googleapis.com/*",
    "http://localhost/*",
    "http://127.0.0.1/*"
];
for (const host of optionalHostsRequired) {
    if (!optionalHosts.includes(host)) {
        errors.push(`missing optional host permission: ${host}`);
    }
}
if (hostPermissions.includes("https://api.openai.com/*")) {
    errors.push("https://api.openai.com/* should be optional, not a required host permission");
}

const contentJs = manifest.content_scripts?.[0]?.js || [];
for (const file of ["html.js", "listing_extract.js", "content_script.js"]) {
    if (!contentJs.includes(file)) {
        errors.push(`content_scripts must load ${file}`);
    }
}

if (errors.length) {
    console.error("manifest.json validation failed:");
    for (const error of errors) console.error(`- ${error}`);
    process.exit(1);
}

console.log("manifest.json is valid");
