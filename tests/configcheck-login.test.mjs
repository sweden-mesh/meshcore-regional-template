// CFG-31d: the admin password and the login over the mesh, over a fake companion that answers in the
// firmware's frame layouts (examples/companion_radio/MyMesh.cpp: 05 -> 09 CURR_TIME, 1A -> 06 SENT then the
// 85/86 push, 1D -> 00 OK). No radio; the waits are scaled down.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CompanionLink } from "../assets/js/configcheck/transport.js";
import { RemoteLink } from "../assets/js/configcheck/companion/remote.js";
import { rawFrames } from "../assets/js/configcheck/companion/reader.js";
import { passwordProblem, clockBehind, clockWarning, FLOOD_WAIT_MS, loginText, loginSession, rawLogin, readClock, CLOCK_SLACK_S }
  from "../assets/js/configcheck/companion/login.js";
import { fromHex, toHex, concat } from "../assets/js/configcheck/companion/frames.js";

const strings = (f) => {
  const s = readFileSync(new URL(`../i18n/${f}`, import.meta.url), "utf8");
  return Object.fromEntries([...s.matchAll(/^\[([a-z0-9_]+)\]\nother = "((?:[^"\\]|\\.)*)"$/gm)].map((m) => [m[1], m[2]]));
};
// The page's texts as the shortcode hands them over: cc_loginclockbehind -> loginClockBehind.
const KEYS = ["loginClockBehind", "loginAdmin", "loginGuest", "loginFailed", "loginSilent", "loginAgain", "loginNotContact", "loginRefused", "loginEmpty", "loginLong"];
const texts = (f) => { const s = strings(f); return Object.fromEntries(KEYS.map((k) => [k, s[`cc_${k.toLowerCase()}`]])); };
const SV = texts("sv.toml"), EN = texts("en.toml");

const KEY = "AB".repeat(32);
const PREFIX = fromHex(KEY.slice(0, 12));
const NOW = 1_800_000_000_000;
const u32 = (n) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n, true); return b; };
const later = (fn, ms = 3) => setTimeout(fn, ms);

// `login`: "admin" | "guest" | "failed" | "silent"; `lost` the first logins that get no answer; `clock` the companion's seconds (null: 05 unsupported).
function fakeMesh({ login = "admin", lost = 0, clock = NOW / 1000, flood = 1 } = {}) {
  const frames = [];
  let onFrame = null;
  const emit = (f) => later(() => onFrame?.(f));
  const pipe = {
    road: "usb",
    async open(f) { onFrame = f; },
    async close() {},
    write(p) {
      frames.push(toHex(p));
      if (p[0] === 5) return emit(clock == null ? Uint8Array.of(1, 1) : concat(Uint8Array.of(9), u32(clock)));
      if (p[0] === 0x1a) {
        if (toHex(p.subarray(1, 33), true) !== KEY) return emit(Uint8Array.of(1, 2));
        emit(concat(Uint8Array.of(6, flood), u32(0x01020304), u32(40)));
        if (lost-- > 0) return;   // the login or its answer lost on the air
        if (login === "admin" || login === "guest") later(() => onFrame(concat(Uint8Array.of(0x85, login === "admin" ? 1 : 0), PREFIX, Uint8Array.of(0, 0, 0, 0))), 6);
        if (login === "failed") later(() => onFrame(concat(Uint8Array.of(0x86, 0), PREFIX)), 6);
        return;
      }
      if (p[0] === 0x1d) return emit(Uint8Array.of(0));
      emit(Uint8Array.of(1, 1));
    },
  };
  return { pipe, frames };
}

async function session(opts = {}, args = {}) {
  const mesh = fakeMesh(opts);
  const companion = new CompanionLink(mesh.pipe, { timeoutMs: 300 });
  const raw = [];
  companion.onExchange = (cmd, got) => { const line = rawFrames(cmd, got, "hidden"); if (line != null) raw.push(line); };
  await companion.open();
  const remote = new RemoteLink(companion, { minWaitMs: 60, pollMs: 20 });
  let worked = 0, clockSeen = "unset";
  const r = await loginSession({ companion, remote, key: KEY, password: "hemligt", now: () => NOW,
    onClock: (secs) => { clockSeen = secs; }, onRaw: (line) => raw.push(line), floodWaitMs: 0, work: async () => { worked++; }, ...args });
  return { r, mesh, raw, worked, remote, companion, clockSeen };
}

test("CFG-31d: a password of 1 to 15 bytes is sent; empty and over 15 bytes are refused", () => {
  assert.equal(passwordProblem(""), "empty");
  assert.equal(passwordProblem(undefined), "empty");
  assert.equal(passwordProblem("a"), null);
  assert.equal(passwordProblem("x".repeat(15)), null);
  assert.equal(passwordProblem("x".repeat(16)), "long");
  assert.equal(passwordProblem("åäöåäöå"), null, "14 bytes");
  assert.equal(passwordProblem("åäöåäöåx".padEnd(9, "y")), "long", "16 bytes in 9 letters");
});

