// The config check's reader (CFG-3): the command table, flavours from `ver`, "??:" as not in this firmware,
// the parsers, and a whole read against console answers (tests/data/configcheck-consoles.json).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseVer, parseRegionTree, regionIn, notInFirmware, reading, toSettings, commandsFor, readNode, COMMANDS, rawEntry, shortValue } from "../assets/js/configcheck/reader.js";
import { SerialLink, extractText } from "../assets/js/wizard/serial.js";

const C = JSON.parse(readFileSync(new URL("./data/configcheck-consoles.json", import.meta.url), "utf8"));

// A console like examples/simple_repeater/main.cpp: echo, then "  -> reply"; bare `region` prints the tree
// itself. An unknown command gets the core's "??:" for a get.
function fakePort(answers, sent = []) {
  let ctrl;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const readable = new ReadableStream({ start(c) { ctrl = c; } });
  const writable = new WritableStream({
    write(chunk) {
      const cmd = dec.decode(chunk).replace(/\r$/, "");
      sent.push(cmd);
      const a = Object.hasOwn(answers, cmd) ? answers[cmd] : cmd.startsWith("get ") ? `??: ${cmd.slice(4)}` : "Unknown command";
      setTimeout(() => {
        ctrl.enqueue(enc.encode(cmd + "\n"));
        if (cmd === "region") setTimeout(() => ctrl.enqueue(enc.encode("  -> " + a.replace(/\n/g, "\r\n"))), 5);
        else if (a) setTimeout(() => ctrl.enqueue(enc.encode("  -> " + a + "\r\n")), 5);
      }, 2);
    },
  });
  return { open: async () => {}, close: async () => {}, readable, writable };
}
const fast = { quietMs: 40, timeoutMs: 500, sleep: (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 5))) };

test("ver: lou flavours, the release candidate, stock and unknown", () => {
  const v = parseVer(C.loutest.ver);
  assert.equal(v.kind, "lou"); assert.equal(v.lou, 23); assert.equal(v.rc, "rc2");
  assert.deepEqual(v.flavours, ["as", "ar", "rc"]); assert.equal(v.observer, true);
  assert.equal(v.version, "v1.19.0"); assert.equal(v.build, "20 Dec 2026");
  assert.deepEqual(parseVer("nrf52-v1.19.0-lou-22-asrc-1a2b3c4d (Build: 1 Dec 2026)").flavours, ["as", "rc"]);
  assert.deepEqual(parseVer("esp32-v1.19.0-lou-21-ar-observer-abcdef12").flavours, ["ar"]);
  assert.equal(parseVer(C.stock.ver).kind, "stock");
  assert.equal(parseVer("hello").kind, "unknown");
  assert.deepEqual(parseVer("hello").flavours, []);
});

test("the region tree as a repeater sends it over serial: the root * after the reply marker", () => {
  // LOUTEST, lou-23rc2, read 2026-12-21: the first line carries "  -> ", the rest do not.
  const reply = extractText("region\r\n  -> * F\n se F\n  se06 F\n   se0680 F\n se-jkp^ F\n se-jkp-jkp F\n\r\n", true);
  const tree = parseRegionTree(reply);
  assert.deepEqual(tree[0], { name: "*", depth: 0, home: false, flood: true });
  assert.deepEqual(tree.map((l) => l.name), ["*", "se", "se06", "se0680", "se-jkp", "se-jkp-jkp"]);
  assert.equal(tree.find((l) => l.home).name, "se-jkp");
});

