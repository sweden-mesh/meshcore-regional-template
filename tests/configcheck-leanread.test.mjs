// CFG-32a-c: the leaner read over the mesh (planning/meshcore-jkp.se/over-the-mesh-lean-read-20261223.md): what the
// companion's contact answers, the reads a stock build is too old for, and the quick check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readOverMesh, fromContact, NOT_QUICK, NAME_CUT } from "../assets/js/configcheck/companion/remoteread.js";
import { AirtimeGuard, GuardedLink } from "../assets/js/configcheck/companion/airtime.js";
import { parseFrame } from "../assets/js/configcheck/companion/frames.js";
import { readNode, olderThan, COMMANDS, parseVer } from "../assets/js/configcheck/reader.js";
import { buildRows } from "../assets/js/configcheck/report.js";
import { parseRules } from "../assets/js/configcheck/judge.js";
// A CONTACT frame as the companion writes it (MyMesh.cpp writeContactRespFrame): 148 bytes.
const contactFrame = (first, type, plen, name) => {
  const pad = (s, n) => { const b = new TextEncoder().encode(s); return [...b, ...new Array(n - b.length).fill(0)]; };
  return Uint8Array.from([3, ...new Array(32).fill(first), type, 0, plen, ...new Array(64).fill(0), ...pad(name, 32), ...new Array(16).fill(0)]);
};

const KEY = "F415473D" + "AB".repeat(28);
const V = JSON.parse(readFileSync(new URL("./data/node-rules-vectors.json", import.meta.url), "utf8"));
const RULES = parseRules(V.rules);
// LOUTEST's build and answers (live test 2026-12-22, cfg31-live raw log), the plane off.
const LOUTEST = "esp32s3-v1.19.0-lou-23rc2-asarrc-observer-915d25df (Build: 20 Dec 2026)";
const REPLIES = {
  ver: LOUTEST, board: "Xiao S3 WIO", "get role": "> repeater", "get name": "> SE-JKP-LOUTEST",
  "get lat": "> 57.70432", "get lon": "> 14.1797", "get public.key": `> ${KEY.toLowerCase()}`, region: "*\n eu\n  se F\n   se-jkp^ F\n  europe",
  "region default": " default scope is se", "get radio": "> 869.618,62.5,8,8", "get tx": "> 22", "get radio.rxgain": "> on",
  "get af": "> 1.0", "get flood.max.unscoped": "> 16", "get flood.advert.interval": "> 47", "get advert.interval": "> 0", "get path.hash.mode": "> 1",
  "get loop.detect": "> off", "get owner.info": "> ", "region beacon": "beacon every 10 min", "get cmd": "> off", "get mqtt.iata": "> JKG",
  "get mqtt1.preset": "> analyzer-us", "get mqtt2.preset": "> analyzer-eu", "get mqtt3.preset": "> none", "get mqtt4.preset": "> none",
  "get mqtt5.preset": "> none", "get mqtt6.preset": "> none",
};
const CONTACT = { publicKey: KEY, type: 2, name: "SE-JKP-LOUTEST", hops: 0, lat: 57.70432, lon: 14.1797 };
const RADIO = { freq: 869.618, bw: 62.5, sf: 8, cr: 8 };

function fakeRemote(replies = REPLIES) {
  const sent = [];
  return { sent, key: KEY, road: "usb", busy: false, last: null, tagged: false,
    async send(cmd) { sent.push(cmd); this.last = { flood: false, timeoutMs: 10, tag: "" }; return replies[cmd] ?? "Unknown command"; } };
}
const guarded = (remote, guard = new AirtimeGuard()) => new GuardedLink(remote, guard, { hops: 0 });
const rowsOf = (r) => buildRows(RULES, r, null, {});

// -- CFG-32a: the contact ---------------------------------------------------------------------------------

test("CFG-32a: the contact frame's position, int32 x 10^-6 at bytes 136-143; none in a short frame", () => {
  const f = contactFrame(0x7a, 2, 0, "SE-JKP-LOUTEST");
  const v = new DataView(f.buffer);
  v.setInt32(136, 57704320, true);
  v.setInt32(140, -14179700, true);
  const p = parseFrame(f);
  assert.equal(p.lat, 57.70432);
  assert.equal(p.lon, -14.1797, "signed");
  const short = parseFrame(f.subarray(0, 140));
  assert.deepEqual([short.lat, short.lon], [0, 0]);
});

