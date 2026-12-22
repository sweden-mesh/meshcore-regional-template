// CFG-29e: Mend for a companion: the four judged rows (companion/judge.js) written with companion frames, then
// the companion read again and each row said ok or failed, as Mend does for a repeater (report.js mendPlan, a
// fault ticked from the start, advice not). Nothing is sent on the air: every frame changes the companion's
// settings only. No restart: the firmware applies the radio and the power at once.
//
// The frames, from the lou fork of MeshCore (MeshCore-observer at 92adc027), examples/companion_radio/MyMesh.cpp:
//
//   08 <name>                              CMD_SET_ADVERT_NAME (8)           -> 00 OK         (MyMesh.cpp:1423-1429)
//   0b freq bw (uint32 LE, kHz/Hz x1000)   CMD_SET_RADIO_PARAMS (11)         -> 00 OK, 01 06  (MyMesh.cpp:1596-1632)
//      sf cr [client repeat]                 applied at once: radio_driver.setParams, no restart (MyMesh.cpp:1617)
//   0c <dBm, int8>                         CMD_SET_RADIO_TX_POWER (12)       -> 00 OK, 01 06  (MyMesh.cpp:1633-1642)
//   3f name (31, null ended) key (16)      CMD_SET_DEFAULT_FLOOD_SCOPE (63)  -> 00 OK, 01 06  (MyMesh.cpp:2163-2187)
//
// The client-repeat byte: left out, the firmware turns client repeat off (MyMesh.cpp:1606-1609, 1620), so the
// radio frame carries what DEVICE_INFO read (code 9+) and leaves it out only where the firmware has none.
// The scope's key is the hashtag region's: the first 16 bytes of SHA-256("#" name), as the firmware derives it
// for a region it learns or is built with (src/helpers/TransportKeyStore.cpp:37-49, MyMesh.cpp:918-925, 1113-1120).
//
// Guard: a value outside the county rule is never written, whatever the page asks (allowed()).
import { concat } from "./frames.js";
import { RESP, ERR, readCompanion } from "./reader.js";
import { judgeCompanion, companionSettings } from "./judge.js";
import { countyFor, nameFollows, suggestedName, boardLimit } from "../judge.js";

export const CMD = Object.freeze({ SET_ADVERT_NAME: 8, SET_RADIO_PARAMS: 11, SET_RADIO_TX_POWER: 12, SET_DEFAULT_FLOOD_SCOPE: 63 });
export const NAME_BYTES = 31;   // sizeof(_prefs.node_name) - 1
const SCOPE_BYTES = 30;         // the firmware takes 0 < strlen < 31 (MyMesh.cpp:2172)

const enc = new TextEncoder();
const u32 = (n) => Uint8Array.of(n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff);
const kilo = (x) => Math.round(x * 1000);

export const setAdvertName = (name) => concat(Uint8Array.of(CMD.SET_ADVERT_NAME), enc.encode(name));
export const setTxPower = (dbm) => Uint8Array.of(CMD.SET_RADIO_TX_POWER, dbm & 0xff);
export function setRadioParams(r, repeat = null) {
  const out = concat(Uint8Array.of(CMD.SET_RADIO_PARAMS), u32(kilo(r.freq)), u32(kilo(r.bw)), Uint8Array.of(r.sf, r.cr));
  return repeat == null ? out : concat(out, Uint8Array.of(repeat ? 1 : 0));
}
export async function scopeKey(name, subtle = globalThis.crypto.subtle) {
  return new Uint8Array(await subtle.digest("SHA-256", enc.encode(`#${name}`))).slice(0, 16);
}
export async function setDefaultFloodScope(name, subtle) {
  const field = new Uint8Array(31);
  field.set(enc.encode(name));
  return concat(Uint8Array.of(CMD.SET_DEFAULT_FLOOD_SCOPE), field, await scopeKey(name, subtle));
}

const sameRadio = (a, b) => Boolean(a && b) && kilo(a.freq) === kilo(b.freq) && kilo(a.bw) === kilo(b.bw) && a.sf === b.sf && a.cr === b.cr;

// The county the rows are judged by: the region's, else the one picked on the page (as judgeCompanion).
const countyOf = (rules, readings, picked) => countyFor(rules, companionSettings(readings).homeRegion) || picked;

