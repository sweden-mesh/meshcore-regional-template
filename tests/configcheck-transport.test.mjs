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


// UX-SV-26: the disabled Bluetooth button's reason, by browser.
import { bluetoothBlocked, browserName, bluetoothWhy } from "../assets/js/configcheck/transport.js";
import { readFileSync } from "node:fs";
const strings = (f) => Object.fromEntries([...readFileSync(new URL(`../i18n/${f}`, import.meta.url), "utf8").matchAll(/^\[(cc_ble[a-z]*)\]\nother = "([^"]*)"$/gm)].map((m) => [m[1], m[2]]));
const UA = {
  firefox: "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
  safari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15",
  chrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1",
  iphoneFirefox: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15",
  iphoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
};

test("UX-SV-26: the browser by its user agent", () => {
  assert.equal(browserName(UA.firefox), "Firefox");
  assert.equal(browserName(UA.safari), "Safari");
  assert.equal(browserName(UA.safari, 5), "ios", "an iPad asking for the desktop page");
  assert.equal(browserName(UA.chrome), "");
  assert.equal(browserName(UA.edge), "");
  for (const k of ["iphone", "iphoneFirefox", "iphoneChrome"]) assert.equal(browserName(UA[k]), "ios", k);
  assert.equal(browserName("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36"), "");
  assert.equal(browserName(undefined), "");
});

test("UX-SV-26, CFG-34: what stands in the way of Bluetooth", async () => {
  assert.equal(await bluetoothBlocked({}), "missing");
  assert.equal(await bluetoothBlocked(undefined), "missing");
  assert.equal(await bluetoothBlocked({ bluetooth: { requestDevice() {} } }), "", "no getAvailability: try");
  assert.equal(await bluetoothBlocked({ bluetooth: { requestDevice() {}, getAvailability: async () => true } }), "");
  assert.equal(await bluetoothBlocked({ bluetooth: { requestDevice() {}, getAvailability: async () => false } }), "off");
  assert.equal(await bluetoothBlocked({ bluetooth: { requestDevice() {}, getAvailability: async () => { throw new Error("x"); } } }), "");
});

test("CFG-34: the warning says to try anyway and what to check, sv and en", () => {
  for (const [lang, windows] of [["sv", /Windows .*Inställningar, Sekretess och säkerhet/], ["en", /Windows .*Settings, Privacy & security, Radios/]]) {
    const v = strings(`${lang}.toml`).cc_bleoff;
    assert.match(v, /försöka ansluta ändå|try to connect anyway/, lang);
    assert.match(v, windows, lang);
    assert.match(v, /drivrutin|driver/, lang);
    assert.match(v, /chrome:\/\/bluetooth-internals/, lang);
  }
});

test("UX-SV-26: the text under the button, sv and en", () => {
  for (const lang of ["sv", "en"]) {
    const s = strings(`${lang}.toml`);
    const t = { bleMissing: s.cc_blemissing, bleIos: s.cc_bleios, bleOff: s.cc_bleoff, bleYourBrowser: s.cc_bleyourbrowser };
    for (const v of Object.values(t)) assert.ok(v && !v.includes("—"), lang);
    assert.equal(bluetoothWhy(t, "missing", UA.firefox), t.bleMissing.replace("{browser}", "Firefox"));
    assert.match(bluetoothWhy(t, "missing", UA.firefox), /^Firefox .*Chrome .*Edge/);
    assert.match(bluetoothWhy(t, "missing", UA.safari), /^Safari /);
    assert.equal(bluetoothWhy(t, "missing", UA.chrome), t.bleMissing.replace("{browser}", t.bleYourBrowser));
    assert.equal(bluetoothWhy(t, "missing", UA.iphoneChrome), t.bleIos);
    assert.match(t.bleIos, /iPhone/);
    assert.equal(bluetoothWhy(t, "off", UA.chrome), t.bleOff);
    assert.equal(bluetoothWhy(t, "off", UA.iphone), t.bleOff);
  }
  assert.equal(strings("sv.toml").cc_blemissing.replace("{browser}", "Firefox"), "Firefox kan inte ansluta med Bluetooth. Använd Chrome eller Edge på en dator eller Android.");
});

// CFG-31j: the browser's Bluetooth errors in the page's own words (live test 2026-12-22: "Connection Error:
// Connection attempt failed." in English on the Swedish page).
import { bluetoothError } from "../assets/js/configcheck/transport.js";

test("CFG-31j: a Bluetooth failure in the page's words, sv and en; the page's own errors left alone", () => {
  const text = (f) => Object.fromEntries([...readFileSync(new URL(`../i18n/${f}`, import.meta.url), "utf8").matchAll(/^\[([a-z0-9_]+)\]\nother = "((?:[^"\\]|\\.)*)"$/gm)].map((m) => [m[1], m[2]]));
  const shortcode = readFileSync(new URL("../layouts/_shortcodes/config-check.html", import.meta.url), "utf8");
  for (const lang of ["sv", "en"]) {
    const s = text(`${lang}.toml`);
    const t = { noBle: s.cc_noble, bleConnect: s.cc_bleconnect, bleDenied: s.cc_bledenied, bleGatt: s.cc_blegatt, bleNoService: s.cc_blenoservice, bleOther: s.cc_bleother };
    for (const [k, v] of Object.entries(t)) {
      assert.ok(v?.length > 10, `${lang} ${k}`);
      assert.doesNotMatch(v, /\u2014/, `${lang} ${k}`);
      assert.ok(shortcode.includes(`"${k}"`), `the page passes ${k}`);
    }
    const e = (msg, name) => new DOMException(msg, name);
    assert.equal(bluetoothError(e("User cancelled the requestDevice() chooser.", "NotFoundError"), t), t.noBle);
    assert.equal(bluetoothError(e("No Services matching UUID 6e400001-b5a3-f393-e0a9-e50e24dcca9e found in Device.", "NotFoundError"), t), t.bleNoService);
    assert.equal(bluetoothError(e("Connection Error: Connection attempt failed.", "NetworkError"), t), t.bleConnect);
    assert.equal(bluetoothError(e("Bluetooth Device is no longer in range.", "NetworkError"), t), t.bleConnect);
    assert.equal(bluetoothError(e("Bluetooth adapter not available.", "NotFoundError"), t), t.noBle);
    assert.equal(bluetoothError(e("Origin is not allowed to access the service.", "SecurityError"), t), t.bleDenied);
    assert.equal(bluetoothError(e("Permission denied.", "NotAllowedError"), t), t.bleDenied);
    assert.equal(bluetoothError(e("GATT operation failed for unknown reason.", "NotSupportedError"), t), t.bleGatt);
    assert.equal(bluetoothError(e("GATT operation already in progress.", "InvalidStateError"), t), t.bleGatt);
    assert.equal(bluetoothError(e("Odd.", "AbortError"), t), t.bleOther.replace("{error}", "Odd."));
    assert.equal(bluetoothError(new Error("timeout"), t), null, "the page's own error is not a Bluetooth one");
    assert.equal(bluetoothError(null, t), null);
    if (lang === "sv") assert.doesNotMatch(t.bleConnect, /Connection|attempt/);
  }
});
