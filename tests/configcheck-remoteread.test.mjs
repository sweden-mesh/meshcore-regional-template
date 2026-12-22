// CFG-31f: partial reads over a weak link (companion/remoteread.js): a fake repeater behind the guarded link
// that drops replies, the stop after three in a row, "Read the rest", and a region tree that may be cut.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readOverMesh, NOT_READ, MISSES, REGION_CUT } from "../assets/js/configcheck/companion/remoteread.js";
import { AirtimeGuard, GuardedLink } from "../assets/js/configcheck/companion/airtime.js";
import { buildRows, mendPlan } from "../assets/js/configcheck/report.js";
import { parseRules } from "../assets/js/configcheck/judge.js";

const KEY = "AB".repeat(32);
const V = JSON.parse(readFileSync(new URL("./data/node-rules-vectors.json", import.meta.url), "utf8"));
const RULES = parseRules(V.rules);
const REPLIES = {
  ver: "v1.19.0-lou-23 (Build: 20 Dec 2026)", board: "Heltec V3", "get role": "> repeater", "get name": "> SE-JKP-Test",
  "get lat": "> 57.78260", "get lon": "> 14.16180", "get public.key": `> ${"ab".repeat(32)}`, region: "* F\n se F\n  se-jkp^ F",
  "region default": " default scope is se", "get radio": "> 869.618,62.5,8,8", "get tx": "> 22", "get radio.rxgain": "> on",
  "get af": "> 1.0", "get flood.max.unscoped": "> 2", "get flood.advert.interval": "> 12", "get advert.interval": "> 0", "get path.hash.mode": "> 1",
  "get loop.detect": "> moderate", "get owner.info": "> test",
};
const CORE = ["ver", "board", "get role", "get name", "get lat", "get lon", "get public.key", "region", "region default", "get radio", "get tx",
  "get radio.rxgain", "get af", "get flood.max.unscoped", "get flood.advert.interval", "get advert.interval", "get path.hash.mode", "get loop.detect", "get owner.info"];

// A repeater over the mesh: `drop(cmd, n)` true loses the n-th try's reply (a timeout); `replies` its answers.
function fakeRemote({ drop = () => false, replies = REPLIES } = {}) {
  const sent = [];
  return { sent, key: KEY, road: "usb", busy: false, last: null, tagged: false,
    async send(cmd) {
      sent.push(cmd);
      this.last = { flood: false, timeoutMs: 10, tag: "" };
      if (drop(cmd, sent.filter((c) => c === cmd).length)) throw new Error("timeout");
      return replies[cmd] ?? "Unknown command";
    } };
}
const guarded = (remote, guard = new AirtimeGuard()) => new GuardedLink(remote, guard, { hops: 1 });

test("CFG-31f: one reply lost: the retry reads it and the read is whole", async () => {
  const remote = fakeRemote({ drop: (c, n) => c === "get tx" && n === 1 });
  const r = await readOverMesh(guarded(remote));
  assert.equal(r.halted, null);
  assert.deepEqual(r.unread, []);
  assert.equal(r.readings.tx.value, 22);
  assert.equal(remote.sent.filter((c) => c === "get tx").length, 2);
});

test("CFG-31f: a command never answered is not read over the mesh, and the read goes on", async () => {
  const remote = fakeRemote({ drop: (c) => c === "get tx" });
  const r = await readOverMesh(guarded(remote));
  assert.equal(r.halted, null);
  assert.deepEqual(r.unread, ["tx"]);
  assert.equal(r.readings.tx.state, "notread", "the state the page's verdict text is keyed by");
  assert.equal(r.readings.af.value, "1.0");
  assert.equal(r.settings.txPower, undefined, "not judged");
});

test("CFG-31f: two in a row unanswered and then an answer: no stop", async () => {
  const lost = new Set(["get radio", "get tx"]);
  const r = await readOverMesh(guarded(fakeRemote({ drop: (c) => lost.has(c) })));
  assert.equal(r.halted, null);
  assert.deepEqual(r.unread, ["radio", "tx"]);
});

test("CFG-31f: three unanswered but not in a row: no stop", async () => {
  const lost = new Set(["board", "get tx", "get path.hash.mode"]);
  const r = await readOverMesh(guarded(fakeRemote({ drop: (c) => lost.has(c) })));
  assert.equal(r.halted, null);
  assert.deepEqual(r.unread, ["board", "tx", "pathHash"]);
});