test("CFG-31d: the clock warning, more than 60 s behind only, in both languages", () => {
  const secs = NOW / 1000;
  assert.equal(CLOCK_SLACK_S, 60);
  assert.equal(clockBehind(secs - 61, NOW), 61);
  assert.equal(clockBehind(secs + 500, NOW), 0, "ahead is not behind");
  assert.equal(clockWarning(secs - 60, NOW, SV), "", "60 s behind: no warning");
  assert.equal(clockWarning(secs + 3600, NOW, EN), "", "ahead: no warning");
  assert.equal(clockWarning(null, NOW, EN), "", "clock not read: no warning");
  assert.equal(clockWarning(secs - 61, NOW, SV),
    "Companionens klocka går 61 s efter datorns. Repeatern kan ta inloggningen för en upprepning och inte svara. Ställ companionens klocka i MeshCore-appen och logga in igen.");
  assert.equal(clockWarning(secs - 3600, NOW, EN),
    "The companion's clock is 3600 s behind this computer's. The repeater may take the login as a replay and not answer. Set the companion's clock in the MeshCore app and log in again.");
});

test("CFG-31d: each result worded as in the plan, sv and en", () => {
  const want = {
    admin: ["Inloggad som admin.", "Logged in as admin."],
    guest: ["Det här lösenordet är inte adminlösenordet: kontrollen behöver admin.", "This password is not the admin password: the check needs admin."],
    failed: ["Inloggningen misslyckades.", "The login failed."],
    silent: ["Inget svar: radion nådde inte fram, eller så är lösenordet fel.", "No answer: the radio did not reach it, or the password is wrong."],
    "not-contact": ["Companionen har inte den här repeatern bland sina kontakter. Läs kontakterna igen.", "The companion does not have this repeater among its contacts. Read the contacts again."],
    refused: ["Companionen skickade inte inloggningen. Anslut igen och försök en gång till.", "The companion did not send the login. Connect again and try once more."],
  };
  for (const [result, [sv, en]] of Object.entries(want)) {
    assert.equal(loginText(result, SV), sv, `sv ${result}`);
    assert.equal(loginText(result, EN), en, `en ${result}`);
  }
  for (const t of [SV, EN]) assert.ok(!/^(fel lösenord|wrong password)/i.test(loginText("silent", t)), "silent never says only wrong password");
  assert.match(EN.loginLong, /15 bytes/);
  assert.match(SV.loginLong, /15 byte/);
});

test("CFG-31d: the companion's clock is read with 05 and handed over before the login", async () => {
  const { r, mesh, clockSeen } = await session({ clock: NOW / 1000 - 120 });
  assert.equal(r.clock, NOW / 1000 - 120);
  assert.equal(clockSeen, NOW / 1000 - 120);
  assert.deepEqual(mesh.frames.map((f) => f.slice(0, 2)), ["05", "1a", "1d"]);
  const old = fakeMesh({ clock: null });
  const c = new CompanionLink(old.pipe, { timeoutMs: 300 });
  await c.open();
  assert.equal(await readClock(c), null, "an error answer: not read");
});

test("CFG-31d: admin logs in, works, logs out; guest logs out without work; silent and failed send no logout", async () => {
  const admin = await session({ login: "admin" });
  assert.deepEqual([admin.r.result, admin.worked, admin.r.loggedOut], ["admin", 1, true]);
  assert.equal(admin.remote.key, null, "logged out");
  const guest = await session({ login: "guest" });
  assert.deepEqual([guest.r.result, guest.worked, guest.r.loggedOut], ["guest", 0, true]);
  assert.ok(guest.mesh.frames.at(-1).startsWith("1d"));
  for (const login of ["silent", "failed"]) {
    const s = await session({ login });
    assert.deepEqual([s.r.result, s.worked, s.r.loggedOut], [login, 0, false]);
    assert.ok(!s.mesh.frames.some((f) => f.startsWith("1d")), `${login}: no logout`);
  }
});

test("CFG-31d: the logout is sent even when the work throws", async () => {
  const mesh = fakeMesh();
  const companion = new CompanionLink(mesh.pipe, { timeoutMs: 300 });
  await companion.open();
  const remote = new RemoteLink(companion, { minWaitMs: 60, pollMs: 20 });
  await assert.rejects(loginSession({ companion, remote, key: KEY, password: "pw", floodWaitMs: 0, work: async () => { throw new Error("lost"); } }), /lost/);
  assert.ok(mesh.frames.at(-1).startsWith("1d"));
});

test("CFG-31d: a key the companion does not hold is not-contact; an over-long password sends nothing", async () => {
  const s = await session({}, { key: "CD".repeat(32) });
  assert.equal(s.r.result, "not-contact");
  const long = await session({}, { password: "x".repeat(16) });
  assert.equal(long.r.result, "long");
  assert.deepEqual(long.mesh.frames, [], "nothing sent");
});

