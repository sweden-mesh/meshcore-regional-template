// CFG-43: the quick setup for a companion, as easy as the repeater's (quicksetup.js): the owner types a name and,
// if they like, picks a position; everything else the county guideline asks of a companion is sent with it, over
// the companion's own link (Bluetooth or USB). Pure but for quickCompanion, which sends. No password, no
// Observer, no Wi-Fi: a companion has none. Nothing goes out on the air: every frame changes the companion's own
// settings. Which settings, and why: planning/meshcore-jkp.se/companion-quick-setup-20261223.md.
//
// The frames beyond Mend's (mend.js), from the lou fork of MeshCore (MeshCore-observer at aa692251),
// examples/companion_radio/MyMesh.cpp:
//
//   0e lat lon (int32 LE, degrees x 1e6)       CMD_SET_ADVERT_LATLON (14)   -> 00 OK, 01 06   (MyMesh.cpp:1259-1273)
//   26 manual_add telemetry loc_policy acks    CMD_SET_OTHER_PARAMS (38)    -> 00 OK          (MyMesh.cpp:1481-1496)
//   3d 00 mode                                 CMD_SET_PATH_HASH_MODE (61)  -> 00 OK, 01 06   (MyMesh.cpp:1497-1504)
//   20 idx name (32, null ended) secret (16)   CMD_SET_CHANNEL (32)         -> 00 OK, 01 02   (MyMesh.cpp:1762-1774)
//
// A position alone is never in the companion's adverts: only with advert_loc_policy 1 (share; a new companion
// has 0, none: MyMesh.cpp:1292), so a position the owner gives also turns sharing on, the frame's other bytes
// written back as SELF_INFO read them (reader.js `other`). Without them (an old firmware's short SELF_INFO) only
// the position is written.
import { concat } from "./frames.js";
import { RESP, ERR, MAX_CHANNELS, readCompanion } from "./reader.js";
import { judgeCompanion, companionSettings } from "./judge.js";
import { NAME_BYTES, allowed, holdsValue, setAdvertName, setTxPower, setRadioParams, setDefaultFloodScope } from "./mend.js";
import { countyFor } from "../judge.js";

export const CMD = Object.freeze({ SET_ADVERT_LATLON: 14, SET_CHANNEL: 32, SET_OTHER_PARAMS: 38, SET_PATH_HASH_MODE: 61 });
export const LOC_SHARE = 1;
// The firmware reports the path hash size from DEVICE_INFO code 10 (MyMesh.cpp:1065), and takes it from 1.14.
export const PATH_HASH_CODE = 10;

const enc = new TextEncoder();
const i32 = (n) => { const b = new Uint8Array(4); new DataView(b.buffer).setInt32(0, n, true); return b; };
export const setAdvertLatLon = (lat, lon) => concat(Uint8Array.of(CMD.SET_ADVERT_LATLON), i32(Math.round(lat * 1e6)), i32(Math.round(lon * 1e6)));
export const setOtherParams = (o) => Uint8Array.of(CMD.SET_OTHER_PARAMS, o.manualAdd & 0xff, o.telemetry & 0xff, o.locPolicy & 0xff, o.multiAcks & 0xff);
export const setPathHashMode = (mode) => Uint8Array.of(CMD.SET_PATH_HASH_MODE, 0, mode & 0xff);

const self = (r) => (r.self?.state === "ok" ? r.self.value : null);
const device = (r) => (r.device?.state === "ok" ? r.device.value : null);

// The name a fresh companion has: the first four bytes of its key in hex (MyMesh.cpp:947-952), or NONAME.
export function isDefaultCompanionName(name, publicKey = "") {
  const n = String(name ?? "").trim().toUpperCase();
  return n === "" || n === "NONAME" || (publicKey.length >= 8 && n === publicKey.slice(0, 8).toUpperCase());
}

// Which of the three signals hold, as quicksetup.js newSignals does for a repeater. A reading that did not come
// counts as neither; a lou companion still learning its scope ("<auto>") is not unset.
export function newSignals(readings) {
  const s = self(readings);
  return {
    name: Boolean(s) && isDefaultCompanionName(s.name, s.publicKey),
    position: Boolean(s) && s.lat != null && s.lat === 0 && s.lon === 0,
    scope: readings.scope?.state === "ok" && readings.scope.value.name == null,
  };
}
export const looksNew = (readings) => Object.values(newSignals(readings)).filter(Boolean).length >= 2;

// A name the quick setup may send: not empty, not a fresh companion's, no control bytes, within the firmware's
// 31 bytes. The county prefix is only the field's placeholder, never asked for (CFG-45, operator 2026-12-23).
export function nameReady(name, publicKey = "") {
  const n = String(name ?? "").trim();
  return n !== "" && !isDefaultCompanionName(n, publicKey) && !/[\x00-\x1f]/.test(n) && enc.encode(n).length <= NAME_BYTES;
}

