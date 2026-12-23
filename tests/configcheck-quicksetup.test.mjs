// The config check's quick setup (CFG-26): when a repeater looks new, what the name field starts with, and
// the one batch it sends.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseRules } from "../assets/js/configcheck/judge.js";
import { reading, toSettings, parseVer, commandsFor } from "../assets/js/configcheck/reader.js";
import { buildRows, never, writable, meshWritable } from "../assets/js/configcheck/report.js";
import { DEFAULT_NAMES } from "../assets/js/configcheck/default-names.js";
import { newSignals, looksNew, isDefaultName, namePrefix, nameReady, positionReady, quickPlan, POSITION, reportParts, NEW_ONLY, ALWAYS, FULL_ONLY } from "../assets/js/configcheck/quicksetup.js";

const C = JSON.parse(readFileSync(new URL("./data/configcheck-consoles.json", import.meta.url), "utf8"));
const V = JSON.parse(readFileSync(new URL("./data/node-rules-vectors.json", import.meta.url), "utf8"));
const rules = parseRules(V.rules);

function readOf(answers) {
  const ver = parseVer(answers.ver);
  const readings = {};
  for (const c of commandsFor(ver)) readings[c.key] = reading(c, Object.hasOwn(answers, c.cmd) ? answers[c.cmd] : `??: ${c.cmd}`);
  return { ver, readings, settings: toSettings(readings) };
}
// The stock fixture with its name, position and home region replaced.
const fresh = (o = {}) => readOf({ ...C.stock, "get name": "> Heltec Repeater", ...o });
const PLACED = { "get lat": "> 57.78260", "get lon": "> 14.16180" };
const HOMED = { "region home": " home is se-jkp", region: "* F\n se-jkp^ F\n" };
const NAMED = { "get name": "> SE-JKP-Torpa" };

test("CFG-26: the default names come from the firmware's repeater builds", () => {
  assert.ok(DEFAULT_NAMES.length >= 50, `only ${DEFAULT_NAMES.length}`);
  for (const n of ["repeater", "Heltec Repeater", "MQTT Observer", "RS232 Bridge"]) assert.ok(DEFAULT_NAMES.includes(n), n);
  for (const n of ["Test BBS", "sensor", "@@MAC"]) assert.ok(!DEFAULT_NAMES.includes(n), `${n} is not a repeater's`);
});

test("CFG-26: a default name matches whatever its case and spaces", () => {
  assert.ok(isDefaultName("heltec repeater"));
  assert.ok(isDefaultName("  HELTEC REPEATER "));
  assert.ok(isDefaultName("Repeater"));
  assert.ok(!isDefaultName("Heltec Repeater 2"));
  assert.ok(!isDefaultName("SE-JKP-Torpa"));
  assert.ok(!isDefaultName(null));
});

test("CFG-26: each signal on its own", () => {
  assert.deepEqual(newSignals(fresh()), { name: true, position: true, home: true });
  assert.deepEqual(newSignals(fresh({ ...NAMED })), { name: false, position: true, home: true });
  assert.deepEqual(newSignals(fresh({ ...PLACED })), { name: true, position: false, home: true });
  assert.deepEqual(newSignals(fresh({ ...HOMED })), { name: true, position: true, home: false });
  assert.deepEqual(newSignals(fresh({ "get name": "> heltec REPEATER" })).name, true, "the name in another case");
  // A reading that did not come is no signal.
  assert.deepEqual(newSignals(fresh({ "get name": "??: name", "get lat": "??: lat", "region home": "??: home", region: "??: region" })), { name: false, position: false, home: false });
  assert.equal(newSignals(fresh({ "get lat": "> 0.0", "get lon": "> 14.1" })).position, false, "one coordinate set is a position");
});

test("CFG-26: two of three look new, one does not", () => {
  assert.ok(looksNew(fresh()));
  assert.ok(looksNew(fresh(NAMED)), "position and home");
  assert.ok(looksNew(fresh(PLACED)), "name and home");
  assert.ok(looksNew(fresh(HOMED)), "name and position");
  assert.ok(!looksNew(fresh({ ...NAMED, ...PLACED })), "home only");
  assert.ok(!looksNew(fresh({ ...NAMED, ...HOMED })), "position only");
  assert.ok(!looksNew(fresh({ ...PLACED, ...HOMED })), "name only");
  assert.ok(!looksNew(readOf(C.loutest)), "LOUTEST is configured");
});

