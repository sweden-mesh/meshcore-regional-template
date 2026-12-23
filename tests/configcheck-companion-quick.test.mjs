// CFG-43: the quick setup for a companion. A fake companion (configcheck-fakes.mjs companionAnswer) keeps what it
// is sent as the firmware keeps it (examples/companion_radio/MyMesh.cpp); no radio, nothing on the air.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { parseRules } from "../assets/js/configcheck/judge.js";
import { consoleLink, companionSerial, requestBluetooth } from "../assets/js/configcheck/transport.js";
import { readCompanion } from "../assets/js/configcheck/companion/reader.js";
import { toHex } from "../assets/js/configcheck/companion/frames.js";
import { quickItems, quickFrames, quickCompanion, quickAllowed, looksNew, newSignals, nameReady, isDefaultCompanionName,
  setAdvertLatLon, setOtherParams, setPathHashMode, roundPos, holdsQuick, setChannel, channelPlan, emptySlots } from "../assets/js/configcheck/companion/quick.js";
import { fakePort, companionFirmware, fakeBluetoothCompanion, fast } from "./configcheck-fakes.mjs";

const rules = parseRules(JSON.parse(readFileSync(new URL("./data/node-rules-vectors.json", import.meta.url), "utf8")).rules);
const jkp = rules.counties["06"];
// A companion as it comes from the flasher: named by its key, no position, no region, another radio, 1-byte path hash.
const fresh = () => ({ name: "01020304", lat: 0, lon: 0, scope: null, freq: 868.1, bw: 250, sf: 11, cr: 5, pathHash: 0, model: "Generic ESP32", tx: 20, telemetry: 0x15, manualAdd: 1, multiAcks: 1 });

async function usb(opts) {
  const port = consoleLink(fakePort(companionFirmware(opts)), fast);
  await port.open();
  const link = companionSerial(port, { timeoutMs: 500 });
  await link.open();
  return link;
}
const codes = (opts) => (opts.written ?? []).map((f) => f[0]);
const hex = (f) => toHex(f);

test("CFG-43: the new frames, byte for byte as MyMesh.cpp reads them", () => {
  assert.equal(hex(setAdvertLatLon(57.783, 14.162)), "0e" + "d8b27103" + "5018d800");
  assert.equal(hex(setAdvertLatLon(-33.5, -70.25)), "0e" + "a0d400fe" + "f011d0fb", "negative degrees as int32 LE");
  assert.equal(hex(setOtherParams({ manualAdd: 1, telemetry: 0x15, locPolicy: 1, multiAcks: 2 })), "2601150102");
  assert.equal(hex(setPathHashMode(2)), "3d0002");
});

test("CFG-43: looks new is two of three: the key's hex or NONAME, no position, no region", () => {
  const r = (self, scope) => ({ self: { state: "ok", value: { publicKey: "0102030405", lat: 0, lon: 0, ...self } }, scope });
  assert.deepEqual(newSignals(r({ name: "01020304" }, { state: "ok", value: { name: null } })), { name: true, position: true, scope: true });
  assert.ok(looksNew(r({ name: "NONAME", lat: 57 }, { state: "ok", value: { name: null } })));
  assert.ok(!looksNew(r({ name: "SE-JKP-Kompis" }, { state: "ok", value: { name: "se-jkp" } })), "one signal is not enough");
  assert.ok(!looksNew(r({ name: "SE-JKP-Kompis", lat: 57, lon: 14 }, { state: "ok", value: { name: "<auto>" } })), "learning is not unset");
  assert.ok(!newSignals(r({ name: "x" }, { state: "absent" })).scope, "no reading counts as neither");
  assert.ok(isDefaultCompanionName("01020304", "01020304aa") && isDefaultCompanionName("noname") && !isDefaultCompanionName("Kalle", "0102"));
});

test("CFG-43, CFG-45: a name is ready when not empty, not the fresh name, within 31 bytes; the prefix is never asked for", () => {
  assert.ok(nameReady("SE-JKP-Kalle"));
  assert.ok(nameReady("Kalle"), "no county prefix needed");
  assert.ok(nameReady("SE-JKP-"), "not even a name that is only the prefix is refused");
  for (const n of ["", " ", "NONAME", "01020304", "a\nb", "x".repeat(32)]) assert.ok(!nameReady(n, "0102030405"), n);
  assert.ok(nameReady("x".repeat(31)));
});

