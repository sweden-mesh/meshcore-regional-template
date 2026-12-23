// CFG-32e/f: `get config` over the mesh (companion/getconfig.js, remoteread.js). The strings are the firmware's own:
// tests/data/get-config-v1.json is a copy of lou-lib test/data/get-config-v1.json, which its test_get_config writes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crc8, parsePage, parseConfig, configReadings, mayHaveConfig, isConfigCommand, pageCommand, CONFIG_PAGE_BYTES }
  from "../assets/js/configcheck/companion/getconfig.js";
import { readOverMesh } from "../assets/js/configcheck/companion/remoteread.js";
import { mendOverMesh } from "../assets/js/configcheck/companion/remotemend.js";
import { AirtimeGuard, GuardedLink, isRead } from "../assets/js/configcheck/companion/airtime.js";
import { parseVer } from "../assets/js/configcheck/reader.js";
import { buildRows } from "../assets/js/configcheck/report.js";
import { parseRules } from "../assets/js/configcheck/judge.js";

const V = JSON.parse(readFileSync(new URL("./data/get-config-v1.json", import.meta.url), "utf8"));
const RULES = parseRules(JSON.parse(readFileSync(new URL("./data/node-rules-vectors.json", import.meta.url), "utf8")).rules);
const vector = (name) => V.vectors.find((v) => v.name === name);
const enc = (s) => new TextEncoder().encode(s);
const KEY = "7AF720A8" + "AB".repeat(28);
const LOU24 = "esp32s3-v1.19.0-lou-24rc93-asarrc-observer-aa69225 (Build: 23 Dec 2026)";
const CONTACT = { publicKey: KEY, type: 2, name: "SE-JKP-LOUTEST", hops: 0, lat: 57.81432, lon: 14.2797 };
const RADIO = { freq: 869.618, bw: 62.5, sf: 8, cr: 8 };
// LOUTEST's single answers for the "loutest" vector's settings.
const SINGLE = {
  ver: LOU24, board: "Xiao S3 WIO", "get role": "> repeater", "get name": "> SE-JKP-LOUTEST", "get lat": "> 57.81432", "get lon": "> 14.2797",
  "get public.key": `> ${KEY}`, region: "* F\n eu F\n  se F\n   se-jkp^ F\n europe F", "region default": " default scope is se", "get radio": "> 869.618,62.5,8,8",
  "get tx": "> 22", "get radio.rxgain": "> on", "get af": "> 1.0", "get flood.max.unscoped": "> 16", "get flood.advert.interval": "> 47",
  "get advert.interval": "> 0", "get path.hash.mode": "> 2", "get loop.detect": "> minimal", "get owner.info": "> ", "region beacon": "beacon every 10 min (0: off)",
  "get cmd": "> off, counter 0", "get mqtt.iata": "> JKG", "get mqtt1.preset": "> analyzer-us", "get mqtt2.preset": "> analyzer-eu",
  ...Object.fromEntries([3, 4, 5, 6].map((n) => [`get mqtt${n}.preset`, "> none"])),
};
const paged = (v) => Object.fromEntries(v.pages.map((p, i) => [pageCommand(i), p]));

// A repeater over the mesh. `replies`: a text, or a function of the n-th time the command is sent (null: lost).
function fake(replies) {
  const sent = [];
  return { sent, key: KEY, road: "usb", busy: false, last: null, tagged: false,
    async send(cmd) {
      sent.push(cmd);
      this.last = { flood: false, timeoutMs: 10, tag: "" };
      const r = replies[cmd], a = typeof r === "function" ? r(sent.filter((x) => x === cmd).length) : r;
      if (a === null) throw new Error("timeout");
      return a ?? `??: ${cmd.replace(/^get /, "")}`;
    } };
}
const read = async (replies, opts = {}, guard = new AirtimeGuard()) => {
  const remote = fake(replies), plan = [];
  const r = await readOverMesh(new GuardedLink(remote, guard, { hops: 0 }), { contact: CONTACT, onPlan: (p) => plan.push(...p.map((x) => x.cmd)), ...opts });
  return { r, sent: remote.sent, plan, guard };
};
const rows = (r) => buildRows(RULES, r, null, {}).map(({ fix, from, ...x }) => x);