test("the region tree, home and default", () => {
  assert.deepEqual(parseRegionTree(C.loutest.region), [
    { name: "*", depth: 0, home: false, flood: true }, { name: "eu", depth: 1, home: false, flood: true },
    { name: "se", depth: 2, home: false, flood: true }, { name: "se-jkp", depth: 3, home: true, flood: true },
    { name: "europe", depth: 1, home: false, flood: true }]);
  assert.deepEqual(parseRegionTree("* F\n offgrid\nnot a region line\n"), [{ name: "*", depth: 0, home: false, flood: true }, { name: "offgrid", depth: 1, home: false, flood: false }]);
  assert.equal(regionIn(" home is se-jkp"), "se-jkp");
  assert.equal(regionIn(" home is *"), null);
  assert.equal(regionIn(" default scope is <null>"), null);
});

test("not in this firmware, and the shape each reply must have", () => {
  for (const r of ["??: ota.branch", "unknown config: x", "Unknown command", "Error: unsupported", "Err - ??"]) assert.equal(notInFirmware(r), true, r);
  for (const r of ["> 47", "OK", "Err - unknown region", " home is se"]) assert.equal(notInFirmware(r), false, r);
  const c = (k) => COMMANDS.find((x) => x.key === k);
  assert.deepEqual(reading(c("tx"), "??: tx"), { state: "absent", reply: "??: tx" });
  assert.equal(reading(c("tx"), "> lots").state, "unreadable");
  assert.equal(reading(c("tx"), null).state, "unreadable");
  // CONTENT-SV-36: loop detection, one of the four modes; firmware before 1.14 answers "??".
  assert.deepEqual(reading(c("loop"), "> moderate"), { state: "ok", reply: "> moderate", value: "moderate" });
  assert.deepEqual(reading(c("loop"), "??: loop.detect"), { state: "absent", reply: "??: loop.detect" });
  assert.equal(reading(c("loop"), "> sometimes").state, "unreadable");
  // CONTENT-SV-38: on or off; before 1.14.1 (and to 1.16 on a radio without it) `get radio` answers instead.
  assert.deepEqual(reading(c("rxgain"), "> off"), { state: "ok", reply: "> off", value: "off" });
  assert.equal(reading(c("rxgain"), "> 869.618,62.5,8,8").state, "absent");
  assert.equal(reading(c("rxgain"), "> maybe").state, "unreadable");
  // CONTENT-SV-37: the text as printed (a new line is `|`), empty as ""; before 1.12 "??: owner.info".
  assert.deepEqual(reading(c("owner"), "> a@b.se|Discord: x"), { state: "ok", reply: "> a@b.se|Discord: x", value: "a@b.se|Discord: x" });
  assert.equal(reading(c("owner"), "> ").value, "");
  assert.equal(reading(c("owner"), "??: owner.info").state, "absent");
  assert.equal(reading(c("owner"), "garbled").state, "unreadable");
  assert.equal(toSettings({ owner: reading(c("owner"), "> ") }).ownerInfo, "");
  assert.deepEqual(reading(c("cmdKey"), C.loutest["get cmd.pubkey"]).value, { set: true }, "only whether a key is set");
  assert.deepEqual(reading(c("cmdKey"), "> (not set)").value, { set: false });
  assert.equal(reading(c("relay"), C.loutest["get relay"]).value, "any");
  assert.equal(reading(c("cmd"), C.loutest["get cmd"]).value, "on");
  assert.equal(reading(c("home"), "Err - unknown region").state, "unreadable");
  assert.equal(reading(c("pubkey"), C.loutest["get public.key"]).value, "f415473dd701a5b949a039991c672fcf119c564799f0ade1e1b73150696f66a7");
  assert.equal(reading(c("pubkey"), "> f415473d").state, "unreadable", "a whole key or nothing");
});

test("the flavours choose the groups", () => {
  const keys = (ver) => commandsFor(parseVer(ver)).map((c) => c.key);
  assert.ok(["beacon", "cmd", "cmdKey", "relay", "iata"].every((k) => keys(C.loutest.ver).includes(k)));
  assert.ok(["beacon", "cmd", "cmdKey", "relay", "iata"].every((k) => !keys(C.stock.ver).includes(k)));
  assert.deepEqual(keys("x-v1.19.0-lou-22-asrc-1a2b3c4d").filter((k) => ["beacon", "cmd", "iata"].includes(k)), ["beacon", "cmd"]);
});