test("CFG-43: the command list for a fresh companion: name, radio, path hash, region; no power within the limit", async () => {
  const link = await usb(fresh());
  const { readings } = await readCompanion(link);
  const items = Object.fromEntries(quickItems(rules, readings, jkp, { name: "SE-JKP-Kalle" }).map((i) => [i.key, i]));
  assert.deepEqual(Object.keys(items), ["name", "radio", "pathHash", "tx", "scope"], "no position unless given; no password, Observer or Wi-Fi");
  assert.deepEqual(Object.fromEntries(Object.entries(items).map(([k, i]) => [k, i.state])), { name: "set", radio: "set", pathHash: "set", tx: "ok", scope: "set" });
  assert.equal(items.scope.value, "se-jkp");
  assert.equal(items.pathHash.value, 2);
  const frames = await quickFrames(rules, readings, jkp, { name: "SE-JKP-Kalle" });
  assert.deepEqual(frames.map((f) => f.key), ["name", "pathHash", "scope", "radio"], "the radio last");
  assert.deepEqual(frames.flatMap((f) => f.frames.map((x) => x[0])), [8, 61, 63, 11]);
});

test("CFG-43: a companion already on the guideline gets only its new name; an amplified board's power is lowered", async () => {
  const link = await usb({ pathHash: 2 });
  const { readings } = await readCompanion(link);
  const frames = await quickFrames(rules, readings, jkp, { name: "SE-JKP-Ny" });
  assert.deepEqual(frames.map((f) => [f.key, f.value]), [["name", "SE-JKP-Ny"], ["tx", 16]], "Heltec V4 at 22 dBm: lowered to 16, the rest already set");
  const same = await quickFrames(rules, readings, jkp, { name: "SE-JKP-Kompis" });
  assert.deepEqual(same.map((f) => f.key), ["tx"], "the same name is not written again");
});

test("CFG-43: the position, rounded to 3 decimals, also turns sharing on with the other bytes kept", async () => {
  const opts = fresh();
  const link = await usb(opts);
  const { readings } = await readCompanion(link);
  const frames = await quickFrames(rules, readings, jkp, { name: "SE-JKP-Kalle", pos: { lat: 57.78264, lon: 14.16179 } });
  const pos = frames.find((f) => f.key === "position");
  assert.deepEqual(pos.value, { lat: 57.783, lon: 14.162 });
  assert.deepEqual(pos.frames.map(hex), [hex(setAdvertLatLon(57.783, 14.162)), "2601150101"], "manual add 1, telemetry 0x15, share, acks 1");
  assert.equal(roundPos(14.1615), 14.162);
  const shared = await usb({ ...fresh(), locPolicy: 1 });
  const r2 = (await readCompanion(shared)).readings;
  const p2 = (await quickFrames(rules, r2, jkp, { name: "SE-JKP-Kalle", pos: { lat: 57.7, lon: 14.1 } })).find((f) => f.key === "position");
  assert.equal(p2.frames.length, 1, "already sharing: only the position");
  for (const bad of [{ lat: 0, lon: 0 }, { lat: 91, lon: 14 }, { lat: NaN, lon: 1 }, null]) {
    assert.ok(!quickItems(rules, readings, jkp, { name: "x", pos: bad }).some((i) => i.key === "position"), JSON.stringify(bad));
  }
});

test("CFG-43: what is not the guideline's is never written: the guard", async () => {
  const { readings } = await readCompanion(await usb(fresh()));
  assert.ok(!quickAllowed(rules, readings, jkp, { key: "radio", value: { freq: 868.1, bw: 250, sf: 11, cr: 5 } }));
  assert.ok(!quickAllowed(rules, readings, jkp, { key: "pathHash", value: 1 }));
  assert.ok(!quickAllowed(rules, readings, jkp, { key: "scope", value: "se-sth" }));
  assert.ok(!quickAllowed(rules, readings, jkp, { key: "tx", value: 30 }));
  assert.ok(!quickAllowed(rules, readings, jkp, { key: "name", value: "01020304" }));
  assert.ok(!quickAllowed(rules, readings, jkp, { key: "password", value: "x" }), "no other key passes");
  assert.ok(quickAllowed(rules, readings, jkp, { key: "scope", value: "se-jkp" }));
});

test("CFG-43: a lou companion learning its region, stock firmware without one or without path hash: left alone", async () => {
  const learning = (await readCompanion(await usb({ ...fresh(), scope: "<auto>" }))).readings;
  assert.equal(quickItems(rules, learning, jkp, { name: "x" }).find((i) => i.key === "scope").state, "learning");
  const old = (await readCompanion(await usb({ ...fresh(), old: true }))).readings;
  assert.equal(quickItems(rules, old, jkp, { name: "x" }).find((i) => i.key === "scope").state, "absent");
  // DEVICE_INFO before code 10 has no path hash byte
  const items = quickItems(rules, { ...old, device: { state: "ok", value: { code: 9, clientRepeat: false, pathHashMode: 0 } } }, jkp, { name: "x" });
  assert.equal(items.find((i) => i.key === "pathHash").state, "absent", "a byte before code 10 is not the path hash");
  const f = await quickFrames(rules, learning, jkp, { name: "SE-JKP-Kalle" });
  assert.ok(!f.some((x) => x.key === "scope"));
});