// CFG-44: the region's channels, added only when the owner ticks the box (operator 2026-12-23). A hashtag channel's
// secret is the first 16 bytes of SHA-256 of its name, "#" included (as the apps derive it).
export const CHANNEL_NAME_BYTES = 31;
export const isHashtag = (n) => typeof n === "string" && /^#[^\s#]+$/.test(n) && enc.encode(n).length <= CHANNEL_NAME_BYTES;
export async function channelSecret(name, subtle = globalThis.crypto.subtle) {
  return new Uint8Array(await subtle.digest("SHA-256", enc.encode(name))).slice(0, 16);
}
export async function setChannel(index, name, subtle) {
  const field = new Uint8Array(32);
  field.set(enc.encode(name));
  return concat(Uint8Array.of(CMD.SET_CHANNEL, index), field, await channelSecret(name, subtle));
}
// The slots that were read empty: below the firmware's max (DEVICE_INFO) and the slots the reader got to. None
// without both, so a slot not read is never taken for empty.
export function emptySlots(readings) {
  const ch = readings.channels, max = device(readings)?.maxChannels;
  if (ch?.state !== "ok" || !Number.isInteger(max) || !Number.isInteger(ch.slots)) return [];
  const taken = new Set(ch.value.map((c) => c.index));
  const out = [];
  for (let i = 0; i < Math.min(max, ch.slots, MAX_CHANNELS); i++) if (!taken.has(i)) out.push(i);
  return out;
}
// Which of `names` go where: {add: [{slot, name}], have: [names], noRoom: [names]}. A channel the companion has
// (same name) is not added again; each new one takes the lowest empty slot; an occupied slot is never written.
export function channelPlan(readings, names = []) {
  const have = new Set(readings.channels?.state === "ok" ? readings.channels.value.map((c) => c.name) : []);
  const free = emptySlots(readings);
  const out = { add: [], have: [], noRoom: [] };
  for (const name of [...new Set(names)].filter(isHashtag)) {
    if (have.has(name)) out.have.push(name);
    else if (free.length) out.add.push({ slot: free.shift(), name });
    else out.noRoom.push(name);
  }
  return out;
}

// A companion's position: rounded to three decimals, about 100 m (the guide: share it rounded, if at all).
export const roundPos = (v) => Math.round(v * 1e3) / 1e3;
export function positionReady(pos) {
  if (!pos) return false;
  const { lat, lon } = pos;
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
}

const sameRadio = (a, b) => Boolean(a && b) && Math.round(a.freq * 1000) === Math.round(b.freq * 1000)
  && Math.round(a.bw * 1000) === Math.round(b.bw * 1000) && a.sf === b.sf && a.cr === b.cr;

// What each part of the form says, and what it will send. `county`: the header's (as Mend's `picked`).
// Each item: {key, state: "set"|"ok"|"learning"|"absent"|"unreadable", value}. `set` items are the plan.
// Order: name, radio, path hash, power, region, position, channels: the form's order, the radio's parts together.
// `channels`: the region's channel names when the box is ticked (CFG-44), else none.
export function quickItems(rules, readings, county, { name, pos, channels = [] } = {}) {
  const s = self(readings), dev = device(readings);
  const judged = judgeCompanion(rules, readings, county);
  const own = countyFor(rules, companionSettings(readings).homeRegion) || county;
  const items = [];
  const n = String(name ?? "").trim();
  items.push({ key: "name", state: s && n === s.name ? "ok" : "set", value: n });
  items.push({ key: "radio", state: s?.radio && sameRadio(s.radio, rules.radio) ? "ok" : "set", value: { ...rules.radio } });
  if (dev?.code >= PATH_HASH_CODE && Number.isInteger(dev.pathHashMode)) {
    items.push({ key: "pathHash", state: dev.pathHashMode === rules.pathHashMode ? "ok" : "set", value: rules.pathHashMode });
  } else items.push({ key: "pathHash", state: "absent", value: rules.pathHashMode });
  const tx = judged.tx;
  if (s && (tx.verdict === "fault" || tx.verdict === "advice") && allowed(rules, readings, county, "tx", Number(tx.expected))) {
    items.push({ key: "tx", state: "set", value: Number(tx.expected) });
  } else items.push({ key: "tx", state: s ? "ok" : "unreadable", value: s?.tx ?? null });
  const sc = readings.scope;
  const scope = own?.scope ?? "";
  if (sc?.state !== "ok") items.push({ key: "scope", state: sc?.state === "absent" ? "absent" : "unreadable", value: scope });
  else if (sc.value.name === "<auto>") items.push({ key: "scope", state: "learning", value: scope });
  else items.push({ key: "scope", state: sc.value.name === scope && sc.value.learning !== true ? "ok" : scope ? "set" : "unreadable", value: scope });
  if (positionReady(pos)) items.push({ key: "position", state: "set", value: { lat: roundPos(pos.lat), lon: roundPos(pos.lon) } });
  for (const c of channelPlan(readings, channels).add) items.push({ key: "channel", state: "set", value: c });
  return items;
}

