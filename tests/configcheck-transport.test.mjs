// CFG-29a: one link for a repeater's console and a companion, over USB or Bluetooth. Fake ports and a fake
// Bluetooth device (configcheck-fakes.mjs), no radio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { consoleLink, companionSerial, requestUsb, requestBluetooth, serialAvailable, bluetoothAvailable } from "../assets/js/configcheck/transport.js";
import { appStart, serialFrame, NUS, toHex } from "../assets/js/configcheck/companion/frames.js";
import { releaseWhenIdle } from "../assets/js/configcheck/idle.js";
import { fakePort, consoleDevice, companionDevice, fakeBluetooth, SELF_INFO, fast } from "./configcheck-fakes.mjs";

test("CFG-29a: what the browser offers", () => {
  assert.equal(serialAvailable({ serial: { requestPort() {} } }), true);
  assert.equal(serialAvailable({}), false);
  assert.equal(bluetoothAvailable({ bluetooth: { requestDevice() {} } }), true);
  assert.equal(bluetoothAvailable({}), false);
  assert.equal(bluetoothAvailable(undefined), false);
});

test("CFG-29a: the console link is the repeater console as before: a line out, its reply back", async () => {
  const port = fakePort(consoleDevice((l) => (l === "ver" ? "v1.19.0" : "")));
  const link = await requestUsb({ requestPort: async () => port });
  Object.assign(link, fast);
  assert.equal(link.kind, "console");
  assert.equal(link.road, "usb");
  await link.open();
  assert.equal(await link.send("ver"), "v1.19.0");
  assert.equal(new TextDecoder().decode(port.log.written.at(-1)), "ver\r");
  assert.deepEqual(port.log.baud, [115200]);
  await link.close();
  await assert.rejects(requestUsb(undefined), /no-web-serial/);
});

test("CFG-29a: a companion over USB: framed out, the answer deframed, pushes left aside", async () => {
  const frames = [];
  const port = fakePort(companionDevice(frames));
  const link = companionSerial(consoleLink(port, fast), { timeoutMs: 500 });
  const pushes = [];
  link.onPush = (f) => pushes.push(toHex(f));
  assert.equal(link.kind, "companion");
  assert.equal(link.road, "usb");
  await link.open();
  const got = await link.send(appStart("x"));
  assert.equal(toHex(got), toHex(SELF_INFO));
  assert.deepEqual(pushes, ["8801"], "a push is not an answer");
  assert.equal(toHex(port.log.written[0]), toHex(serialFrame(appStart("x"))));
  assert.deepEqual(port.log.baud, [115200]);
  assert.deepEqual(toHex(await link.send(Uint8Array.of(4))), "00");
  assert.deepEqual(frames, [toHex(appStart("x")), "04"]);
});

test("CFG-29a: a companion over USB that never answers times out, and the link can be used again", async () => {
  const port = fakePort(() => {});
  const link = companionSerial(consoleLink(port, fast), { timeoutMs: 40 });
  await link.open();
  await assert.rejects(link.send(Uint8Array.of(1)), /timeout/);
  assert.equal(link.busy, false);
  await assert.rejects(link.send(Uint8Array.of(1)), /timeout/);
});

test("CFG-29a: one command at a time", async () => {
  const link = companionSerial(consoleLink(fakePort(() => {}), fast), { timeoutMs: 40 });
  await link.open();
  const first = link.send(Uint8Array.of(1));
  await assert.rejects(link.send(Uint8Array.of(1)), /busy/);
  await assert.rejects(first, /timeout/);
});

test("CFG-29a: a companion over Bluetooth: one write a frame, one notification a frame", async () => {
  const f = fakeBluetooth();
  const link = await requestBluetooth(f.bluetooth, { timeoutMs: 500 });
  assert.deepEqual(f.log.asked.optionalServices, [NUS.service]);
  assert.equal(link.kind, "companion");
  assert.equal(link.road, "bluetooth");
  await link.open();
  assert.equal(toHex(await link.send(appStart("x"))), toHex(SELF_INFO));
  assert.deepEqual(f.log.written, [toHex(appStart("x"))], "no serial framing over Bluetooth");
  await link.close();
  assert.equal(f.log.disconnects, 1);
  await assert.rejects(requestBluetooth(undefined), /no-web-bluetooth/);
});

// The idle release (CFG-30) on every link, with the real ports' fakes and a timer fired by hand.
function handTimers() {
  let pending = null;
  return { timers: { set: (fn) => (pending = fn), clear: () => { pending = null; } }, fire: async () => { const fn = pending; pending = null; await fn?.(); } };
}

test("CFG-29a: the idle release lets a USB companion's port go and opens it again for the next command", async () => {
  const port = fakePort(companionDevice());
  const link = companionSerial(consoleLink(port, fast), { timeoutMs: 500 });
  await link.open();
  const h = handTimers();
  let released = 0;
  releaseWhenIdle(link, 1000, () => released++, h.timers);
  await h.fire();
  assert.equal(released, 1);
  assert.equal(port.log.closes, 1);
  assert.equal(toHex(await link.send(Uint8Array.of(4))), "00");
  assert.equal(port.log.opens, 2, "the same port, opened again");
});

test("CFG-29a: the idle release lets a Bluetooth companion go and connects again for the next command", async () => {
  const f = fakeBluetooth();
  const link = await requestBluetooth(f.bluetooth, { timeoutMs: 500 });
  await link.open();
  const h = handTimers();
  releaseWhenIdle(link, 1000, () => {}, h.timers);
  await h.fire();
  assert.equal(f.log.disconnects, 1);
  assert.equal(toHex(await link.send(appStart("x"))), toHex(SELF_INFO));
  assert.equal(f.log.connects, 2);
});

test("CFG-29a: the idle release on the console link, as before", async () => {
  const port = fakePort(consoleDevice(() => "OK"));
  const link = consoleLink(port, fast);
  await link.open();
  const h = handTimers();
  releaseWhenIdle(link, 1000, () => {}, h.timers);
  await h.fire();
  assert.equal(await link.send("get name"), "OK");
  assert.deepEqual([port.log.opens, port.log.closes], [2, 1]);
});