// -- the format ------------------------------------------------------------------------------------------------

test("CFG-32e: the crc is CRC-8/SMBUS", () => assert.equal(crc8(enc("123456789")), 0xf4));

test("CFG-32e: every shared vector: the pages join to the line with their crc, and parse to its fields", () => {
  assert.equal(V.format, 1);
  assert.equal(V.page_bytes, CONFIG_PAGE_BYTES);
  assert.ok(V.vectors.length >= 8);
  for (const v of V.vectors) {
    const pages = v.pages.map(parsePage);
    pages.forEach((p, i) => { assert.equal(p.page, i, v.name); assert.equal(p.pages, v.pages.length, v.name); });
    const body = pages.map((p) => p.body).join("");
    assert.equal(`c1,${body}`, v.line, v.name);
    if (pages.length > 1) for (const p of pages) assert.equal(p.crc, crc8(enc(body)), v.name);
    // An empty slot in the file is "".
    assert.deepEqual(parseConfig(body), v.fields, v.name);
  }
});

test("CFG-32e: what is not a page of format 1", () => {
  for (const x of ["??: config", "c2,a,b", "c2028d,a", "c1", "c1x", "", "> on", "c1208d,past the last page", "c1028D,upper case", "Err - config too long"]) assert.equal(parsePage(x), null, x);
});

test("CFG-32e: a line that does not hold together is refused whole: cut short, a wrong owner length, a bad number", () => {
  const body = vector("loutest-owner-40").line.slice(3);
  assert.ok(parseConfig(body));
  assert.equal(parseConfig(body.slice(0, -1)), null, "one byte of the owner's text missing");
  assert.equal(parseConfig(body.slice(0, 60)), null, "cut among the fields");
  assert.equal(parseConfig(`${body}x`), null, "text after the owner's that is no field");
  assert.equal(parseConfig(body.replace(",869618,", ",8x9618,")), null);
  assert.equal(parseConfig(body.replace(",121001,", ",12,")), null);
});

test("CFG-32e: the owner's text may hold anything: its length counts bytes, and a later firmware's fields follow it", () => {
  const head = vector("loutest").line.slice(3, -2);
  for (const owner of ["12:,,c1,", "<img src=x onerror=alert(1)>", "åäö, 7:x,", "\ufeffx", "🏡,"]) {
    const line = `${head}${enc(owner).length}:${owner}`;
    assert.equal(parseConfig(line).owner_info, owner);
    assert.equal(parseConfig(`${line},new,12:fields`).owner_info, owner);
  }
  assert.equal(parseConfig(`${head}1:åx`), null, "a length that splits a character");
  assert.equal(parseConfig(head).owner_info, null, "no length: the build has no owner.info");
});

test("CFG-32e: which builds are worth asking; the answer decides the rest", () => {
  const may = (v) => mayHaveConfig(parseVer(v));
  assert.ok(may(LOU24) && may("v1.20.0-lou-31-as (Build: 1 Jan 2027)"));
  for (const v of ["v1.19.0 (Build: 1 Jan 2026)", "v1.99.0 (Build: 1 Jan 2027)", "esp32s3-v1.19.0-lou-23rc2-asarrc-observer-b7450802", "v1.19.0-observer-1a2b3c4d", ""]) assert.ok(!may(v), v);
});

// -- into the readings -----------------------------------------------------------------------------------------

const same = async (over = {}, quick = false) => {
  const single = await read({ ...SINGLE, "get config": "??: config" }, { quick: false });
  const v = vector("loutest");
  const bundled = await read({ ...SINGLE, "get config": v.line, ...over }, { quick, radio: RADIO });
  return { single, bundled };
};

test("CFG-32e: one page: `ver` and `get config` give the judge and the report what the 24 commands give", async () => {
  const { single, bundled } = await same();
  assert.deepEqual(bundled.sent, ["ver", "get config"]);
  assert.deepEqual(bundled.plan, ["get config"]);
  assert.equal(single.sent.length, 1 + 1 + 22, "ver, the refused get config, the 22 others");
  assert.deepEqual(bundled.r.settings, single.r.settings);
  assert.deepEqual(rows(bundled.r), rows(single.r));
  assert.deepEqual([bundled.r.unread, bundled.r.halted, bundled.r.config], [[], null, { state: "ok" }]);
  assert.ok(bundled.guard.usedS(KEY) < 5.9 && single.guard.usedS(KEY) > 5 * bundled.guard.usedS(KEY), `${bundled.guard.usedS(KEY)} s against ${single.guard.usedS(KEY)} s`);
});

