// CFG-30: the port is let go after a while without a command and opened again by the next one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { releaseWhenIdle } from "../assets/js/configcheck/idle.js";

function fake() {
  const log = [];
  const link = {
    busy: false,
    async open() { log.push("open"); },
    async close() { log.push("close"); },
    async _send(cmd) { log.push(`send ${cmd}`); return "ok"; },
  };
  let pending = null;
  const timers = { set: (fn) => (pending = fn), clear: () => { pending = null; } };
  return { link, log, timers, fire: async () => { const fn = pending; pending = null; await fn?.(); }, armed: () => pending !== null };
}

test("CFG-30: idle time lets the port go and says so; the next command opens it again", async () => {
  const f = fake();
  let told = 0;
  releaseWhenIdle(f.link, 1000, () => told++, f.timers);
  assert.ok(f.armed(), "the wait starts with the link");
  await f.fire();
  assert.deepEqual(f.log, ["close"]);
  assert.equal(told, 1);
  assert.equal(await f.link._send("ver"), "ok");
  assert.deepEqual(f.log, ["close", "open", "send ver"]);
  assert.ok(f.armed(), "the wait starts again after each command");
});

test("CFG-30: a command restarts the wait, and a busy link is not closed", async () => {
  const f = fake();
  releaseWhenIdle(f.link, 1000, () => {}, f.timers);
  await f.link._send("ver");
  assert.deepEqual(f.log, ["send ver"], "an open port is not opened again");
  f.link.busy = true;
  await f.fire();
  assert.deepEqual(f.log, ["send ver"], "busy: not closed");
  assert.ok(f.armed(), "busy: waits again");
});

test("CFG-30: closing the link on purpose stops the wait", async () => {
  const f = fake();
  releaseWhenIdle(f.link, 1000, () => {}, f.timers);
  await f.link.close();
  assert.equal(f.armed(), false);
  assert.deepEqual(f.log, ["close"]);
});

test("CFG-30: the default timers call setTimeout on its own, as a browser demands", async () => {
  const real = { set: globalThis.setTimeout, clear: globalThis.clearTimeout };
  const calls = [];
  // A browser throws "Illegal invocation" when setTimeout is called as a method of another object.
  globalThis.setTimeout = function (fn, ms) { "use strict"; if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation"); calls.push(ms); return 1; };
  globalThis.clearTimeout = function () { "use strict"; if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation"); };
  try {
    const link = { busy: false, async open() {}, async close() {}, async _send() { return "ok"; } };
    releaseWhenIdle(link, 120000);
    await link._send("ver");
    await link.close();
    assert.deepEqual(calls, [120000, 120000]);
  } finally {
    globalThis.setTimeout = real.set; globalThis.clearTimeout = real.clear;
  }
});