test("CFG-32a: role and key always, the position when not 0, 0, the name under 21 bytes", () => {
  const c = fromContact(CONTACT);
  assert.deepEqual(Object.keys(c).sort(), ["lat", "lon", "name", "pubkey", "role"]);
  assert.equal(c.pubkey.value, KEY.toLowerCase());
  assert.equal(c.role.value, "repeater");
  for (const k of Object.keys(c)) assert.equal(c[k].from, "contact", k);
  assert.ok(!("lat" in fromContact({ ...CONTACT, lat: 0, lon: 0 })), "0, 0: unset or hidden, read it");
  assert.ok("lat" in fromContact({ ...CONTACT, lat: 0, lon: 14.2 }), "only both 0 is none");
  assert.equal(NAME_CUT, 21);
  assert.ok("name" in fromContact({ ...CONTACT, name: "x".repeat(20) }));
  assert.ok(!("name" in fromContact({ ...CONTACT, name: "x".repeat(21) })), "21 bytes: maybe cut by the advert");
  assert.ok(!("name" in fromContact({ ...CONTACT, name: "å".repeat(10) + "x" })), "bytes, not characters");
  assert.ok(!("name" in fromContact({ ...CONTACT, name: "" })));
  assert.ok(!("role" in fromContact({ ...CONTACT, type: 3 })));
  assert.deepEqual(fromContact(null), {});
});

test("CFG-32a: LOUTEST over the mesh: 28 commands without the contact, 23 with it, and less airtime", async () => {
  const [a, b] = [fakeRemote(), fakeRemote()];
  const [ga, gb] = [new AirtimeGuard(), new AirtimeGuard()];
  const without = await readOverMesh(guarded(a, ga));
  const plan = [];
  const lean = await readOverMesh(guarded(b, gb), { contact: CONTACT, onPlan: (p) => plan.push(...p.map((x) => x.cmd)) });
  assert.equal(a.sent.length, 28);
  assert.equal(b.sent.length, 23);
  for (const cmd of ["get role", "get public.key", "get lat", "get lon", "get name"]) assert.ok(!b.sent.includes(cmd) && !plan.includes(cmd), cmd);
  assert.ok(gb.usedS(KEY) < ga.usedS(KEY) - 3, `${gb.usedS(KEY)} against ${ga.usedS(KEY)}`);
  assert.deepEqual(lean.settings, without.settings, "the same judge input");
  const rows = rowsOf(lean);
  assert.equal(rows.find((r) => r.key === "name").from, "contact");
  assert.equal(rows.find((r) => r.key === "position").from, "contact");
  assert.equal(rows.find((r) => r.key === "tx").from, null);
});

test("CFG-32a: a contact without a position or with a long name: those are read over the mesh", async () => {
  const remote = fakeRemote();
  const r = await readOverMesh(guarded(remote), { contact: { ...CONTACT, lat: 0, lon: 0, name: "SE-JKP-LOUTEST-ABCDEFG" } });
  for (const cmd of ["get lat", "get lon", "get name"]) assert.ok(remote.sent.includes(cmd), cmd);
  assert.ok(!remote.sent.includes("get public.key"));
  assert.equal(r.readings.lat.from, undefined);
});

// -- CFG-32b: a stock build too old for a read ---------------------------------------------------------------

test("CFG-32b: the releases, read from the upstream repeater-v* tags", () => {
  const since = Object.fromEntries(COMMANDS.filter((c) => c.since).map((c) => [c.key, c.since]));
  assert.deepEqual(since, { owner: "v1.12.0", loop: "v1.14.0", pathHash: "v1.14.0", rxgain: "v1.14.1", floodMax: "v1.16.0" });
  const c = (k) => COMMANDS.find((x) => x.key === k);
  const stock = (v) => parseVer(`${v} (Build: 1 Jan 2026)`);
  assert.equal(olderThan(c("rxgain"), stock("v1.14.0")), "v1.14.1");
  assert.equal(olderThan(c("rxgain"), stock("v1.14.1")), null);
  assert.equal(olderThan(c("pathHash"), stock("v1.14.0")), null);
  assert.equal(olderThan(c("pathHash"), stock("v1.13.0")), "v1.14.0");
  assert.equal(olderThan(c("floodMax"), stock("v1.15")), "v1.16.0", "a version of two parts");
  assert.equal(olderThan(c("owner"), stock("v1.9.2")), "v1.12.0", "numbers, not text");
  assert.equal(olderThan(c("owner"), stock("v1.19.0")), null);
  assert.equal(olderThan(c("owner"), parseVer("v1.10.0-lou-9-as (Build: 1 Jan 2026)")), null, "never a lou build");
  assert.equal(olderThan(c("owner"), parseVer("")), null, "an unknown build");
  assert.equal(olderThan(c("tx"), stock("v1.0.0")), null);
});

test("CFG-32b: a stock v1.13 repeater over the mesh is not asked what it cannot have; its rows say why", async () => {
  const remote = fakeRemote({ ...REPLIES, ver: "v1.13.0 (Build: 1 Jan 2026)" });
  const r = await readOverMesh(guarded(remote), { contact: CONTACT });
  for (const cmd of ["get loop.detect", "get path.hash.mode", "get radio.rxgain", "get flood.max.unscoped"]) assert.ok(!remote.sent.includes(cmd), cmd);
  assert.ok(remote.sent.includes("get owner.info"));
  assert.equal(remote.sent.length, 19 - 5 - 4);
  assert.deepEqual(r.readings.pathHash, { state: "absent", reply: "", older: "v1.14.0" });
  const rows = rowsOf(r);
  assert.equal(rows.find((x) => x.key === "floodMax").verdict, "absent");
  assert.equal(rows.find((x) => x.key === "floodMax").older, "v1.16.0");
  assert.equal(rows.find((x) => x.key === "owner").older, null);
  assert.deepEqual(r.unread, [], "nothing for Read the rest");
});