test("CONTENT-SV-39: the MQTT slots on an Observer build only, the preset name only", () => {
  const keys = (ver) => commandsFor(parseVer(ver)).map((c) => c.key);
  const slots = ["mqtt1", "mqtt2", "mqtt3", "mqtt4", "mqtt5", "mqtt6"];
  assert.deepEqual(keys(C.loutest.ver).filter((k) => k.startsWith("mqtt")), slots);
  assert.deepEqual(keys("v1.19.0-observer-1a2b3c4 (Build: 3 Dec 2026)").filter((k) => k.startsWith("mqtt")), slots, "a stock Observer build (build.sh's -observer)");
  assert.deepEqual(keys(C.stock.ver).filter((k) => k.startsWith("mqtt")), []);
  assert.deepEqual(keys("x-v1.19.0-lou-22-asrc-1a2b3c4d").filter((k) => k.startsWith("mqtt")), [], "a lou build without the Observer");
  const c = (k) => COMMANDS.find((x) => x.key === k);
  assert.equal(c("mqtt2").cmd, "get mqtt2.preset");
  assert.deepEqual(reading(c("mqtt2"), "> analyzer-eu"), { state: "ok", reply: "> analyzer-eu", value: "analyzer-eu" });
  assert.equal(reading(c("mqtt2"), "??: mqtt2.preset").state, "absent");
  assert.equal(reading(c("mqtt2"), "> two words").state, "unreadable");
  const ok = (v) => ({ state: "ok", reply: "", value: v });
  assert.deepEqual(toSettings({ mqtt1: ok("meshat.se"), mqtt2: { state: "unreadable", reply: "" } }).mqttSlots, ["meshat.se", null, null, null, null, null]);
  assert.equal(toSettings({ mqtt1: { state: "absent", reply: "" } }).mqttSlots, undefined, "nothing read, no slots");
});

test("extractText: what followed the echo, once quiet", () => {
  assert.equal(extractText("region\r\n* F\r\n se F\r\n", true), "* F\n se F\n");
  assert.equal(extractText("region\r\n* F", false), undefined);
});

test("a whole read of LOUTEST: every setting, nothing written, the key not kept", async () => {
  const sent = [];
  const link = new SerialLink(fakePort(C.loutest, sent), fast);
  await link.open();
  const r = await readNode(link);
  assert.ok(sent.every((c) => c === "ver" || c === "board" || c === "clock" || c.startsWith("get ") || c.startsWith("region")), "reads only");
  assert.ok(!sent.some((c) => /^(set|region (put|save|def |home |default |beacon ))/.test(c)));
  assert.equal(r.readings.rxgain.state, "absent");
  assert.ok(!JSON.stringify(r).includes("0f1e2d3c"), "the key is dropped");
  assert.deepEqual(r.settings, {
    homeRegion: "se-jkp", defaultRegion: "se", allowedRegions: ["*", "eu", "se", "se-jkp", "europe"], name: "SE-JKP-LOUTEST", observerIata: "JKG",
    radio: { freq: 869.618, bw: 62.5, sf: 8, cr: 8 }, pathHashMode: 2, floodMaxUnscoped: 16, txPower: 22, board: "Heltec V3", floodAdvertInterval: 47, advertInterval: 0, loopDetect: "moderate",
    remoteControl: { on: true, key: true }, mqttSlots: ["meshat.se", "none", "mccontrol", "none", "none", "none"] });
});

