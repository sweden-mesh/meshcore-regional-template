// CFG-29e: Mend for a companion. A fake companion (configcheck-fakes.mjs companionAnswer) keeps what it is
// sent as the firmware keeps it (examples/companion_radio/MyMesh.cpp); no radio, nothing on the air.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { parseRules } from "../assets/js/configcheck/judge.js";
import { consoleLink, companionSerial, requestBluetooth } from "../assets/js/configcheck/transport.js";
import { readCompanion } from "../assets/js/configcheck/companion/reader.js";
import { toHex } from "../assets/js/configcheck/companion/frames.js";
import { mendRows, mendCompanion, allowed, setAdvertName, setTxPower, setRadioParams, setDefaultFloodScope, scopeKey } from "../assets/js/configcheck/companion/mend.js";
import { fakePort, companionFirmware, fakeBluetoothCompanion, fast } from "./configcheck-fakes.mjs";

const rules = parseRules(JSON.parse(readFileSync(new URL("./data/node-rules-vectors.json", import.meta.url), "utf8")).rules);
const jkp = rules.counties["06"];
const wrong = { name: "Kompis", tx: 23, model: "Generic ESP32", freq: 868.1, bw: 250, sf: 11, cr: 5, scope: "se" };

async function usb(opts) {
  const port = consoleLink(fakePort(companionFirmware(opts)), fast);
  await port.open();
  const link = companionSerial(port, { timeoutMs: 500 });
  await link.open();
  return link;
}
const codes = (opts) => (opts.written ?? []).map((f) => f[0]);

test("CFG-29e: the frames, byte for byte as MyMesh.cpp reads them", async () => {
  assert.equal(toHex(setAdvertName("SE-JKP-Kompis")), `08${Buffer.from("SE-JKP-Kompis").toString("hex")}`);
  assert.equal(toHex(setTxPower(16)), "0c10");
  assert.equal(toHex(setRadioParams(rules.radio)), "0b" + "f2440d00" + "24f40000" + "0808");
  assert.equal(toHex(setRadioParams(rules.radio, true)), "0bf2440d0024f40000080801", "the client-repeat byte kept");
  const s = await setDefaultFloodScope("se-jkp");
  assert.equal(s.length, 1 + 31 + 16);
  assert.equal(s[0], 63);
  assert.equal(Buffer.from(s.subarray(1, 7)).toString(), "se-jkp");
  assert.ok(s.subarray(7, 32).every((b) => b === 0));
  const want = createHash("sha256").update("#se-jkp").digest().subarray(0, 16);
  assert.equal(toHex(await scopeKey("se-jkp")), want.toString("hex"), "the hashtag region's key");
});

test("CFG-29e: faults ticked, advice offered but not ticked, right rows not offered", async () => {
  const link = await usb({ ...wrong, tx: 22, model: "Heltec V4" });
  const { readings } = await readCompanion(link);
  const rows = Object.fromEntries(mendRows(rules, readings, jkp).map((r) => [r.key, r]));
  assert.deepEqual(Object.keys(rows).sort(), ["name", "radio", "scope", "tx"]);
  assert.deepEqual([rows.radio.ticked, rows.scope.ticked, rows.tx.ticked, rows.name.ticked], [true, true, false, false]);
  assert.equal(rows.tx.value, 16);
  assert.equal(rows.name.value, "SE-JKP-Kompis");
  assert.equal(rows.scope.value, "se-jkp");
  const fine = await usb({ model: "Generic ESP32" });
  assert.deepEqual(mendRows(rules, (await readCompanion(fine)).readings), []);
});

