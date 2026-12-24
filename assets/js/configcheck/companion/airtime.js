// CFG-31e: the airtime guard for the check over the mesh. The plan is
// planning/meshcore-jkp.se/over-the-mesh-check-20261222.md, "3. Airtime" and "The cap". Per page load:
//
//   1. CLI commands go direct only: no path after the login, or a command the companion sent by flood, stops.
//   2. At most one flooded login per 5 minutes.
//   3. At most 3 logins (keeps a typing owner under the lou repeater's 5 wrong passwords in 10 minutes), and one
//      more try of a direct login that got no answer (CFG-49), once a page load: 4 at most.
//   4. An estimated 180 s of mesh airtime per repeater: each packet's time on air at the radio preset, times
//      (relays + 1) direct, or times R flooded (R a setting, 30 for now: plan, open question 1). The contact holds
//      only the way out, so a reply is reckoned over at least one relay (CFG-48: LOUTEST, out direct, answered
//      over one on 2026-12-23, and the page said 3.35 s for a reading that took 5.87 s).
//   5. One retry of a read that timed out, none of a write (the page reads a setting back instead).
//
// The budget is derived from the packets, not a count of commands, so a longer path gets fewer commands, not
// more airtime. Nothing here sends: the guard counts and refuses, GuardedLink wraps the remote link.
import { utf8Bytes } from "../../namecheck.js";
import { COMMANDS } from "../reader.js";
import { takesTag } from "./remote.js";
import { isConfigCommand, CONFIG_PAGE_BYTES } from "./getconfig.js";

export const LIMITS = Object.freeze({ budgetS: 180, logins: 3, loginRetries: 1, floodGapMs: 5 * 60 * 1000, floodRelays: 30 });
// The login request (the sender's key inside) and its reply, from the plan's table.
export const LOGIN_BYTES = 70;
export const LOGIN_REPLY_BYTES = 42;
export const PRESET = Object.freeze({ sf: 8, bw: 62.5, cr: 8 });

// The preamble the firmware sets: 32 symbols at SF 8 and below, else 16 (src/helpers/radiolib/RadioLibWrappers.h).
export const preambleFor = (sf) => (sf <= 8 ? 32 : 16);

// Seconds on air for a LoRa packet of `bytes`: RadioLib's getTimeOnAir for the SX126x, explicit header, CRC on,
// low data rate optimisation when a symbol lasts more than 16 ms. `cr` is the denominator of 4/5..4/8.
export function timeOnAir(bytes, { sf = PRESET.sf, bw = PRESET.bw, cr = PRESET.cr, preamble = preambleFor(sf) } = {}) {
  const tSym = 2 ** sf / (bw * 1000);
  const de = tSym > 0.016 ? 1 : 0;
  const [c1, c2] = sf <= 6 ? [6.25, 0] : [4.25, 8];
  const bits = Math.max(0, 8 * bytes + 16 - 4 * sf + c2 + 20);
  const blocks = Math.ceil(bits / (4 * (sf - 2 * de)));
  return (preamble + 8 + c1 + blocks * cr) * tSym;
}

// A text packet (a CLI command or its reply) over `relays` relays: header 1, path length 1, the path (`hash`
// bytes a relay), destination 1, source 1, MAC 2, then 16-byte cipher blocks of timestamp 4, flags 1 and the text.
export function textBytes(text, relays = 0, hash = 1) {
  return 6 + Math.max(0, relays) * hash + 16 * Math.ceil((5 + utf8Bytes(String(text))) / 16);
}

// The reads the page sends (reader.js COMMANDS, `get config` and `neighbors`): only these are retried after a timeout.
const READS = new Set([...COMMANDS.map((c) => c.cmd), "neighbors"]);
export const isRead = (cmd) => READS.has(String(cmd).replace(/^\d\d\|/, "")) || isConfigCommand(cmd);
// CFG-32f: the reply to reckon with before a command goes: a full page and its tag for `get config`, else the shortest.
const expected = (cmd) => (isConfigCommand(cmd) ? "x".repeat(3 + CONFIG_PAGE_BYTES) : "");

export class AirtimeGuard {
  constructor({ limits = LIMITS, now = () => Date.now() } = {}) {
    Object.assign(this, { limits: { ...LIMITS, ...limits }, now, logins: 0, loginRetries: 0, lastFlood: null, used: new Map() });
  }

  usedS(key) { return this.used.get(String(key).toUpperCase()) || 0; }
  _add(key, s) { const k = String(key).toUpperCase(); this.used.set(k, (this.used.get(k) || 0) + s); }
  // One exchange: `out` and `back` give a packet's bytes over that many relays; `back` null when no reply came.
  _exchange(out, back, { flood, hops, radio }) {
    if (flood) return (timeOnAir(out(0), radio) + (back ? timeOnAir(back(0), radio) : 0)) * this.limits.floodRelays;
    const there = Math.max(0, hops), home = Math.max(1, hops);
    return timeOnAir(out(there), radio) * (there + 1) + (back ? timeOnAir(back(home), radio) * (home + 1) : 0);
  }

  // Both ways: a flooded login's answer floods too (measured 2026-12-23: 13.4 s and 9.0 s over 15 and 19 relays).
  loginCost({ flood, hops = 0, radio = PRESET }) {
    return this._exchange((r) => LOGIN_BYTES + r, (r) => LOGIN_REPLY_BYTES + r, { flood, hops, radio });
  }