test("CFG-32e: the quick check uses it too, and leaves nothing for Read the rest", async () => {
  const { single, bundled } = await same({}, true);
  assert.deepEqual(bundled.sent, ["ver", "get config"]);
  assert.equal(bundled.r.quick, true);
  assert.deepEqual(bundled.r.unread, []);
  assert.deepEqual(rows(bundled.r), rows(single.r));
});

test("CFG-32e: the regions are a set: map order or tree order, the same verdicts and the same plan", async () => {
  const line = vector("loutest").line, a = await read({ ...SINGLE, "get config": line });
  const b = await read({ ...SINGLE, "get config": line.replace("* eu se! se-jkp@ europe", "se-jkp@ europe * se! eu") });
  assert.equal(b.r.settings.homeRegion, "se-jkp");
  assert.equal(b.r.settings.defaultRegion, "se");
  const v = (r) => rows(r).map((x) => [x.key, x.verdict]);
  assert.deepEqual(v(b.r), v(a.r));
  const alone = configReadings(parseConfig(line.replace("* eu se! se-jkp@ europe", "se-jkp@ europe * se! eu").slice(3)), parseVer(LOU24));
  assert.deepEqual([alone.home.value.region, alone.default.value.region], ["se-jkp", "se"]);
  // The home and default regions are listed even when they refuse floods: not among the allowed ones.
  const c = await read({ ...SINGLE, "get config": line.replace("se-jkp@ europe", "se-jkp@. europe") });
  assert.ok(!c.r.settings.allowedRegions.includes("se-jkp") && c.r.settings.homeRegion === "se-jkp");
});

test("CFG-32e: a field the build lacks is `not in this firmware`, and is not asked for", async () => {
  const ver = parseVer("v1.19.0-lou-24-as-1a2b3c4d (Build: 1 Jan 2027)");
  const r = configReadings(parseConfig(vector("loutest-without-observer").line.slice(3)), ver);
  assert.deepEqual([r.iata.state, r.relay.state, r.beacon.value], ["absent", "absent", 10]);
  const none = configReadings(vector("nothing").fields, ver);
  for (const k of ["lat", "radio", "tx", "af", "owner", "cmd", "loop"]) assert.equal(none[k].state, "absent", k);
  for (const k of ["board", "name", "regions", "home", "default"]) assert.ok(!(k in none), `${k}: read singly`);
  // On an Observer build an empty IATA is one that is not set.
  assert.deepEqual(configReadings(parseConfig(vector("escapes").line.slice(3)), parseVer(LOU24)).iata, { state: "ok", reply: "", value: "" });
});

test("CFG-32e: what the answer does not settle is read singly", async () => {
  const line = vector("loutest").line.replace("* eu se! se-jkp@ europe", "");
  const { r, sent } = await read({ ...SINGLE, "get config": line });
  assert.deepEqual(sent, ["ver", "get config", "region", "region default"]);
  assert.equal(r.settings.homeRegion, "se-jkp");
});

test("CFG-32e: no position in the config: the contact's is kept; one in the config wins over the contact", async () => {
  const line = vector("loutest").line;
  const none = await read({ ...SINGLE, "get config": line.replace("57.81432,14.2797", "0,0") });
  assert.deepEqual([none.r.readings.lat.value, none.r.readings.lat.from], [57.81432, "contact"]);
  const moved = await read({ ...SINGLE, "get config": line.replace("57.81432,14.2797", "57.7,14.1") });
  assert.deepEqual([moved.r.readings.lat.value, moved.r.readings.lon.value], [57.7, 14.1]);
});

// -- pages -----------------------------------------------------------------------------------------------------

