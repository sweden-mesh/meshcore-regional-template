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
import { companionWhy } from "../assets/js/configcheck/companion/judge.js";
const V = JSON.parse(readFileSync(new URL("./data/node-rules-vectors.json", import.meta.url), "utf8"));
const shortcode = readFileSync(new URL("../layouts/_shortcodes/config-check.html", import.meta.url), "utf8");
const whyList = shortcode.match(/"why" \(slice ([^)]*)\)/)[1].match(/"([a-z_]+)"/g).map((s) => s.slice(1, -1));

test("CFG-18: every rule in the rule set has a tooltip text, sv and en, wired to its row and the page", () => {
  const rules = Object.keys(V.rules.checks);
  assert.ok(rules.length >= 11);
  // "position" (CFG-23) is judged on the page, against the header's county, not by the rule set.
  for (const rule of [...rules, "regions_star", "position", "info"]) {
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
  assert.deepEqual(whyKeys(row({ verdict: "note", found: ["*", "eu", "europe", "se", "se-jkp", "se-sth"] })), ["regions"], "CFG-24: information gets the rule");
});

const verdictList = shortcode.match(/"verdict" \(slice ([^)]*)\)/)[1].match(/"([a-z_]+)"/g).map((x) => x.slice(1, -1));
test("CFG-24: the information verdict has a word, sv and en, passed to the page; the extra regions sentence too", () => {
  assert.ok(verdictList.includes("note"));
  for (const lang of ["sv", "en"]) {
    assert.match(T[lang].cc_verdict_note, /^Info/, lang);
    assert.match(T[lang].cc_extra, /\{list\}/, lang);
  }
});

const groupList = shortcode.match(/"group" \(slice ([^)]*)\)/)[1].match(/"([a-z_]+)"/g).map((x) => x.slice(1, -1));
test("CFG-23: the position's texts, sv and en, passed to the page; no em dash", () => {
  assert.ok(groupList.includes("position"), "the page does not pass the position's heading");
  const keys = shortcode.match(/\$keys := slice([\s\S]*?)-}}/)[1].match(/"([A-Za-z]+)"/g).map((x) => x.slice(1, -1));
  for (const k of ["posLat", "posLon", "posCounty", "posAbroad", "posUnset", "posUnsetNote", "posOutside", "posAbroadNote", "posMap", "posSweden", "posNoShapes"]) {
    assert.ok(keys.includes(k), `the page does not pass ${k}`);
    for (const lang of ["sv", "en"]) {
      const v = T[lang][`cc_${k.toLowerCase()}`];
      assert.ok(v, `${lang}: no text for ${k}`);
      assert.doesNotMatch(v, /\u2014/, `${lang} ${k}`);
    }
  }
  for (const lang of ["sv", "en"]) {
    assert.match(T[lang].cc_posoutside, /\{county\}.*\{site\}/, lang);
    assert.match(T[lang].cc_posunsetnote, /set lat/, lang);
    assert.ok(T[lang].cc_group_position, lang);
  }
});

test("CFG-23: without a county in the header, the page asks for one with the header's own modal", () => {
  for (const lang of ["sv", "en"]) {
    assert.match(T[lang].cc_needlan, /wardriving/, lang);
    assert.ok(T[lang].cc_lan_open, lang);
    for (const k of ["cc_needcounty", "cc_homenote", "cc_countyfromsite"]) assert.doesNotMatch(T[lang][k], /ovan|above|listan|the list/, `${lang} ${k}: no picker on the page any more`);
  }
  assert.match(shortcode, /<button[^>]*id="cc-lan-open"[^>]*data-lan-open/, "the button is wired by the header's modal script");
  assert.doesNotMatch(shortcode, /cc-county-select|mappick/, "no county picker of the page's own");
});

test("CFG-46: no port chosen also covers a site the browser blocked; the companion's report does not claim to judge the name", () => {
  assert.match(T.sv.cc_noport, /blockerat sidan\. I Firefox: .*adressfältet.*ladda om sidan/);
  assert.match(T.en.cc_noport, /blocked the page\. In Firefox: .*address bar.*reload the page/);
  assert.doesNotMatch(T.sv.cc_companionsoon, /namn/);
  assert.doesNotMatch(T.en.cc_companionsoon, /name/);
});

test("CFG-46: the pages on USB in the browser name Firefox 151", () => {
  for (const dir of ["content", "content.en"]) for (const f of ["felsokning/ingen-port", "felsokning/appen-ansluter-inte", "guider/flasha-firmware"]) {
    const text = readFileSync(new URL(`../${dir}/${f}.md`, import.meta.url), "utf8");
    assert.match(text, /Firefox\s+151|Firefox (på dator från|on a)\s+(computer from )?version 151/, `${dir}/${f}`);
    assert.doesNotMatch(text, /Firefox (och|and) Safari/, `${dir}/${f}`);
  }
});