test("CFG-26: the name field starts with the county's pattern, the place left empty", () => {
  assert.equal(namePrefix(rules.counties["06"]), "SE-JKP-");
  assert.equal(namePrefix(null), "");
  assert.ok(!nameReady("SE-JKP-", "SE-JKP-"));
  assert.ok(!nameReady("se-jkp", "SE-JKP-"));
  assert.ok(!nameReady("  ", "SE-JKP-"));
  assert.ok(!nameReady("Heltec Repeater", "SE-JKP-"), "a default name is no name");
  assert.ok(nameReady("SE-JKP-Torpaås", "SE-JKP-"));
  assert.ok(!nameReady("SE-JKP-Åååååååååååååååååå", "SE-JKP-"), "over the firmware's 31 bytes");
});

test("CFG-26: a position is a pair on the globe, not 0,0", () => {
  assert.ok(positionReady({ lat: 57.7826, lon: 14.1618 }));
  assert.ok(!positionReady({ lat: 0, lon: 0 }));
  assert.ok(!positionReady({ lat: 91, lon: 14 }));
  assert.ok(!positionReady({ lat: NaN, lon: 14 }));
  assert.ok(!positionReady(null));
});

test("CFG-26: the batch holds the name, the position and every guideline value Mend can write", () => {
  const rows = buildRows(rules, fresh(), rules.counties["06"]);
  const plan = quickPlan(rows, { name: " SE-JKP-Torpa ", pos: { lat: 57.7826, lon: 14.1618 } });
  const c = plan.commands;
  for (const l of ["region home se-jkp", "region default se", "set radio 869.618,62.5,8,8", "set path.hash.mode 2", "set flood.advert.interval 47",
    "set name SE-JKP-Torpa", "set lat 57.78260", "set lon 14.16180"]) assert.ok(c.includes(l), `${l} missing: ${c.join(" | ")}`);
  assert.ok(c.some((l) => l.startsWith("region def ")), "the regions");
  assert.equal(c.filter((l) => l === "region save").length, 1, "one region save");
  assert.ok(c.indexOf("region save") < c.indexOf("set radio 869.618,62.5,8,8"), "region lines first, as Mend");
  assert.deepEqual(c.slice(-2), ["set lat 57.78260", "set lon 14.16180"], "the position last");
  assert.ok(c.includes("set tx 16"), "transmit power at the amplified board's limit, not the dropdown's first step");
  assert.ok(plan.restart && plan.warn.includes("radio"));
  assert.ok(plan.changed.includes("name") && plan.changed.includes("position") && plan.changed.includes("radio"));
  // Nothing else: the never-list holds only for the position lines, which have their own shape.
  for (const l of c) assert.ok(!never(l) || POSITION.test(l), l);
  assert.ok(!c.some((l) => /password|prv\.key|cmd\.pubkey|wifi|^set role/i.test(l)));
});

test("CFG-26: what the guideline already has is not sent; no position, no position lines", () => {
  const rows = buildRows(rules, fresh({ "get radio": "> 869.618,62.5,8,8", "get path.hash.mode": "> 2" }), rules.counties["06"]);
  const c = quickPlan(rows, { name: "SE-JKP-Torpa", pos: null }).commands;
  assert.ok(!c.some((l) => /^set (radio|path\.hash\.mode|lat|lon) /.test(l)), c.join(" | "));
  assert.ok(c.includes("set name SE-JKP-Torpa"));
});

function strings(f) {
  const s = readFileSync(new URL(`../i18n/${f}`, import.meta.url), "utf8");
  const out = {};
  for (const m of s.matchAll(/^\[([a-z0-9_]+)\]\nother = "((?:[^"\\]|\\.)*)"$/gm)) out[m[1]] = m[2];
  return out;
}
test("CFG-26: the notice names the block, both in sv and en; the page passes the texts; no em dash", () => {
  const T = { sv: strings("sv.toml"), en: strings("en.toml") };
  const shortcode = readFileSync(new URL("../layouts/_shortcodes/config-check.html", import.meta.url), "utf8");
  assert.match(T.sv.cc_quick_head, /^Snabbkonfiguration$/);
  assert.match(T.en.cc_quick_head, /^Quick setup$/);
  for (const lang of ["sv", "en"]) {
    assert.ok(T[lang].cc_quick_notice.includes(T[lang].cc_quick_head), `${lang}: the notice names the block`);
    for (const [k, v] of Object.entries(T[lang]).filter(([k]) => k.startsWith("cc_quick"))) assert.doesNotMatch(v, /\u2014/, `${lang} ${k}`);
  }
  for (const k of ["quickWhy", "quickSigName", "quickSigPos", "quickSigHome", "quickNoPos", "quickInside", "quickFieldsHelp"]) {
    assert.ok(shortcode.includes(`"${k}"`), `the page does not pass ${k}`);
    for (const lang of ["sv", "en"]) assert.ok(T[lang][`cc_${k.toLowerCase()}`], `${lang}: no text for ${k}`);
  }
  assert.match(shortcode, /id="cc-quick-notice"[\s\S]*href="#cc-quick"/, "the notice jumps to the block");
});

