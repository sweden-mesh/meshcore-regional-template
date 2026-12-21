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