// The guard, at the write: a value outside what the county rule allows is never sent.
export function quickAllowed(rules, readings, county, item) {
  const s = self(readings);
  if (item.key === "name") return nameReady(item.value, s?.publicKey);
  if (item.key === "radio") return sameRadio(item.value, rules.radio);
  if (item.key === "pathHash") return item.value === rules.pathHashMode && item.value >= 0 && item.value <= 2;
  if (item.key === "tx" || item.key === "scope") return allowed(rules, readings, county, item.key, item.value);
  if (item.key === "position") return positionReady(item.value);
  if (item.key === "channel") return isHashtag(item.value?.name) && emptySlots(readings).includes(item.value.slot);
  return false;
}

// The frames, in the order they are written: the radio last, so a refused radio leaves the rest done (as Mend).
// [{key, frames: [Uint8Array]}].
const ORDER = ["name", "tx", "pathHash", "scope", "position", "channel", "radio"];
export async function quickFrames(rules, readings, county, opts = {}, subtle) {
  const s = self(readings), dev = device(readings);
  const plan = quickItems(rules, readings, county, opts).filter((i) => i.state === "set" && quickAllowed(rules, readings, county, i));
  plan.sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
  const out = [];
  for (const i of plan) {
    let frames;
    if (i.key === "name") frames = [setAdvertName(i.value)];
    else if (i.key === "tx") frames = [setTxPower(i.value)];
    else if (i.key === "pathHash") frames = [setPathHashMode(i.value)];
    else if (i.key === "scope") frames = [await setDefaultFloodScope(i.value, subtle)];
    else if (i.key === "channel") frames = [await setChannel(i.value.slot, i.value.name, subtle)];
    else if (i.key === "radio") frames = [setRadioParams(i.value, dev?.code >= 9 && dev.clientRepeat != null ? dev.clientRepeat : null)];
    else {
      frames = [setAdvertLatLon(i.value.lat, i.value.lon)];
      if (s?.other && s.other.locPolicy !== LOC_SHARE) frames.push(setOtherParams({ ...s.other, locPolicy: LOC_SHARE }));
    }
    out.push({ key: i.key, value: i.value, frames });
  }
  return out;
}

// Does the read-back hold it? Mend's check, and the two settings only this block writes.
export function holdsQuick(readings, key, value) {
  if (key === "pathHash") return device(readings)?.pathHashMode === value;
  if (key === "channel") return readings.channels?.state === "ok" && readings.channels.value.some((c) => c.index === value.slot && c.name === value.name);
  if (key === "position") {
    const s = self(readings);
    const near = s && Math.abs(s.lat - value.lat) < 1e-5 && Math.abs(s.lon - value.lon) < 1e-5;
    return Boolean(near) && (s.other == null || s.other.locPolicy === LOC_SHARE);
  }
  return holdsValue(readings, key, value);
}

const isAnswer = (f) => f.length > 0 && (f[0] === 0 || f[0] === RESP.ERR);

// Send the plan, read the companion back, and say per item: {key, value, reply: "ok"|"error"|"unsupported"|"none",
// back: "ok"|"failed"}. A lost link is thrown. onProgress gets {state: "sending"|"checking", key}.
export async function quickCompanion(link, rules, readings, { county = null, name, pos, channels = [], subtle, onProgress = () => {} } = {}) {
  const plan = await quickFrames(rules, readings, county, { name, pos, channels }, subtle);
  const results = [];
  for (const p of plan) {
    onProgress({ state: "sending", key: p.key });
    let reply = "ok";
    for (const frame of p.frames) {
      let got = null;
      try { got = await link.send(frame, { accept: isAnswer }); } catch (e) { if (e?.message === "disconnected") throw e; }
      const r = !got ? "none" : got[0] === 0 ? "ok" : got[1] === ERR.UNSUPPORTED_CMD ? "unsupported" : "error";
      if (r !== "ok") { reply = r; break; }
    }
    results.push({ key: p.key, value: p.value, reply });
  }
  if (!results.length) return { results, readings };
  onProgress({ state: "checking" });
  const back = (await readCompanion(link)).readings;
  for (const r of results) r.back = holdsQuick(back, r.key, r.value) ? "ok" : "failed";
  return { results, readings: back };
}
