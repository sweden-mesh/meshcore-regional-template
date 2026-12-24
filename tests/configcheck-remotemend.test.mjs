// CFG-31g: Mend over the mesh with the remote list (companion/remotemend.js, report.js meshWritable): the third gate
// per line, the transmit power's guard, the power read back with `get tx`, writes never retried, and only the
// changed rows read back. A fake repeater behind the guarded link keeps what it is told.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readOverMesh } from "../assets/js/configcheck/companion/remoteread.js";
import { AirtimeGuard, GuardedLink } from "../assets/js/configcheck/companion/airtime.js";
import { txRefusal, meshRows, meshOrder, mendOverMesh, rowOutcome, readBackKeys, TX_TOP } from "../assets/js/configcheck/companion/remotemend.js";
import { buildRows, mendPlan, writable, meshWritable } from "../assets/js/configcheck/report.js";
import { parseRules } from "../assets/js/configcheck/judge.js";

const KEY = "CD".repeat(32);
const V = JSON.parse(readFileSync(new URL("./data/node-rules-vectors.json", import.meta.url), "utf8"));
const RULES = parseRules(V.rules);
const JKP = RULES.counties["06"];

// A lou repeater over the mesh that keeps what it is told. `drop(cmd, n)`: the n-th try of cmd gets no answer;
// `ignore(cmd)`: answered OK, not kept.
function fakeRepeater({ board = "Heltec V3", tx = 22, drop = () => false, ignore = () => false, more = {} } = {}) {
  const dev = { name: "Torpa repeater", radio: "869.525,250.0,11,5", tx, pathHash: 0, floodAdvert: 12, floodMax: 8, home: null, def: null,
    regions: ["*", "se-sth"], iata: "GOT", relay: "own", gain: "on", loop: null, advert: 0, ...more };
  const sent = [];
  const answer = (cmd) => {
    const gets = { ver: "esp32s3-v1.19.0-lou-23rc2-asarrc-observer-915d25df (Build: 20 Dec 2026)", board, "get role": "> repeater",
      "get name": `> ${dev.name}`, "get lat": "> 0.0", "get lon": "> 0.0", "get public.key": `> ${KEY.toLowerCase()}`, "get radio": `> ${dev.radio}`,
      "get tx": `> ${dev.tx}`, "get radio.rxgain": `> ${dev.gain}`, "get af": "> 1.0", "get flood.max.unscoped": `> ${dev.floodMax}`,
      "get flood.advert.interval": `> ${dev.floodAdvert}`, "get advert.interval": `> ${dev.advert}`, ...(dev.loop ? { "get loop.detect": `> ${dev.loop}` } : {}), "get path.hash.mode": `> ${dev.pathHash}`,
      "region beacon": " beacon every 0 min (0: off)", "get cmd": "> on, counter 0, no slot", "get cmd.pubkey": `> ${"0f".repeat(32)}`, "get relay": `> ${dev.relay}, forwarded 0`, "get mqtt.iata": `> ${dev.iata}`,
      "region home": ` home is ${dev.home || "*"}`, "region default": ` default scope is ${dev.def || "<null>"}`, region: dev.regions.map((r, i) => `${i ? " " : ""}${r}${r === dev.home ? "^" : ""} F`).join("\n") };
    if (cmd in gets) return gets[cmd];
    if (ignore(cmd)) return "OK";
    let m;
    if (cmd === "region save" || cmd === "region allowf *") return "OK";
    if ((m = cmd.match(/^region def (.+)$/))) { for (const tok of m[1].split(" ")) { const n = tok.split("|")[0]; if (!dev.regions.includes(n)) dev.regions.push(n); } return "OK"; }
    if ((m = cmd.match(/^region home (\S+)$/))) { dev.home = m[1]; return ` home is now ${m[1]}`; }
    if ((m = cmd.match(/^region default (\S+)$/))) { dev.def = m[1]; return ` default scope is now ${m[1]}`; }
    if ((m = cmd.match(/^set (\S+) (.+)$/))) {
      const k = { name: "name", tx: "tx", "flood.advert.interval": "floodAdvert", "flood.max.unscoped": "floodMax", "mqtt.iata": "iata", relay: "relay", radio: "radio", "path.hash.mode": "pathHash", "radio.rxgain": "gain", "loop.detect": "loop", "advert.interval": "advert" }[m[1]];
      if (!k) return `unknown config: ${m[1]}`;
      dev[k] = /^\d+$/.test(m[2]) ? Number(m[2]) : m[2];
      return "OK";
    }
    return "Unknown command";
  };
  return { dev, sent, key: KEY, road: "usb", busy: false, last: null, tagged: false,
    async send(cmd) {
      sent.push(cmd);
      this.last = { flood: false, timeoutMs: 10, tag: "" };
      if (drop(cmd, sent.filter((c) => c === cmd).length)) throw new Error("timeout");
      const m = cmd.match(/^time (\d+)$/);
      if (m) dev.off = Number(m[1]) - Date.now() / 1000;
      if (dev.off != null) this.clock = { secs: Date.now() / 1000 + dev.off, at: Date.now() };
      return m ? "OK - clock set" : answer(cmd);
    } };
}
const link = (remote, guard = new AirtimeGuard()) => new GuardedLink(remote, guard, { hops: 1 });