test("a stock repeater: core groups only, the missing setting absent, none as null", async () => {
  const sent = [];
  const link = new SerialLink(fakePort(C.stock, sent), fast);
  await link.open();
  const r = await readNode(link);
  assert.ok(!sent.includes("get mqtt.iata") && !sent.includes("get cmd") && !sent.some((c) => /^get mqtt\d/.test(c)), "no Observer slot on a build without the Observer");
  assert.equal(r.readings.floodMax.state, "absent");
  assert.deepEqual(r.settings, { homeRegion: null, defaultRegion: null, allowedRegions: ["*"], name: "Torpa repeater",
    radio: { freq: 869.525, bw: 250, sf: 11, cr: 5 }, pathHashMode: 0, txPower: 22, board: "Heltec V4.3 TFT", floodAdvertInterval: 12, advertInterval: 0, loopDetect: "off", rxGain: "on" });
  assert.equal(toSettings({}).homeRegion, undefined);
});

test("CFG-11: no answer to ver, nothing more sent, the read says stopped", async () => {
  const sent = [];
  const link = new SerialLink(fakePort({ ver: "" }, sent), fast);
  await link.open();
  const r = await readNode(link);
  assert.deepEqual(sent, ["ver"]);
  assert.equal(r.stopped, true);
  assert.equal(r.readings.ver.state, "unreadable");
});

test("CFG-14: the raw log entry, as received after the echo, the owner key never in it", async () => {
  assert.equal(rawEntry("get tx", "get tx\r\n  -> > 22\r\n"), "> get tx\n  -> > 22");
  assert.equal(rawEntry("region", "region\r\n  -> * F\r\n se F\r\n\r\n"), "> region\n  -> * F\n se F");
  assert.equal(rawEntry("ver", ""), "> ver");
  const key = "0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0";
  assert.equal(rawEntry("get cmd.pubkey", `get cmd.pubkey\r\n  -> > ${key}\r\n`, "dold"), "> get cmd.pubkey\n  -> > [dold]");
  // Through the link: every exchange reaches the hook, and the LOUTEST key never shows.
  const log = [];
  const link = new SerialLink(fakePort(C.loutest), fast);
  link.onExchange = (cmd, received) => log.push(rawEntry(cmd, received));
  await link.open();
  await readNode(link);
  assert.ok(log.length > 15 && log[0].startsWith("> ver\n  -> "));
  assert.ok(!log.join("\n").includes("0f1e2d3c"), "the owner key is not in the raw log");
});

test("CFG-12: the list of commands comes after ver, and each value in a few characters", async () => {
  const events = [];
  const link = new SerialLink(fakePort(C.loutest), fast);
  await link.open();
  const states = [];
  await readNode(link, (rd) => { states.push(`${rd.key}:${rd.state}${rd.from ? "*" : ""}`); if (rd.state !== "sending") events.push(rd.key); }, (plan) => events.push(plan));
  assert.equal(events[0], "ver");
  // Each command sent is announced as sending right before its reading, and only those sent.
  assert.deepEqual(states.slice(0, 2), ["ver:sending", "ver:ok"]);
  for (const [i, x] of states.entries()) if (x.endsWith(":sending")) assert.equal(states[i + 1].split(":")[0], x.split(":")[0], `${x} then its reading`);
  assert.ok(!states.some((x, i) => !x.endsWith(":sending") && !x.endsWith("*") && states[i - 1] !== x.replace(/:.*/, ":sending")), "a reading always follows its sending, except one that follows from another setting");
  assert.ok(!states.some((x) => x.endsWith("*") && states.includes(x.replace(/:.*/, ":sending"))), "a setting decided by another is never sent");
  assert.deepEqual(events[1].map((c) => c.cmd), commandsFor(parseVer(C.loutest.ver)).slice(1).map((c) => c.cmd));
  const c = (k) => COMMANDS.find((x) => x.key === k);
  assert.equal(shortValue("tx", reading(c("tx"), "> 22")), "22");
  assert.equal(shortValue("regions", reading(c("regions"), "* F\n se F\n offgrid\n")), "* se");
  assert.equal(shortValue("home", reading(c("home"), " home is *")), "*");
  assert.equal(shortValue("radio", reading(c("radio"), "> 869.618,62.5,8,8")), "869.618,62.5,8,8");
  assert.equal(shortValue("cmdKey", reading(c("cmdKey"), C.loutest["get cmd.pubkey"])), null, "the key is never shown");
  assert.equal(shortValue("tx", reading(c("tx"), "??: tx")), null);
});