test("CFG-29a/b: Bluetooth and the device found: texts sv and en, passed to the page; only the Bluetooth note names browsers", () => {
  const keys = [...shortcode.matchAll(/\$keys = \$keys \| append \(slice ([^)]*)\)/g)].flatMap((m) => m[1].match(/"([A-Za-z]+)"/g).map((x) => x.slice(1, -1)));
  for (const k of ["pickBle", "noBle", "detecting", "device", "deviceRepeater", "deviceCompanion", "companionSoon"]) {
    assert.ok(keys.includes(k), `the page does not pass ${k}`);
    for (const lang of ["sv", "en"]) {
      const v = T[lang][`cc_${k.toLowerCase()}`];
      assert.ok(v, `${lang}: no text for ${k}`);
      assert.doesNotMatch(v, /\u2014/, `${lang} ${k}`);
      assert.doesNotMatch(v, /Chrome|Edge|Firefox|Safari/, `${lang} ${k}`);
    }
  }
  assert.match(shortcode, /id="cc-connect-ble" hidden/, "the Bluetooth button waits for the page to find Web Bluetooth");
  for (const lang of ["sv", "en"]) {
    assert.match(T[lang].cc_ble_browsers, /Chrome/, lang);
    assert.match(T[lang].cc_ble_browsers, /Edge/, lang);
    assert.match(T[lang].cc_ble_browsers, /Android/, lang);
    assert.match(T[lang].cc_ble_browsers, /iPhone/, lang);
    assert.doesNotMatch(T[lang].cc_connect_ble + T[lang].cc_ble_browsers, /\u2014/, lang);
    assert.match(T[lang].cc_device, /\{kind\}/, lang);
    assert.equal(T[lang].cc_devicerepeater, "Repeater", lang);
    assert.equal(T[lang].cc_devicecompanion, "Companion", lang);
  }
});

test("CFG-29c: a companion's texts, sv and en, passed to the page; no em dash; the step's heading in the layout", () => {
  const keys = [...shortcode.matchAll(/\$keys = \$keys \| append \(slice ([^)]*)\)/g)].flatMap((m) => m[1].match(/"([A-Za-z]+)"/g).map((x) => x.slice(1, -1)));
  for (const k of ["detectingAgain", "bleGone", "releasedCompanion", "compKey", "compTx", "compChannels", "compLearning", "compLearningNone", "compRead", "compAbsent", "compColFound", "compColAnswer", "compDone", "companionSoon"]) {
    assert.ok(keys.includes(k), `the page does not pass ${k}`);
    for (const lang of ["sv", "en"]) {
      const v = T[lang][`cc_${k.toLowerCase()}`];
      assert.ok(v, `${lang}: no text for ${k}`);
      assert.doesNotMatch(v, /\u2014/, `${lang} ${k}`);
    }
  }
  for (const lang of ["sv", "en"]) {
    assert.match(T[lang].cc_comptx, /\{n\}.*\{max\}/, lang);
    assert.match(T[lang].cc_complearning, /\{name\}/, lang);
  }
  assert.match(shortcode, /id="cc-companion-step" hidden/);
});

test("CFG-29f: a companion's tooltips in a companion's words, sv and en; its report and Mend under the repeater's headings", () => {
  for (const [key, verdict] of [["radio", "fault"], ["tx", "advice"], ["name", "ok"], ["scope", "info"], ["channels", "info"]]) {
    for (const k of companionWhy(key, verdict)) {
      assert.ok(whyList.includes(k), `the page does not pass the text for ${k}`);
      for (const lang of ["sv", "en"]) {
        const v = T[lang][`cc_why_${k}`];
        assert.ok(v?.length > 20, `${lang}: no tooltip text for ${k}`);
        assert.doesNotMatch(v, /repeatern|repeater (has|is|stands|hears)|\u2014/, `${lang} ${k}: ${v}`);
      }
    }
  }
  // CFG-36: the companion's report and Mend come after the choice (step 2), so they are 3 and 4; ui.js numbers each path.
  const step = (id) => shortcode.match(new RegExp(`id="${id}" hidden>\\s*<legend><span class="wz-num">(\\d)</span> (?:<span id="cc-mend-title">)?\\{\\{ T "([a-z_]+)" \\}\\}`))?.slice(1);
  assert.deepEqual(step("cc-report-step"), ["2", "cc_step_report"]);
  assert.deepEqual(step("cc-mend-step"), ["3", "cc_step_mend"]);
  assert.deepEqual(step("cc-companion-step"), ["3", "cc_step_report"]);
  assert.deepEqual(step("cc-comp-mend"), ["4", "cc_step_mend"]);
});
