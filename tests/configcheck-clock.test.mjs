// CFG-51: the repeater's clock: what a `clock` answer says, when it is a fault, and what Mend sends for it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COMMANDS, reading, clockOff, toSettings } from "../assets/js/configcheck/reader.js";
import { buildRows, mendPlan, writable, meshWritable } from "../assets/js/configcheck/report.js";
import { parseRules } from "../assets/js/configcheck/judge.js";

const V = JSON.parse(readFileSync(new URL("./data/node-rules-vectors.json", import.meta.url), "utf8"));
const RULES = parseRules(V.rules);
const NOW = Date.UTC(2026, 11, 24, 10, 5, 30);
const c = COMMANDS.find((x) => x.key === "clock");
const row = (reply, rules = RULES) => {
  const readings = { clock: reading(c, reply, NOW) };
  return buildRows(rules, { readings, settings: toSettings(readings) }).find((r) => r.key === "clock");
};

test("the answer is day first, in UTC and whole minutes; anything else is not read", () => {
  assert.equal(clockOff("10:05 - 24/12/2026 UTC", NOW), 0);
  assert.equal(clockOff("  -> 10:04 - 24/12/2026 UTC", NOW), -60);
  assert.equal(clockOff("14:05 - 25/12/2026 UTC", NOW), 28 * 3600);
  assert.equal(clockOff("20:52 - 15/5/2024 UTC", NOW), Math.round((Date.UTC(2024, 4, 15, 20, 52, 30) - NOW) / 1000));
  for (const bad of ["", "OK", "> 22", null]) assert.equal(reading(c, bad, NOW).state, "unreadable", String(bad));
});

test("right within 10 minutes; behind is ticked and sends the time of the moment; ahead only gets the words", () => {
  for (const ok of ["10:05 - 24/12/2026 UTC", "09:55 - 24/12/2026 UTC", "10:15 - 24/12/2026 UTC"]) {
    const r = row(ok);
    assert.deepEqual([r.verdict, r.ticked, r.note, r.fix()], ["ok", false, null, []], ok);
  }
  const behind = row("09:54 - 24/12/2026 UTC");
  assert.deepEqual([behind.verdict, behind.ticked, behind.note], ["fault", true, null]);
  const { commands, refused } = mendPlan([behind]);
  assert.deepEqual(refused, []);
  assert.equal(commands.length, 1);
  assert.ok(Math.abs(Number(commands[0].match(/^time (\d{10})$/)[1]) - Date.now() / 1000) < 3, commands[0]);
  const ahead = row("10:16 - 24/12/2026 UTC");
  assert.deepEqual([ahead.verdict, ahead.ticked, ahead.note, ahead.fix()], ["fault", false, "clockAhead", []]);
});

test("a rule set without the clock shows it, unjudged", () => {
  const old = structuredClone(V.rules);
  delete old.national.clock_slack_minutes; delete old.checks.clock;
  const r = row("10:16 - 25/12/2026 UTC", parseRules(old));
  assert.deepEqual([r.verdict, r.ticked, r.note, r.fix()], ["info", false, null, []]);
});

test("only `time` and ten digits passes the gates; restarting never does", () => {
  for (const gate of [writable, meshWritable]) {
    assert.ok(gate("time 1798106730"));
    for (const no of ["time", "time 0", "time 17981067301", "time 1798106730 x", "clkreboot", "clock sync"]) assert.ok(!gate(no), no);
  }
});
