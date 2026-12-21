// The config check's texts (i18n/sv.toml, i18n/en.toml).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export function strings(f) {
  const s = readFileSync(new URL(`../i18n/${f}`, import.meta.url), "utf8");
  const out = {};
  for (const m of s.matchAll(/^\[([a-z0-9_]+)\]\nother = "((?:[^"\\]|\\.)*)"$/gm)) out[m[1]] = m[2];
  return out;
}
const T = { sv: strings("sv.toml"), en: strings("en.toml") };

test("CFG-15: no browser named in the connect texts, any browser with serial is welcome", () => {
  for (const lang of ["sv", "en"]) for (const k of ["cc_intro", "cc_pickport", "cc_noserial", "cc_connect_help"]) {
    assert.ok(T[lang][k], `${lang} ${k}`);
    assert.doesNotMatch(T[lang][k], /Chrome|Edge|Firefox|Safari/, `${lang} ${k}`);
  }
});

import { RULE_OF, whyKeys } from "../assets/js/configcheck/report.js";
const V = JSON.parse(readFileSync(new URL("./data/node-rules-vectors.json", import.meta.url), "utf8"));
const shortcode = readFileSync(new URL("../layouts/_shortcodes/config-check.html", import.meta.url), "utf8");
const whyList = shortcode.match(/"why" \(slice ([^)]*)\)/)[1].match(/"([a-z_]+)"/g).map((s) => s.slice(1, -1));

test("CFG-18: every rule in the rule set has a tooltip text, sv and en, wired to its row and the page", () => {
  const rules = Object.keys(V.rules.checks);
  assert.ok(rules.length >= 11);
  for (const rule of [...rules, "regions_star", "info"]) {
    for (const lang of ["sv", "en"]) assert.ok(T[lang][`cc_why_${rule}`]?.length > 20, `${lang}: no tooltip text for ${rule}`);
    assert.ok(whyList.includes(rule), `the page does not pass the text for ${rule}`);
  }
  for (const rule of rules) assert.ok(Object.values(RULE_OF).includes(rule), `no row is held against ${rule}`);
});

test("CFG-18: which texts a verdict gets", () => {
  const row = (o) => ({ key: "regions", verdict: "advice", expected: "* eu europe se se-jkp", found: ["eu", "europe", "se", "se-jkp"], ...o });
  assert.deepEqual(whyKeys(row()), ["regions_star", "regions"], "the operator's example: * missing");
  assert.deepEqual(whyKeys(row({ found: ["*", "eu"] })), ["regions"]);
  assert.deepEqual(whyKeys({ key: "tx", verdict: "ok" }), ["tx_power"]);
  assert.deepEqual(whyKeys({ key: "af", verdict: "info" }), ["info"]);
  assert.deepEqual(whyKeys({ key: "rxgain", verdict: "absent" }), []);
});
