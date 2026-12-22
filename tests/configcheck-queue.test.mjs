// CFG-31h: the owner's messages on the companion's queue: the peek that blocks the login, "Drop the messages",
// the messages held in memory during a check and kept out of the raw log. A fake companion that keeps its queue
// as the lou fork does (a message leaves only when the app asks for the next one; APP_START resets that,
// src/helpers/WaitingMessages.h QueueHandover) or as upstream does (a message leaves when it is sent).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CompanionLink } from "../assets/js/configcheck/transport.js";
import { RemoteLink } from "../assets/js/configcheck/companion/remote.js";
import { peekQueue, dropQueue, hold, heldLines, heldFrom } from "../assets/js/configcheck/companion/queue.js";
import { rawFrames, masked } from "../assets/js/configcheck/companion/reader.js";
import { fromHex, toHex, concat, parseFrame } from "../assets/js/configcheck/companion/frames.js";

const KEY = "AB".repeat(32);
const PREFIX = fromHex(KEY.slice(0, 12));
const FRIEND = fromHex("1122334455AA");
const later = (fn, ms = 2) => setTimeout(fn, ms);
const u32 = (n) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n, true); return b; };
const enc = (t) => new TextEncoder().encode(t);
const msgV3 = (prefix, type, text, ts = 1000) => concat(Uint8Array.of(0x10, 20, 0, 0), prefix, Uint8Array.of(2, type), u32(ts), enc(text));
const chanV3 = (ch, text) => concat(Uint8Array.of(0x11, 20, 0, 0, ch, 2, 0), u32(1001), enc(text));
const SELF = concat(Uint8Array.of(5, 1, 22, 30), new Uint8Array(32));

// `lou`: the hand-over; else upstream. `before`: the queue when the page connects. A login (1A) is admin; a CLI
// text is answered "> ok" with its tag, after `during(deliver)` has had its say.
function fakeCompanion({ lou = true, before = [], during = () => {} } = {}) {
  const queue = [...before];
  let handed = false, onFrame = null;
  const sent = [];
  const emit = (f) => later(() => onFrame?.(f));
  const deliver = (f) => { queue.push(f); emit(Uint8Array.of(0x83)); };
  const pipe = {
    road: "usb",
    async open(f) { onFrame = f; },
    async close() {},
    write(p) {
      sent.push(toHex(p));
      if (p[0] === 1) { handed = false; return emit(SELF); }
      if (p[0] === 0x0a) {
        if (!lou) return emit(queue.length ? queue.shift() : Uint8Array.of(0x0a));
        if (handed) { queue.shift(); handed = false; }
        if (queue.length) { handed = true; return emit(queue[0]); }
        return emit(Uint8Array.of(0x0a));
      }
      const ok = () => emit(concat(Uint8Array.of(6, 0), u32(1), u32(30)));
      if (p[0] === 0x1a) { ok(); return later(() => onFrame(concat(Uint8Array.of(0x85, 1), PREFIX, new Uint8Array(4))), 4); }
      if (p[0] === 2) {
        ok();
        const text = new TextDecoder().decode(p.subarray(13));
        const tag = text[2] === "|" ? text.slice(0, 3) : "";
        during(deliver);
        return later(() => deliver(msgV3(PREFIX, 1, `${tag}> ok`, 2000)), 4);
      }
      if (p[0] === 0x1d) return emit(Uint8Array.of(0));
      emit(Uint8Array.of(1, 1));
    },
  };
  // The owner's chat app connecting later: APP_START, then every message.
  const chatApp = () => {
    handed = false;
    const got = [];
    for (;;) {
      if (lou && handed) { queue.shift(); handed = false; }
      if (!queue.length) return got;
      got.push(parseFrame(queue[0]).text);
      if (lou) handed = true; else queue.shift();
    }
  };
  return { pipe, queue, sent, deliver, chatApp };
}

async function open(opts) {
  const mesh = fakeCompanion(opts);
  const link = new CompanionLink(mesh.pipe, { timeoutMs: 300 });
  await link.open();
  const raw = [];
  link.onExchange = (cmd, got) => { const line = rawFrames(cmd, got, "hidden"); if (line != null) raw.push(line); };
  return { mesh, link, raw };
}

const hexOf = (text) => toHex(enc(text));

test("CFG-31h: an empty queue: APP_START then one 0A, and the check may start", async () => {
  const { link, mesh } = await open();
  assert.deepEqual(await peekQueue(link), { state: "empty" });
  assert.deepEqual(mesh.sent.map((x) => x.slice(0, 2)), ["01", "0a"]);
});

