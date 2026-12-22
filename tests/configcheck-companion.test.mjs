// CFG-29, CFG-31a: the config check's copy of mccontrol-web's companion codec agrees with the source, through the
// vectors the source wrote (scripts/companion-vectors.mjs, tests/data/companion-vectors.json).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  appStart, serialFrame, serialDeframer, parseFrame, NUS, SERIAL_BAUD, MAX_FRAME, toHex,
  getContacts, sendLogin, sendCli, syncNext, logout, getDeviceTime, currTime,
} from "../assets/js/configcheck/companion/frames.js";

const V = JSON.parse(readFileSync(new URL("./data/companion-vectors.json", import.meta.url), "utf8"));
const bytes = (h) => Uint8Array.from(Buffer.from(h, "hex"));

test("CFG-29: the vectors name the source commit, and the copy's header names the same one", () => {
  assert.equal(V.source.repo, "mccontrol-web");
  assert.match(V.source.commit, /^[0-9a-f]{40}$/);
  const head = readFileSync(new URL("../assets/js/configcheck/companion/frames.js", import.meta.url), "utf8");
  assert.ok(head.includes(V.source.commit.slice(0, 8)), "frames.js says which commit it was copied from");
});

test("CFG-29: APP_START and its serial framing, byte for byte", () => {
  for (const v of V.appStart) {
    assert.equal(toHex(appStart(v.name)), v.hex, v.name);
    assert.equal(toHex(serialFrame(appStart(v.name))), v.serial, v.name);
  }
  assert.deepEqual({ ...NUS }, V.nus);
  assert.equal(SERIAL_BAUD, V.serialBaud);
  assert.equal(MAX_FRAME, V.maxFrame);
});

test("CFG-29: frames parse as the source parses them", () => {
  for (const v of V.parse) {
    const p = parseFrame(bytes(v.hex));
    const got = Object.fromEntries(Object.keys(v.parsed).map((k) => [k, p[k]]));
    assert.deepEqual(got, v.parsed, v.hex);
  }
});

test("CFG-29: the deframer skips boot text and finds the frames as the source does", () => {
  for (const v of V.deframe) {
    const d = serialDeframer();
    assert.deepEqual(v.chunks.flatMap((c) => d.push(bytes(c)).map((f) => toHex(f))), v.frames);
  }
});

test("CFG-31a: contacts, login, a console command and the queue, built byte for byte as the source builds them", () => {
  assert.equal(toHex(getContacts()), V.getContacts);
  assert.equal(toHex(syncNext()), V.syncNext);
  assert.ok(V.login.some((v) => v.throws) && V.login.some((v) => v.hex));
  for (const v of V.login) {
    if (v.throws) assert.throws(() => sendLogin(v.key, v.password), Error, v.name);
    else assert.equal(toHex(sendLogin(v.key, v.password)), v.hex, v.name);
  }
  assert.ok(V.cli.some((v) => v.throws) && V.cli.some((v) => v.hex));
  for (const v of V.cli) {
    if (v.throws) assert.throws(() => sendCli(v.key, v.text, v.ts), Error, v.name);
    else assert.equal(toHex(sendCli(v.key, v.text, v.ts)), v.hex, v.name);
  }
});

test("CFG-31a: the vectors carry every kind of a remote session, and a cut-short frame of each is not taken as one", () => {
  const kinds = new Set(V.parse.map((v) => v.parsed.kind));
  for (const k of ["contactsStart", "contact", "contactsEnd", "sent", "msgWaiting", "loginSuccess", "loginFail", "noMoreMessages", "message", "channelMessage"]) {
    assert.ok(kinds.has(k), k);
  }
  for (const code of [3, 6, 0x85, 0x86, 0x10]) {
    assert.ok(V.parse.some((v) => v.parsed.code === code && ["other", "push"].includes(v.parsed.kind)), `a short ${code.toString(16)}`);
  }
});

test("CFG-31a: no vector's name holds its password", () => {
  for (const v of V.login) if (v.password) assert.ok(!v.name.includes(v.password), v.name);
});

// Not in the source: the layouts of examples/companion_radio/MyMesh.cpp (lou fork at 92adc027), CMD_LOGOUT
// at 1922-1925 (29, the whole key) and CMD_GET_DEVICE_TIME at 1445-1450 (5, answered 09 + seconds LE).
test("CFG-31a: logout and the companion's clock, as the firmware reads and writes them", () => {
  const key = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, "0")).join("");
  assert.equal(toHex(logout(key)), "1d" + key);
  assert.equal(toHex(logout(key.toUpperCase())), "1d" + key);
  assert.throws(() => logout(key.slice(0, 12)), Error);
  assert.throws(() => logout(""), Error);
  assert.equal(toHex(getDeviceTime()), "05");
  assert.equal(currTime(bytes("0900a64a69")), 1766499840);
  assert.equal(currTime(bytes("0900a64a69ff")), 1766499840);
  assert.equal(currTime(bytes("0900a64a")), null);
  assert.equal(currTime(bytes("0100a64a69")), null);
  assert.equal(currTime(new Uint8Array(0)), null);
});