test("CFG-31f: three in a row unanswered: stop; what was read stays, the rest is not read; Read the rest finishes it", async () => {
  const lost = new Set(["get radio", "get tx", "get radio.rxgain"]);
  const remote = fakeRemote({ drop: (c) => lost.has(c) });
  const progress = [];
  const r = await readOverMesh(guarded(remote), { onProgress: (p) => progress.push(p) });
  assert.equal(MISSES, 3);
  assert.equal(r.halted, "unanswered");
  assert.equal(r.stopped, false);
  assert.equal(remote.sent.at(-1), "get radio.rxgain", "nothing sent after the third");
  assert.equal(remote.sent.length, 9 + 6, "ver and 8 read once (region home follows from the tree), three tried twice");
  assert.deepEqual(r.unread, ["radio", "tx", "rxgain", "af", "floodMax", "floodAdvert", "advert", "pathHash", "loop", "owner"]);
  assert.equal(r.readings.default.state, "ok");
  assert.equal(r.settings.defaultRegion, "se");
  assert.equal(r.settings.radio, undefined);
  assert.ok(progress.some((p) => p.key === "af" && p.state === NOT_READ), "the rest reported as not read");
  // The report: the rows read, and "not read over the mesh" for the rest, with nothing to Mend there.
  const rows = buildRows(RULES, r);
  const by = Object.fromEntries(rows.map((x) => [x.key, x]));
  assert.equal(by.tx.verdict, NOT_READ);
  assert.equal(by.pathHash.verdict, NOT_READ);
  assert.notEqual(by.default.verdict, NOT_READ);
  assert.ok(!mendPlan(rows).commands.some((l) => /^set (tx|radio|path)/.test(l)));
  // Read the rest, after a new login: the first unread command first, ver not asked again, the tag state restored.
  const again = fakeRemote();
  const link = guarded(again);
  const r2 = await readOverMesh(link, { from: r });
  assert.deepEqual(again.sent, CORE.slice(9));
  assert.equal(again.tagged, true, "tagged as after ver");
  assert.equal(r2.halted, null);
  assert.deepEqual(r2.unread, []);
  assert.equal(r2.readings.tx.value, 22);
  assert.equal(r2.readings.default.state, "ok", "the first read kept");
  assert.equal(r2.settings.pathHashMode, 1);
});

test("CFG-31f: Read the rest stops at the airtime budget and leaves the rest not read", async () => {
  const first = await readOverMesh(guarded(fakeRemote({ drop: (c) => ["get radio", "get tx", "get radio.rxgain"].includes(c) })));
  const guard = new AirtimeGuard();
  const step = guard.cost("get radio", "", { hops: 1 });
  guard._add(KEY, guard.limits.budgetS - 2.5 * step);
  const again = fakeRemote();
  const r = await readOverMesh(new GuardedLink(again, guard, { hops: 1 }), { from: first });
  assert.equal(r.halted, "budget");
  assert.ok(again.sent.length >= 1 && again.sent.length < 10, `sent ${again.sent.length}`);
  assert.ok(r.unread.length > 0 && r.unread.length < 10);
  assert.ok(guard.usedS(KEY) <= guard.limits.budgetS);
});

test("CFG-31f: ver unanswered: stopped, nothing more sent", async () => {
  const remote = fakeRemote({ drop: (c) => c === "ver" });
  const r = await readOverMesh(guarded(remote));
  assert.equal(r.stopped, true);
  assert.deepEqual(remote.sent, ["ver", "ver"]);
  assert.deepEqual(r.settings, {});
});