test("CFG-31h: a lou companion: the peek finds the message and leaves it for the chat app", async () => {
  const { link, mesh } = await open({ before: [msgV3(FRIEND, 0, "middag kl 6?"), chanV3(0, "Kalle: hej")] });
  const r = await peekQueue(link);
  assert.equal(r.state, "waiting");
  assert.deepEqual(r.message, { kind: "contact", from: "1122334455AA", ts: 1000, text: "middag kl 6?" });
  // "Try again" peeks again: the same message, nothing taken.
  assert.deepEqual((await peekQueue(link)).message, r.message);
  assert.equal(mesh.queue.length, 2);
  assert.deepEqual(mesh.chatApp(), ["middag kl 6?", "Kalle: hej"], "the chat app gets both");
  assert.deepEqual(await peekQueue(link), { state: "empty" }, "Try again after the app collected them: the check starts");
});

test("CFG-31h: an upstream companion: the peek takes the message off, so the page holds it", async () => {
  const { link, mesh } = await open({ lou: false, before: [msgV3(FRIEND, 0, "ring mig")] });
  const r = await peekQueue(link);
  assert.equal(r.state, "waiting");
  assert.equal(r.message.text, "ring mig");
  assert.equal(mesh.queue.length, 0);
  const held = hold([], r.message);
  assert.deepEqual(held.map((m) => m.text), ["ring mig"]);
});

test("CFG-31h: no answer to the peek is unreadable, never empty", async () => {
  const { link } = await open();
  link.pipe.write = () => {};   // the companion answers nothing
  assert.deepEqual(await peekQueue(link), { state: "unreadable" });
  const other = await open();
  const write = other.link.pipe.write;
  other.link.pipe.write = (p) => (p[0] === 0x0a ? setTimeout(() => other.link._frame(Uint8Array.of(1, 1)), 2) : write(p));   // 0A refused
  assert.deepEqual(await peekQueue(other.link), { state: "unreadable" });
});

test("CFG-31h: Drop the messages empties the queue, lou and upstream, and returns no message", async () => {
  for (const lou of [true, false]) {
    const { link, mesh } = await open({ lou, before: [msgV3(FRIEND, 0, "a"), msgV3(FRIEND, 0, "b"), chanV3(1, "c")] });
    await peekQueue(link);
    const r = await dropQueue(link);
    assert.deepEqual(r, { state: "empty" }, `lou ${lou}`);
    assert.equal(mesh.queue.length, 0, `lou ${lou}: queue empty`);
    assert.deepEqual(mesh.chatApp(), [], `lou ${lou}: nothing left for the app`);
    assert.deepEqual(await peekQueue(link), { state: "empty" }, `lou ${lou}: the check may start`);
  }
});

test("CFG-31h: a held message is kept once; the end list names the sender or channel", () => {
  const a = { kind: "contact", from: "1122334455AA", ts: 1, text: "hej\0\0" };
  const list = hold(hold(hold([], a), { ...a }), { kind: "channel", channel: 2, ts: 1, text: "x" });
  assert.equal(list.length, 2);
  hold(list, { kind: "channel", channel: 3, ts: 1, text: "x" });
  const t = { heldChannel: "kanal {n}" };
  assert.deepEqual(heldLines(list, t, { "1122334455AA": "Kompis" }, { 2: "#wardriving" }),
    [{ who: "Kompis", text: "hej" }, { who: "#wardriving", text: "x" }, { who: "kanal 3", text: "x" }]);
  assert.deepEqual(heldLines(list.slice(0, 1), t).map((m) => m.who), ["11223344"]);
  assert.equal(heldFrom({ kind: "noMoreMessages" }), null);
});