// The report over the mesh for a fresh read of `remote`, as the page builds it (county picked: Jönköping).
async function report(remote) {
  const read = await readOverMesh(link(remote));
  const rows = meshRows(RULES, buildRows(RULES, read, JKP), { board: read.settings.board });
  return { read, rows, by: Object.fromEntries(rows.map((r) => [r.key, r])) };
}

test("CFG-31g: the third gate, line by line: the remote list passes, USB-only and never lines do not", () => {
  const mesh = ["region allowf *", "region def se|* se-jkp|se", "region home se-jkp", "region default se", "region save",
    "set flood.max.unscoped 16", "set flood.advert.interval 47", "set name SE-JKP-Torpa", "set relay own", "set mqtt.iata JKG", "set tx 16",
    "set path.hash.mode 2", "set loop.detect moderate", "set radio.rxgain on", "set radio.rxgain off", "set advert.interval 0"];
  for (const l of mesh) assert.ok(meshWritable(l) && writable(l), l);
  const usbOnly = ["set radio 869.618,62.5,8,8"];
  for (const l of usbOnly) assert.ok(!meshWritable(l) && writable(l), `${l}: USB only, as over USB today`);
  const never = ["reboot", "advert", "set lat 57.1", "set wifi.ssid x", "set prv.key 00", "set cmd on", "erase", "set role room", "set mqtt1.host x", "password x"];
  for (const l of never) assert.ok(!meshWritable(l) && !writable(l), `${l}: never`);
});

test("CFG-31g: the plan over the mesh drops the radio line; over USB it keeps it", async () => {
  const { read } = await report(fakeRepeater());
  const rows = buildRows(RULES, read, JKP);
  const ticks = Object.fromEntries(rows.map((r) => [r.key, { ticked: true }]));
  const usb = mendPlan(rows, ticks);
  const mesh = mendPlan(rows, ticks, { mesh: true });
  assert.ok(usb.commands.some((l) => l.startsWith("set radio ")) && usb.commands.includes("set path.hash.mode 2"));
  assert.ok(!mesh.commands.some((l) => /^set radio /.test(l)), mesh.commands.join(" | "));
  assert.deepEqual(mesh.refused, usb.commands.filter((l) => l.startsWith("set radio ")));
  assert.ok(mesh.commands.includes("set path.hash.mode 2"));
  assert.ok(mesh.commands.includes("region home se-jkp") && mesh.commands.includes("set mqtt.iata JKG"));
});

test("CFG-31g: a faulted USB-only row says change it over USB and offers no box", async () => {
  const { by } = await report(fakeRepeater());
  for (const k of ["radio"]) {
    assert.equal(by[k].verdict, "fault", k);
    assert.ok(by[k].usb && !by[k].ticked && !by[k].choices && !by[k].fix(by[k].choice).length, `${k}: over USB only`);
  }
  for (const k of ["home", "iata", "floodMax", "floodAdvert", "pathHash"]) assert.ok(!by[k].usb && by[k].fix(by[k].choice).every(meshWritable) && by[k].fix(by[k].choice).length, k);
  assert.ok(!by.relay.usb && by.relay.choices.length === 3, "relay offered");
  assert.equal(buildRows(RULES, (await report(fakeRepeater())).read, JKP).find((r) => r.key === "radio").usb, undefined, "over USB the row is as before");
});

