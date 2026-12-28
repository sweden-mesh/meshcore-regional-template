// Starts the error reports (report.js). Everything it needs stands on its own script tag, from the build.
import { endpoint, listen, ownScripts } from "./report.js";

const tag = document.querySelector("script[data-error-reports]");
const to = tag && endpoint(tag.dataset.errorReports);
// Only on the site's own address, over https: a preview, a copy elsewhere or a build on somebody's desk sends nothing.
if (to && location.protocol === "https:" && tag.dataset.page.startsWith(`${location.origin}/`)) {
  const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  listen(window, () => ({
    files: ownScripts([...Array.from(document.scripts, (s) => s.src), ...performance.getEntriesByType("resource").map((r) => r.name)], location.origin),
    page: tag.dataset.page,
    lang: tag.dataset.lang,
    release: tag.dataset.release,
    id: hex(),
    now: Date.now(),
  }), (body) => {
    fetch(to, { method: "POST", body, credentials: "omit", referrerPolicy: "no-referrer", keepalive: true }).catch(() => {});
  });
}
