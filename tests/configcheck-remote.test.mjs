// CFG-31b: the remote console link over a fake companion that answers in the firmware's frame layouts
// (examples/companion_radio/MyMesh.cpp) and hosts a fake repeater (simple_repeater/MyMesh.cpp: the `NN|` tag
// reflected from v1.2.0). No radio; the waits are scaled down.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CompanionLink } from "../assets/js/configcheck/transport.js";
import { RemoteLink, takesTag } from "../assets/js/configcheck/companion/remote.js";
import { readNode } from "../assets/js/configcheck/reader.js";
import { fromHex, toHex, concat } from "../assets/js/configcheck/companion/frames.js";

const KEY = "AB".repeat(32);
const PREFIX = fromHex(KEY.slice(0, 12));
const OTHER = fromHex("1122334455AA");
const later = (fn, ms = 3) => setTimeout(fn, ms);
const u32 = (n) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n, true); return b; };
const enc = (t) => new TextEncoder().encode(t);
// 10 snr res res prefix(6) path_len type ts(4) text
export const msgV3 = (prefix, type, text) => concat(Uint8Array.of(0x10, 20, 0, 0), prefix, Uint8Array.of(2, type), u32(1000), enc(text));
const chanV3 = (text) => concat(Uint8Array.of(0x11, 20, 0, 0, 0, 2, 0), u32(1000), enc(text));

// A companion with a repeater behind it. `login`: "admin" | "guest" | "failed" | "silent".
// `answer(cmd)` the repeater's reply text (or null: lost); `tags` whether it reflects `NN|` (v1.2.0+).
function fakeMesh({ login = "admin", answer = () => "> ok", tags = true, delay = 5, before = [] } = {}) {
  const queue = [...before];
  const log = { cli: [], frames: [] };
  let onFrame = null;
  const emit = (f) => later(() => onFrame?.(f));
  const deliver = (frame) => { queue.push(frame); emit(Uint8Array.of(0x83)); };
  const pipe = {
    road: "usb",
    async open(f) { onFrame = f; },
    async close() {},
    write(p) {
      log.frames.push(toHex(p));
      const sent = () => emit(concat(Uint8Array.of(6, 0), u32(0x01020304), u32(40)));
      if (p[0] === 0x1a) {
        if (toHex(p.subarray(1, 33), true) !== KEY) return emit(Uint8Array.of(1, 2));
        sent();
        if (login === "admin" || login === "guest") later(() => onFrame(concat(Uint8Array.of(0x85, login === "admin" ? 1 : 0), PREFIX, Uint8Array.of(0, 0, 0, 0))), delay);
        if (login === "failed") later(() => onFrame(concat(Uint8Array.of(0x86, 0), PREFIX)), delay);
      } else if (p[0] === 2) {
        sent();
        let text = new TextDecoder().decode(p.subarray(13));
        log.cli.push(text);
        let tag = "";
        if (tags && text.length > 4 && text[2] === "|") { tag = text.slice(0, 3); text = text.slice(3); }
        const reply = answer(text, tag, deliver);
        if (reply != null) later(() => deliver(msgV3(PREFIX, 1, tag + reply)), delay);
      } else if (p[0] === 0x0a) emit(queue.length ? queue.shift() : Uint8Array.of(0x0a));
      else if (p[0] === 0x1d) emit(Uint8Array.of(0));
      else emit(Uint8Array.of(1, 1));
    },
  };
  return { pipe, log, deliver, queue };
}

async function remote(opts, linkOpts = {}) {
  const mesh = fakeMesh(opts);
  const companion = new CompanionLink(mesh.pipe, { timeoutMs: 500 });
  await companion.open();
  return { mesh, link: new RemoteLink(companion, { minWaitMs: 80, pollMs: 20, ...linkOpts }) };
}

test("CFG-31b: login answers admin, guest, failed and silent", async () => {
  for (const r of ["admin", "guest", "failed", "silent"]) {
    const { link } = await remote({ login: r });
    const got = await link.login(KEY.toLowerCase(), "secret");
    assert.equal(got.result, r, r);
    assert.equal(got.timeoutMs, 40);
    assert.equal(Boolean(link.key), r === "admin" || r === "guest", `${r}: logged in`);
  }
});

test("CFG-31b: a login to a key the companion does not hold is refused as not-contact", async () => {
  const { link } = await remote();
  await assert.rejects(link.login("CD".repeat(32), "pw"), { code: "not-contact" });
});

test("CFG-31b: a login push for another repeater is not this login's answer", async () => {
  const { link, mesh } = await remote({ login: "silent" });
  const p = link.login(KEY, "pw");
  later(() => link.companion._frame(concat(Uint8Array.of(0x85, 1), OTHER, Uint8Array.of(0, 0, 0, 0))), 10);
  assert.equal((await p).result, "silent");
  assert.ok(mesh.log.frames[0].startsWith("1a"));
});

test("CFG-31b: send is refused before a login", async () => {
  const { link } = await remote();
  await assert.rejects(link.send("ver"), /not-logged-in/);
});