test("CFG-31g: the power's guard: above the county maximum, above an amplified board's value, a raise, a second change", () => {
  const ok = { key: "tx", found: 22, verdict: "ok" };
  assert.equal(txRefusal(RULES, ok, 23), "county", "above 22");
  assert.equal(txRefusal({ ...RULES, txPowerMax: 30 }, ok, 25), "county", "never above 22, whatever the rule set says");
  assert.equal(TX_TOP, 22);
  assert.equal(txRefusal(RULES, ok, 18, { board: "Heltec V4.3 TFT" }), "board", "an amplified board's value");
  assert.equal(txRefusal(RULES, ok, 16, { board: "Heltec V4.3 TFT" }), null);
  const low = { key: "tx", found: 10, verdict: "ok" };
  assert.equal(txRefusal(RULES, low, 14), "raise", "above the value read");
  assert.equal(txRefusal(RULES, { ...low, verdict: "advice" }, 14), "raise", "advice is not the fault being fixed");
  assert.equal(txRefusal(RULES, { ...low, verdict: "fault" }, 14), null, "a raise that fixes the fault read");
  assert.equal(txRefusal(RULES, low, 10), null, "the same value");
  assert.equal(txRefusal(RULES, low, 6), null, "a lower one");
  assert.equal(txRefusal(RULES, low, 6, { changes: 1 }), "again", "one power change per login");
  assert.equal(txRefusal(RULES, low, 0), "county");
});

test("CFG-31g: the power row over the mesh offers only what its guard allows", async () => {
  const { by } = await report(fakeRepeater({ board: "Heltec V4.3 TFT", tx: 22 }));
  assert.equal(by.tx.verdict, "advice");
  assert.ok(by.tx.choices.length && by.tx.choices.every((c) => c <= 16), JSON.stringify(by.tx.choices));
  const low = await report(fakeRepeater({ tx: 10 }));
  assert.ok(low.by.tx.choices.every((c) => c <= 10), `no raise from 10: ${low.by.tx.choices}`);
});

test("CFG-31g: Mend over the mesh: the power last, read back with get tx, only the changed rows read back, ok per row", async () => {
  const remote = fakeRepeater({ board: "Heltec V4.3 TFT", tx: 22 });
  const { read, rows } = await report(remote);
  const state = { tx: { ticked: true, choice: 14 }, iata: { ticked: true }, relay: { ticked: true, choice: "off" } };
  const plan = mendPlan(rows, Object.fromEntries(rows.map((r) => [r.key, state[r.key] || { ticked: false }])), { mesh: true });
  assert.deepEqual(meshOrder(["set tx 14", "set mqtt.iata JKG", "set relay off"]), ["set mqtt.iata JKG", "set relay off", "set tx 14"]);
  remote.sent.length = 0;
  const r = await mendOverMesh(link(remote), plan.commands, { rules: RULES, rows, board: read.settings.board, before: read, changed: ["tx", "iata", "relay"] });
  assert.deepEqual(remote.sent, ["set relay off", "set mqtt.iata JKG", "get relay", "get mqtt.iata", "set tx 14", "get tx"]);
  assert.equal(r.txBack, "ok");
  assert.equal(remote.dev.tx, 14);
  const after = Object.fromEntries(buildRows(RULES, r.read, JKP).map((x) => [x.key, x]));
  const lines = (cmds) => cmds.map((c) => r.results.find((x) => x.command === c));
  assert.equal(rowOutcome("tx", 14, after.tx, lines(["set tx 14"])), "ok");
  assert.equal(rowOutcome("iata", undefined, after.iata, lines(["set mqtt.iata JKG"])), "ok");
  assert.equal(rowOutcome("relay", "off", after.relay, lines(["set relay off"])), "ok");
  assert.equal(r.read.readings.radio.value.sf, 11, "rows not changed are not read again");
});

test("CFG-31g: the power's read-back fails: said, and nothing else is written", async () => {
  const remote = fakeRepeater({ drop: (c) => c === "get tx" && remote.sent.includes("set tx 10") });
  const { read, rows } = await report(remote);
  remote.sent.length = 0;
  const r = await mendOverMesh(link(remote), ["set tx 10"], { rules: RULES, rows, board: read.settings.board, before: read, changed: ["tx"] });
  assert.equal(r.txBack, "failed");
  assert.deepEqual(remote.sent, ["set tx 10", "get tx", "get tx"], "the read-back is a read: tried once more");
  assert.equal(r.read.readings.tx.state, "notread");
  assert.equal(rowOutcome("tx", 10, buildRows(RULES, r.read, JKP).find((x) => x.key === "tx"), [r.results[0]]), "failed");
  // A value read back that is not the one sent fails too.
  const stuck = fakeRepeater({ ignore: (c) => c.startsWith("set tx") });
  const s = await report(stuck);
  const r2 = await mendOverMesh(link(stuck), ["set tx 10"], { rules: RULES, rows: s.rows, board: s.read.settings.board, before: s.read, changed: ["tx"] });
  assert.equal(r2.txBack, "failed");
});

