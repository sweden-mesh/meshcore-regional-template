#!/usr/bin/env node
// The troubleshooting tools (UX-SV-36), checked on a built national site: every fault page shows
// exactly the tools that data/ts_tools.toml names for it, in Swedish and English, the start page
// shows them all with one button, and the list names no fault page that does not exist.
//   node scripts/check-ts-tools.mjs <template root> <built site>
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

/** The [[tool]] entries of ts_tools.toml: page, first, helps. Only the shapes that file uses: each key
 *  starts its line, so a commented-out line is not read. */
export function readTools(text) {
  return text.split(/^\[\[tool\]\]\s*$/m).slice(1).map((body) => {
    const page = /^page\s*=\s*"([^"]+)"/m.exec(body)?.[1];
    const helps = [...(/^helps\s*=\s*\[([^\]]*)\]/m.exec(body)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    return { page, first: /^first\s*=\s*true\s*$/m.test(body), helps };
  });
}

/** How many tool links the page's block holds, and how many of them are buttons. */
export function blockOf(html) {
  const block = /<aside class="?ts-tools[^>]*>(.*?)<\/aside>/s.exec(html)?.[1];
  if (block === undefined) return { links: 0, buttons: 0, hrefs: [] };
  const items = [...block.matchAll(/<li><a href="?([^ ">]+)"?( class="?button"?)?>/g)];
  return { links: items.length, buttons: items.filter((m) => m[2]).length, hrefs: items.map((m) => m[1]) };
}

/** The address of a tool's page in a language, read from the hreflang links of its Swedish page:
 *  the English page can have another address (/en/wizard/config-check/). Null when it has none. */
export function toolUrl(site, page, lang) {
  const html = readFileSync(join(site, page, "index.html"), "utf8");
  const href = new RegExp(`<link rel="?alternate"? hreflang="?${lang}"? href="?([^ ">]+)`).exec(html)?.[1];
  return href ? href.replace(/^https?:\/\/[^/]+/, "") : null;
}

/** The faults found, as lines; empty when the site shows what the list says. */
export function check(root, site) {
  const out = [];
  const tools = readTools(readFileSync(join(root, "data/ts_tools.toml"), "utf8"));
  if (!tools.length) out.push("data/ts_tools.toml holds no tool");
  const faults = readdirSync(join(root, "content/felsokning")).filter((f) => f.endsWith(".md") && f !== "_index.md").map((f) => f.slice(0, -3));
  for (const t of tools) {
    if (!t.page) out.push("a tool has no page");
    for (const h of t.helps) if (!faults.includes(h)) out.push(`${t.page}: helps names ${h}, which is no fault page`);
  }
  // A tool counts only where the built site has its page (Konfigkollen: national sites).
  const built = tools.filter((t) => t.page && existsSync(join(site, t.page, "index.html")));
  const enUrl = (file, fallback) => /^url:\s*(\S+)/m.exec(readFileSync(join(root, "content.en/felsokning", file), "utf8"))?.[1] ?? fallback;
  const langs = [["sv", (name) => `/felsokning/${name === "_index" ? "" : name + "/"}`],
    ["en", (name) => enUrl(`${name}.md`, null)]];
  for (const [lang, urlOf] of langs) {
    for (const name of ["_index", ...faults]) {
      if (lang === "en" && !existsSync(join(root, "content.en/felsokning", `${name}.md`))) continue;
      const url = urlOf(name);
      const file = url && join(site, url, "index.html");
      if (!file || !existsSync(file)) { out.push(`${lang} ${name}: no built page at ${url}`); continue; }
      const got = blockOf(readFileSync(file, "utf8"));
      const want = name === "_index" ? built : built.filter((t) => t.helps.includes(name));
      if (got.links !== want.length) out.push(`${lang} ${name}: shows ${got.links} tools, the list says ${want.length}`);
      const buttons = name === "_index" ? want.filter((t) => t.first).length : 0;
      if (got.buttons !== buttons) out.push(`${lang} ${name}: ${got.buttons} buttons, expected ${buttons}`);
      for (const h of got.hrefs) if (!existsSync(join(site, h, "index.html"))) out.push(`${lang} ${name}: links ${h}, which is not built`);
      // The right tools, in the list's order, and not only the right number of them.
      const urls = want.map((t) => toolUrl(site, t.page, lang));
      if (got.links === want.length && got.hrefs.join(" ") !== urls.join(" ")) out.push(`${lang} ${name}: links ${got.hrefs.join(" ")}, the list says ${urls.join(" ")}`);
    }
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [root = ".", site = "exampleNational/public"] = process.argv.slice(2);
  const faults = check(root, site);
  for (const f of faults) console.log(`FAIL ts-tools: ${f}`);
  if (!faults.length) console.log("ok   ts-tools: every fault page shows the tools the list names, sv and en");
  process.exit(faults.length ? 1 : 0);
}
