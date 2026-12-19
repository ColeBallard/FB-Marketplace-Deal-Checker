// Shared HTML escaping for the overlay, popup, and unit tests.
// Classic script: attaches DealCheckerHtml on globalThis. No ES module exports,
// so Manifest V3 content scripts can load this file without a bundler.
(function (root) {
    function escapeHtml(value) {
        return String(value ?? "")
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#39;");
    }

    root.DealCheckerHtml = { escapeHtml };
})(typeof globalThis !== "undefined" ? globalThis : this);