test("CFG-43: sent over USB and read back, each item ok", async () => {
  const opts = fresh();
  const link = await usb(opts);
  const { readings } = await readCompanion(link);
  const steps = [];
  const r = await quickCompanion(link, rules, readings, { county: jkp, name: "SE-JKP-Kalle", pos: { lat: 57.783, lon: 14.162 }, onProgress: (p) => steps.push(p.key ?? p.state) });
  assert.deepEqual(r.results.map((x) => [x.key, x.reply, x.back]), [["name", "ok", "ok"], ["pathHash", "ok", "ok"], ["scope", "ok", "ok"], ["position", "ok", "ok"], ["radio", "ok", "ok"]]);
  assert.deepEqual(steps, ["name", "pathHash", "scope", "position", "radio", "checking"]);
  assert.deepEqual(codes(opts), [8, 61, 63, 14, 38, 11]);
  assert.deepEqual([opts.name, opts.pathHash, opts.scope, opts.lat, opts.lon, opts.locPolicy, opts.freq, opts.sf], ["SE-JKP-Kalle", 2, "se-jkp", 57.783, 14.162, 1, 869.618, 8]);
  assert.equal(r.readings.self.value.name, "SE-JKP-Kalle", "the readings are the read-back's");
  assert.ok(!looksNew(r.readings));
});

test("CFG-43: sent over Bluetooth the same way; a refused or ignored write is said failed", async () => {
  const opts = { ...fresh(), refuse: [61] };
  const fake = fakeBluetoothCompanion(opts);
  const link = await requestBluetooth(fake.bluetooth, { timeoutMs: 500 });
  await link.open();
  const { readings } = await readCompanion(link);
  const r = await quickCompanion(link, rules, readings, { county: jkp, name: "SE-JKP-Blå" });
  const by = Object.fromEntries(r.results.map((x) => [x.key, x]));
  assert.equal(by.pathHash.reply, "error");
  assert.equal(by.pathHash.back, "failed");
  assert.equal(by.name.back, "ok");
  assert.equal(opts.name, "SE-JKP-Blå");
  assert.ok(fake.written.some((w) => w.startsWith("3d0002")));
  assert.ok(!holdsQuick(r.readings, "position", { lat: 57, lon: 14 }));
  const here = { lat: 57.783, lon: 14.162 };
  const at = (locPolicy) => ({ self: { state: "ok", value: { ...here, other: { multiAcks: 0, locPolicy, telemetry: 0, manualAdd: 0 } } } });
  assert.ok(holdsQuick(at(1), "position", here));
  assert.ok(!holdsQuick(at(0), "position", here), "the position kept but not shared: failed");
});

test("CFG-43: nothing to change sends nothing and reads nothing", async () => {
  const opts = { pathHash: 2, model: "Generic ESP32" }, frames = [];
  const port = consoleLink(fakePort(companionFirmware(opts, frames)), fast);
  await port.open();
  const link = companionSerial(port, { timeoutMs: 500 });
  await link.open();
  const { readings } = await readCompanion(link);
  const before = frames.length;
  const r = await quickCompanion(link, rules, readings, { county: jkp, name: "SE-JKP-Kompis" });
  assert.deepEqual(r.results, []);
  assert.deepEqual(codes(opts), []);
  assert.equal(frames.length, before, "not even a read-back");
});

// CFG-44: the region's channels, on a tick (operator 2026-12-23). The names come from the page's county data
// (data-channels); here the shape the shortcode builds for Jönköping: its chat channel, then its test channel.
const region = ["#jonkoping", "#test-se-jkp"];
const sha = (s) => createHash("sha256").update(s).digest().subarray(0, 16).toString("hex");

test("CFG-44: the channel frame, byte for byte as MyMesh.cpp reads it: index, name in 32, SHA-256(name)[0:16]", async () => {
  const f = await setChannel(3, "#jonkoping");
  assert.equal(f.length, 2 + 32 + 16);
  assert.equal(hex(f.subarray(0, 2)), "2003");
  assert.equal(Buffer.from(f.subarray(2, 12)).toString(), "#jonkoping");
  assert.ok(f.subarray(12, 34).every((b) => b === 0));
  assert.equal(hex(f.subarray(34)), sha("#jonkoping"), "the hashtag key, '#' included");
});