test("CFG-31g: a second power change in one login is refused, and so is a raise", async () => {
  const remote = fakeRepeater({ tx: 14 });
  const { read, rows } = await report(remote);
  const session = { txChanges: 0 };
  const opts = { rules: RULES, rows, board: read.settings.board, before: read, changed: ["tx"], session };
  const one = await mendOverMesh(link(remote), ["set tx 10"], opts);
  assert.equal(one.txBack, "ok");
  remote.sent.length = 0;
  const two = await mendOverMesh(link(remote), ["set tx 6"], opts);
  assert.deepEqual(remote.sent, [], "nothing sent");
  assert.equal(two.results[0].refused, "again");
  const fresh = { ...opts, session: { txChanges: 0 } };
  const raise = await mendOverMesh(link(remote), ["set tx 18"], fresh);
  assert.equal(raise.results[0].refused, "raise");
  assert.deepEqual(remote.sent, []);
});

test("CFG-31g: a write is never retried; the batch stops at the first write that fails, the power not sent", async () => {
  const remote = fakeRepeater({ drop: (c) => c === "set relay off" });
  const { read, rows } = await report(remote);
  remote.sent.length = 0;
  const r = await mendOverMesh(link(remote), ["set tx 10", "set relay off", "set mqtt.iata JKG"], { rules: RULES, rows, board: read.settings.board, before: read, changed: ["tx", "relay", "iata"] });
  assert.equal(remote.sent.filter((c) => c === "set relay off").length, 1, "not retried");
  assert.ok(!remote.sent.includes("set mqtt.iata JKG") && !remote.sent.includes("set tx 10"), remote.sent.join(" | "));
  assert.equal(r.results.find((x) => x.command === "set tx 10").refused, "stopped");
  assert.equal(r.txBack, null);
  assert.equal(rowOutcome("relay", "off", buildRows(RULES, r.read, JKP).find((x) => x.key === "relay"), [r.results[0]]), "failed");
});

test("CFG-31g: a line off the mesh list is not sent even when handed in", async () => {
  const remote = fakeRepeater();
  const { read, rows } = await report(remote);
  remote.sent.length = 0;
  const r = await mendOverMesh(link(remote), ["set radio 869.618,62.5,8,8", "set name X"], { rules: RULES, rows, before: read, changed: [] });
  assert.deepEqual(remote.sent, []);
  assert.equal(r.results[0].refused, "gate");
});

test("CFG-31g: a region row reads the whole region group back", () => {
  assert.deepEqual(readBackKeys(["home"]).sort(), ["default", "home", "regions"]);
  assert.deepEqual(readBackKeys(["name", "relay"]), ["name", "relay"]);
});

// The site's guideline has a local advert interval (0); the shared rules may leave it out.
const FOUR = { ...RULES, advertInterval: 0, loopDetect: "moderate", rxGain: "on", checks: { ...RULES.checks, advert_interval: { differs: "advice" }, loop_detect: { differs: "advice" }, rx_gain: { differs: "advice" } } };
async function four(remote) {
  const read = await readOverMesh(link(remote));
  const rows = meshRows(FOUR, buildRows(FOUR, read, JKP), { board: read.settings.board });
  return { read, rows, by: Object.fromEntries(rows.map((r) => [r.key, r])) };
}
const only = (rows, keys) => Object.fromEntries(rows.map((r) => [r.key, { ticked: keys.includes(r.key) }]));
const KEYS4 = ["pathHash", "loop", "rxgain", "advert"];

