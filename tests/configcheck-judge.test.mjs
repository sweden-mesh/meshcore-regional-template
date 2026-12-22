// The config check's judge (CFG-2) against the shared vectors. tests/data/node-rules-vectors.json is a copy
// of meshcoresverige's tests/data/node-rules-vectors.json, the one source of truth: the site's test runs
// this judge from the mounted template against its own file, so a copy that drifts goes red there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { check, parseRules, countyFor, boardLimit, suggestedName } from "../assets/js/configcheck/judge.js";

const V = JSON.parse(readFileSync(new URL("./data/node-rules-vectors.json", import.meta.url), "utf8"));
const rules = parseRules(V.rules);
const full = (f) => ({ weight: null, fix: [], restart: false, expected: "", extra: [], ...f });

for (const c of V.cases) {
  test(`vector: ${c.name}`, () => {
    assert.deepEqual(check(rules, c.settings, c.options), c.findings.map(full));
  });
}

test("a rule set that is not format 1, or lacks the national values, is refused", () => {
  assert.equal(parseRules({ ...V.rules, format: 2 }), null);
  assert.equal(parseRules({ format: 1 }), null);
  assert.equal(parseRules(null), null);
  const bad = structuredClone(V.rules); bad.counties["99"] = { scope: "dk-cph" };
  assert.equal(parseRules(bad).counties["99"], undefined, "a county whose region is not se… is left out");
});

test("without counties only the national settings are judged", () => {
  const r = parseRules({ ...V.rules, counties: {} });
  const f = check(r, { homeRegion: null, name: "x", pathHashMode: 2 });
  assert.deepEqual(f.map((x) => x.setting), ["path_hash_mode"]);
});

test("an older rule set without the CFG-1 values judges none of them", () => {
  const old = structuredClone(V.rules);
  delete old.national.tx_power_max; delete old.national.flood_advert_interval; delete old.checks.tx_power; delete old.checks.flood_advert_interval; delete old.checks.remote_control;
  assert.deepEqual(check(parseRules(old), { txPower: 30, floodAdvertInterval: 500, remoteControl: { on: true, key: false } }), []);
});

test("CONTENT-SV-36: a rule set without loop_detect leaves loop detection unjudged", () => {
  const old = structuredClone(V.rules);
  delete old.national.loop_detect; delete old.checks.loop_detect;
  assert.deepEqual(check(parseRules(old), { loopDetect: "off" }), []);
  assert.equal(check(rules, { loopDetect: "off" })[0].weight, "advice");
  assert.equal(check(rules, { loopDetect: "moderate" })[0].weight, null);
});

test("CONTENT-SV-38: a rule set without rx_gain leaves receive gain unjudged; the off boards by name and variant", () => {
  const old = structuredClone(V.rules);
  delete old.national.rx_gain; delete old.checks.rx_gain;
  assert.deepEqual(check(parseRules(old), { rxGain: "off" }), []);
  assert.equal(check(rules, { rxGain: "off" })[0].weight, "advice");
  assert.equal(check(rules, { rxGain: "on", board: "Station G2" })[0].expected, "off");
  assert.equal(check(rules, { rxGain: "on", board: "Station G20" })[0].weight, null, "a prefix alone is not the board");
});

test("CONTENT-SV-37: a rule set without owner_info leaves the contact text unjudged", () => {
  const old = structuredClone(V.rules);
  delete old.checks.owner_info;
  assert.deepEqual(check(parseRules(old), { ownerInfo: "" }), []);
  assert.equal(check(rules, { ownerInfo: "" })[0].weight, "advice");
  assert.deepEqual(check(rules, { ownerInfo: "" })[0].fix, []);
});

test("helpers: county, board, name", () => {
  assert.equal(countyFor(rules, " SE-JKP ").scope, "se-jkp");
  assert.equal(countyFor(rules, ""), null);
  assert.equal(boardLimit(rules, "heltec v4 tft"), 16);
  assert.equal(boardLimit(rules, ""), null);
  assert.equal(suggestedName(rules.counties["06"], "se-jkp-Torpa"), "SE-JKP-Torpa");
});

test("the weight comes from the rule set's checks, per finding", () => {
  const r = structuredClone(V.rules); r.checks.home_region = { missing: "advice", outside: "fault" };
  const p = parseRules(r);
  assert.equal(check(p, { homeRegion: null })[0].weight, "advice");
  assert.equal(check(p, { homeRegion: "dk-cph" })[0].weight, "fault");
});