test("CFG-31b: ver goes untagged; later commands tagged on v1.2.0 or later", async () => {
  const { link, mesh } = await remote({ answer: (c) => (c === "ver" ? "v1.19.0-lou-23 (Build: 20 Dec 2026)" : "> 22") });
  await link.login(KEY, "pw");
  assert.equal(await link.send("ver"), "v1.19.0-lou-23 (Build: 20 Dec 2026)");
  assert.equal(await link.send("get tx"), "> 22");
  assert.equal(await link.send("get af"), "> 22");
  assert.deepEqual(mesh.log.cli, ["ver", "01|get tx", "02|get af"]);
});

test("CFG-31b: a pre-v1.2 repeater gets no tag at all", async () => {
  // Before v1.2.0 the repeater does not strip a tag: `07|get tx` would be an unknown command.
  const { link, mesh } = await remote({ tags: false, answer: (c) => (c === "ver" ? "v1.1.0 (Build: 6 Mar 2025)" : c === "get tx" ? "> 20" : "Unknown command") });
  await link.login(KEY, "pw");
  await link.send("ver");
  assert.equal(link.tagged, false);
  assert.equal(await link.send("get tx"), "> 20");
  assert.deepEqual(mesh.log.cli, ["ver", "get tx"]);
  assert.equal(takesTag("v1.2.0 (Build: 7 Mar 2025)"), true);
  assert.equal(takesTag("v1.1.9"), false);
  assert.equal(takesTag("v2.0.0"), true);
  assert.equal(takesTag("no version"), false);
});

test("CFG-31b: a late reply to an earlier tag is ignored", async () => {
  let n = 0;
  const { link } = await remote({
    answer: (c, tag, deliver) => {
      if (c === "ver") return "v1.19.0";
      n++;
      if (n === 1) return null;                                   // the first command's reply is lost ...
      deliver(msgV3(PREFIX, 1, "01|> stale"));                    // ... and turns up late, before the second's
      return "> fresh";
    },
  });
  await link.login(KEY, "pw");
  await link.send("ver");
  await assert.rejects(link.send("get tx"), /timeout/);
  assert.equal(await link.send("get af"), "> fresh");
});

test("CFG-31b: no reply within max(minWait, factor x estimate) is a timeout", async () => {
  const { link } = await remote({ answer: () => null }, { minWaitMs: 10, factor: 3 });   // 3 x 40 ms = 120 ms
  await link.login(KEY, "pw");
  const t = Date.now();
  await assert.rejects(link.send("ver"), /timeout/);
  const took = Date.now() - t;
  assert.ok(took >= 110 && took < 400, `waited ${took} ms`);
  assert.equal(link.busy, false);
});

test("CFG-31b: messages from another contact and a channel are kept aside, not taken as the reply", async () => {
  const { link } = await remote({
    before: [msgV3(OTHER, 0, "hej, middag?")],
    answer: (c, tag, deliver) => { deliver(chanV3("Kalle: test")); deliver(msgV3(OTHER, 1, `${tag}> 99`)); return "> 22"; },
  });
  await link.login(KEY, "pw");
  assert.equal(await link.send("get tx"), "> 22");
  assert.deepEqual(link.others.map((m) => [m.kind, m.from ?? m.channel, m.text]),
    [["contact", "1122334455AA", "hej, middag?"], ["channel", 0, "Kalle: test"], ["contact", "1122334455AA", "> 99"]]);
});

test("CFG-31b: readNode runs on the remote link unchanged", async () => {
  const replies = {
    ver: "v1.19.0-lou-23 (Build: 20 Dec 2026)", board: "Heltec V3", "get role": "> repeater", "get name": "> SE-JKP-Test",
    "get lat": "> 57.78260", "get lon": "> 14.16180", "get public.key": `> ${"ab".repeat(32)}`, region: "* F\n se F\n  se-jkp^ F",
    "region default": " default scope is se", "get radio": "> 869.618,62.5,8,8", "get tx": "> 22", "get radio.rxgain": "> on",
    "get af": "> 1.0", "get flood.max.unscoped": "> 2", "get flood.advert.interval": "> 12", "get advert.interval": "> 0", "get path.hash.mode": "> 1",
  };
  const { link, mesh } = await remote({ answer: (c) => replies[c] ?? "Unknown command" }, { minWaitMs: 40, pollMs: 10 });
  await link.login(KEY, "pw");
  const r = await readNode(link);
  assert.ok(!r.stopped);
  assert.equal(r.readings.tx.value, 22);
  assert.equal(r.readings.name.value, "SE-JKP-Test");
  assert.equal(r.settings.homeRegion, "se-jkp");
  assert.equal(r.settings.defaultRegion, "se");
  assert.deepEqual(r.settings.radio, { freq: 869.618, bw: 62.5, sf: 8, cr: 8 });
  assert.equal(mesh.log.cli[0], "ver");
  assert.ok(mesh.log.cli.slice(1).every((c) => /^\d\d\|/.test(c)));
  assert.equal(await link.logout(), true);
  assert.ok(mesh.log.frames.at(-1).startsWith("1d"));
});

test("CFG-51: the link keeps the clock its last answer was stamped with, and forgets it at a new login", async () => {
  const { link } = await remote();
  await link.login(KEY, "x");
  assert.equal(link.clock, null);
  await link.send("ver");
  assert.equal(link.clock.secs, 1000);
  assert.ok(Math.abs(link.clock.at - Date.now()) < 2000);
  await link.login(KEY, "x");
  assert.equal(link.clock, null);
});
