// The config check's report and Mend plan (CFG-4..6): rows, verdicts, what is ticked, the lines Mend sends
// and the never-list, against the LOUTEST and stock fixtures and the shared vectors' rule set.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseRules } from "../assets/js/configcheck/judge.js";
import { COMMANDS, reading, toSettings, parseVer, commandsFor } from "../assets/js/configcheck/reader.js";
import { buildRows, mendPlan, writable, never, summary, parseNeighbours, GROUPS, tickedCount, whyKeys } from "../assets/js/configcheck/report.js";

const C = JSON.parse(readFileSync(new URL("./data/configcheck-consoles.json", import.meta.url), "utf8"));
const V = JSON.parse(readFileSync(new URL("./data/node-rules-vectors.json", import.meta.url), "utf8"));
const rules = parseRules(V.rules);

function readOf(answers) {
  const ver = parseVer(answers.ver);
  const readings = {};
  for (const c of commandsFor(ver)) readings[c.key] = reading(c, Object.hasOwn(answers, c.cmd) ? answers[c.cmd] : `??: ${c.cmd}`);
  return { ver, readings, settings: toSettings(readings) };
}
const by = (rows) => Object.fromEntries(rows.map((r) => [r.key, r]));

test("LOUTEST follows the guidelines: nothing ticked, nothing to send, regions first", () => {
  const rows = buildRows(rules, readOf(C.loutest));
  assert.deepEqual(summary(rows), { faults: 0, advice: 0 });
  assert.equal(rows[0].key, "home");
  assert.deepEqual([...new Set(rows.map((r) => r.group))], GROUPS);
  const r = by(rows);
  assert.equal(r.rxgain.verdict, "absent");
  assert.equal(r.af.verdict, "info");
  assert.equal(r.relay.verdict, "info");
  assert.deepEqual(r.cmd.found, { on: true, key: true });
  assert.deepEqual(mendPlan(rows).commands, []);
});

test("a stock repeater: faults ticked, advice not, the county-bound rows wait for a county", () => {
  const rows = buildRows(rules, readOf(C.stock));
  const r = by(rows);
  assert.equal(r.home.verdict, "fault");
  assert.equal(r.home.ticked, false, "no county yet: nothing to mend it with");
  assert.equal(r.name.verdict, "county");
  assert.equal(r.radio.verdict, "fault"); assert.equal(r.radio.ticked, true); assert.equal(r.radio.restart, true);
  assert.equal(r.pathHash.verdict, "fault"); assert.equal(r.pathHash.ticked, true);
  assert.equal(r.floodMax.verdict, "absent");
  assert.equal(r.floodAdvert.verdict, "advice"); assert.equal(r.floodAdvert.ticked, false);
  assert.equal(r.tx.verdict, "advice", "a Heltec V4.3 at 22"); assert.equal(r.tx.choice, 14, "the top step under the limit of 16");
  assert.deepEqual(r.tx.choices, [14, 10, 6, 4, 2, 1], "the operator's steps, up to the limit");
  assert.equal(r.default.verdict, "advice");
  assert.equal(r.cmd, undefined, "no rc on a stock build");
  const plan = mendPlan(rows);
  assert.deepEqual(plan.commands, ["set radio 869.618,62.5,8,8", "set path.hash.mode 2"]);
  assert.deepEqual(plan.warn, ["radio"]); assert.equal(plan.restart, true);
});

test("CONTENT-SV-39: where an Observer reports, LetsMesh in slot 2 as advice that Mend never touches; no row without the Observer", () => {
  const rows = buildRows(rules, readOf({ ...C.loutest, "get mqtt2.preset": "> analyzer-eu" }));
  const r = by(rows);
  assert.equal(r.mqtt.group, "options");
  assert.deepEqual(r.mqtt.found, [{ n: 1, preset: "meshat.se" }, { n: 2, preset: "analyzer-eu" }, { n: 3, preset: "mccontrol" }], "slots 1 and 2, then those in use");
  assert.equal(r.mqtt.verdict, "advice"); assert.equal(r.mqtt.ticked, false);
  assert.deepEqual(r.mqtt.extra, ["mqtt2 analyzer-eu"]);
  assert.deepEqual(whyKeys(r.mqtt), ["mqtt_slots"]);
  assert.deepEqual(summary(rows), { faults: 0, advice: 1 });
  assert.deepEqual(mendPlan(rows, { mqtt: { ticked: true } }).commands, [], "a slot is never written");
  assert.equal(writable("set mqtt2.preset none"), false);
  assert.equal(by(buildRows(rules, readOf(C.loutest))).mqtt.verdict, "ok");
  assert.equal(by(buildRows(rules, readOf(C.stock))).mqtt, undefined, "no row on firmware without the Observer");
  const old = parseRules({ ...V.rules, national: { ...V.rules.national, observer_presets: undefined } });
  assert.equal(by(buildRows(old, readOf({ ...C.loutest, "get mqtt2.preset": "> analyzer-eu" }))).mqtt.verdict, "info", "a rule set without the site's presets: shown, not judged");
});