test("CFG-31h: a chat message during a read ends in the end list, not in the raw log or storage", async () => {
  const store = new Map();
  const fakeStorage = { setItem: (k, v) => store.set(k, v), getItem: (k) => store.get(k) ?? null, removeItem: (k) => store.delete(k) };
  globalThis.localStorage = fakeStorage;
  globalThis.sessionStorage = fakeStorage;
  try {
    const SECRET = "hemligt middagsmeddelande";
    const { link, raw } = await open({ during: (deliver) => { deliver(msgV3(FRIEND, 0, SECRET, 1500)); deliver(chanV3(0, `${SECRET} 2`)); } });
    assert.equal((await peekQueue(link)).state, "empty");
    const remote = new RemoteLink(link, { minWaitMs: 60, pollMs: 10 });
    assert.equal((await remote.login(KEY, "pw")).result, "admin");
    assert.equal(await remote.send("get tx"), "> ok");
    await remote.logout();
    const held = [];
    for (const m of remote.others.splice(0)) hold(held, m);
    assert.deepEqual(held.map((m) => m.text), [SECRET, `${SECRET} 2`]);
    assert.equal(remote.others.length, 0);
    const log = raw.join("\n");
    assert.ok(log.includes("> 0a"), "the syncs are logged");
    for (const leak of [SECRET, hexOf(SECRET), hexOf("middag"), "1122334455aa"]) assert.ok(!log.toLowerCase().includes(leak.toLowerCase()), `raw log holds ${leak}`);
    assert.equal(store.size, 0, "nothing stored");
  } finally {
    delete globalThis.localStorage;
    delete globalThis.sessionStorage;
  }
});

test("CFG-31h: the raw log blanks every queued message frame after its code", () => {
  for (const f of [msgV3(FRIEND, 0, "x"), chanV3(0, "y"), Uint8Array.of(7, 1, 2, 3), Uint8Array.of(8, 1, 2)]) {
    const m = masked(f);
    assert.equal(m[0], f[0]);
    assert.ok(m.slice(1).every((b) => b === null), `code ${f[0]}`);
  }
  assert.equal(rawFrames(Uint8Array.of(0x0a), msgV3(FRIEND, 0, "hej"), "dold"), "> 0a\n< 10[dold]");
  assert.deepEqual(masked(Uint8Array.of(0x0a)), [0x0a], "no more messages: as it is");
});

test("CFG-31h: the blocker's texts, sv and en, say what, why and what to do, and that dropping is for good", () => {
  const strings = (f) => Object.fromEntries([...readFileSync(new URL(`../i18n/${f}`, import.meta.url), "utf8")
    .matchAll(/^\[([a-z0-9_]+)\]\nother = "((?:[^"\\]|\\.)*)"$/gm)].map((m) => [m[1], m[2]]));
  const T = { sv: strings("sv.toml"), en: strings("en.toml") };
  const keys = ["queuewhat", "queuewhy", "queuedo", "queueretry", "queuedrop", "queuedropnote", "queueunreadable", "queuedropped", "heldintro", "heldchannel"];
  for (const lang of ["sv", "en"]) for (const k of keys) {
    assert.ok(T[lang][`cc_${k}`], `${lang} cc_${k}`);
    assert.doesNotMatch(T[lang][`cc_${k}`], /\u2014/, `${lang} cc_${k}: no em dash`);
  }
  assert.equal(T.sv.cc_queueretry, "Försök igen");
  assert.equal(T.sv.cc_queuedrop, "Släng meddelandena");
  assert.equal(T.en.cc_queueretry, "Try again");
  assert.equal(T.en.cc_queuedrop, "Drop the messages");
  assert.match(T.en.cc_queuedropnote, /lost for good/);
  assert.match(T.sv.cc_queuedropnote, /borta för gott/);
  assert.match(T.en.cc_queuedo, /chat app.*Try again/);
  assert.match(T.sv.cc_queuedo, /chattapp.*Försök igen/);
  assert.match(T.en.cc_heldintro, /close this tab/);
});

test("CFG-31h: after the read the queue is emptied: the last reply off a lou companion, a late message held", async () => {
  for (const lou of [true, false]) {
    const { link, mesh } = await open({ lou });
    const remote = new RemoteLink(link, { minWaitMs: 60, pollMs: 10 });
    await remote.login(KEY, "pw");
    assert.equal(await remote.send("get tx"), "> ok");
    if (lou) assert.equal(mesh.queue.length, 1, "lou: the reply stays until the next 0A");
    mesh.queue.push(msgV3(FRIEND, 0, "sent", 3000), msgV3(PREFIX, 1, "07|> late", 3001));
    await remote.settle(KEY.slice(0, 12));
    assert.equal(mesh.queue.length, 0, `lou ${lou}: queue empty`);
    assert.deepEqual(remote.others.map((m) => m.text), ["sent"], `lou ${lou}: the chat message held, the repeater's late reply dropped`);
    assert.deepEqual(await peekQueue(link), { state: "empty" }, `lou ${lou}: the next check may start`);
  }
});
