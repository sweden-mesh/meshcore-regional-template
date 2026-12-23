// CFG-31g: Mend over the mesh, with the remote list. The plan is planning/meshcore-jkp.se/over-the-mesh-check-20261222.md,
// "What Mend may write over the mesh". Mend's own two gates (report.js NEVER and WRITABLE) stay; over the mesh a
// third, smaller list applies (report.js meshWritable): region lines and `region save`, flood.max.unscoped,
// flood.advert.interval, name, relay, mqtt.iata, path.hash.mode, loop.detect, radio.rxgain, advert.interval, and the
// transmit power behind its own guard. USB only: the radio, the quick setup; never: restart, advert.
//
// The transmit power (operator 2026-12-22): only to a value inside the county rule (at most 22 dBm, the amplified
// board's value on a known amplified board), never above the value read unless the read value is itself the fault
// being fixed; one change per login; read back with `get tx` at once, and if that fails the page says so and offers
// no other write over the mesh for the rest of the page load. The power goes last, so a power that cuts the link
// costs no other write.
//
// Every write goes through the guarded link (airtime.js GuardedLink): direct only, within the budget, never retried.
// The batch stops at the first write that fails, as over USB (wizard/apply.js). Then only the rows Mend changed are
// read back (remoteread.js with `from`), and each row is said ok or failed.
import { isError } from "../../wizard/serial.js";
import { OPTIONAL } from "../../wizard/apply.js";
import { meshWritable } from "../report.js";
import { boardLimit } from "../judge.js";
import { COMMANDS, reading, toSettings } from "../reader.js";
import { readOverMesh } from "./remoteread.js";

export const TX_TOP = 22;
const TX = /^set tx (\d{1,2})$/;
const GAIN_OFF = "set radio.rxgain off";
const GUARD = new Set(["budget", "flooded"]);
const TX_CMD = COMMANDS.find((c) => c.key === "tx");

// Why the power `value` may not be written over the mesh, or null: "county" (above the county rule or 22 dBm),
// "board" (above a known amplified board's value), "raise" (above the value read, which is not the fault being
// fixed), "again" (a power change was already sent in this login). `row` is the report's tx row.
export function txRefusal(rules, row, value, { board = null, changes = 0 } = {}) {
  const v = Number(value);
  if (!Number.isInteger(v) || v < 1) return "county";
  if (changes > 0) return "again";
  if (v > Math.min(rules.txPowerMax ?? TX_TOP, TX_TOP)) return "county";
  const limit = boardLimit(rules, board);
  if (limit != null && v > limit) return "board";
  if (typeof row?.found === "number" && v > row.found && row.verdict !== "fault") return "raise";
  return null;
}

// The report's rows as Mend over the mesh offers them. A row whose lines all pass the mesh gate keeps its box (the
// power: only the values its guard allows); any other row offers nothing, and a judged one says "change this over
// USB" (`usb`). Run before the dropdowns start on another value (ui.js startOnOther).
export function meshRows(rules, rows, { board = null } = {}) {
  return rows.map((row) => {
    let choices = row.choices;
    if (row.key === "tx" && choices) choices = choices.filter((c) => !txRefusal(rules, row, c, { board }));
    const ok = (c) => { const out = row.fix(c); return out.length > 0 && out.every(meshWritable); };
    const keep = row.key === "name" || (choices ? choices.some(ok) : ok(row.choice));
    // Gain off is allowed, but the repeater hears less with it: said before it is sent.
    if (keep && row.fix(row.choice).includes(GAIN_OFF)) return { ...row, warn: "rxgain" };
    if (keep) return choices === row.choices ? row : { ...row, choices, choice: choices.includes(row.choice) ? row.choice : choices[0] };
    const judged = (row.verdict === "fault" || row.verdict === "advice") && row.fix(row.choice).length > 0;
    return { ...row, choices: null, ticked: false, fix: () => [], usb: judged };
  });
}

// The plan's lines in the order sent over the mesh: everything else first, then gain off, the power last.
export function meshOrder(commands) {
  const at = (l) => (TX.test(l) ? 2 : l === GAIN_OFF ? 1 : 0);
  return [0, 1, 2].flatMap((n) => commands.filter((l) => at(l) === n));
}

// Which readings to drop so that `readOverMesh(link, { from })` reads back only what Mend changed: a region row
// reads the whole region group again (one `region save` covers them).
const REGION_READS = ["regions", "home", "default"];
export function readBackKeys(changed) {
  const out = new Set();
  for (const k of changed) for (const r of REGION_READS.includes(k) ? REGION_READS : [k]) out.add(r);
  return [...out];
}

