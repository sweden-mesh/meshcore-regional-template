// CFG-31b: a repeater's console over the mesh, through the owner's companion. A link of kind "remote" that
// readNode (configcheck/reader.js) runs as it runs the USB console: send(cmd) gives the reply text the console
// would print after "  -> ", sendText(cmd) the same (over the mesh `region` answers as a reply, not as console
// text). Nothing is sent but the frames below; the plan is planning/meshcore-jkp.se/over-the-mesh-check-20261222.md.
//
//   login(key, password)  1A, then the 85/86 push: "admin", "guest" (no admin bit), "failed" or "silent" (no
//                         answer: a wrong password and a lost packet look the same)
//   send(cmd)             02 01 00 (one CLI text), then the reply from the companion's queue: drained (0A) on
//                         each 83 push and every pollMs, the reply matched by the sender's key prefix, the CLI
//                         text type and the `NN|` tag; waits max(minWaitMs, factor x the 06 SENT estimate)
//   logout()              1D
//
// The tag: the repeater copies a 3-byte `NN|` prefix to the front of its reply (simple_repeater/MyMesh.cpp,
// from repeater-v1.2.0), so a late reply to an earlier command is never read as the current one. An older
// repeater would take `07|ver` as an unknown command, so `ver` goes untagged and every later command is tagged
// only when `ver` names v1.2.0 or later. Untagged, a reply that starts with a tag is a late one and is ignored.
//
// Everything else taken from the queue (other contacts' messages, channel messages) is kept in `others`, in
// this object's memory only: never stored, sent or logged here (CFG-31h shows them at the end of the check).
import { parseVer } from "../reader.js";
import { parseFrame, sendLogin, sendCli, syncNext, logout, TXT_TYPE_CLI } from "./frames.js";

export const MIN_WAIT_MS = 8000;
export const WAIT_FACTOR = 1.25;
export const POLL_MS = 4000;
const DRAIN_MAX = 64;
const TAGGED = /^\d\d\|/;

// True for a `ver` reply that names v1.2.0 or later: the first version that reflects the tag.
export function takesTag(verReply) {
  const m = parseVer(verReply).version.match(/^v(\d+)\.(\d+)(?:\.(\d+))?$/);
  if (!m) return false;
  const [maj, min] = [Number(m[1]), Number(m[2])];
  return maj > 1 || (maj === 1 && min >= 2);
}

export class RemoteLink {
  constructor(companion, { minWaitMs = MIN_WAIT_MS, factor = WAIT_FACTOR, pollMs = POLL_MS } = {}) {
    Object.assign(this, { companion, minWaitMs, factor, pollMs, kind: "remote", road: companion.road, busy: false,
      key: null, tagged: false, seq: 0, others: [], last: null, pending: false, wake: null, clock: null });
    // Pushes come to us first (83 message waiting, 85/86 the login's answer), then to whoever listened before.
    const before = companion.onPush;
    companion.onPush = (frame) => { this._push(frame); before?.(frame); };
  }

  _push(frame) {
    const f = parseFrame(frame);
    if (f.kind === "msgWaiting") this.pending = true;
    else if (f.kind === "loginSuccess" || f.kind === "loginFail") { if (!this.loginGot && f.prefix === this.loginPrefix) this.loginGot = f; }
    else return;
    this.wake?.();
  }

  // Until a push wakes us, or `ms` passes.
  _sleep(ms, ready) {
    if (ready()) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(() => { this.wake = null; resolve(); }, Math.max(0, ms));
      this.wake = () => { if (ready()) { clearTimeout(timer); this.wake = null; resolve(); } };
    });
  }

  _waitMs(sent) { return Math.max(this.minWaitMs, Math.round(this.factor * (sent.timeoutMs || 0))); }

  // 06 SENT, or an Error with a code: "not-contact" (01 02) or "refused".
  async _sent(payload) {
    const f = parseFrame(await this.companion.send(payload));
    if (f.kind === "sent") return { flood: f.flood, timeoutMs: f.timeoutMs };
    const e = new Error(f.kind === "error" && f.error === 2 ? "not-contact" : "refused");
    e.code = e.message;
    throw e;
  }

  async login(keyHex, password) {
    const key = String(keyHex).toUpperCase();
    this.loginPrefix = key.slice(0, 12);
    this.loginGot = null;
    this.clock = null;
    const sent = await this._sent(sendLogin(key, password));
    this.last = sent;
    const deadline = Date.now() + this._waitMs(sent);
    while (!this.loginGot && Date.now() < deadline) await this._sleep(deadline - Date.now(), () => Boolean(this.loginGot));
    const f = this.loginGot;
    this.loginGot = null;
    const result = !f ? "silent" : f.kind === "loginFail" ? "failed" : f.admin ? "admin" : "guest";
    if (result === "admin" || result === "guest") Object.assign(this, { key, tagged: false });
    return { result, ...sent };
  }

  // A reply from the queue for `tag` ("" untagged), or null; other messages kept aside, late replies ignored.
  async _drain(prefix, tag) {
    this.pending = false;
    for (let i = 0; i < DRAIN_MAX; i++) {
      const f = parseFrame(await this.companion.send(syncNext()));
      if (f.kind === "message" && f.from === prefix && f.type === TXT_TYPE_CLI) {
        const text = f.text.replace(/\0+$/, "");
        if (tag ? text.startsWith(tag) : !TAGGED.test(text)) {
          // CFG-51: the repeater stamps its answer with its own clock (simple_repeater/MyMesh.cpp, onPeerDataRecv).
          this.clock = { secs: f.ts, at: Date.now() };
          return tag ? text.slice(tag.length) : text;
        }
      } else if (f.kind === "message" || f.kind === "channelMessage") {
        this.others.push(f.kind === "message" ? { kind: "contact", from: f.from, ts: f.ts, text: f.text }
          : { kind: "channel", channel: f.channel, ts: f.ts, text: f.text });
      } else return null;
    }
    return null;
  }

  async send(cmd) {
    if (!this.key) throw new Error("not-logged-in");
    if (this.busy) throw new Error("busy");
    this.busy = true;
    try {
      const untagged = cmd === "ver" || !this.tagged;
      const tag = untagged ? "" : `${String((this.seq = (this.seq % 99) + 1)).padStart(2, "0")}|`;
      const sent = await this._sent(sendCli(this.key, tag + cmd));
      this.last = { ...sent, tag };
      const prefix = this.key.slice(0, 12);
      const deadline = Date.now() + this._waitMs(sent);
      while (Date.now() < deadline) {
        await this._sleep(Math.min(this.pollMs, deadline - Date.now()), () => this.pending);
        const reply = await this._drain(prefix, tag);
        if (reply !== null) {
          if (cmd === "ver") this.tagged = takesTag(reply);
          return reply;
        }
      }
      throw new Error("timeout");
    } finally {
      this.busy = false;
    }
  }

  sendText(cmd) { return this.send(cmd); }

  // CFG-31h: after the read, empty the queue. On a lou companion the last reply stays on the queue until the next
  // 0A (the hand-over), so the chat app would get it and the next check would find a message waiting. Replies from
  // `prefix` (the repeater, 12 hex) are dropped, anything else is kept in `others` as during the check.
  async settle(prefix) { await this._drain(String(prefix).toUpperCase(), "\u0001"); }

  async logout() {
    if (!this.key) return false;
    const key = this.key;
    this.key = null;
    return parseFrame(await this.companion.send(logout(key))).kind === "ok";
  }
}
