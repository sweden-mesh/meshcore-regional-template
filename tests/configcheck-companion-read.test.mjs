// CFG-29c: reading a companion. Fake companions answer the firmware's own frame layouts
// (configcheck-fakes.mjs companionFrames, from examples/companion_radio/MyMesh.cpp), over USB and Bluetooth;
// no radio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { consoleLink, companionSerial, requestBluetooth } from "../assets/js/configcheck/transport.js";
import { detectUsb, probeAgain } from "../assets/js/configcheck/detect.js";
import { readCompanion, parseSelfInfo, parseDeviceInfo, parseChannel, parseFloodScope, masked, rawFrames, deviceQuery, getChannel, getDefaultFloodScope } from "../assets/js/configcheck/companion/reader.js";
import { toHex } from "../assets/js/configcheck/companion/frames.js";
import { fakePort, consoleDevice, companionFrames, companionFirmware, fakeBluetoothCompanion, SECRET, PIN, SCOPE_KEY, fast } from "./configcheck-fakes.mjs";

const hex = (a) => toHex(Uint8Array.from(a));
const pinHex = hex([PIN & 0xff, (PIN >> 8) & 0xff, (PIN >> 16) & 0xff, PIN >>> 24]);

test("CFG-29c: the commands, byte for byte as the firmware takes them", () => {
  assert.equal(toHex(deviceQuery()), "1603");
  assert.equal(toHex(getChannel(1)), "1f01");
  assert.equal(toHex(getDefaultFloodScope()), "40");
});

test("CFG-29c: SELF_INFO: name, key, radio, power, position", () => {
  const s = parseSelfInfo(companionFrames().selfInfo());
  assert.equal(s.name, "SE-JKP-Kompis");
  assert.equal(s.publicKey, hex(Array.from({ length: 32 }, (_, i) => i + 1)));
  assert.deepEqual(s.radio, { freq: 869.618, bw: 62.5, sf: 8, cr: 8 });
  assert.equal(s.tx, 22);
  assert.equal(s.maxTx, 30);
  assert.equal(s.lat, 57.7826);
  assert.equal(s.lon, 14.1618);
  assert.equal(s.type, 1);
  const west = parseSelfInfo(companionFrames({ lat: -33.5, lon: -70.25 }).selfInfo());
  assert.deepEqual([west.lat, west.lon], [-33.5, -70.25], "signed");
  assert.equal(parseSelfInfo(Uint8Array.of(13, 1)), null);
});

test("CFG-29c: DEVICE_INFO: firmware, build, board, channel slots; the PIN is not read", () => {
  const d = parseDeviceInfo(companionFrames().deviceInfo());
  assert.deepEqual(d, { code: 14, maxContacts: 350, maxChannels: 8, build: "3 Dec 2026", model: "Heltec V4", version: "v1.19.0", clientRepeat: false, pathHashMode: 0 });
  assert.ok(!JSON.stringify(d).includes(String(PIN)));
  assert.deepEqual(parseDeviceInfo(Uint8Array.of(13, 2)), { code: 2 }, "a firmware before code 3 says only its code");
});

test("CFG-29c: CHANNEL_INFO: the name only, never the secret", () => {
  const c = parseChannel(companionFrames().channel(1));
  assert.deepEqual(c, { index: 1, name: "#test-se-jkp" });
  assert.equal(parseChannel(companionFrames().channel(5)).name, "", "an empty slot");
  assert.equal(parseChannel(Uint8Array.of(1, 2)), null);
});

test("CFG-29c: DEFAULT_FLOOD_SCOPE: none, pinned, learning, stock without the state byte; the key is not read", () => {
  assert.deepEqual(parseFloodScope(companionFrames({ scope: null }).scope()), { name: null });
  assert.deepEqual(parseFloodScope(companionFrames().scope()), { name: "se-jkp", learning: false });
  assert.deepEqual(parseFloodScope(companionFrames({ scope: "se", learning: true }).scope()), { name: "se", learning: true });
  assert.deepEqual(parseFloodScope(companionFrames({ scope: "<auto>", learning: true }).scope()), { name: "<auto>", learning: true });
  assert.deepEqual(parseFloodScope(companionFrames({ stock: true }).scope()), { name: "se-jkp" });
});

test("CFG-29c: the raw log blanks the channel secret, the PIN and the scope key", () => {
  const f = companionFrames();
  const ch = rawFrames(getChannel(1), f.channel(1), "dold");
  assert.ok(!ch.includes(hex(SECRET).slice(0, 8)), ch);
  assert.match(ch, /^> 1f01\n< 1201[0-9a-f]{64}\[dold\]$/);
  const dev = rawFrames(deviceQuery(), f.deviceInfo());
  assert.ok(!dev.includes(pinHex), dev);
  assert.match(dev, /^> 1603\n< 0d0eaf08\[hidden\]/);
  assert.ok(!rawFrames(getDefaultFloodScope(), f.scope()).includes(hex(SCOPE_KEY).slice(0, 8)));
  assert.equal(rawFrames(getChannel(0), null), "> 1f00");
  assert.deepEqual(masked(Uint8Array.of(5, 1, 2)), [5, 1, 2], "other frames untouched");
});

async function usbCompanion(opts, frames = []) {
  const usb = consoleLink(fakePort(companionFirmware(opts, frames)), fast);
  await usb.open();
  return { usb, frames };
}

