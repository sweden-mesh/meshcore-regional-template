// CFG-29d: a companion judged against the county guideline: radio, power, name and region, with the repeater
// check's rules and weights (judge.js check(), the shared rule set tests/data/node-rules-vectors.json).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseRules } from "../assets/js/configcheck/judge.js";
import { judgeCompanion, companionSettings, companionWhy } from "../assets/js/configcheck/companion/judge.js";
import { parseSelfInfo, parseDeviceInfo, parseFloodScope } from "../assets/js/configcheck/companion/reader.js";
import { companionFrames } from "./configcheck-fakes.mjs";

const rules = parseRules(JSON.parse(readFileSync(new URL("./data/node-rules-vectors.json", import.meta.url), "utf8")).rules);
const ok = (value) => ({ state: "ok", value });
function readings(opts = {}, states = {}) {
  const f = companionFrames(opts);
  return { self: states.self ?? ok(parseSelfInfo(f.selfInfo())), device: states.device ?? ok(parseDeviceInfo(f.deviceInfo())), channels: ok([]),
    scope: states.scope ?? ok(parseFloodScope(f.scope())) };
}
const judge = (opts, states, picked = null) => judgeCompanion(rules, readings(opts, states), picked);
const v = (j) => Object.fromEntries(Object.entries(j).map(([k, x]) => [k, x.verdict]));
const jkp = rules.counties["06"];

test("CFG-29d: a companion on the guideline: all four right, the expected values from the rule set", () => {
  const j = judge({ model: "Generic ESP32" });
  assert.deepEqual(v(j), { radio: "ok", tx: "ok", name: "ok", scope: "ok" });
  assert.deepEqual([j.tx.expected, j.name.expected, j.scope.expected], ["22", "SE-JKP-<place>", "se-jkp"]);
});

test("CFG-29d: the radio: another preset is a fault, a SELF_INFO without radio is not read", () => {
  assert.equal(judge({ cr: 5 }).radio.verdict, "fault");
  assert.equal(judge({ freq: 868.1 }).radio.verdict, "fault");
  const short = Uint8Array.from(companionFrames().selfInfo()).subarray(0, 44);
  assert.equal(judge({}, { self: ok(parseSelfInfo(short)) }).radio.verdict, "unreadable");
});

test("CFG-29d: the power: above the maximum a fault, above an amplified board's value advice", () => {
  assert.equal(judge({ tx: 23, model: "Generic ESP32" }).tx.verdict, "fault");
  assert.equal(judge({ tx: 22, model: "Heltec V4" }).tx.verdict, "advice");
  assert.equal(judge({ tx: 22, model: "Heltec V4" }).tx.expected, "16");
  assert.equal(judge({ tx: 16, model: "Heltec V4" }).tx.verdict, "ok");
  assert.equal(judge({ tx: 22 }, { device: { state: "unreadable" } }).tx.verdict, "ok", "no board read: only the maximum");
});

test("CFG-29d: the name: off the county's prefix is advice; with no region the picked county decides", () => {
  assert.equal(judge({ name: "Kompis" }).name.verdict, "advice");
  assert.equal(judge({ name: "SE06-Kompis" }).name.verdict, "ok");
  assert.equal(judge({ name: "Kompis" }, { scope: { state: "absent" } }).name.verdict, "county");
  assert.equal(judge({ name: "Kompis" }, { scope: { state: "absent" } }, jkp).name.verdict, "advice");
  assert.equal(judge({ name: "SE-JKP-Kompis" }, { scope: { state: "absent" } }, jkp).name.verdict, "ok");
});

test("CFG-29d: the region: none or outside every county a fault, learned is judged, still learning is not", () => {
  assert.equal(judge({ scope: null }).scope.verdict, "fault");
  assert.equal(judge({ scope: "se" }).scope.verdict, "fault");
  assert.equal(judge({ scope: "se-xyz" }).scope.verdict, "fault");
  assert.equal(judge({ scope: "se" }, {}, jkp).scope.verdict, "fault", "the picked county does not stand in for the region");
  assert.equal(judge({ scope: null }, {}, jkp).scope.verdict, "fault");
  assert.equal(judge({ scope: "se-jkp", learning: true }).scope.verdict, "ok");
  assert.equal(judge({ scope: "se", learning: true }).scope.verdict, "fault");
  assert.equal(judge({ scope: "<auto>", learning: true }, {}, jkp).scope.verdict, "info");
  assert.equal(judge({ scope: "se-jkp", stock: true }).scope.verdict, "ok", "stock firmware, no state byte");
});

test("CFG-29d: what was not read gets the reading's state, never a verdict", () => {
  const j = judge({}, { self: { state: "unreadable" }, scope: { state: "absent" } }, jkp);
  assert.deepEqual(v(j), { radio: "unreadable", tx: "unreadable", name: "unreadable", scope: "absent" });
  assert.equal(judge({}, { scope: { state: "unreadable" } }, jkp).scope.verdict, "unreadable");
  assert.deepEqual(companionSettings({ self: { state: "unreadable" }, device: { state: "absent" }, scope: { state: "absent" } }), {});
});

test("CFG-29d: the advert interval and the flood limits are never judged on a companion", () => {
  assert.deepEqual(Object.keys(judge()).sort(), ["name", "radio", "scope", "tx"]);
  const s = companionSettings(readings());
  for (const k of ["floodAdvertInterval", "floodMaxUnscoped", "defaultRegion", "pathHashMode", "allowedRegions"]) assert.ok(!(k in s), k);
});

test("CFG-29f: a companion row's tooltip: its rule when judged, the not-judged text when only shown, none when not read", () => {
  assert.deepEqual(companionWhy("radio", "fault"), ["comp_radio"]);
  assert.deepEqual(companionWhy("tx", "advice"), ["tx_power"]);
  assert.deepEqual(companionWhy("name", "ok"), ["comp_name"]);
  assert.deepEqual(companionWhy("scope", "info"), ["comp_scope"], "a scope still learning: the region's text");
  assert.deepEqual(companionWhy("channels", "info"), ["info"]);
  assert.deepEqual(companionWhy("scope", "absent"), []);
  assert.deepEqual(companionWhy("name", "county"), []);
  assert.deepEqual(companionWhy("position", "unreadable"), []);
});