// The guard: is `value` one the county rule allows for `key`? Checked before every write.
export function allowed(rules, readings, picked, key, value) {
  const county = countyOf(rules, readings, picked);
  const s = companionSettings(readings);
  if (key === "radio") return sameRadio(value, rules.radio);
  if (key === "tx") {
    const top = Math.min(...[rules.txPowerMax, boardLimit(rules, s.board)].filter(Number.isFinite));
    return Number.isInteger(value) && value >= 1 && Number.isFinite(top) && value <= top;
  }
  if (key === "name") return typeof value === "string" && Boolean(county) && nameFollows(county, value) && value === value.trim()
    && enc.encode(value).length <= NAME_BYTES && !/[\x00-\x1f]/.test(value);
  if (key === "scope") return Boolean(county) && value === county.scope && enc.encode(value).length <= SCOPE_BYTES;
  return false;
}

// The rows Mend offers: a fault or advice with a value to write that passes the guard. A fault is ticked from
// the start, advice is not. {key, verdict, value, ticked}.
export function mendRows(rules, readings, picked = null) {
  const judged = judgeCompanion(rules, readings, picked);
  const county = countyOf(rules, readings, picked);
  const self = readings.self?.state === "ok" ? readings.self.value : null;
  const value = {
    radio: () => ({ ...rules.radio }),
    tx: () => Number(judged.tx.expected),
    name: () => (county && self ? suggestedName(county, self.name) : null),
    scope: () => judged.scope.expected || null,
  };
  const out = [];
  for (const key of ["radio", "tx", "name", "scope"]) {
    const { verdict } = judged[key];
    if (verdict !== "fault" && verdict !== "advice") continue;
    const v = value[key]();
    if (v == null || !allowed(rules, readings, picked, key, v)) continue;
    out.push({ key, verdict, value: v, ticked: verdict === "fault" });
  }
  return out;
}

// Does the read-back hold what was written?
export function holdsValue(readings, key, value) {
  const self = readings.self?.state === "ok" ? readings.self.value : null;
  if (key === "radio") return sameRadio(self?.radio, value);
  if (key === "tx") return self?.tx === value;
  if (key === "name") return self?.name === value;
  if (key === "scope") return readings.scope?.state === "ok" && readings.scope.value.name === value && readings.scope.value.learning !== true;
  return false;
}

const isOk = (f) => f.length > 0 && (f[0] === 0 || f[0] === RESP.ERR);

// Write the ticked rows (`ticks`: {key: true|false}, a row's own `ticked` where absent), read the companion
// back, and say per row: {key, value, reply: "ok"|"error"|"none", back: "ok"|"failed"}. The radio is written
// last, so a refused radio leaves the other rows done. onProgress gets {state: "sending"|"checking", key}.
// A lost link is thrown; the read-back's readings come back for the page to draw.
export async function mendCompanion(link, rules, readings, { picked = null, ticks = {}, subtle, onProgress = () => {} } = {}) {
  const rows = mendRows(rules, readings, picked).filter((r) => ticks[r.key] ?? r.ticked);
  const order = ["name", "tx", "scope", "radio"];
  rows.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  const device = readings.device?.state === "ok" ? readings.device.value : null;
  const results = [];
  for (const row of rows) {
    if (!allowed(rules, readings, picked, row.key, row.value)) continue;   // the guard, again at the write
    onProgress({ state: "sending", key: row.key });
    const frame = row.key === "name" ? setAdvertName(row.value) : row.key === "tx" ? setTxPower(row.value)
      : row.key === "scope" ? await setDefaultFloodScope(row.value, subtle)
      : setRadioParams(row.value, device?.code >= 9 && device.clientRepeat != null ? device.clientRepeat : null);
    let got = null;
    try { got = await link.send(frame, { accept: isOk }); } catch (e) { if (e?.message === "disconnected") throw e; }
    results.push({ key: row.key, value: row.value, reply: !got ? "none" : got[0] === 0 ? "ok" : got[1] === ERR.UNSUPPORTED_CMD ? "unsupported" : "error" });
  }
  if (!results.length) return { results, readings };
  onProgress({ state: "checking" });
  const back = (await readCompanion(link)).readings;
  for (const r of results) r.back = holdsValue(back, r.key, r.value) ? "ok" : "failed";
  return { results, readings: back };
}