test("CFG-28: a new repeater shows only the notice, the firmware box and the quick setup", () => {
  const parts = reportParts(looksNew(fresh()));
  const shown = Object.keys(parts).filter((id) => parts[id]).sort();
  assert.deepEqual(shown, ["cc-identity", "cc-quick", "cc-quick-notice", "cc-role"]);
  for (const id of ["cc-rows", "cc-mend-step", "cc-heard", "cc-summary", "cc-jump", "cc-county-status", "cc-sitecounty", "cc-rules-date"]) assert.equal(parts[id], false, id);
});

test("CFG-28: a configured repeater shows the full report and no quick setup", () => {
  const parts = reportParts(looksNew(fresh({ ...NAMED, ...PLACED, ...HOMED })));
  for (const id of [...ALWAYS, ...FULL_ONLY]) assert.equal(parts[id], true, id);
  for (const id of NEW_ONLY) assert.equal(parts[id], false, id);
});

test("CFG-28: every part the rule names is in the page, and every part of steps 2 and 3 is named", () => {
  const html = readFileSync(new URL("../layouts/_shortcodes/config-check.html", import.meta.url), "utf8");
  const ids = [...NEW_ONLY, ...ALWAYS, ...FULL_ONLY];
  assert.equal(new Set(ids).size, ids.length, "an id in two lists");
  for (const id of ids) assert.ok(html.includes(`id="${id}"`), id);
  // The direct children of step 2 (below its legend) and step 3 itself: each is either named or inside a named part.
  const step2 = html.slice(html.indexOf('id="cc-report-step"'), html.indexOf("</fieldset>", html.indexOf('id="cc-report-step"')));
  const top = [...step2.matchAll(/\n    <(?!\/)[a-z0-9]+[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(top.length >= 9, `found ${top.length}`);
  for (const id of top) assert.ok(ids.includes(id), `${id} in step 2 is not in the rule`);
});

// CFG-40/41/42: a factory-reset Observer, as LOUTEST read on 2026-12-23: the build's name, 0,0, no home region, no
// IATA ("> "), the zero-hop advert every 2 minutes. The same on a GDPR build, and on a core build (no mqtt.iata).
const OBS_VER = "esp32s3-v1.19.0-lou-23rc2-asarrc-observer-b7450802 (Build: 21 Dec 2026)";
const GDPR_VER = "esp32s3-v1.19.0-lou-24rc6-asarrc-gdpr-1a2b3c4d (Build: 23 Dec 2026)";
const CORE_VER = "esp32s3-v1.19.0-lou-24rc6-asarrc-1a2b3c4d (Build: 23 Dec 2026)";
const factory = (ver, o = {}) => readOf({ ...C.loutest, ver, "get name": "> MQTT Observer", "get lat": "> 0.0", "get lon": "> 0.0",
  "region home": " home is *", region: "*^ F\n", "get mqtt.iata": "> ", "get advert.interval": "> 2", ...o });
// A core build has no mqtt commands: they answer "??", as anything the console lacks.
const coreFactory = () => readOf(Object.fromEntries(Object.entries({ ...C.loutest, ver: CORE_VER, "get name": "> MQTT Observer",
  "get lat": "> 0.0", "get lon": "> 0.0", "region home": " home is *", region: "*^ F\n", "get advert.interval": "> 2" }).filter(([k]) => !/mqtt/.test(k))));
const quick = (read, county = rules.counties["06"]) => quickPlan(buildRows(rules, read, county), { name: "SE-JKP-Torpa", pos: { lat: 57.7826, lon: 14.1618 } });

test("CFG-40: an Observer and a GDPR build: the quick setup sets mqtt.iata from the header's county; a core build gets no mqtt line", () => {
  for (const [ver, tag] of [[OBS_VER, "observer"], [GDPR_VER, "gdpr"]]) {
    const read = factory(ver);
    assert.ok(read.ver.observer, `${tag}: an Observer build`);
    assert.ok(looksNew(read), `${tag}: looks new`);
    const plan = quick(read);
    assert.ok(plan.commands.includes("set mqtt.iata JKG"), `${tag}: ${plan.commands.join(" | ")}`);
    assert.ok(plan.changed.includes("iata") && !plan.noIata, tag);
    assert.ok(!plan.warn.includes("iata"), `${tag}: a first code moves nothing on the maps: no warning`);
    // The county comes from the header when the repeater has none: another county, its code.
    assert.ok(quick(read, rules.counties["14"]).commands.includes(`set mqtt.iata ${rules.counties["14"].iata}`), `${tag}: Västra Götaland's code`);
  }
  const core = coreFactory();
  assert.ok(!core.ver.observer && !("iata" in core.readings && core.readings.iata.state === "ok"));
  const plan = quick(core);
  assert.ok(!plan.commands.some((l) => /mqtt/.test(l)) && !plan.noIata, plan.commands.join(" | "));
});

test("CFG-40: an Observer in a county with no IATA code: no mqtt line, and the plan says MQTT stays off", () => {
  // A site whose county file has no code (the national site's build refuses that; another site's may not).
  const bare = structuredClone(V.rules); bare.counties["06"].iata = "";
  const noCode = parseRules(bare), county = noCode.counties["06"];
  const read = factory(OBS_VER);
  const rows = buildRows(noCode, read, county);
  const plan = quickPlan(rows, { name: "SE-JKP-Torpa", pos: { lat: 57.7826, lon: 14.1618 } });
  assert.ok(!plan.commands.some((l) => /mqtt/.test(l)) && plan.noIata, plan.commands.join(" | "));
  // The report agrees: the row is not judged, and offers nothing.
  const iata = rows.find((r) => r.key === "iata");
  assert.equal(iata.verdict, "info");
  assert.deepEqual(iata.fix(), []);
  // An IATA already set: MQTT is not off, nothing said.
  assert.ok(!quickPlan(buildRows(noCode, factory(OBS_VER, { "get mqtt.iata": "> GOT" }), county), { name: "SE-JKP-Torpa", pos: null }).noIata);
});

test("CFG-41: an empty mqtt.iata is read, as not set, and the report judges it as the quick setup sets it", () => {
  const c = commandsFor(parseVer(OBS_VER)).find((x) => x.key === "iata");
  assert.deepEqual(reading(c, "> "), { state: "ok", reply: "> ", value: "" });
  assert.deepEqual(reading(c, ">"), { state: "ok", reply: ">", value: "" });
  assert.equal(reading(c, "> jkg").value, "JKG");
  assert.equal(reading(c, null).state, "unreadable");
  const row = buildRows(rules, factory(OBS_VER), rules.counties["06"]).find((r) => r.key === "iata");
  assert.ok(row.found === "" && row.verdict === "fault" && row.ticked && row.expected === "JKG");
  assert.deepEqual(row.fix(), ["set mqtt.iata JKG"]);
  // An empty MQTT slot is no preset, as the bridge treats it; not a failed read.
  const slot = commandsFor(parseVer(OBS_VER)).find((x) => x.key === "mqtt4");
  assert.deepEqual(reading(slot, "> "), { state: "ok", reply: "> ", value: "none" });
});

test("CFG-42: the quick setup turns the zero-hop advert off, and the report judges the same value", () => {
  const read = factory(OBS_VER);
  const row = buildRows(rules, read, rules.counties["06"]).find((r) => r.key === "advert");
  assert.equal(rules.advertInterval, 0);
  assert.ok(row.found === 2 && row.verdict === "advice" && !row.ticked && row.expected === 0, JSON.stringify(row));
  assert.ok(quick(read).commands.includes("set advert.interval 0"));
  const off = buildRows(rules, factory(OBS_VER, { "get advert.interval": "> 0" }), rules.counties["06"]);
  assert.equal(off.find((r) => r.key === "advert").verdict, "ok");
  assert.ok(!quick(factory(OBS_VER, { "get advert.interval": "> 0" })).commands.some((l) => l.startsWith("set advert.interval")));
  assert.ok(writable("set advert.interval 0") && !meshWritable("set advert.interval 0"), "USB only, as the radio");
});

test("CFG-39: the airtime is said once, in the progress bar: the old line under the login is gone", () => {
  const html = readFileSync(new URL("../layouts/_shortcodes/config-check.html", import.meta.url), "utf8");
  const ui = readFileSync(new URL("../assets/js/configcheck/ui.js", import.meta.url), "utf8");
  const T = { sv: strings("sv.toml"), en: strings("en.toml") };
  assert.ok(!html.includes("cc-remote-airtime") && !ui.includes("cc-remote-airtime") && !/"guardUsed"/.test(html));
  for (const lang of ["sv", "en"]) assert.equal(T[lang].cc_guardused, undefined, lang);
  assert.ok(html.includes('id="cc-fact-air"'), "the bar's airtime stays");
});