test("CFG-31f: a region tree of 155 bytes or more may be cut: its rows say so and Mend offers no region change", async () => {
  // A tree that leaves the county's scope out, so the judge faults the regions and Mend would offer them.
  let cut = "* F\n eu F\n  europe F\n";
  for (let i = 0; cut.length < 200; i++) cut += ` r${i} F\n`;
  const tree = (bytes) => cut.slice(0, bytes);
  for (const [bytes, incomplete] of [[REGION_CUT, true], [REGION_CUT + 4, true], [REGION_CUT - 1, false]]) {
    const r = await readOverMesh(guarded(fakeRemote({ replies: { ...REPLIES, region: tree(bytes), "region home": " home is se-jkp" } })));
    assert.equal(Boolean(r.readings.regions.incomplete), incomplete, `${bytes} bytes`);
    assert.equal(r.incomplete, incomplete);
    const rows = buildRows(RULES, r);
    const regionRows = rows.filter((x) => x.group === "regions");
    assert.ok(regionRows.length >= 2);
    const plan = mendPlan(rows, Object.fromEntries(regionRows.map((x) => [x.key, { ticked: true }])));
    if (incomplete) {
      assert.ok(regionRows.every((x) => x.note === "incomplete" && !x.ticked && !x.fix(x.choice).length), `${bytes}: marked, nothing to Mend`);
      assert.ok(!plan.commands.some((l) => l.startsWith("region ")), `${bytes}: no region line: ${plan.commands}`);
    } else {
      assert.ok(regionRows.every((x) => x.note !== "incomplete"));
      assert.ok(plan.commands.some((l) => l.startsWith("region ")), `${bytes}: the region Mend as before`);
    }
  }
  assert.equal(REGION_CUT, 155);
});

test("CFG-31f: the texts, sv and en", () => {
  const strings = (f) => Object.fromEntries([...readFileSync(new URL(`../i18n/${f}`, import.meta.url), "utf8")
    .matchAll(/^\[([a-z0-9_]+)\]\nother = "((?:[^"\\]|\\.)*)"$/gm)].map((m) => [m[1], m[2]]));
  const T = { sv: strings("sv.toml"), en: strings("en.toml") };
  for (const lang of ["sv", "en"]) for (const k of ["verdict_notread", "remoteunanswered", "remotepartial", "remoterest", "remoterestnote", "remoterestpw", "regionsincomplete"]) {
    assert.ok(T[lang][`cc_${k}`], `${lang} cc_${k}`);
    assert.doesNotMatch(T[lang][`cc_${k}`], /\u2014/);
  }
  assert.equal(T.en.cc_verdict_notread, "Not read over the mesh");
  assert.equal(T.sv.cc_verdict_notread, "Inte läst via meshen");
  assert.match(T.en.cc_regionsincomplete, /may be incomplete/);
  assert.equal(T.en.cc_remoterest, "Read the rest");
});

// CFG-31k: an Observer build over the mesh, the slot presets with it; a build without the Observer asks none.
const OBSERVER = { ...REPLIES, ver: "v1.19.0-lou-23-observer-1a2b3c4d (Build: 20 Dec 2026)", "get mqtt.iata": "> JKG",
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`get mqtt${n}.preset`, n === 1 ? "> meshat.se" : "> none"])) };

test("CFG-31k: over the mesh the MQTT slots are read on an Observer build only", async () => {
  const plain = fakeRemote();
  await readOverMesh(guarded(plain));
  assert.ok(!plain.sent.some((c) => /^get mqtt\d\.preset$/.test(c)), `no slot without the Observer: ${plain.sent.join(", ")}`);
  const obs = fakeRemote({ replies: OBSERVER });
  const r = await readOverMesh(guarded(obs));
  assert.deepEqual(obs.sent.filter((c) => /^get mqtt\d\.preset$/.test(c)), [1, 2, 3, 4, 5, 6].map((n) => `get mqtt${n}.preset`));
  assert.deepEqual(r.unread, []);
});

test("CFG-31k: a budget stop over the mesh leaves only optional reads not read", async () => {
  // A guard with room for every read but the last three: what it refuses must be optional.
  const all = new AirtimeGuard();
  await readOverMesh(guarded(fakeRemote({ replies: OBSERVER }), all));
  const tight = new AirtimeGuard({ limits: { budgetS: all.usedS(KEY) - 0.5 } });
  const remote = fakeRemote({ replies: OBSERVER });
  const r = await readOverMesh(guarded(remote, tight));
  assert.equal(r.halted, "budget");
  assert.ok(r.unread.length >= 1, "the budget stopped the read");
  assert.ok(r.unread.every((k) => ["mqtt3", "mqtt4", "mqtt5", "mqtt6"].includes(k)), `only optional slots unread: ${r.unread.join(" ")}`);
  assert.equal(remote.sent.at(-1).startsWith("get mqtt"), true);
});