test("CONTENT-SV-36: loop detection off is advice, mended to moderate on request; older firmware shows it absent", () => {
  const r = by(buildRows(rules, readOf(C.stock)));
  assert.equal(r.loop.verdict, "advice"); assert.equal(r.loop.ticked, false); assert.equal(r.loop.expected, "moderate");
  assert.equal(r.loop.group, "airtime");
  assert.deepEqual(mendPlan([r.loop], { loop: { ticked: true } }).commands, ["set loop.detect moderate"]);
  assert.equal(writable("set loop.detect moderate"), true);
  assert.equal(writable("set loop.detect sometimes"), false);
  const old = { ...C.stock }; delete old["get loop.detect"];
  assert.equal(by(buildRows(rules, readOf(old))).loop.verdict, "absent");
  assert.equal(by(buildRows(rules, readOf(C.loutest))).loop.verdict, "ok");
});

test("CONTENT-SV-38: receive gain off is advice, mended to on on request; on is ok; the radio line is absent", () => {
  const off = { ...C.stock, "get radio.rxgain": "> off" };
  const r = by(buildRows(rules, readOf(off)));
  assert.equal(r.rxgain.verdict, "advice"); assert.equal(r.rxgain.ticked, false); assert.equal(r.rxgain.expected, "on");
  assert.equal(r.rxgain.group, "radio");
  assert.deepEqual(mendPlan([r.rxgain], { rxgain: { ticked: true } }).commands, ["set radio.rxgain on"]);
  assert.equal(writable("set radio.rxgain off"), true);
  assert.equal(writable("set radio.rxgain max"), false);
  assert.equal(by(buildRows(rules, readOf(C.stock))).rxgain.verdict, "ok");
  assert.equal(by(buildRows(rules, readOf({ ...C.stock, "get radio.rxgain": "> 869.525,250.0,11,5" }))).rxgain.verdict, "absent");
  assert.deepEqual(whyKeys(r.rxgain), ["rx_gain"]);
});

test("CONTENT-SV-37: an empty owner contact text is advice and never mended; a text is ok; old firmware has no row to judge", () => {
  const empty = by(buildRows(rules, readOf({ ...C.stock, "get owner.info": "> " }))).owner;
  assert.equal(empty.verdict, "advice"); assert.equal(empty.ticked, false); assert.equal(empty.group, "owner");
  assert.deepEqual(empty.fix(), []);
  assert.deepEqual(mendPlan([empty], { owner: { ticked: true } }).commands, [], "Mend never writes the text");
  assert.deepEqual(whyKeys(empty), ["owner_info"]);
  const set = by(buildRows(rules, readOf({ ...C.stock, "get owner.info": "> repeater@example.se|Discord: torpa" }))).owner;
  assert.equal(set.verdict, "ok"); assert.equal(set.found, "repeater@example.se|Discord: torpa");
  assert.equal(by(buildRows(rules, readOf(C.stock))).owner.verdict, "absent");
  assert.equal(writable("set owner.info Discord: torpa"), false);
  assert.equal(never("set owner.info x"), true);
});

test("with the county picked, the home region and the rest follow it; region lines come first with one save", () => {
  const rows = buildRows(rules, readOf(C.stock), rules.counties["06"]);
  const r = by(rows);
  assert.equal(r.home.ticked, true);
  assert.equal(r.regions.verdict, "advice");
  assert.equal(r.name.verdict, "advice"); assert.equal(r.name.suggestion, "SE-JKP-Torpa repeater");
  const plan = mendPlan(rows, { regions: { ticked: true }, default: { ticked: true, choice: "se-jkp" }, floodAdvert: { ticked: true }, radio: { ticked: false }, name: { ticked: true, choice: " SE-JKP-Torpa " } });
  assert.deepEqual(plan.commands, ["region def eu|* europe|eu se se-jkp", "region home se-jkp", "region default se-jkp", "region save",
    "set flood.advert.interval 47", "set path.hash.mode 2", "set name SE-JKP-Torpa"]);
  assert.deepEqual(plan.warn, []);
});

