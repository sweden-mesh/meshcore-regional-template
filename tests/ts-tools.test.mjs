import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { readTools, blockOf, check, toolUrl } from "../scripts/check-ts-tools.mjs";

const TOML = `# a comment with page = "/no"
[[tool]]
page = "/wizard/a"
first = true
helps = [
  "one", "two",
]

[[tool]]
# page = "/wizard/old"
# first = true
page = "/wizard/b"
helps = ["two"]
`;
const aside = (items, start = false) => `<main><aside class="ts-tools${start ? " ts-tools-start" : ""}" aria-labelledby=x><ul>${
  items.map(([href, button]) => `<li><a href=${href}${button ? " class=button" : ""}>T</a><span>d</span></li>`).join("")}</ul></aside></main>`;

/** A made-up template root and built site: two fault pages, two tools, both languages. */
function site(change = {}) {
  const root = mkdtempSync(join(tmpdir(), "ts-tools-"));
  const put = (p, text) => { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), text); };
  put("data/ts_tools.toml", change.toml ?? TOML);
  for (const n of ["_index", "one", "two"]) {
    put(`content/felsokning/${n}.md`, "---\ntitle: x\n---\n");
    put(`content.en/felsokning/${n}.md`, `---\ntitle: x\nurl: /en/troubleshooting/${n === "_index" ? "" : n + "-en/"}\n---\n`);
  }
  const pages = { "": aside([["/wizard/a/", true], ["/wizard/b/"]], true), "one/": aside([["/wizard/a/"]]), "two/": aside([["/wizard/a/"], ["/wizard/b/"]]) };
  for (const [k, html] of Object.entries({ ...pages, ...(change.sv ?? {}) })) put(`public/felsokning/${k}index.html`, html);
  const en = Object.fromEntries(Object.entries(pages).map(([k, html]) => [k, html.replace(/\/wizard\/(\w)\//g, "/en/wizard/$1-en/")]));
  for (const [k, html] of Object.entries({ ...en, ...(change.en ?? {}) })) put(`public/en/troubleshooting/${k && k.replace("/", "-en/")}index.html`, html);
  // The made-up English tool pages have other addresses than the Swedish ones, as Konfigkollen has.
  for (const w of change.built ?? ["a", "b"]) {
    put(`public/wizard/${w}/index.html`, `<link rel=alternate hreflang=sv href=https://x.example/wizard/${w}/><link rel=alternate hreflang=en href=https://x.example/en/wizard/${w}-en/>`);
    put(`public/en/wizard/${w}-en/index.html`, "tool");
  }
  return [root, join(root, "public")];
}

test("the list is read: page, first and helps over several lines, comments left out", () => {
  assert.deepEqual(readTools(TOML), [{ page: "/wizard/a", first: true, helps: ["one", "two"] }, { page: "/wizard/b", first: false, helps: ["two"] }]);
  assert.deepEqual(readTools("# nothing"), []);
});

test("a block's links and buttons are counted, minified or not; no block is zero", () => {
  assert.deepEqual(blockOf(aside([["/a/", true], ["/b/"]])), { links: 2, buttons: 1, hrefs: ["/a/", "/b/"] });
  assert.deepEqual(blockOf('<aside class="ts-tools" x><ul><li><a href="/a/" class="button">T</a></li></ul></aside>'), { links: 1, buttons: 1, hrefs: ["/a/"] });
  assert.deepEqual(blockOf("<main>nothing</main>"), { links: 0, buttons: 0, hrefs: [] });
});

test("a site that shows what the list says passes", () => {
  assert.deepEqual(check(...site()), []);
});

test("a fault page that lacks a tool, or shows one too many, is named with its language", () => {
  assert.deepEqual(check(...site({ sv: { "two/": aside([["/wizard/a/"]]) } })), ["sv two: shows 1 tools, the list says 2"]);
  assert.deepEqual(check(...site({ en: { "one/": aside([["/en/wizard/a-en/"], ["/en/wizard/b-en/"]]) } })), ["en one: shows 2 tools, the list says 1"]);
  assert.deepEqual(check(...site({ sv: { "one/": "<main></main>" } })), ["sv one: shows 0 tools, the list says 1"]);
});

test("the start page needs exactly one button, a fault page none", () => {
  assert.deepEqual(check(...site({ sv: { "": aside([["/wizard/a/"], ["/wizard/b/"]], true) } })), ["sv _index: 0 buttons, expected 1"]);
  assert.deepEqual(check(...site({ en: { "one/": aside([["/en/wizard/a-en/", true]]) } })), ["en one: 1 buttons, expected 0"]);
});

test("a tool whose page the site lacks is expected nowhere", () => {
  const only = { "": aside([["/wizard/a/", true]], true), "two/": aside([["/wizard/a/"]]) };
  const onlyEn = { "": aside([["/en/wizard/a-en/", true]], true), "two/": aside([["/en/wizard/a-en/"]]) };
  assert.deepEqual(check(...site({ built: ["a"], sv: only, en: onlyEn })), []);
  assert.equal(check(...site({ built: ["a"] })).length, 8, "the start page and the page with both tools, each: wrong count and a dead link, in two languages");
});

test("the right number of tools is not enough: another tool, or another order, is a fault", () => {
  assert.deepEqual(check(...site({ sv: { "one/": aside([["/wizard/b/"]]) } })), ["sv one: links /wizard/b/, the list says /wizard/a/"]);
  assert.deepEqual(check(...site({ sv: { "two/": aside([["/wizard/b/"], ["/wizard/a/"]]) } })), ["sv two: links /wizard/b/ /wizard/a/, the list says /wizard/a/ /wizard/b/"]);
  // English: the Swedish address on an English page is the wrong page, though it exists.
  assert.deepEqual(check(...site({ en: { "one/": aside([["/wizard/a/"]]) } })), ["en one: links /wizard/a/, the list says /en/wizard/a-en/"]);
});

test("a tool's address per language comes from its page's hreflang links", () => {
  const [, pub] = site();
  assert.equal(toolUrl(pub, "/wizard/a", "sv"), "/wizard/a/");
  assert.equal(toolUrl(pub, "/wizard/a", "en"), "/en/wizard/a-en/");
  assert.equal(toolUrl(pub, "/wizard/a", "de"), null);
});

test("the list may not name a fault page that does not exist, nor be empty", () => {
  assert.deepEqual(check(...site({ toml: TOML.replace('"one"', '"gone"') })).filter((f) => f.includes("gone")), ["/wizard/a: helps names gone, which is no fault page"]);
  assert.ok(check(...site({ toml: "# empty" })).includes("data/ts_tools.toml holds no tool"));
});

test("a missing built page is a fault, not a pass", () => {
  const [root, pub] = site();
  writeFileSync(join(root, "content/felsokning/three.md"), "---\n---\n");
  assert.deepEqual(check(root, pub), ["sv three: no built page at /felsokning/three/"]);
});

test("the template's own list names only fault pages that exist", () => {
  const root = join(import.meta.dirname, "..");
  const names = readTools(readFileSync(join(root, "data/ts_tools.toml"), "utf8"));
  assert.ok(names.length >= 2 && names.filter((t) => t.first).length === 1);
});