test("CFG-31d: after a login the raw log and the storage hold no password", async () => {
  const stores = {};
  const store = (name) => ({ setItem: (k, v) => { (stores[name] ??= {})[k] = v; }, getItem: () => null, removeItem() {}, clear() {}, key: () => null, length: 0 });
  const saved = Object.fromEntries(["localStorage", "sessionStorage", "location", "history"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const url = { href: "https://example.se/wizard/konfigkoll/", hash: "", search: "" };
  Object.defineProperty(globalThis, "localStorage", { value: store("local"), configurable: true });
  Object.defineProperty(globalThis, "sessionStorage", { value: store("session"), configurable: true });
  Object.defineProperty(globalThis, "location", { value: url, configurable: true });
  Object.defineProperty(globalThis, "history", { value: { pushState: () => { stores.history = true; }, replaceState: () => { stores.history = true; } }, configurable: true });
  try {
    for (const login of ["admin", "guest", "silent", "failed"]) {
      const { r, raw, remote } = await session({ login });
      const log = raw.join("\n");
      const pwHex = toHex(new TextEncoder().encode("hemligt"));
      assert.ok(!log.includes("hemligt") && !log.toLowerCase().includes(pwHex), `${login}: no password in the raw log: ${log}`);
      assert.ok(!log.split("\n").some((l) => l.startsWith("> 1a")), `${login}: no 1A frame in the raw log`);
      assert.ok(log.includes(rawLogin(r.result)) && rawLogin("admin") === "login → admin", `${login}: the log says login → ${r.result}`);
      // Nothing the remote link keeps afterwards holds the password either.
      const seen = new Set();
      const holds = (v) => {
        if (typeof v === "string") return v.includes("hemligt");
        if (v instanceof Uint8Array) return toHex(v).includes(pwHex);
        if (!v || typeof v !== "object" || seen.has(v)) return false;
        seen.add(v);
        return Object.values(v).some(holds);
      };
      assert.ok(!holds({ ...remote, companion: null }), `${login}: the remote link keeps no password`);
    }
    assert.deepEqual(stores, {}, "nothing stored, no history entry");
    assert.equal(url.hash + url.search, "", "nothing in the URL");
  } finally {
    for (const [k, d] of Object.entries(saved)) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
  }
});

test("CFG-31e: onLogin gets the login's 06 SENT for every answer once it went on the air, and not when it did not", async () => {
  for (const login of ["admin", "guest", "failed", "silent"]) {
    const seen = [];
    await session({ login }, { onLogin: (s) => seen.push(s) });
    assert.deepEqual(seen, [{ flood: true, timeoutMs: 40, again: false }], login);
  }
  const seen = [];
  await session({}, { key: "CD".repeat(32), onLogin: (s) => seen.push(s) });
  assert.deepEqual(seen, [], "not a contact: nothing went on the air");
});

test("CFG-32f: after a flooded login the first command waits for the mesh; a direct login, and one that failed, do not", async () => {
  assert.equal(FLOOD_WAIT_MS, 10000);
  const run = async (opts) => {
    const waits = [], at = [];
    const r = await session(opts, { floodWaitMs: 150, onFloodWait: (ms) => { waits.push(ms); at.push(performance.now()); }, work: async () => { at.push(performance.now()); } });
    return { waits, at, r };
  };
  const flood = await run({});
  assert.deepEqual(flood.waits, [150]);
  assert.ok(flood.at[1] - flood.at[0] >= 145, `waited ${flood.at[1] - flood.at[0]} ms`);
  const direct = await run({ flood: 0 });
  assert.deepEqual([direct.waits, direct.at.length], [[], 1]);
  const failed = await run({ login: "failed" });
  assert.deepEqual([failed.waits, failed.at.length], [[], 0]);
});

test("CFG-49: a direct login with no answer goes once more when the guard allows it; a flooded one never", async () => {
  const run = async (opts, allow = true) => {
    const sent = []; let asked = 0;
    const s = await session(opts, { onLogin: (x) => sent.push(x.again), onRetry: () => { asked++; return allow; } });
    return [s.r.result, s.worked, sent, asked, s.mesh.frames.filter((f) => f.startsWith("1a")).length];
  };
  assert.deepEqual(await run({ flood: 0, lost: 1 }), ["admin", 1, [false, true], 1, 2], "one lost packet, then in");
  assert.deepEqual(await run({ flood: 0, lost: 1, login: "guest" }), ["guest", 0, [false, true], 1, 2]);
  assert.deepEqual(await run({ flood: 0, login: "silent" }), ["silent", 0, [false, true], 1, 2], "twice, no more");
  assert.deepEqual(await run({ flood: 0, lost: 1 }, false), ["silent", 0, [false], 1, 1], "the guard says no");
  assert.deepEqual(await run({ flood: 1, lost: 1 }), ["silent", 0, [false], 0, 1], "flooded: not asked");
  assert.deepEqual(await run({ flood: 0 }), ["admin", 1, [false], 0, 1], "an answer: no second login");
  assert.deepEqual(await run({ flood: 0, login: "failed" }), ["failed", 0, [false], 0, 1], "a refusal is an answer");
});