test("an Observer with another county's map code gets the county's, with the warning", () => {
  const rows = buildRows(rules, readOf({ ...C.loutest, "get mqtt.iata": "> GOT" }));
  assert.equal(by(rows).iata.verdict, "fault");
  assert.deepEqual(mendPlan(rows), { commands: ["set mqtt.iata JKG"], refused: [], warn: ["iata"], restart: false });
});

test("remote control on with no key: advice with nothing to send", () => {
  const rows = buildRows(rules, readOf({ ...C.loutest, "get cmd.pubkey": "> (not set)" }));
  const r = by(rows);
  assert.equal(r.cmd.verdict, "advice");
  assert.deepEqual(mendPlan(rows, { cmd: { ticked: true } }).commands, []);
});

test("the never-list holds whatever a row asks for", () => {
  for (const l of ["set prv.key ab", "password x", "set guest.password x", "set lat 57.1", "set lon 14", "set wifi.ssid x", "set mqtt1.preset x",
    "set cmd.pubkey " + "a".repeat(64), "set cmd on", "erase", "advert", "reboot", "set role x", `set name ${"x".repeat(32)}`, "set af 2"]) assert.equal(writable(l), false, l);
  for (const l of ["set radio 869.618,62.5,8,8", "set tx 14", "set path.hash.mode 2", "region allowf *", "region def eu|* europe|eu se se-jkp", "region home se-jkp",
    "region default se", "region save", "set flood.max.unscoped 16", "set flood.advert.interval 47", "set mqtt.iata JKG", "set name SE-JKP-Torpa", "set relay own"]) assert.equal(writable(l), true, l);
  for (const l of ["set prv.key ab", "password x", "set lat 57.1", "set wifi.pwd x", "set mqtt2.server x", "set cmd.pubkey ab", "set cmd on", "erase", "advert", "reboot", "set role x"]) assert.equal(never(l), true, `never-list alone: ${l}`);
  const rows = [{ key: "x", ticked: true, fix: () => ["set wifi.ssid home", "set tx 10"] }];
  assert.deepEqual(mendPlan(rows), { commands: ["set tx 10"], refused: ["set wifi.ssid home"], warn: [], restart: false });
});

test("neighbours", () => {
  assert.deepEqual(parseNeighbours("  -> AABBCCDD:120:24\nee00ff11:3600:-10\r\n"), [{ id: "AABBCCDD", secsAgo: 120, snr: 6 }, { id: "EE00FF11", secsAgo: 3600, snr: -2.5 }]);
  assert.deepEqual(parseNeighbours("  -> -none-\n"), []);
});

test("CFG-20: the settings Mend would update, following the ticks", () => {
  const rows = [
    { key: "a", ticked: true, choice: null, fix: () => ["set a 1"] },
    { key: "b", ticked: false, choice: null, fix: () => ["set b 1"] },
    { key: "c", ticked: true, choice: null, fix: () => [] },
  ];
  assert.equal(tickedCount(rows), 1);
  assert.equal(tickedCount(rows, { b: { ticked: true } }), 2);
  assert.equal(tickedCount(rows, { a: { ticked: false } }), 0);
});

test("CFG-24: regions beyond the guideline only are information: not counted, not offered for Mend", () => {
  const tree = "* F\n eu F\n  se F\n   se-jkp^ F\n   se-sth F\n europe F\n";
  const rows = buildRows(rules, readOf({ ...C.loutest, region: tree }));
  const r = by(rows).regions;
  assert.equal(r.verdict, "note");
  assert.deepEqual(r.extra, ["se-sth"]);
  assert.equal(r.ticked, false);
  assert.deepEqual(summary(rows), { faults: 0, advice: 0 });
  assert.equal(tickedCount(rows), 0);
  assert.deepEqual(mendPlan(rows).commands, []);
});

test("CFG-24: regions beyond the guideline and some missing stay advice, the extra ones kept for the tooltip", () => {
  const rows = buildRows(rules, readOf({ ...C.loutest, region: "* F\n eu F\n  se F\n   se-jkp^ F\n   se-sth F\n" }));
  const r = by(rows).regions;
  assert.equal(r.verdict, "advice");
  assert.deepEqual(r.extra, ["se-sth"]);
  assert.deepEqual(summary(rows), { faults: 0, advice: 1 });
});

test("CFG-31l: an MQTT slot not read over the mesh is listed as not read", () => {
  const read = readOf(C.loutest);
  read.readings.mqtt6 = { state: "notread", reply: "" };
  read.settings = toSettings(read.readings);
  const r = by(buildRows(rules, read));
  assert.deepEqual(r.mqtt.found.at(-1), { n: 6, preset: null, notread: true });
  assert.ok(!r.mqtt.found.slice(0, -1).some((x) => x.notread), "the slots read are not marked");
});