  // Why a login to `key` may not go now, or null: { why: "logins" }, { why: "flood-wait", waitMs }, { why: "budget" }.
  // `flood`: the contact has no path, so the login floods.
  canLogin(key, { flood, hops = 0, radio = PRESET }) {
    if (this.logins >= this.limits.logins) return { why: "logins" };
    if (flood && this.lastFlood != null) {
      const waitMs = this.lastFlood + this.limits.floodGapMs - this.now();
      if (waitMs > 0) return { why: "flood-wait", waitMs };
    }
    if (this.usedS(key) + this.loginCost({ flood, hops, radio }) > this.limits.budgetS) return { why: "budget" };
    return null;
  }

  // Whether a direct login that got no answer may be tried once more: it is not one of the owner's logins.
  canRetryLogin(key, { hops = 0, radio = PRESET }) {
    return this.loginRetries < this.limits.loginRetries && this.usedS(key) + this.loginCost({ flood: false, hops, radio }) <= this.limits.budgetS;
  }

  // A login that went on the air (06 SENT said whether it flooded), whatever its answer. `again`: the one more try.
  loginSent(key, { flood, hops = 0, radio = PRESET, again = false }) {
    if (again) this.loginRetries++; else this.logins++;
    if (flood) this.lastFlood = this.now();
    this._add(key, this.loginCost({ flood, hops, radio }));
  }

  cost(cmd, reply, { flood = false, hops = 0, radio = PRESET, hash = 1 }) {
    return this._exchange((r) => textBytes(cmd, r, hash), reply == null ? null : (r) => textBytes(reply, r, hash), { flood, hops, radio });
  }

  // Why `cmd` may not go to `key`, or null: { why: "flooded" } (commands go direct only) or { why: "budget" } (the
  // command and the reply it must expect, `expected`, would pass the budget).
  canSend(key, cmd, { flood = false, hops = 0, radio = PRESET, hash = 1 }) {
    if (flood || hops < 0) return { why: "flooded" };
    if (this.usedS(key) + this.cost(cmd, expected(cmd), { hops, radio, hash }) > this.limits.budgetS) return { why: "budget" };
    return null;
  }

  // A command that went on the air and its reply (null: none came).
  sent(key, cmd, reply, opts) { this._add(key, this.cost(cmd, reply, opts)); }
}

const stop = (why) => Object.assign(new Error(`guard: ${why}`), { code: why });

// The raw log's text line for one command over the mesh: `> cmd`, then the reply; the owner key's value hidden.
export function rawRemote(cmd, reply, hidden = "hidden") {
  let out = reply == null ? "" : String(reply);
  if (/cmd\.pubkey/i.test(cmd)) out = out.replace(/[0-9a-f]{16,}/gi, `[${hidden}]`);
  return `> ${cmd}${out ? `\n${out}` : ""}`;
}

// The remote link (remote.js RemoteLink) behind the guard, with the interface readNode uses. `hops` is the
// contact's path after the login. A refusal throws an Error with `code` "flooded" or "budget" and nothing is sent;
// a command the companion sent by flood is counted as a flood and then stops the session ("flooded").
// CFG-37: `onSend(cmd)` as each try goes, `onRetry(cmd)` before a read's second try, `onReply(cmd, reply, error)` once
// a command is through (reply null: none came, or the guard refused it: error.code), for the progress bar.
export class GuardedLink {
  constructor(remote, guard, { hops, radio = PRESET, onRaw = () => {}, hidden = "hidden", onSend = () => {}, onRetry = () => {}, onReply = () => {} }) {
    Object.assign(this, { remote, guard, hops, radio, onRaw, hidden, onSend, onRetry, onReply, kind: "remote", road: remote.road, stopped: null });
  }

  get busy() { return this.remote.busy; }
  get clock() { return this.remote.clock ?? null; }

  async _once(cmd) {
    if (this.stopped) throw stop(this.stopped);
    const why = this.guard.canSend(this.remote.key, cmd, { hops: this.hops, radio: this.radio });
    if (why) { this.stopped = why.why; throw stop(why.why); }
    const key = this.remote.key;
    this.remote.last = null;
    this.onSend(cmd);
    let reply = null, error = null;
    try { reply = await this.remote.send(cmd); } catch (e) { error = e; }
    const sent = this.remote.last;
    if (sent) {
      const flood = sent.flood === true;
      this.guard.sent(key, (sent.tag || "") + cmd, reply == null ? null : (sent.tag || "") + reply, { flood, hops: this.hops, radio: this.radio });
      this.onRaw(rawRemote(cmd, reply, this.hidden));
      if (flood) { this.stopped = "flooded"; throw stop("flooded"); }
    }
    if (error) throw error;
    return reply;
  }

  async send(cmd) {
    let reply;
    try {
      reply = await this._once(cmd);
    } catch (e) {
      if (e?.message !== "timeout" || !isRead(cmd)) { this.onReply(cmd, null, e); throw e; }
      this.onRetry(cmd);
      try { reply = await this._once(cmd); } catch (e2) { this.onReply(cmd, null, e2); throw e2; }
    }
    this.onReply(cmd, reply, null);
    return reply;
  }

  sendText(cmd) { return this.send(cmd); }

  // CFG-31f: "Read the rest" does not ask `ver` again; the link is told what it said, so later commands are
  // tagged as after a `ver` in this session.
  resume(verReply) { this.remote.tagged = takesTag(verReply); }
}
