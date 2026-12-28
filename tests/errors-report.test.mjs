// Error reports: what may be in one, and above all what may not (assets/js/errors/report.js).
import test from "node:test";
import assert from "node:assert/strict";
import { KINDS, MAX_REPORTS, endpoint, envelope, listen, ownScripts, placeInStack, report } from "../assets/js/errors/report.js";

const OWN = "https://site.example/js/main.min.abc.js";
const OTHER = "https://site.example/js/tool.min.def.js";
const files = new Set([OWN, OTHER]);
const base = { files, page: "https://site.example/konfigkollen/", lang: "sv", release: "2026-12-28", id: "a".repeat(32), now: 1_798_000_000_000 };
const TYPED = ["0f1e2d3c", "4b5a6978"].join("").repeat(4); // made up, stands for what a visitor pasted
const PLACE = { file: OWN, line: 1, column: 234 };
const FAKE = `    at ${OWN}:123456:654321`; // a line of text that looks like a place

function fault(kind, message, stack) {
  const e = new Error(message);
  Object.defineProperty(e, "name", { value: kind, configurable: true });
  e.stack = stack;
  return e;
}
const chrome = (kind, msg, at = `${OWN}:1:234`) => fault(kind, msg, `${kind}${msg ? `: ${msg}` : ""}\n    at f (${at})\n    at ${OTHER}:2:5`);

test("a DSN gives Sentry's address, and anything else gives none", () => {
  const k = "a".repeat(32);
  assert.equal(endpoint(`https://${k}@o1.ingest.us.sentry.io/42`), `https://o1.ingest.us.sentry.io/api/42/envelope/?sentry_version=7&sentry_key=${k}`);
  for (const bad of ["", undefined, null, "https://x@o1.sentry.io/42", `http://${k}@o1.sentry.io/4`, `https://${k}@evil.example/4`,
    `https://${k}@evil.example/x.sentry.io/4`, `https://${k}@o1.sentry.io/4?x=1`]) assert.equal(endpoint(bad), null, String(bad));
});

test("the innermost place is read from Chrome's stacks", () => {
  for (const [name, e] of Object.entries({
    plain: chrome("TypeError", "x"), "no text": chrome("Error", ""), "a text of several lines": chrome("Error", "a\nb\n"),
    "a subclass": fault("ConfigError", "x", `ConfigError: x\n    at f (${OWN}:1:234)`),
    "named after it was made": fault("ConfigError", "x", `Error: x\n    at new ConfigError (${OWN}:1:234)`),
    "given its text after it was made": fault("Error", "later", `Error\n    at new T (${OWN}:1:234)`),
    async: fault("Error", "x", `Error: x\n    at async f (${OWN}:1:234)`),
    "through the browser's own code": fault("Error", "x", `Error: x\n    at Array.map (<anonymous>)\n    at f (${OWN}:1:234)`),
  })) assert.deepEqual(placeInStack(e, files, true), PLACE, name);
});

test("and from Firefox's and Safari's, which hold no text", () => {
  for (const stack of [`f@${OWN}:1:234\n@${OTHER}:2:5\n`, `@${OWN}:1:234`, `map@[native code]\nf@${OWN}:1:234`, `async*f@${OWN}:1:234`])
    assert.deepEqual(placeInStack(fault("TypeError", "x", stack), files, false), PLACE, stack);
});