test("CFG-29e: each ticked row written and read back ok, over USB", async () => {
  const opts = { ...wrong };
  const link = await usb(opts);
  const { readings } = await readCompanion(link);
  const steps = [];
  const r = await mendCompanion(link, rules, readings, { picked: jkp, ticks: { name: true }, onProgress: (p) => steps.push(p.key ?? p.state) });
  assert.deepEqual(r.results.map((x) => [x.key, x.reply, x.back]), [["name", "ok", "ok"], ["tx", "ok", "ok"], ["scope", "ok", "ok"], ["radio", "ok", "ok"]]);
  assert.deepEqual(steps, ["name", "tx", "scope", "radio", "checking"]);
  assert.deepEqual(codes(opts), [8, 12, 63, 11], "the radio last");
  assert.deepEqual([opts.name, opts.tx, opts.scope, opts.freq, opts.bw, opts.sf, opts.cr], ["SE-JKP-Kompis", 22, "se-jkp", 869.618, 62.5, 8, 8]);
  assert.equal(opts.written.at(-1).length, 12, "the client-repeat byte DEVICE_INFO read is sent along");
  assert.equal(r.readings.self.value.name, "SE-JKP-Kompis", "the readings are the read-back's");
});

test("CFG-29e: unticked rows are not written", async () => {
  const opts = { ...wrong };
  const link = await usb(opts);
  const { readings } = await readCompanion(link);
  const r = await mendCompanion(link, rules, readings, { picked: jkp, ticks: { radio: false, scope: false } });
  assert.deepEqual(codes(opts), [12]);
  assert.deepEqual(r.results.map((x) => x.key), ["tx"]);
  assert.equal(opts.freq, 868.1);
  const none = { ...wrong };
  const l2 = await usb(none);
  const r2 = await mendCompanion(l2, rules, (await readCompanion(l2)).readings, { picked: jkp, ticks: { radio: false, scope: false, tx: false } });
  assert.deepEqual([codes(none), r2.results], [[], []], "nothing ticked: nothing sent, nothing read again");
});

test("CFG-29e: read-back failed where the companion refused or did not keep a value, over Bluetooth", async () => {
  const f = fakeBluetoothCompanion({ ...wrong, refuse: [11], ignore: [12] });
  const link = await requestBluetooth(f.bluetooth, { timeoutMs: 500 });
  await link.open();
  const { readings } = await readCompanion(link);
  const r = await mendCompanion(link, rules, readings, { picked: jkp });
  assert.deepEqual(r.results.map((x) => [x.key, x.reply, x.back]), [["tx", "ok", "failed"], ["scope", "ok", "ok"], ["radio", "error", "failed"]]);
});

test("CFG-29e: the guard: nothing outside the county rule is written", async () => {
  const link = await usb({ ...wrong, tx: 22, model: "Heltec V4" });
  const { readings } = await readCompanion(link);
  assert.ok(allowed(rules, readings, jkp, "tx", 16));
  assert.ok(!allowed(rules, readings, jkp, "tx", 17), "above the amplified board's value");
  assert.ok(!allowed(rules, readings, jkp, "tx", 0));
  assert.ok(!allowed(rules, readings, jkp, "radio", { ...rules.radio, sf: 9 }));
  assert.ok(!allowed(rules, readings, jkp, "name", "Kompis"));
  assert.ok(!allowed(rules, readings, jkp, "name", `SE-JKP-${"x".repeat(30)}`), "past 31 bytes");
  assert.ok(!allowed(rules, readings, jkp, "scope", "se"));
  assert.ok(!allowed(rules, readings, null, "scope", "se-jkp"), "no county: no region written");
  assert.ok(!allowed(rules, readings, jkp, "position", 1));
  // A suggestion past the firmware's 31 bytes (31 characters, but å is two bytes) is not offered.
  const long = await usb({ ...wrong, name: "å".repeat(28) });
  assert.ok(!mendRows(rules, (await readCompanion(long)).readings, jkp).some((r) => r.key === "name"));
  // No county at all: neither the name nor the region is offered.
  assert.deepEqual(mendRows(rules, readings).map((r) => r.key).sort(), ["radio", "tx"]);
});
