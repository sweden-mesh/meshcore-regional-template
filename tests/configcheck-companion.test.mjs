// CFG-29: the config check's copy of mccontrol-web's companion codec agrees with the source, through the
// vectors the source wrote (scripts/companion-vectors.mjs, tests/data/companion-vectors.json).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { appStart, serialFrame, serialDeframer, parseFrame, NUS, SERIAL_BAUD, MAX_FRAME, toHex } from "../assets/js/configcheck/companion/frames.js";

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