test("the browser's own faults, DOMException too, are read as they really are", () => {
  // node's stacks are Chrome's; its addresses are file:, so only that the layout is accepted can be seen here
  const seen = []; const spy = { has: (u) => { seen.push(u); return false; } };
  const real = new Error("x"); real.stack = real.stack.replace(/file:\/\//g, "https://site.example");
  assert.equal(placeInStack(real, spy), null);
  assert.ok(seen[0].endsWith("/tests/errors-report.test.mjs"));
  const dom = new DOMException("No port", "NetworkError");
  Object.defineProperty(dom, "stack", { value: `NetworkError: No port\n    at f (${OWN}:1:234)` });
  assert.deepEqual(placeInStack(dom, files, true), PLACE);
});

test("a report has the kind, the place, the page from the build and nothing else", () => {
  assert.deepEqual(report(chrome("TypeError", "Cannot read x"), base), {
    event_id: "a".repeat(32), timestamp: 1_798_000_000, platform: "javascript", level: "error", release: "2026-12-28",
    request: { url: "https://site.example/konfigkollen/" },
    sdk: { name: "meshcore.site.errors", version: "1", settings: { infer_ip: "never" } }, tags: { lang: "sv" },
    fingerprint: ["TypeError", "/js/main.min.abc.js", "1", "234"],
    exception: { values: [{ type: "TypeError", value: "/js/main.min.abc.js:1:234", stacktrace: { frames: [
      { filename: "/js/main.min.abc.js", abs_path: OWN, lineno: 1, colno: 234, in_app: true }] } }] },
  });
});

test("a pasted key is in no report, wherever the error carries it", () => {
  const own = `    at f (${OWN}:1:234)`;
  const cases = [
    chrome("SyntaxError", `Unexpected token, "set prv.key ${TYPED}" is not valid JSON`),
    chrome(TYPED, "x"), // as the error's name
    fault("Error", "x", `Error: x\n    at ${TYPED} (${OWN}:1:234)`), // as a function's name
    fault("Error", "x", `Error: x\n    at f (https://site.example/${TYPED}.js:1:2)\n${own}`), // as a file we never loaded
    fault("Error", "x", `Error: x\n    at f (${OWN}?k=${TYPED}:1:2)\n${own}`),
    fault("Error", `a\n${FAKE}\n${TYPED}`, `Error: a\n${FAKE}\n${TYPED}\n${own}`), // a text that looks like a place
    Object.assign(chrome("Error", "x"), { cause: TYPED, key: TYPED, toString: () => TYPED }),
  ];
  for (const [i, e] of cases.entries()) {
    const text = envelope(report(e, base));
    assert.ok(!text.includes(TYPED.slice(0, 8)) && !text.includes("123456") && !text.includes("prv.key"), `case ${i}: ${text}`);
    assert.ok(text.includes("1:234"), `case ${i} is still a report`);
  }
});

test("a stack whose layout isn't known is not read, so digits in a text are never a place", () => {
  const looks = `foo\n${FAKE}\nbar`;
  const own = `\n    at f (${OWN}:1:234)`;
  const none = {
    "text changed": fault("Error", "changed", `Error: ${looks}${own}`),
    "text changed, and it ended in a place": fault("Error", "changed", `Error: foo\n${FAKE}${own}`),
    "text removed": fault("Error", "", `Error: ${looks}${own}`),
    "text no string": Object.defineProperty(fault("Error", "", `Error: ${looks}${own}`), "message", { value: 7 }),
    "no kind, so the text's first line looks like one": fault("", `Error\n${FAKE}`, `Error\n${FAKE}${own}`),
    "text shortened": fault("Error", "foo", `Error: ${looks}${own}`),
    "a kind of several lines": fault(`Er\n${FAKE}`, "", `Er\n${FAKE}${own}`),
    "a kind of several lines, and a text": fault(`Er\n${FAKE}\nror`, "x", `Er\n${FAKE}\nror: x${own}`),
    "no place, only a text": fault("Error", `x@${OWN}:123456:654321`, `Error: x@${OWN}:123456:654321`),
    "no error, only looks like one": { [Symbol.toStringTag]: "Error", name: "Error", message: "", stack: `Error\n${FAKE}` },
  };
  for (const [name, e] of Object.entries(none)) assert.equal(placeInStack(e, files, true), null, name);
});

test("a fault in the browser's own code is placed by the stack (Chrome 150, JSON.parse in one of our files)", () => {
  // read in Chrome: the event names the page itself, line 1, column 1
  const e = fault("SyntaxError", `Unexpected token 'a', "abc" is not valid JSON`,
    `SyntaxError: Unexpected token 'a', "abc" is not valid JSON\n    at JSON.parse (<anonymous>)\n    at ${OWN}:1:234`);
  assert.deepEqual(report(e, { ...base, at: { file: "https://site.example/konfigkollen/", line: 1, column: 1 } }).fingerprint, ["SyntaxError", "/js/main.min.abc.js", "1", "234"]);
});

test("the browser's own place is used alone when it is in our files: the stack is not read at all", () => {
  const at = { file: OWN, line: 3, column: 9 };
  let read = 0;
  const e = chrome("TypeError", "x");
  Object.defineProperty(e, "stack", { get: () => { read++; return `TypeError: x\n${FAKE}`; } });
  assert.deepEqual(report(e, { ...base, at }).fingerprint, ["TypeError", "/js/main.min.abc.js", "3", "9"]);
  assert.equal(read, 0);
  assert.equal(report("thrown text", { ...base, at }).exception.values[0].type, "Error");
  assert.ok(report("x", { ...base, at: { file: OWN, line: 999_999, column: 999_999 } }));
  for (const bad of [{ file: "https://site.example/konfigkollen/?k=1", line: 1, column: 1 }, { file: "", line: 0, column: 0 }, { file: OWN, line: 0, column: 0 },
    { file: OWN, line: 1_000_000, column: 1 }, { file: OWN, line: 1, column: 1_000_000 }]) assert.equal(report("thrown text", { ...base, at: bad }), null);
});

test("no report without a place in our own files", () => {
  for (const e of [undefined, null, "text", 7, {}, TYPED, { stack: 7, message: 7 }, fault("Error", "x", ""), fault("Error", "x", undefined),
    fault("Error", "x", "Error: x\n    at f (chrome-extension://abc/content.js:1:2)"), fault("Error", "x", "Error: x\n    at f (https://other.example/js/main.min.abc.js:1:2)"),
    fault("Error", "x", `Error: x\n    at f (${OWN}:1234567:2)`)]) assert.equal(report(e, base), null);
});

test("only known kinds are named, and the word comes from our own list", () => {
  for (const k of KINDS) assert.equal(report(chrome(k, "x"), base).exception.values[0].type, k);
  assert.equal(report(chrome("AbortError", "x"), base).exception.values[0].type, "Error");
  let n = 0;
  const e = chrome("Error", "x");
  Object.defineProperty(e, "name", { get: () => (n++ ? TYPED : "TypeError") });
  assert.ok(!envelope(report(e, base)).includes(TYPED));
});

test("only our own scripts count, with nothing after the name", () => {
  const o = "https://site.example";
  assert.deepEqual([...ownScripts([OWN, `${o}/a.mjs`, `${o}/a?key=${TYPED}.js`, `${o}/a.js?k=1`, `${o}/a#${TYPED}.js`, `${o}/a.css`, `${o}.evil.example/a.js`, "https://other.example/a.js", ""], o)], [OWN, `${o}/a.mjs`]);
});

test("a long line or many empty lines take no time", () => {
  const t = performance.now();
  placeInStack(fault("Error", "x", `f@${"https://".repeat(30_000)}\nf@${OWN}:1:2`), files, false);
  placeInStack(fault("Error", "x", `Error: x${"\n".repeat(60_000)}    at f (${OWN}:1:2)`), files, true);
  assert.ok(performance.now() - t < 200);
  const long = (n) => fault("Error", "x", `${"f".repeat(n - `@${OWN}:1:2`.length)}@${OWN}:1:2`);
  assert.ok(placeInStack(long(2000), files, false));
  assert.equal(placeInStack(long(2001), files, false), null);
});

function page() {
  const on = {}; const sent = [];
  listen({ addEventListener: (n, f) => { on[n] = f; } }, () => base, (b) => sent.push(b));
  return { on, sent };
}
const event = (error, line = 1) => ({ error, filename: OWN, lineno: line, colno: 234 });

test("errors and unhandled rejections are sent, the same place once, three in all", () => {
  const { on, sent } = page();
  on.error(event(chrome("TypeError", "x")));
  on.error(event(chrome("TypeError", "another text")));
  assert.equal(sent.length, 1);
  on.unhandledrejection({ reason: chrome("RangeError", "x") });
  assert.equal(sent.length, 2);
  for (let i = 1; i < 30; i++) on.error(event(chrome("Error", "x"), i));
  assert.equal(sent.length, MAX_REPORTS);
  const lines = sent[0].split("\n").map((l) => JSON.parse(l));
  assert.deepEqual([lines.length, lines[0], lines[1]], [3, { event_id: base.id }, { type: "event" }]);
});

test("a fault in the reporting never reaches the page", () => {
  const { on, sent } = page();
  on.error(event(Object.defineProperty(new Error("x"), "name", { get() { throw new Error("no"); } })));
  on.unhandledrejection({ reason: Object.defineProperty(new Error("x"), "stack", { get() { throw new Error("no"); } }) });
  on.unhandledrejection({ reason: null });
  assert.equal(sent.length, 0);
  const on2 = {};
  listen({ addEventListener: (n, f) => { on2[n] = f; } }, () => base, () => { throw new Error("no net"); });
  on2.error(event(chrome("Error", "x")));
});
