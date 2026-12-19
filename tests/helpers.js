import { readFileSync } from "node:fs";
import vm from "node:vm";

export function loadClassicScript(relativePath, exportName) {
    const code = readFileSync(new URL(relativePath, import.meta.url), "utf8");
    const sandbox = { console, URL };
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox);
    return sandbox[exportName];
}

export function createFakeDocument({
    selectors = {},
    spans = [],
    blocks = [],
    bodyText = "",
    title = ""
} = {}) {
    const makeEl = (text) => ({
        innerText: text,
        textContent: text,
        getAttribute: (name) => (name === "content" ? text : null)
    });

    return {
        title,
        body: { innerText: bodyText },
        querySelector(selector) {
            const value = selectors[selector];
            return value ? makeEl(value) : null;
        },
        querySelectorAll(selector) {
            if (selector === "span") return spans.map(makeEl);
            if (selector === "div,p") return blocks.map(makeEl);
            const value = selectors[selector];
            return value ? [makeEl(value)] : [];
        }
    };
}
