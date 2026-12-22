// CFG-31f: the read over the mesh, partial over a weak link. reader.js readNode with three changes, the plan's
// "Timeouts and partial reads" (planning/meshcore-jkp.se/over-the-mesh-check-20261222.md):
//
// - A command with no answer (after GuardedLink's one retry of a read) is "not read over the mesh" (`notread`),
//   not "unreadable": the repeater may hold the setting, the radio did not bring it back.
// - Three commands in a row unanswered, or the airtime guard refusing the next one: stop. What was read stays,
//   the rest is `notread`, and `halted` says why ("unanswered", "budget" or "flooded").
// - `from`: an earlier result. "Read the rest" asks only what it left `notread`, from the first of them, after a
//   new login; `ver` is not asked again (the link is told what it said, for the `NN|` tag).
//
// A `region` reply of 155 bytes or more may be cut by the repeater's 160-byte limit (src/helpers/CommonCLI.cpp
// writes the tree with that limit): the reading says `incomplete`, and the report offers no region Mend from it.
import { COMMANDS, commandsFor, reading, follows, toSettings, parseVer } from "../reader.js";
import { utf8Bytes } from "../../namecheck.js";

export const NOT_READ = "notread";
export const MISSES = 3;
export const REGION_CUT = 155;
const GUARD = new Set(["budget", "flooded"]);

export async function readOverMesh(link, { from = null, onProgress = () => {}, onPlan = () => {} } = {}) {
  const readings = Object.fromEntries(Object.entries(from?.readings || {}).filter(([, v]) => v.state !== NOT_READ));
  let misses = 0, halted = null;
  // { reply } (null: no answer) or { stop } (the guard refused: nothing was sent).
  const ask = async (c) => {
    onProgress({ key: c.key, state: "sending" });
    try {
      const reply = await (c.text ? link.sendText(c.cmd) : link.send(c.cmd));
      misses = 0;
      return { reply };
    } catch (e) {
      if (e?.message === "disconnected") throw e;
      if (GUARD.has(e?.code)) return { stop: e.code };
      misses++;
      return { reply: null };
    }
  };
  const take = async (c) => {
    if (halted) return { state: NOT_READ, reply: "" };
    const a = await ask(c);
    if (a.stop) { halted = a.stop; return { state: NOT_READ, reply: "" }; }
    if (a.reply == null) {
      if (misses >= MISSES) halted = "unanswered";
      return { state: NOT_READ, reply: "" };
    }
    const rd = reading(c, a.reply);
    if (c.key === "regions" && utf8Bytes(a.reply) >= REGION_CUT) rd.incomplete = true;
    return rd;
  };
  const done = (stopped = false) => {
    const unread = Object.keys(readings).filter((k) => readings[k].state === NOT_READ);
    return { ver: readings.ver?.state === "ok" ? readings.ver.value : parseVer(""), readings, settings: stopped ? {} : toSettings(readings), stopped, halted, unread,
      incomplete: Boolean(readings.regions?.incomplete) };
  };

  const verCmd = COMMANDS[0];
  if (readings.ver?.state === "ok") link.resume?.(readings.ver.reply);
  else readings.ver = await take(verCmd);
  onProgress({ key: "ver", ...readings.ver });
  if (readings.ver.state !== "ok") return done(true);
  const list = commandsFor(readings.ver.value).slice(1);
  onPlan(list.map((c) => ({ key: c.key, cmd: c.cmd })));
  for (const c of list) {
    if (!readings[c.key]) readings[c.key] = follows(c.key, readings) || await take(c);
    onProgress({ key: c.key, ...readings[c.key] });
  }
  return done();
}