test("CFG-32e: several pages, asked one by one", async () => {
  const v = vector("heavy"), { r, sent, plan } = await read({ ...SINGLE, ...paged(v) });
  assert.deepEqual(sent, ["ver", "get config", "get config 1", "get config 2"]);
  assert.deepEqual(plan, sent.slice(1));
  assert.equal(r.settings.ownerInfo, v.fields.owner_info);
  assert.equal(r.settings.allowedRegions.length, 11);
  assert.deepEqual(r.unread, []);
  assert.equal(pageCommand(10), "get config a");
});

test("CFG-32e: a page lost once is asked again by the retry", async () => {
  const v = vector("heavy"), { r, sent } = await read({ ...SINGLE, ...paged(v), "get config 1": (n) => (n === 1 ? null : v.pages[1]) });
  assert.deepEqual(sent, ["ver", "get config", "get config 1", "get config 1", "get config 2"]);
  assert.equal(r.config.state, "ok");
});

test("CFG-32f: a page that never comes: the settings are not read, and Read the rest asks for that page alone", async () => {
  const v = vector("heavy"), first = await read({ ...SINGLE, ...paged(v), "get config 1": () => null });
  assert.deepEqual(first.sent, ["ver", "get config", "get config 1", "get config 1", "get config 2"], "no single command");
  assert.equal(first.r.config.state, "partial");
  assert.equal(first.r.readings.tx.state, "notread");
  assert.equal(first.r.readings.name.from, "contact", "what the contact gave stays");
  const rest = await read({ ...SINGLE, ...paged(v) }, { from: first.r });
  assert.deepEqual(rest.sent, ["get config 1"]);
  assert.deepEqual(rest.r.unread, []);
  assert.equal(rest.r.settings.ownerInfo, v.fields.owner_info);
});

test("CFG-32f: Read the rest after the config changed: every page is asked again", async () => {
  const v = vector("heavy"), w = vector("worst");
  const first = await read({ ...SINGLE, ...paged(v), "get config 1": () => null });
  const rest = await read({ ...SINGLE, ...paged(w) }, { from: first.r });
  assert.deepEqual(rest.sent, ["get config 1", "get config", "get config 2", "get config 3"]);
  assert.equal(rest.r.settings.name, w.fields.name);
  // And when it now fits in fewer pages than the one asked for.
  const short = await read({ ...SINGLE, "get config": vector("loutest").line, "get config 1": "Err - no page 1, pages 0-0" }, { from: first.r });
  assert.deepEqual(short.sent, ["get config 1", "get config"]);
  assert.equal(short.r.config.state, "ok");
});

test("CFG-32e: a bad crc: all pages once more; bad again: the single commands", async () => {
  const v = vector("loutest-owner-40"), bad = v.pages[1].replace("070", "071");
  const once = await read({ ...SINGLE, ...paged(v), "get config 1": (n) => (n === 1 ? bad : v.pages[1]) });
  assert.deepEqual(once.sent, ["ver", "get config", "get config 1", "get config", "get config 1"]);
  assert.equal(once.r.settings.ownerInfo, v.fields.owner_info);
  const twice = await read({ ...SINGLE, ...paged(v), "get config 1": bad });
  assert.deepEqual(twice.sent.slice(0, 6), ["ver", "get config", "get config 1", "get config", "get config 1", "board"]);
  assert.equal(twice.r.config.state, "none");
  assert.equal(twice.r.settings.ownerInfo, "", "from get owner.info, not from the bad pages");
  assert.deepEqual(twice.r.unread, []);
});

// -- the answer decides ----------------------------------------------------------------------------------------

test("CFG-32e: no such command, another format or garbage: the single commands, and it is not asked again", async () => {
  for (const answer of ["??: config", vector("loutest").line.replace("c1,", "c2,"), "c1,half a line", "> 869.618,62.5,8,8"]) {
    const { r, sent } = await read({ ...SINGLE, "get config": answer, "get tx": () => null });
    assert.deepEqual(sent.slice(0, 3), ["ver", "get config", "board"], answer);
    assert.equal(sent.filter((c) => c.startsWith("get config")).length, 1);
    assert.deepEqual([r.config.state, r.unread], ["none", ["tx"]]);
    const rest = await read(SINGLE, { from: { ...r, readings: { ver: r.readings.ver } } });
    assert.ok(!rest.sent.includes("get config"), "Read the rest knows");
  }
});

