// CFG-31d: the admin password and the login over the mesh, through the owner's companion. The plan is
// planning/meshcore-jkp.se/over-the-mesh-check-20261222.md, "The password".
//
// The password is typed per session and lives only in the caller's local variable for the length of one
// login: this file stores nothing (no localStorage, sessionStorage or URL) and gives the raw log only
// "login → <result>", never the 1A frame's bytes (companion/reader.js rawFrames leaves 1A out).
//
//   05   CMD_GET_DEVICE_TIME  -> 09 CURR_TIME secs(4): the companion's clock, read before the login. A repeater
//                               refuses a login, and later commands, as a replay when the clock is behind the time
//                               of this companion's last login there (simple_repeater/MyMesh.cpp:134-137, 852).
//                               The page warns; it does not set the clock.
//   1A   the login            (remote.js RemoteLink.login)
//   1D   the logout           at the end, whatever happened in between
import { utf8Bytes } from "../../namecheck.js";
import { MAX_PASSWORD, getDeviceTime, currTime, RESP } from "./frames.js";

// CFG-32f: after a flooded login, the wait before the first command. The login and its answer, which floods too, were
// still being relayed 12 s after the login on 2026-12-23, and a command sent at 3 s was lost under them.
export const FLOOD_WAIT_MS = 10000;
export const CLOCK_SLACK_S = 60;     // a companion clock this far behind the browser's is still fine

// Why `password` cannot be sent, or null: "empty", or "long" (over 15 bytes: the repeater would read a
// different password, so the page refuses rather than cut it).
export function passwordProblem(password) {
  const n = utf8Bytes(String(password ?? ""));
  if (n === 0) return "empty";
  return n > MAX_PASSWORD ? "long" : null;
}

// How many whole seconds the companion's clock (`secs`) is behind the browser's (`nowMs`), 0 if not behind.
export function clockBehind(secs, nowMs) {
  return Math.max(0, Math.floor(nowMs / 1000) - secs);
}

// The warning for a companion clock read as `secs` (null: not read, no warning), or "".
export function clockWarning(secs, nowMs, t) {
  if (secs == null) return "";
  const behind = clockBehind(secs, nowMs);
  return behind > CLOCK_SLACK_S ? t.loginClockBehind.replace("{n}", String(behind)) : "";
}

// The companion's clock in seconds, or null when it does not answer with 09.
export async function readClock(link) {
  try {
    return currTime(await link.send(getDeviceTime(), { accept: (f) => f.length > 0 && (f[0] === 9 || f[0] === RESP.ERR) }));
  } catch (e) {
    if (e?.message === "disconnected") throw e;
    return null;
  }
}

// What the page says for a login's result: "admin", "guest", "failed", "silent", "not-contact" or "refused".
// A wrong password and a lost packet look the same (the repeater does not answer a wrong password), so
// "silent" never says "wrong password" alone.
export function loginText(result, t) {
  const key = { admin: "loginAdmin", guest: "loginGuest", failed: "loginFailed", silent: "loginSilent",
    "not-contact": "loginNotContact", refused: "loginRefused" }[result];
  return key ? t[key] : t.loginRefused;
}

// The raw log's line for a login: the result, no password, no frame bytes.
export const rawLogin = (result) => `login → ${result}`;

// One session: the clock read, the login, `work` while logged in as admin (the read over the mesh goes there),
// then the logout. `password` is used once and not kept. Returns { result, clock, loggedOut }.
// `remote` is a RemoteLink on `companion`; `onClock(secs, nowMs)` gets the clock before the login is sent,
// `onRaw(text)` the raw log's login line, `onLogin(sent)` the login's 06 SENT ({ flood, timeoutMs }) once it went
// on the air, whatever its answer (CFG-31e counts its airtime; `again` true for the second try), `onRetry()` after a
// direct login that got no answer says whether it goes once more (CFG-49: one lost packet), `onFloodWait(ms)` the wait after a flooded login.
export async function loginSession({ companion, remote, key, password, now = () => Date.now(), onClock = () => {}, onRaw = () => {}, onLogin = () => {}, onRetry = () => false, onFloodWait = () => {}, floodWaitMs = FLOOD_WAIT_MS, work = async () => {} }) {
  const problem = passwordProblem(password);
  if (problem) return { result: problem, clock: null, loggedOut: false };
  const clock = await readClock(companion);
  const clockAt = now();
  onClock(clock, clockAt);
  let result, flooded = false;
  try {
    let r = await remote.login(key, password);
    onLogin({ flood: r.flood, timeoutMs: r.timeoutMs, again: false });
    if (r.result === "silent" && !r.flood && onRetry()) {
      r = await remote.login(key, password);
      onLogin({ flood: r.flood, timeoutMs: r.timeoutMs, again: true });
    }
    result = r.result;
    flooded = r.flood;
  } catch (e) {
    if (e?.message === "disconnected") throw e;
    result = e?.code === "not-contact" ? "not-contact" : "refused";
  }
  password = null;
  onRaw(rawLogin(result));
  let loggedOut = false;
  try {
    if (result === "admin") {
      if (flooded && floodWaitMs > 0) {
        onFloodWait(floodWaitMs);
        await new Promise((done) => setTimeout(done, floodWaitMs));
      }
      await work();
    }
  } finally {
    if (remote.key) loggedOut = await remote.logout().catch(() => false);
  }
  return { result, clock, clockAt, loggedOut };
}