test("CFG-32b: over USB every read is still asked", async () => {
  const sent = [];
  const link = { kind: "serial", async send(c) { sent.push(c); return c === "ver" ? "v1.13.0 (Build: 1 Jan 2026)" : REPLIES[c] ?? "??: x"; }, async sendText(c) { return this.send(c); } };
  await readNode(link);
  assert.ok(sent.includes("get loop.detect") && sent.includes("get flood.max.unscoped"));
});

// -- CFG-32c: the quick check ---------------------------------------------------------------------------------

const QUICK = ["ver", "board", "region", "region default", "get tx", "get flood.max.unscoped", "get flood.advert.interval", "get path.hash.mode", "get mqtt.iata"];

test("CFG-32c: the quick check on LOUTEST: 9 reads, the radio from the companion, the rest not in the quick check", async () => {
  const remote = fakeRemote();
  const r = await readOverMesh(guarded(remote), { contact: CONTACT, quick: true, radio: RADIO });
  assert.deepEqual(remote.sent, QUICK);
  assert.equal(r.quick, true);
  assert.deepEqual(r.readings.radio, { state: "ok", reply: "", value: { ...RADIO, cr: null }, from: "companion" });
  for (const k of ["af", "advert", "loop", "rxgain", "owner", "beacon", "cmd", "mqtt1", "mqtt6"]) assert.equal(r.readings[k].state, NOT_QUICK, k);
  assert.ok(r.unread.includes("radio") && r.unread.includes("af"), "Read the rest reads them");
  const rows = rowsOf(r);
  const radio = rows.find((x) => x.key === "radio");
  assert.equal(radio.verdict, "ok", "no coding-rate check");
  assert.equal(radio.from, "companion");
  assert.equal(rows.find((x) => x.key === "af").verdict, NOT_QUICK);
  assert.equal(r.readings.home.from, "regions", "the home region follows from the tree");
});

test("CFG-32c: 8 reads on a core build; the radio is still judged by frequency, bandwidth and spreading factor", async () => {
  const remote = fakeRemote({ ...REPLIES, ver: "v1.19.0-lou-23 (Build: 20 Dec 2026)" });
  const r = await readOverMesh(guarded(remote), { contact: CONTACT, quick: true, radio: { ...RADIO, sf: 9 } });
  assert.deepEqual(remote.sent, QUICK.slice(0, 8));
  assert.equal(rowsOf(r).find((x) => x.key === "radio").verdict, "fault");
});

test("CFG-32c: no companion radio: the radio row is not in the quick check", async () => {
  const r = await readOverMesh(guarded(fakeRemote()), { contact: CONTACT, quick: true });
  assert.equal(r.readings.radio.state, NOT_QUICK);
});

test("CFG-32c: Read the rest after a quick check reads the full set, the radio too, and nothing twice", async () => {
  const first = await readOverMesh(guarded(fakeRemote()), { contact: CONTACT, quick: true, radio: RADIO });
  const remote = fakeRemote();
  const rest = await readOverMesh(guarded(remote), { from: first, contact: CONTACT });
  assert.equal(remote.sent.length, 23 - QUICK.length, "the rest, get radio among them; ver is not asked again");
  assert.ok(remote.sent.includes("get radio") && !remote.sent.includes("get tx") && !remote.sent.includes("ver"));
  assert.equal(rest.readings.radio.from, undefined);
  assert.equal(rest.readings.radio.value.cr, 8);
  assert.deepEqual(rest.unread, []);
  assert.equal(rest.quick, false);
});

test("CFG-32c: Mend's read back after a quick check stays quick", async () => {
  const first = await readOverMesh(guarded(fakeRemote()), { contact: CONTACT, quick: true, radio: RADIO });
  const { floodMax, ...readings } = first.readings;
  const remote = fakeRemote();
  const back = await readOverMesh(guarded(remote), { from: { ...first, readings }, quick: first.quick });
  assert.deepEqual(remote.sent, ["get flood.max.unscoped"]);
  assert.equal(back.readings.radio.from, "companion");
  assert.equal(back.readings.af.state, NOT_QUICK);
});

test("CFG-32c: Mend over the mesh after a quick check reads back only what it changed", async () => {
  const { mendOverMesh } = await import("../assets/js/configcheck/companion/remotemend.js");
  const before = await readOverMesh(guarded(fakeRemote()), { contact: CONTACT, quick: true, radio: RADIO });
  const remote = fakeRemote({ ...REPLIES, "set flood.max.unscoped 2": "OK" });
  const r = await mendOverMesh(guarded(remote), ["set flood.max.unscoped 2"], { rules: RULES, rows: rowsOf(before), before, changed: ["floodMax"] });
  assert.deepEqual(remote.sent, ["set flood.max.unscoped 2", "get flood.max.unscoped"]);
  assert.equal(r.read.quick, true);
});