test("CFG-44: the box off sends no channel frame", async () => {
  const opts = fresh();
  const link = await usb(opts);
  const { readings } = await readCompanion(link);
  assert.ok(!quickItems(rules, readings, jkp, { name: "Kalle" }).some((i) => i.key === "channel"));
  await quickCompanion(link, rules, readings, { county: jkp, name: "Kalle" });
  assert.ok(!codes(opts).includes(32));
  await quickCompanion(link, rules, (await readCompanion(link)).readings, { county: jkp, name: "Kalle2", channels: [] });
  assert.ok(!codes(opts).includes(32), "an empty list is the box off");
});

test("CFG-44: the box on fills only the empty slots, the lowest first, and skips a channel already there", async () => {
  // Slots: 0 Public, 1 empty, 2 #test-se-jkp, 3 empty, ... 8 slots.
  const opts = { ...fresh(), channels: ["Public", "", "#test-se-jkp"] };
  const link = await usb(opts);
  const { readings } = await readCompanion(link);
  assert.deepEqual(emptySlots(readings), [1, 3, 4, 5, 6, 7]);
  assert.deepEqual(channelPlan(readings, region), { add: [{ slot: 1, name: "#jonkoping" }], have: ["#test-se-jkp"], noRoom: [] });
  const r = await quickCompanion(link, rules, readings, { county: jkp, name: "Kalle", channels: region });
  assert.deepEqual(r.results.filter((x) => x.key === "channel").map((x) => [x.value.slot, x.value.name, x.reply, x.back]), [[1, "#jonkoping", "ok", "ok"]]);
  assert.deepEqual(opts.written.filter((w) => w[0] === 32).map((w) => w[1]), [1]);
  assert.equal(Buffer.from(opts.secrets[1]).toString("hex"), sha("#jonkoping"));
  assert.deepEqual(opts.channels.slice(0, 3), ["Public", "#jonkoping", "#test-se-jkp"], "the read-back holds it");
  assert.ok(r.readings.channels.value.some((c) => c.index === 1 && c.name === "#jonkoping"));
});

test("CFG-44: an occupied slot is never overwritten: full, unread, or not read that far", async () => {
  const full = { ...fresh(), maxChannels: 3, channels: ["Public", "#a", "#b"] };
  const link = await usb(full);
  const { readings } = await readCompanion(link);
  assert.deepEqual(channelPlan(readings, region), { add: [], have: [], noRoom: ["#jonkoping", "#test-se-jkp"] });
  await quickCompanion(link, rules, readings, { county: jkp, name: "Kalle", channels: region });
  assert.ok(!codes(full).includes(32));
  assert.deepEqual(full.channels, ["Public", "#a", "#b"]);
  // The guard at the write: a slot the companion has, a slot past the max or never read, a slot when the read failed.
  const ok = { slot: 1, name: "#jonkoping" };
  const r2 = (channels, extra = {}) => ({ device: { state: "ok", value: { maxChannels: 8 } }, channels: { state: "ok", value: channels, slots: 8, ...extra } });
  assert.ok(quickAllowed(rules, r2([{ index: 0, name: "Public" }]), jkp, { key: "channel", value: ok }));
  assert.ok(!quickAllowed(rules, r2([{ index: 1, name: "Mine" }]), jkp, { key: "channel", value: ok }), "occupied");
  assert.ok(!quickAllowed(rules, r2([], { slots: 1 }), jkp, { key: "channel", value: ok }), "not read that far");
  assert.ok(!quickAllowed(rules, r2([]), jkp, { key: "channel", value: { slot: 8, name: "#x" } }), "past the max");
  assert.ok(!quickAllowed(rules, { device: { state: "ok", value: { maxChannels: 8 } }, channels: { state: "unreadable" } }, jkp, { key: "channel", value: ok }), "not read");
  assert.ok(!quickAllowed(rules, { device: { state: "unreadable" }, channels: { state: "ok", value: [], slots: 1 } }, jkp, { key: "channel", value: { slot: 0, name: "#x" } }), "no max");
  assert.ok(!quickAllowed(rules, r2([]), jkp, { key: "channel", value: { slot: 1, name: "Public" } }), "only hashtag channels");
  assert.deepEqual(channelPlan(r2([{ index: 1, name: "Mine" }]), ["#x", "#y"]).add, [{ slot: 0, name: "#x" }, { slot: 2, name: "#y" }]);
});
