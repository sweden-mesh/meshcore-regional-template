// CFG-35..37: the name read alone before the choice (companion/reader.js readSelf), the progress bar's steps
// (companion/progress.js MeshProgress) and GuardedLink's hooks that move them (companion/airtime.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { MeshProgress } from "../assets/js/configcheck/companion/progress.js";
import { GuardedLink, AirtimeGuard } from "../assets/js/configcheck/companion/airtime.js";
import { readSelf } from "../assets/js/configcheck/companion/reader.js";
import { consoleLink, requestBluetooth } from "../assets/js/configcheck/transport.js";
import { detectUsb } from "../assets/js/configcheck/detect.js";
import { fakePort, companionFirmware, fakeBluetoothCompanion, fast } from "./configcheck-fakes.mjs";

const KEY = "AB".repeat(32);
const read = (cmd) => ({ cmd, key: cmd, label: cmd });

test("CFG-37: the login, then one step a planned command; N of M counts the commands only", () => {
  const p = new MeshProgress().add("login", [{ kind: "login", cmd: "login", label: "Login" }]).add("read", [read("ver")]);
  p.start("login");
  assert.equal(p.current.kind, "login");
  assert.equal(p.index, 0, "the login is not one of the N");
  p.reply("login", true);
  p.add("read", ["board", "get tx", "get af"].map(read));
  assert.equal(p.total, 5);
  assert.equal(p.commands.length, 4);
  p.start("ver"); p.reply("ver", "x");
  p.start("board");
  assert.equal(p.index, 2);
  assert.equal(p.finished, 2);
  p.reply("board", true);
  p.start("get tx"); p.retry("get tx"); p.reply("get tx", true);
  p.start("get af"); p.retry("get af"); p.reply("get af", false);
  assert.deepEqual(p.steps.map((s) => s.state), ["done", "done", "done", "done", "lost"]);
  assert.equal(p.retried, 1, "a retry that got its answer");
  assert.equal(p.lost, 1);
  assert.equal(p.current, null);
});

test("CFG-37: a step the guard refused stays left; one that followed from another is skipped", () => {
  const p = new MeshProgress().add("read", ["region", "region home", "get tx"].map(read));
  p.skip("region home");
  p.start("get tx");
  p.reply("get tx", false, { refused: true });
  assert.deepEqual(p.steps.map((s) => s.state), ["waiting", "skipped", "waiting"]);
  assert.equal(p.finished, 1);
  p.skip("region");
  p.start("region");
  assert.equal(p.steps[0].state, "skipped", "skip only moves a waiting step, and start finds no unfinished one");
});

test("CFG-37: Mend's read-back replaced by the read's own plan, in place, before the power", () => {
  const p = new MeshProgress().add("write", [{ kind: "write", cmd: "set mqtt.iata JKG" }]).add("rb", ["get mqtt.iata", "region"].map(read))
    .add("power", [{ kind: "write", cmd: "set tx 14" }, read("get tx")]);
  p.start("set mqtt.iata JKG"); p.reply("set mqtt.iata JKG", true);
  p.replace("rb", ["region", "region home", "get mqtt.iata"].map(read));
  assert.deepEqual(p.steps.map((s) => s.cmd), ["set mqtt.iata JKG", "region", "region home", "get mqtt.iata", "set tx 14", "get tx"]);
  // A group that has started keeps its started steps; an empty group's steps go where it ends, or last.
  p.start("region");
  p.replace("rb", ["region", "get name"].map(read));
  assert.deepEqual(p.steps.map((s) => s.cmd), ["set mqtt.iata JKG", "region", "get name", "set tx 14", "get tx"]);
  const q = new MeshProgress().add("write", [{ kind: "write", cmd: "a" }]).replace("rb", [read("b")]);
  assert.deepEqual(q.steps.map((s) => s.cmd), ["a", "b"]);
});

function fakeRemote(answer) {
  const sent = [];
  return { sent, key: KEY, road: "usb", busy: false, last: null,
    async send(cmd) { sent.push(cmd); this.last = { flood: false, timeoutMs: 10, tag: "01|" }; const r = answer(cmd, sent.filter((c) => c === cmd).length); if (r == null) throw new Error("timeout"); return r; } };
}

test("CFG-37: GuardedLink tells the bar each try, the retry and the outcome", async () => {
  const ev = [];
  const hooks = { onSend: (c) => ev.push(["send", c]), onRetry: (c) => ev.push(["retry", c]), onReply: (c, r, e) => ev.push(["reply", c, r, e?.code ?? e?.message ?? null]) };
  const once = new GuardedLink(fakeRemote((c, n) => (n === 1 ? null : "> 22")), new AirtimeGuard(), { hops: 1, ...hooks });
  assert.equal(await once.send("get tx"), "> 22");
  assert.deepEqual(ev, [["send", "get tx"], ["retry", "get tx"], ["send", "get tx"], ["reply", "get tx", "> 22", null]]);
  ev.length = 0;
  const never = new GuardedLink(fakeRemote(() => null), new AirtimeGuard(), { hops: 1, ...hooks });
  await assert.rejects(never.send("get af"), /timeout/);
  assert.deepEqual(ev.at(-1), ["reply", "get af", null, "timeout"]);
  ev.length = 0;
  const write = new GuardedLink(fakeRemote(() => null), new AirtimeGuard(), { hops: 1, ...hooks });
  await assert.rejects(write.send("set tx 20"), /timeout/);
  assert.deepEqual(ev, [["send", "set tx 20"], ["reply", "set tx 20", null, "timeout"]], "a write is not retried");
  ev.length = 0;
  const guard = new AirtimeGuard();
  guard._add(KEY, guard.limits.budgetS);
  await assert.rejects(new GuardedLink(fakeRemote(() => "> 1"), guard, { hops: 1, ...hooks }).send("get tx"), { code: "budget" });
  assert.deepEqual(ev, [["reply", "get tx", null, "budget"]], "refused: nothing sent");
});

test("CFG-36: before the choice only SELF_INFO: none sent when detection has it, APP_START alone otherwise", async () => {
  const frames = [];
  const usb = consoleLink(fakePort(companionFirmware({}, frames)), fast);
  await usb.open();
  const found = await detectUsb(usb, { probeMs: 300 });
  const before = frames.length;
  const r = await readSelf(found.link, { selfInfo: found.frame });
  assert.equal(r.self.value.name, "SE-JKP-Kompis");
  assert.equal(r.frame, found.frame);
  assert.equal(frames.length, before, "nothing sent");
  const f = fakeBluetoothCompanion({});
  const link = await requestBluetooth(f.bluetooth, { timeoutMs: 500 });
  await link.open();
  const b = await readSelf(link);
  assert.equal(b.self.state, "ok");
  assert.equal(b.self.value.name, "SE-JKP-Kompis");
  assert.ok(b.frame?.[0] === 5, "the frame kept for readCompanion");
  assert.deepEqual(f.written.map((x) => x.slice(0, 2)), ["01"], "APP_START only");
});
