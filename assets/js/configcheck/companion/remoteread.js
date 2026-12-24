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
// CFG-32 (planning/meshcore-jkp.se/over-the-mesh-lean-read-20261223.md):
//
// - `contact`: the companion's contact for the repeater. Its role and public key are taken from it always, its
//   position when not 0, 0, its name when under 21 bytes (an advert may cut a longer one), each with `from:
//   "contact"`; those commands are not sent (CFG-32a).
// - A stock build older than the release that added a setting is not asked for it: absent, with `older` (CFG-32b).
// - `quick`: only the quick check's reads (reader.js `quick`); the others are `notquick`, and the radio is the one
//   `radio` (the companion's own) answers on, with `from: "companion"` and no coding rate (CFG-32c). Read the rest
//   (not quick, `from` a quick result) reads all of them.
//
// CFG-32e/f: on a build that may have it, `get config` (companion/getconfig.js) is asked after `ver`, for the quick check
// too, and gives every setting in one answer or a few pages. Only what it does not hold is then read singly; an answer
// that is not a config means the single commands as before. `config` in the result says how it went: pages that are
// missing are "not read over the mesh", and Read the rest asks for them alone. `single`: never ask it (Mend's read
// back, where a short command costs less than a page).
//
// CFG-51: `clock` is never sent. The repeater stamps every answer with its own clock, so the last answer gives it.
//
// A `region` reply of 155 bytes or more may be cut by the repeater's 160-byte limit (src/helpers/CommonCLI.cpp
// writes the tree with that limit): the reading says `incomplete`, and the report offers no region Mend from it.
import { COMMANDS, commandsFor, reading, follows, toSettings, parseVer, olderThan } from "../reader.js";
import { utf8Bytes } from "../../namecheck.js";
import { ADV_TYPE_REPEATER } from "./frames.js";
import { fetchConfig, configReadings, mayHaveConfig, CONFIG_KEYS, CONFIG_MIN } from "./getconfig.js";

export const NOT_READ = "notread";
export const NOT_QUICK = "notquick";
export const NAME_CUT = 21;
export const MISSES = 3;
export const REGION_CUT = 155;
const GUARD = new Set(["budget", "flooded"]);

// CFG-32a: the readings the contact (frames.js parseFrame, kind "contact") answers without a command.
export function fromContact(contact) {
  if (!contact) return {};
  const out = {}, ok = (value) => ({ state: "ok", reply: "", value, from: "contact" });
  if (contact.type === ADV_TYPE_REPEATER) out.role = ok("repeater");
  if (/^[0-9a-f]{64}$/i.test(contact.publicKey || "")) out.pubkey = ok(contact.publicKey.toLowerCase());
  if (Number.isFinite(contact.lat) && Number.isFinite(contact.lon) && (contact.lat !== 0 || contact.lon !== 0)) Object.assign(out, { lat: ok(contact.lat), lon: ok(contact.lon) });
  const n = utf8Bytes(contact.name || "");
  if (n > 0 && n < NAME_CUT) out.name = ok(contact.name);
  return out;
}

export async function readOverMesh(link, { from = null, contact = null, quick = false, radio = null, single = false, onProgress = () => {}, onPlan = () => {} } = {}) {
  // A quick read keeps what an earlier quick read left out; a full one reads it, and the radio, after all.
  const keep = (v) => v.state !== NOT_READ && (quick || (v.state !== NOT_QUICK && v.from !== "companion"));
  const readings = Object.fromEntries(Object.entries(from?.readings || {}).filter(([, v]) => keep(v)));
  for (const [k, v] of Object.entries(fromContact(contact))) readings[k] ??= v;
  let misses = 0, halted = null, config = from?.config ?? null;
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
    if (link.clock) readings.clock = { state: "ok", reply: "", value: Math.round(link.clock.secs - link.clock.at / 1000) };
    const unread = Object.keys(readings).filter((k) => readings[k].state === NOT_READ || readings[k].state === NOT_QUICK || readings[k].from === "companion");
    return { ver: readings.ver?.state === "ok" ? readings.ver.value : parseVer(""), readings, settings: stopped ? {} : toSettings(readings), stopped, halted, unread, quick, config,
      incomplete: Boolean(readings.regions?.incomplete) };
  };

  const verCmd = COMMANDS[0];
  if (readings.ver?.state === "ok") link.resume?.(readings.ver.reply);
  else readings.ver = await take(verCmd);
  onProgress({ key: "ver", ...readings.ver });
  if (readings.ver.state !== "ok") return done(true);
  const ver = readings.ver.value;
  const list = commandsFor(ver).slice(1).filter((c) => c.key !== "clock");
  const wanted = list.filter((c) => CONFIG_KEYS.has(c.key) && !readings[c.key] && (!quick || c.quick));
  if (!single && mayHaveConfig(ver) && (config?.state === "partial" || (!["ok", "none"].includes(config?.state) && wanted.length >= CONFIG_MIN))) {
    const { fields, ...got } = await fetchConfig(async (cmd) => {
      const a = await ask({ key: "config", cmd });
      if (a.stop) halted = a.stop;
      else if (a.reply == null && misses >= MISSES) halted = "unanswered";
      return { ...a, halted };
    }, { prev: config, plan: (cmds) => onPlan(cmds.map((cmd) => ({ key: "config", cmd }))) });
    config = got;
    if (fields) {
      const values = configReadings(fields, ver);
      // No position set: the one in the contact, if it has any, says more.
      if (fields.lat === 0 && fields.lon === 0 && readings.lat && readings.lon) { delete values.lat; delete values.lon; }
      for (const c of list) if (values[c.key]) readings[c.key] = follows(c.key, readings) || values[c.key];
    } else if (got.state === "partial") for (const c of wanted) readings[c.key] = { state: NOT_READ, reply: "" };
  }
  for (const c of list) {
    if (readings[c.key]) continue;
    const older = olderThan(c, ver);
    if (older) readings[c.key] = { state: "absent", reply: "", older };
    else if (quick && !c.quick) readings[c.key] = c.key === "radio" && radio ? { state: "ok", reply: "", value: { ...radio, cr: null }, from: "companion" } : { state: NOT_QUICK, reply: "" };
  }
  // The plan lists only what goes on the air (and what may follow from it).
  onPlan(list.filter((c) => !readings[c.key]).map((c) => ({ key: c.key, cmd: c.cmd })));
  for (const c of list) {
    if (!readings[c.key]) readings[c.key] = follows(c.key, readings) || await take(c);
    onProgress({ key: c.key, ...readings[c.key] });
  }
  return done();
}