test("CFG-32e: a stock or an older lou build is never asked", async () => {
  for (const ver of ["v1.19.0 (Build: 1 Jan 2026)", "esp32s3-v1.19.0-lou-23rc2-asarrc-observer-b7450802 (Build: 21 Dec 2026)"]) {
    const { sent, r } = await read({ ...SINGLE, ver });
    assert.ok(!sent.some((c) => c.startsWith("get config")) && sent.includes("get tx"), ver);
    assert.equal(r.config, null);
  }
});

test("CFG-32e: the first page never answered: the single commands, which are shorter", async () => {
  const { r, sent } = await read({ ...SINGLE, "get config": () => null });
  assert.deepEqual(sent.slice(0, 4), ["ver", "get config", "get config", "board"]);
  assert.deepEqual([r.config.state, r.unread], ["lost", []]);
});

// -- airtime ---------------------------------------------------------------------------------------------------

test("CFG-32f: a page is counted whole before it is asked for: no room for it, nothing sent; Read the rest goes on there", async () => {
  assert.ok(isConfigCommand("07|get config 1") && isRead("get config") && isRead("07|get config a") && !isConfigCommand("get configx"));
  const g = new AirtimeGuard(), page = g.cost("get config", "x".repeat(155), {});
  assert.ok(page > 3.5 && page < 3.6, `${page} s`);
  assert.deepEqual(new AirtimeGuard({ limits: { budgetS: page - 0.01 } }).canSend(KEY, "get config", {}), { why: "budget" });
  assert.equal(new AirtimeGuard({ limits: { budgetS: page + 0.01 } }).canSend(KEY, "get config", {}), null);
  const v = vector("heavy"), whole = await read({ ...SINGLE, ...paged(v) });
  const tight = await read({ ...SINGLE, ...paged(v) }, {}, new AirtimeGuard({ limits: { budgetS: whole.guard.usedS(KEY) - 1 } }));
  assert.deepEqual(tight.sent, ["ver", "get config", "get config 1"]);
  assert.deepEqual([tight.r.halted, tight.r.config.state, tight.r.readings.tx.state], ["budget", "partial", "notread"]);
  assert.ok(tight.guard.usedS(KEY) <= tight.guard.limits.budgetS);
  assert.deepEqual((await read({ ...SINGLE, ...paged(v) }, { from: tight.r })).sent, ["get config 2"]);
});

test("CFG-32f: the guard's flooded login covers the measured one, its flooded answer included (13.4 + 9.0 s)", () => {
  const g = new AirtimeGuard();
  assert.ok(g.loginCost({ flood: true }) >= 13.39 + 9.03);
});

test("CFG-32f: Mend reads back with the single commands", async () => {
  // A first page that was lost: Read the rest would ask for it again, Mend does not.
  const before = { ...(await read({ ...SINGLE, "get config": vector("loutest").line })).r, config: { state: "lost" } };
  const remote = fake({ ...SINGLE, "get config": vector("loutest").line, "region save": "OK", "region default se": " default scope is now se", "region def eu|* europe|eu se se-jkp": "OK", "region allowf *": "OK", "set flood.max.unscoped 16": "OK" });
  const r = await mendOverMesh(new GuardedLink(remote, new AirtimeGuard(), { hops: 0 }), ["region allowf *", "region default se", "region save", "set flood.max.unscoped 16"],
    { rules: RULES, rows: buildRows(RULES, before, null, {}), before, changed: ["regions", "default", "floodMax"] });
  assert.deepEqual(remote.sent, ["region allowf *", "region default se", "region save", "set flood.max.unscoped 16", "region", "region default", "get flood.max.unscoped"]);
  assert.deepEqual(r.read.unread, []);
});

test("CFG-32e/f: the texts, sv and en", () => {
  for (const f of ["sv.toml", "en.toml"]) {
    const s = readFileSync(new URL(`../i18n/${f}`, import.meta.url), "utf8");
    for (const [k, v] of [["stepconfig", null], ["stepconfigpart", "{n}"], ["barflood", "{s}"]]) {
      const m = s.match(new RegExp(`^\\[cc_${k}\\]\\nother = "(.+)"$`, "m"));
      assert.ok(m && (!v || m[1].includes(v)) && !m[1].includes("\u2014"), `${f} ${k}`);
    }
  }
});