test("CFG-13: each skip only when its condition holds, and the counts before and after", async () => {
  const run = async (answers) => {
    const sent = [];
    const link = new SerialLink(fakePort(answers, sent), fast);
    await link.open();
    return { sent, r: await readNode(link) };
  };
  const L = C.loutest;
  // LOUTEST: the tree marks se-jkp, remote control on with a key. An Observer build: its six MQTT slots too (CONTENT-SV-39).
  let { sent, r } = await run(L);
  assert.ok(!sent.includes("region home") && sent.includes("get cmd.pubkey") && sent.includes("get relay"));
  assert.deepEqual(r.readings.home, { state: "ok", reply: "", value: { region: "se-jkp" }, from: "regions" });
  assert.equal(r.settings.homeRegion, "se-jkp");
  assert.equal(sent.length, 31);
  // The tree without ^: region home is asked.
  ({ sent, r } = await run({ ...L, region: L.region.replace("^", "") }));
  assert.ok(sent.includes("region home")); assert.equal(r.readings.home.from, undefined); assert.equal(sent.length, 32);
  // The wildcard marked: no home region, still not asked.
  ({ sent, r } = await run({ ...L, region: "*^ F\n se F\n" }));
  assert.ok(!sent.includes("region home")); assert.equal(r.settings.homeRegion, null);
  // Remote control off: neither the key nor the relay.
  ({ sent, r } = await run({ ...L, "get cmd": "> off, counter 0, no slot" }));
  assert.ok(!sent.includes("get cmd.pubkey") && !sent.includes("get relay")); assert.equal(sent.length, 29);
  assert.deepEqual(r.readings.relay, { state: "skipped", reply: "", from: "cmd" });
  assert.deepEqual(r.settings.remoteControl, { on: false, key: null });
  // On without a key: the key read, the relay not.
  ({ sent, r } = await run({ ...L, "get cmd.pubkey": "> (not set)" }));
  assert.ok(sent.includes("get cmd.pubkey") && !sent.includes("get relay")); assert.equal(sent.length, 30);
  assert.equal(r.readings.relay.from, "cmdKey");
  // Remote control unreadable: nothing follows from it.
  ({ sent } = await run({ ...L, "get cmd": "garbled" }));
  assert.ok(sent.includes("get cmd.pubkey") && sent.includes("get relay"));
  // Stock: its tree has no ^, so 21 (with get lat and get lon, CFG-23, get owner.info, CONTENT-SV-37, and clock, CFG-51); with ^, 20.
  assert.equal((await run(C.stock)).sent.length, 21);
  assert.equal((await run({ ...C.stock, region: "*^ F\n offgrid\n" })).sent.length, 20);
});

test("CFG-31k: the optional reads (MQTT slots 3-6) come last in every build's list", () => {
  assert.deepEqual(COMMANDS.filter((c) => c.optional).map((c) => c.key), ["mqtt3", "mqtt4", "mqtt5", "mqtt6"]);
  for (const v of [C.loutest.ver, C.stock.ver, "v1.19.0-observer-1a2b3c4 (Build: 3 Dec 2026)", "esp32s3-v1.19.0-lou-23rc2-asarrc-observer-915d25df"]) {
    const list = commandsFor(parseVer(v));
    const first = list.findIndex((c) => c.optional);
    if (first < 0) continue;
    assert.ok(list.slice(first).every((c) => c.optional), `${v}: nothing after the first optional read is required: ${list.map((c) => c.key).join(" ")}`);
  }
});
