// CFG-29b: what the page decides is at the other end, a repeater's console or a companion. Fake ports
// (configcheck-fakes.mjs), no radio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { consoleLink } from "../assets/js/configcheck/transport.js";
import { deviceKind, detectUsb, APP_NAME } from "../assets/js/configcheck/detect.js";
import { appStart, toHex } from "../assets/js/configcheck/companion/frames.js";
import { fakePort, consoleDevice, companionDevice, SELF_INFO, fast } from "./configcheck-fakes.mjs";

test("CFG-29b: the decision", () => {
  assert.equal(deviceKind({ road: "bluetooth", frames: [] }), "companion", "Bluetooth: always a companion");
  assert.equal(deviceKind({ road: "bluetooth", frames: null }), "companion");
  assert.equal(deviceKind({ road: "usb", frames: [SELF_INFO] }), "companion");
  assert.equal(deviceKind({ road: "usb", frames: [] }), "repeater", "USB, no frame: a console");
  assert.equal(deviceKind({ road: "usb", frames: null }), "repeater");
  assert.equal(deviceKind({ road: "usb", frames: [Uint8Array.of(0)] }), "repeater", "an answer that is no SELF_INFO");
  assert.equal(deviceKind({ road: "usb", frames: [SELF_INFO.subarray(0, 20)] }), "repeater", "a SELF_INFO too short to be one");
});

test("CFG-29b: APP_START's length byte is no line end and no erase on a console", () => {
  const len = appStart(APP_NAME).length;
  assert.ok(![8, 10, 13, 0x7f].includes(len), String(len));
});

test("CFG-29b: over USB a companion answers APP_START and the page keeps a companion link on the same port", async () => {
  const frames = [];
  const port = fakePort(companionDevice(frames));
  const usb = consoleLink(port, fast);
  await usb.open();
  const r = await detectUsb(usb, { probeMs: 300 });
  assert.equal(r.kind, "companion");
  assert.equal(r.link.kind, "companion");
  assert.equal(r.selfInfo.name, "Kompis");
  assert.equal(port.log.opens, 1, "opened once");
  assert.deepEqual(frames, [toHex(appStart(APP_NAME))]);
});

test("CFG-29b: over USB a console does not answer: a repeater, its line ended, and `ver` gets its own reply", async () => {
  const lines = [];
  const port = fakePort(consoleDevice((l) => (l === "ver" ? "v1.19.0-lou-23" : l ? "Unknown command" : ""), lines));
  const usb = consoleLink(port, fast);
  await usb.open();
  const r = await detectUsb(usb, { probeMs: 80, clearMs: 300 });
  assert.equal(r.kind, "repeater");
  assert.equal(r.link, usb, "the console link itself");
  assert.equal(usb.onBytes, null);
  assert.equal(usb.timeoutMs, fast.timeoutMs, "the console's own timeout back");
  assert.equal(await usb.send("ver"), "v1.19.0-lou-23");
  assert.deepEqual(lines, [`      ${APP_NAME}`.replace(/^/, "<"), "ver"], "the probe's printable part on one line, ended, then ver");
  assert.equal(port.log.opens, 1, "opened once");
});

test("CFG-29b: a silent port: a repeater, and the detection does not hang", async () => {
  const port = fakePort(() => {});
  const usb = consoleLink(port, fast);
  await usb.open();
  const r = await detectUsb(usb, { probeMs: 50, clearMs: 100 });
  assert.equal(r.kind, "repeater");
  await assert.rejects(usb.send("ver"), /timeout/);
});