test("the path hash size, loop detection, gain and advert interval: offered, written, read back, ok per row, no restart", async () => {
  const remote = fakeRepeater({ more: { gain: "off", loop: "off", advert: 120 } });
  const { read, rows, by } = await four(remote);
  for (const k of KEYS4) assert.ok(!by[k].usb && by[k].fix(by[k].choice).length === 1, k);
  assert.equal(by.rxgain.warn, null, "gain on needs no warning");
  const plan = mendPlan(rows, only(rows, KEYS4), { mesh: true });
  assert.deepEqual([...plan.commands].sort(), ["set advert.interval 0", "set loop.detect moderate", "set path.hash.mode 2", "set radio.rxgain on"]);
  assert.deepEqual([plan.refused, plan.restart, plan.warn], [[], false, []]);
  const r = await mendOverMesh(link(remote), plan.commands, { rules: FOUR, rows, before: read, changed: KEYS4 });
  assert.deepEqual([remote.dev.pathHash, remote.dev.loop, remote.dev.gain, remote.dev.advert], [2, "moderate", "on", 0]);
  const after = Object.fromEntries(buildRows(FOUR, r.read, JKP).map((x) => [x.key, x]));
  for (const k of KEYS4) assert.equal(rowOutcome(k, by[k].choice, after[k], r.results), "ok", k);
});

test("each of the four, answered OK but not kept, is said failed", async () => {
  const remote = fakeRepeater({ more: { pathHash: 1, gain: "off", loop: "off", advert: 120 }, ignore: (c) => c.startsWith("set ") });
  const { read, rows, by } = await four(remote);
  const plan = mendPlan(rows, only(rows, KEYS4), { mesh: true });
  const r = await mendOverMesh(link(remote), plan.commands, { rules: FOUR, rows, before: read, changed: KEYS4 });
  const after = Object.fromEntries(buildRows(FOUR, r.read, JKP).map((x) => [x.key, x]));
  for (const k of KEYS4) assert.equal(rowOutcome(k, by[k].choice, after[k], r.results), "failed", k);
});

test("gain off, a board whose maker wants it off: offered over the mesh, with a warning, sent just before the power", async () => {
  const board = FOUR.rxGainOffBoards[0];
  const { rows, by } = await four(fakeRepeater({ board, more: { gain: "on" } }));
  assert.deepEqual(by.rxgain.fix(by.rxgain.choice), ["set radio.rxgain off"]);
  assert.deepEqual(mendPlan(rows, only(rows, ["rxgain"]), { mesh: true }).warn, ["rxgain"]);
  assert.deepEqual(meshOrder(["set tx 14", "set radio.rxgain off", "set relay off"]), ["set relay off", "set radio.rxgain off", "set tx 14"]);
});

test("a radio without the gain: skipped over the mesh as over USB, the rest still sent", async () => {
  const remote = fakeRepeater({ more: { gain: "off" } });
  const { read, rows } = await four(remote);
  const send = remote.send;
  remote.send = async function (cmd) { const a = await send.call(this, cmd); return cmd === "set radio.rxgain on" ? "Error: unsupported" : a; };
  const r = await mendOverMesh(link(remote), ["set radio.rxgain on", "set relay off"], { rules: FOUR, rows, before: read, changed: [] });
  assert.ok(r.results[0].ok && r.results[0].skipped);
  assert.equal(remote.dev.relay, "off");
});

test("CFG-51: over the mesh the clock comes with the answers: no command for it, behind is mended, ahead gets the words", async () => {
  const remote = fakeRepeater({ more: { off: -7200 } });
  const { read, rows, by } = await report(remote);
  assert.ok(!remote.sent.includes("clock"));
  assert.deepEqual([by.clock.found, by.clock.verdict, by.clock.ticked], [-7200, "fault", true]);
  const plan = mendPlan(rows, Object.fromEntries(rows.filter((r) => r.key !== "clock").map((r) => [r.key, { ticked: false }])), { mesh: true });
  assert.match(plan.commands.join(), /^time \d{10}$/);
  remote.sent.length = 0;
  const r = await mendOverMesh(link(remote), plan.commands, { rules: RULES, rows, before: read, changed: ["clock"] });
  assert.deepEqual(remote.sent, plan.commands, "one write, nothing sent to read it back");
  const after = buildRows(RULES, r.read, JKP).find((x) => x.key === "clock");
  assert.equal(after.verdict, "ok");
  assert.equal(rowOutcome("clock", undefined, after, r.results), "ok");
  const ahead = (await report(fakeRepeater({ more: { off: 100800 } }))).by.clock;
  assert.deepEqual([ahead.verdict, ahead.ticked, ahead.note, ahead.fix()], ["fault", false, "clockAhead", []]);
});