test("CFG-29c: a lou companion over USB: everything read, empty slots skipped, the detection's SELF_INFO reused", async () => {
  const { usb, frames } = await usbCompanion({ channels: ["Public", "", "#test-se-jkp"] });
  const found = await detectUsb(usb, { probeMs: 300 });
  assert.equal(found.kind, "companion");
  const steps = [];
  const { readings } = await readCompanion(found.link, { selfInfo: found.frame, onProgress: (k) => steps.push(k) });
  assert.equal(readings.self.state, "ok");
  assert.equal(readings.self.value.name, "SE-JKP-Kompis");
  assert.equal(readings.device.value.version, "v1.19.0");
  assert.equal(readings.device.value.model, "Heltec V4");
  assert.deepEqual(readings.channels, { state: "ok", value: [{ index: 0, name: "Public" }, { index: 2, name: "#test-se-jkp" }], slots: 8 });
  assert.deepEqual(readings.scope, { state: "ok", value: { name: "se-jkp", learning: false } });
  assert.equal(frames.filter((f) => f.startsWith("01")).length, 1, "APP_START once");
  assert.equal(frames.filter((f) => f.startsWith("1f")).length, 8, "every slot up to DEVICE_INFO's max");
  assert.ok(!steps.includes("self"));
  assert.ok(!JSON.stringify(readings).includes("a0a1a2"), "no secret in the readings");
});

test("CFG-29c: a stock companion without the default scope command: the scope is not supported, the rest read", async () => {
  const { usb } = await usbCompanion({ old: true, maxChannels: 1, channels: ["Public"] });
  const link = companionSerial(usb, { timeoutMs: 500 });
  await link.open();
  const { readings } = await readCompanion(link);
  assert.deepEqual(readings.scope, { state: "absent" });
  assert.equal(readings.self.state, "ok", "SELF_INFO asked when detection did not");
  assert.deepEqual(readings.channels.value, [{ index: 0, name: "Public" }]);
});

test("CFG-29c: a companion that answers nothing but SELF_INFO: unreadable, and the read ends", async () => {
  const usb = consoleLink(fakePort(companionFirmware({})), fast);
  await usb.open();
  const link = companionSerial(usb, { timeoutMs: 40 });
  await link.open();
  const write = usb.writer.write.bind(usb.writer);
  let n = 0;
  usb.writer.write = (b) => (n++ === 0 ? write(b) : Promise.resolve());
  const { readings } = await readCompanion(link);
  assert.equal(readings.self.state, "ok");
  assert.deepEqual([readings.device.state, readings.channels.state, readings.scope.state], ["unreadable", "unreadable", "unreadable"]);
});

test("CFG-29c: over Bluetooth: read, and the raw exchange reaches the page with the bytes", async () => {
  const f = fakeBluetoothCompanion({ scope: "<auto>", learning: true });
  const link = await requestBluetooth(f.bluetooth, { timeoutMs: 500 });
  const log = [];
  link.onExchange = (sent, got) => log.push(rawFrames(sent, got));
  await link.open();
  const { readings } = await readCompanion(link);
  assert.equal(readings.self.value.name, "SE-JKP-Kompis");
  assert.deepEqual(readings.scope.value, { name: "<auto>", learning: true });
  assert.equal(f.written[0].slice(0, 4), "0103");
  assert.ok(log.length >= 11 && !log.join("\n").includes(hex(SECRET).slice(0, 8)) && !log.join("\n").includes(pinHex));
  await link.close();
});

test("CFG-29c: a Bluetooth companion that drops the link: the waiting command fails at once, the page is told", async () => {
  const f = fakeBluetoothCompanion({ dropAfter: 2 });
  const link = await requestBluetooth(f.bluetooth, { timeoutMs: 5000 });
  let gone = 0;
  link.onGone = () => gone++;
  await link.open();
  const started = Date.now();
  await assert.rejects(readCompanion(link), /disconnected/);
  assert.ok(Date.now() - started < 1000, "not the 5 s timeout");
  assert.equal(gone, 1);
  assert.equal(link.busy, false);
});

test("CFG-29c: the page's own close is no drop", async () => {
  const f = fakeBluetoothCompanion({});
  const link = await requestBluetooth(f.bluetooth, { timeoutMs: 500 });
  let gone = 0;
  link.onGone = () => gone++;
  await link.open();
  await link.close();
  assert.equal(gone, 0);
});

test("CFG-29c: an ESP32-S3 companion that restarted when the port opened: missed by the first probe, found by the retry", async () => {
  const frames = [];
  const { usb } = await usbCompanion({ bootMs: 250 }, frames);
  const first = await detectUsb(usb, { probeMs: 60, clearMs: 60 });
  assert.equal(first.kind, "repeater", "the first probe misses it");
  const again = await probeAgain(usb, { withinMs: 1500, everyMs: 100 });
  assert.equal(again.kind, "companion");
  assert.equal(parseSelfInfo(again.frame).name, "SE-JKP-Kompis");
  const { readings } = await readCompanion(again.link, { selfInfo: again.frame });
  assert.equal(readings.device.state, "ok");
});

test("CFG-29c: the retry on a repeater that stays silent gives up in time; a console never gets a companion link", async () => {
  const usb = consoleLink(fakePort(consoleDevice(() => "")), fast);
  await usb.open();
  const started = Date.now();
  const r = await probeAgain(usb, { withinMs: 200, everyMs: 50 });
  assert.equal(r.kind, "repeater");
  assert.equal(r.link, usb);
  assert.equal(usb.onBytes, null);
  assert.ok(Date.now() - started < 1000);
});

test("CFG-29c: the retry follows a port that went away to the same device opened again", async () => {
  const dead = consoleLink(fakePort(() => {}), fast);
  await dead.open();
  dead.writer = { write: async () => { throw new Error("NetworkError: The device has been lost."); } };
  const back = consoleLink(fakePort(companionFirmware({})), fast);
  let reopened = 0;
  const r = await probeAgain(dead, { withinMs: 1500, everyMs: 200, reopen: async () => { reopened++; await back.open(); return back; } });
  assert.equal(reopened, 1);
  assert.equal(r.kind, "companion");
});
