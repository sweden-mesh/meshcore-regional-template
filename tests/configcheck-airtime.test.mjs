// CFG-31e: the airtime guard for the check over the mesh (companion/airtime.js): time on air, the logins, the
// flooded-login gap, the budget per repeater, direct-only commands and the one retry of a read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { timeOnAir, textBytes, preambleFor, isRead, AirtimeGuard, GuardedLink, rawRemote, LIMITS, LOGIN_BYTES, LOGIN_REPLY_BYTES } from "../assets/js/configcheck/companion/airtime.js";
import { readNode } from "../assets/js/configcheck/reader.js";

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} not within ${tol} of ${b}`);
const KEY = "AB".repeat(32), OTHER = "CD".repeat(32);

test("CFG-31e: time on air at SF8/BW62.5/CR4:8, against the plan's table", () => {
  // The firmware's preamble at SF8 is 32 symbols: RadioLib's formula gives these.
  near(timeOnAir(38), 0.5089, 0.0005, "38 bytes");
  near(timeOnAir(182), 1.6886, 0.0005, "182 bytes");
  near(timeOnAir(102), 1.0332, 0.0005, "102 bytes");
  // The plan's table: 182 bytes ≈ 1.72 s holds (2 %); its 38 bytes ≈ 0.41 s is the 8-symbol preamble's figure.
  near(timeOnAir(182), 1.72, 0.04, "the plan's 182 bytes");
  near(timeOnAir(38, { preamble: 8 }), 0.41, 0.005, "the plan's 38 bytes, preamble 8");
  near(timeOnAir(LOGIN_BYTES), 0.80, 0.06, "the plan's login request");
  near(timeOnAir(LOGIN_REPLY_BYTES), 0.54, 0.02, "the plan's login reply");
  assert.equal(preambleFor(8), 32);
  assert.equal(preambleFor(9), 16);
  // SF12 at BW125: a symbol of 32.768 ms, so low data rate optimisation is on: 300 bits in blocks of 40 is 8
  // blocks of 5 symbols, and 16 + 8 + 4.25 + 40 = 68.25 symbols.
  near(timeOnAir(38, { sf: 12, bw: 125, cr: 5 }), 68.25 * 0.032768, 1e-9, "SF12 LDRO");
  assert.ok(timeOnAir(39) >= timeOnAir(38));
});

test("CFG-31e: a text packet's bytes: header, path, hashes, MAC and 16-byte blocks", () => {
  assert.equal(textBytes("get tx", 0), 6 + 16);
  assert.equal(textBytes("get tx", 2), 8 + 16);
  assert.equal(textBytes("x".repeat(11), 0), 22);   // 5 + 11 = 16: one block
  assert.equal(textBytes("x".repeat(12), 0), 38);   // 17: two
  assert.equal(textBytes("å", 1, 2), 6 + 2 + 16);
});

test("CFG-31e: at most 3 logins a page load, flooded or not, to any repeater", () => {
  const g = new AirtimeGuard();
  for (let i = 0; i < LIMITS.logins; i++) {
    assert.equal(g.canLogin(i ? OTHER : KEY, { flood: false, hops: 1 }), null, `login ${i + 1}`);
    g.loginSent(i ? OTHER : KEY, { flood: false, hops: 1 });
  }
  assert.deepEqual(g.canLogin(KEY, { flood: false, hops: 1 }), { why: "logins" });
  assert.deepEqual(g.canLogin("EF".repeat(32), { flood: false, hops: 0 }), { why: "logins" });
});

test("CFG-31e: one flooded login per 5 minutes; a direct login is not held back", () => {
  let now = 1_000_000;
  const g = new AirtimeGuard({ now: () => now });
  g.loginSent(KEY, { flood: true });
  now += 5 * 60 * 1000 - 1000;
  assert.deepEqual(g.canLogin(OTHER, { flood: true }), { why: "flood-wait", waitMs: 1000 });
  assert.equal(g.canLogin(OTHER, { flood: false, hops: 2 }), null);
  now += 1000;
  assert.equal(g.canLogin(OTHER, { flood: true }), null);
});

test("CFG-31e: a flood costs R transmissions, a direct packet relays + 1", () => {
  const g = new AirtimeGuard();
  const one = timeOnAir(LOGIN_BYTES) + timeOnAir(LOGIN_REPLY_BYTES);
  near(g.loginCost({ flood: true }), one * 30, 1e-9, "flooded login, R = 30");
  near(new AirtimeGuard({ limits: { floodRelays: 10 } }).loginCost({ flood: true }), one * 10, 1e-9, "R is a setting");
  near(g.cost("get tx", "> 22", { hops: 2 }), 3 * (timeOnAir(textBytes("get tx", 2)) + timeOnAir(textBytes("> 22", 2))), 1e-9, "2 relays: 3 times");
  near(g.cost("get tx", null, { hops: 0 }), timeOnAir(textBytes("get tx", 0)), 1e-9, "no reply, no relay");
  // CFG-48: the way back is not known, so a reply to a direct command is reckoned over one relay.
  near(g.cost("get tx", "> 22", { hops: 0 }), timeOnAir(textBytes("get tx", 0)) + 2 * timeOnAir(textBytes("> 22", 1)), 1e-9, "out direct, back over one relay");
  near(g.loginCost({ flood: false, hops: 0 }), timeOnAir(LOGIN_BYTES) + 2 * timeOnAir(LOGIN_REPLY_BYTES + 1), 1e-9, "and a login's answer");
  // The measured quick check on LOUTEST, 2026-12-23: 5.87 s on the air (planning note CFG-32f), 3.35 s before CFG-48.
  near(g.cost("ver", "x".repeat(71), { hops: 0 }) + g.cost("01|get config", "x".repeat(143), { hops: 0 }), 5.87, 0.6, "LOUTEST");
  g.loginSent(KEY, { flood: true });
  near(g.usedS(KEY), one * 30, 1e-9, "counted for that repeater");
  assert.equal(g.usedS(OTHER), 0);
});

test("CFG-31e: commands go direct only", () => {
  const g = new AirtimeGuard();
  assert.deepEqual(g.canSend(KEY, "get tx", { flood: true }), { why: "flooded" });
  assert.deepEqual(g.canSend(KEY, "get tx", { hops: -1 }), { why: "flooded" });
  assert.equal(g.canSend(KEY, "get tx", { hops: 0 }), null);
});

test("CFG-31e: 180 s per repeater: a command that would pass it is refused, another repeater keeps its own", () => {
  const g = new AirtimeGuard();
  const step = g.cost("get tx", "", { hops: 3 });
  g._add(KEY, LIMITS.budgetS - step);
  assert.equal(g.canSend(KEY, "get tx", { hops: 3 }), null, "exactly at the budget is allowed");
  g._add(KEY, 0.001);
  assert.deepEqual(g.canSend(KEY, "get tx", { hops: 3 }), { why: "budget" });
  assert.equal(g.canSend(OTHER, "get tx", { hops: 3 }), null);
  assert.deepEqual(g.canLogin(KEY, { flood: false, hops: 3 }), { why: "budget" });
  assert.equal(new AirtimeGuard().canLogin(KEY, { flood: false, hops: 3 }), null);
});

// A remote link (remote.js) that answers from `answer(cmd, n)`: a string, or null for a timeout. `flood` the 06 SENT's flag.
function fakeRemote(answer, { flood = false } = {}) {
  const sent = [];
  return { sent, key: KEY, road: "usb", busy: false, last: null,
    async send(cmd) {
      sent.push(cmd);
      this.last = { flood, timeoutMs: 10, tag: "01|" };
      const r = answer(cmd, sent.filter((c) => c === cmd).length);
      if (r == null) throw new Error("timeout");
      return r;
    } };
}

test("CFG-31e: a timed-out read is tried once more, a write never", async () => {
  const lost = fakeRemote((c, n) => (n === 1 ? null : "> 22"));
  const raw = [];
  const link = new GuardedLink(lost, new AirtimeGuard(), { hops: 1, onRaw: (x) => raw.push(x) });
  assert.equal(await link.send("get tx"), "> 22");
  assert.deepEqual(lost.sent, ["get tx", "get tx"]);
  assert.deepEqual(raw, ["> get tx", "> get tx\n> 22"]);
  const never = fakeRemote(() => null);
  const l2 = new GuardedLink(never, new AirtimeGuard(), { hops: 1 });
  await assert.rejects(l2.send("get tx"), /timeout/);
  assert.equal(never.sent.length, 2, "one retry, not two");
  const write = fakeRemote(() => null);
  await assert.rejects(new GuardedLink(write, new AirtimeGuard(), { hops: 1 }).send("set tx 20"), /timeout/);
  assert.deepEqual(write.sent, ["set tx 20"]);
  assert.equal(isRead("get radio"), true);
  assert.equal(isRead("07|region"), true);
  assert.equal(isRead("region save"), false);
});

test("CFG-31e: a command the companion sent by flood is counted at R and stops the session", async () => {
  const remote = fakeRemote(() => "> 22", { flood: true });
  const guard = new AirtimeGuard();
  const link = new GuardedLink(remote, guard, { hops: 1 });
  await assert.rejects(link.send("get tx"), { code: "flooded" });
  near(guard.usedS(KEY), guard.cost("01|get tx", "01|> 22", { flood: true }), 1e-9, "counted as a flood");
  await assert.rejects(link.send("get af"), { code: "flooded" });
  assert.deepEqual(remote.sent, ["get tx"], "nothing more sent");
});

test("CFG-31e: the budget stops a read over a long path; nothing is sent past it", async () => {
  const remote = fakeRemote((c) => (c === "ver" ? "v1.19.0 (Build: 1 Dec 2026)" : "> 1"));
  const guard = new AirtimeGuard();
  const link = new GuardedLink(remote, guard, { hops: 12 });
  const r = await readNode(link);
  assert.ok(remote.sent.length > 3 && remote.sent.length < 19, `sent ${remote.sent.length}`);
  assert.equal(link.stopped, "budget");
  assert.ok(guard.usedS(KEY) <= LIMITS.budgetS, `used ${guard.usedS(KEY)}`);
  assert.equal(r.readings.pathHash.state, "unreadable");
  // Two relays: the whole core read fits, as the plan's table says (about 59 s with short replies).
  const near2 = fakeRemote((c) => (c === "ver" ? "v1.19.0 (Build: 1 Dec 2026)" : "> 1"));
  const g2 = new AirtimeGuard();
  await readNode(new GuardedLink(near2, g2, { hops: 2 }));
  assert.equal(near2.sent.length, 21, "ver and the 20 core reads");
  assert.ok(g2.usedS(KEY) > 40 && g2.usedS(KEY) < 90, `used ${g2.usedS(KEY)}`);
});

test("CFG-31e: the raw log's line for a command over the mesh hides the owner key", () => {
  assert.equal(rawRemote("get cmd.pubkey", `> ${"ab".repeat(32)}`, "dold"), "> get cmd.pubkey\n> [dold]");
  assert.equal(rawRemote("get tx", null), "> get tx");
});

test("CFG-31e: the limits are the plan's: 180 s, 3 logins, 5 minutes between flooded logins, R = 30", () => {
  assert.deepEqual({ ...LIMITS }, { budgetS: 180, logins: 3, loginRetries: 1, floodGapMs: 300000, floodRelays: 30 });
  assert.deepEqual({ ...new AirtimeGuard().limits }, { budgetS: 180, logins: 3, loginRetries: 1, floodGapMs: 300000, floodRelays: 30 });
});

test("CFG-49: one more try of a lost login a page load, not one of the 3 logins, and inside the budget", () => {
  const g = new AirtimeGuard(), way = { flood: false, hops: 1 };
  g.loginSent(KEY, way);
  const one = g.usedS(KEY);
  assert.equal(g.canRetryLogin(KEY, way), true);
  g.loginSent(KEY, { ...way, again: true });
  near(g.usedS(KEY), 2 * one, 1e-9, "its airtime counts");
  assert.equal(g.logins, 1, "not one of the owner's logins");
  assert.equal(g.canRetryLogin(OTHER, way), false, "once a page load, whichever repeater");
  g.loginSent(KEY, way); g.loginSent(KEY, way);
  assert.deepEqual(g.canLogin(KEY, way), { why: "logins" });
  assert.ok(LIMITS.logins + LIMITS.loginRetries < 5, "under the lou repeater's 5 wrong passwords in 10 minutes");
  const full = new AirtimeGuard();
  full._add(KEY, LIMITS.budgetS - full.loginCost(way) + 0.001);
  assert.equal(full.canRetryLogin(KEY, way), false, "no airtime left");
});