// Each changed row, ok or failed: a line of it failed or was not sent, it was not read back, the value read back is
// not the one asked for (power, relay, name, default region, path hash size), or the judge still faults it. Loop
// detection, gain and the advert interval are only ever set to the guideline's value, so advice left is a failure.
export function rowOutcome(key, choice, after, lines) {
  if (!lines.length || lines.some((l) => !l.ok)) return "failed";
  if (!after || !["ok", "info", "note", "county", "advice", "fault"].includes(after.verdict)) return "failed";
  if (key === "tx" || key === "pathHash") return after.found === Number(choice) ? "ok" : "failed";
  if (key === "relay") return after.found === choice ? "ok" : "failed";
  if (key === "name") return after.found === String(choice).trim() ? "ok" : "failed";
  if (key === "default") return after.found === choice ? "ok" : "failed";
  if (["loop", "rxgain", "advert"].includes(key)) return after.verdict === "ok" ? "ok" : "failed";
  return after.verdict === "fault" ? "failed" : "ok";
}

async function write(link, cmd) {
  try {
    const reply = await link.send(cmd);
    // A radio without the gain answers an error: skipped, as over USB, and the rest is still sent.
    if (OPTIONAL.test(cmd) && isError(reply)) return { command: cmd, reply, ok: true, skipped: true };
    return { command: cmd, reply, ok: !isError(reply) };
  } catch (e) {
    return { command: cmd, error: e?.message || String(e), ok: false, stop: GUARD.has(e?.code) ? e.code : null, gone: e?.message === "disconnected" };
  }
}

// One Mend over the mesh, inside one login. `link`: the guarded link; `commands`: the plan's lines; `rules`, `rows`
// and `board` for the power's guard; `session` counts the power changes of this login ({ txChanges }); `before`: the
// read the rows came from. Returns { results, read, txBack, stopped }: `results` one per line (refused lines with
// `refused`), `read` the read with the changed rows read back, `txBack` "ok", "failed" or null (no power sent).
// CFG-37: `onRead`, readOverMesh's onPlan and onProgress for the read-back, so the progress bar follows it.
export async function mendOverMesh(link, commands, { rules, rows, board = null, session = { txChanges: 0 }, before, changed = [], onProgress = () => {}, onRead = {} }) {
  const results = [];
  let stopped = null, failed = false, txBack = null, txReading = null;
  const order = meshOrder(commands);
  const txRow = rows.find((r) => r.key === "tx");
  const send = async (cmd, i) => {
    onProgress({ index: i, total: order.length, command: cmd, state: "sending" });
    const r = await write(link, cmd);
    if (r.gone) throw new Error("disconnected");
    results.push(r);
    onProgress({ index: i, total: order.length, command: cmd, state: r.skipped ? "skipped" : r.ok ? "done" : "error", reply: r.reply, error: r.error });
    if (r.stop) stopped = r.stop;
    if (!r.ok) failed = true;
    return r;
  };
  const rest = order.filter((l) => !TX.test(l)), power = order.filter((l) => TX.test(l));
  for (const [i, cmd] of rest.entries()) {
    if (failed || stopped) break;
    if (!meshWritable(cmd)) { results.push({ command: cmd, ok: false, refused: "gate" }); failed = true; break; }
    await send(cmd, i);
  }
  // Read back what was changed, the power aside (its own `get tx` comes after it).
  const keys = readBackKeys(changed.filter((k) => k !== "tx"));
  const drop = (from, ks) => ({ ...from, readings: Object.fromEntries(Object.entries(from.readings).filter(([k]) => !ks.includes(k))) });
  let read = before;
  // CFG-32c: after a quick check the read back stays quick, so it reads only the rows Mend changed.
  if (keys.length && !stopped) read = await readOverMesh(link, { from: drop(before, keys), quick: Boolean(before.quick), single: true, ...onRead });
  for (const cmd of power) {
    if (failed || stopped) { results.push({ command: cmd, ok: false, refused: "stopped" }); break; }
    const why = meshWritable(cmd) ? txRefusal(rules, txRow, Number(cmd.match(TX)[1]), { board, changes: session.txChanges }) : "gate";
    if (why) { results.push({ command: cmd, ok: false, refused: why }); break; }
    session.txChanges++;
    await send(cmd, order.length - 1);
    if (stopped) { txBack = "failed"; break; }
    let back = null;
    try { back = await link.send(TX_CMD.cmd); } catch (e) { if (e?.message === "disconnected") throw e; if (GUARD.has(e?.code)) stopped = e.code; }
    txReading = reading(TX_CMD, back);
    txBack = txReading.state === "ok" && txReading.value === Number(cmd.match(TX)[1]) ? "ok" : "failed";
  }
  if (txReading) {
    const readings = { ...read.readings, tx: txReading.state === "ok" ? txReading : { state: "notread", reply: "" } };
    read = { ...read, readings, settings: toSettings(readings) };
  }
  return { results, read, txBack, stopped };
}
