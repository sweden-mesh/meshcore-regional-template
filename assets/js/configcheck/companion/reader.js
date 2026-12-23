// CFG-29c: read a companion: what the county check will judge (CFG-29d), nothing judged here. Nothing is
// written to the companion and nothing is sent on the air.
//
// The layouts are the companion firmware's, read from the lou fork of MeshCore (MeshCore-observer at
// 92adc027), examples/companion_radio/MyMesh.cpp, the lines named below; docs/companion_protocol.md says the
// same. Not part of the copy in frames.js (mccontrol-web has no reader for these frames).
//
//   01 03 "      " <name>  CMD_APP_START (1)                -> 05 SELF_INFO               (MyMesh.cpp:1233-1272)
//   16 03                  CMD_DEVICE_QUERY (22), app ver 3 -> 0d DEVICE_INFO             (MyMesh.cpp:1213-1232)
//   1f <index>             CMD_GET_CHANNEL (31)             -> 12 CHANNEL_INFO, or 01 02  (MyMesh.cpp:1926-1939)
//   40                     CMD_GET_DEFAULT_FLOOD_SCOPE (64) -> 1c DEFAULT_FLOOD_SCOPE     (MyMesh.cpp:2189-2201)
//   any unknown command                                     -> 01 01 ERR, unsupported     (MyMesh.cpp:2246-2247)
//
// Secrets: CHANNEL_INFO carries the channel's 16-byte secret and DEVICE_INFO the Bluetooth PIN. Neither is
// parsed, kept or shown; `masked` blanks them in a frame before the raw log sees it.
import { appStart, toHex } from "./frames.js";

export const CMD = Object.freeze({ APP_START: 1, DEVICE_QUERY: 22, GET_CHANNEL: 31, GET_DEFAULT_FLOOD_SCOPE: 64 });
export const RESP = Object.freeze({ ERR: 1, SELF_INFO: 5, DEVICE_INFO: 13, DISABLED: 15, CHANNEL_INFO: 18, DEFAULT_FLOOD_SCOPE: 28 });
export const ERR = Object.freeze({ UNSUPPORTED_CMD: 1, NOT_FOUND: 2 }); // MyMesh.cpp:136-137
// The protocol version the page says it speaks in DEVICE_QUERY (MyMesh.cpp:1214 keeps it as app_target_ver).
export const APP_VER = 3;
// MAX_GROUP_CHANNELS is 1, 8 or 40 by board (docs/companion_protocol.md, "Channel Index"); without
// DEVICE_INFO the page reads at most this many.
export const MAX_CHANNELS = 40;

export const deviceQuery = () => Uint8Array.of(CMD.DEVICE_QUERY, APP_VER);
export const getChannel = (index) => Uint8Array.of(CMD.GET_CHANNEL, index);
export const getDefaultFloodScope = () => Uint8Array.of(CMD.GET_DEFAULT_FLOOD_SCOPE);

const dec = new TextDecoder("utf-8");
const cString = (bytes) => { const end = bytes.indexOf(0); return dec.decode(end < 0 ? bytes : bytes.subarray(0, end)); };
const view = (f) => new DataView(f.buffer, f.byteOffset, f.byteLength);

// SELF_INFO (MyMesh.cpp:1242-1271): 05, adv type, tx power, max tx power, public key (32), lat and lon
// (int32 LE, degrees x 1e6), multi acks, advert location policy, telemetry modes, manual add, freq (uint32 LE,
// kHz: _prefs.freq x 1000), bw (uint32 LE, Hz: _prefs.bw x 1000), sf, cr, then the name to the frame's end.
export function parseSelfInfo(frame) {
  const f = Uint8Array.from(frame);
  if (f[0] !== RESP.SELF_INFO || f.length < 36) return null;
  const out = { type: f[1], tx: f[2], maxTx: f[3], publicKey: toHex(f.subarray(4, 36)) };
  if (f.length >= 44) { const v = view(f); out.lat = v.getInt32(36, true) / 1e6; out.lon = v.getInt32(40, true) / 1e6; }
  // CFG-43: the bytes CMD_SET_OTHER_PARAMS writes, kept so the quick setup can write them back unchanged.
  if (f.length >= 48) out.other = { multiAcks: f[44], locPolicy: f[45], telemetry: f[46], manualAdd: f[47] };
  if (f.length >= 58) {
    const v = view(f);
    out.radio = { freq: v.getUint32(48, true) / 1000, bw: v.getUint32(52, true) / 1000, sf: f[56], cr: f[57] };
  }
  out.name = f.length > 58 ? cString(f.subarray(58)) : "";
  return out;
}

// DEVICE_INFO (MyMesh.cpp:1217-1231): 0d, firmware version code; from code 3: max contacts / 2, max channels,
// the Bluetooth PIN (4, never read), build date (12), manufacturer or board (40), firmware version (20);
// code 9+: client repeat; code 10+: path hash mode.
export function parseDeviceInfo(frame) {
  const f = Uint8Array.from(frame);
  if (f[0] !== RESP.DEVICE_INFO || f.length < 2) return null;
  const out = { code: f[1] };
  if (f[1] >= 3 && f.length >= 80) {
    Object.assign(out, { maxContacts: f[2] * 2, maxChannels: f[3], build: cString(f.subarray(8, 20)),
      model: cString(f.subarray(20, 60)), version: cString(f.subarray(60, 80)) });
    if (f.length >= 81) out.clientRepeat = f[80] === 1;
    if (f.length >= 82) out.pathHashMode = f[81];
  }
  return out;
}

// CHANNEL_INFO (MyMesh.cpp:1931-1936): 12, index, name (32, null ended), secret (16). The name only: an empty
// name is an empty slot (BaseChatMesh::getChannel answers every slot below MAX_GROUP_CHANNELS,
// src/helpers/BaseChatMesh.cpp:950-955).
export function parseChannel(frame) {
  const f = Uint8Array.from(frame);
  if (f[0] !== RESP.CHANNEL_INFO || f.length < 34) return null;
  return { index: f[1], name: cString(f.subarray(2, 34)) };
}

// DEFAULT_FLOOD_SCOPE (MyMesh.cpp:2189-2201): 1c alone for none; else 1c, name (31), key (16, never read),
// and on lou firmware a state byte: 0 pinned by the owner, 1 learning (src/helpers/AutoScope.h:49-51).
// Learning with nothing learned yet is the name "<auto>" (AutoScope.h:16).
export function parseFloodScope(frame) {
  const f = Uint8Array.from(frame);
  if (f[0] !== RESP.DEFAULT_FLOOD_SCOPE) return null;
  if (f.length === 1) return { name: null };
  if (f.length < 32) return null;
  const out = { name: cString(f.subarray(1, 32)) || null };
  if (f.length >= 49) out.learning = f[48] === 1;
  return out;
}

// A frame with its secrets blanked, for the raw log: the channel secret in CHANNEL_INFO, the PIN in
// DEVICE_INFO, the scope's key in DEFAULT_FLOOD_SCOPE. Blanked bytes stay null in the list.
// CFG-31h: a message from the companion's queue (07, 08, 10, 11) is blanked after its code, sender and text
// alike: the owner's messages are never logged, and a repeater's reply is logged as text by the page.
export const MESSAGE_CODES = [7, 8, 16, 17];
export function masked(frame) {
  const f = Array.from(frame);
  const blank = (from, to) => { for (let i = from; i < Math.min(to, f.length); i++) f[i] = null; };
  if (MESSAGE_CODES.includes(f[0])) blank(1, f.length);
  if (f[0] === RESP.CHANNEL_INFO) blank(34, 50);
  if (f[0] === RESP.DEVICE_INFO && f[1] >= 3) blank(4, 8);
  if (f[0] === RESP.DEFAULT_FLOOD_SCOPE) blank(32, 48);
  return f;
}

// One exchange for the raw log: `> ` the frame sent, `< ` the answer, in hex, every blanked run [hidden].
// A login (1A: the key and the password) is left out, frame and answer alone: null. The page logs
// "login → <result>" in its place (CFG-31d, companion/login.js rawLogin).
export function rawFrames(sent, got, hidden = "hidden") {
  if (sent?.[0] === 0x1a) return null;
  const hex = (list) => list.map((b) => (b == null ? null : b.toString(16).padStart(2, "0")))
    .reduce((s, b, i, a) => s + (b ?? (a[i - 1] === null ? "" : `[${hidden}]`)), "");
  return `> ${hex(Array.from(sent))}${got?.length ? `\n< ${hex(masked(got))}` : ""}`;
}

// What an answer holds: ok with a value, absent (the firmware says it lacks the command), or unreadable (no
// answer, or an answer of the wrong shape).
function reading(frame, parse) {
  if (!frame) return { state: "unreadable" };
  if (frame[0] === RESP.ERR) return frame[1] === ERR.UNSUPPORTED_CMD ? { state: "absent" } : { state: "unreadable", error: frame[1] ?? null };
  if (frame[0] === RESP.DISABLED) return { state: "absent" };
  const value = parse(frame);
  return value ? { state: "ok", value } : { state: "unreadable" };
}

// The answer to a command: its own code, an error or "disabled", never a push or another command's late answer.
const answers = (code) => (f) => f.length > 0 && (f[0] === code || f[0] === RESP.ERR || f[0] === RESP.DISABLED);

// CFG-36: SELF_INFO alone, for the name the page shows before the visitor chooses what to check. `selfInfo`: the
// frame detection got already (then nothing is sent), else APP_START asks for it. Returns the frame, to hand to
// readCompanion later, and its reading. A lost link is thrown.
export async function readSelf(link, { selfInfo = null, appName = "konfigkoll" } = {}) {
  let frame = selfInfo;
  if (!frame) {
    try { frame = await link.send(appStart(appName), { accept: answers(RESP.SELF_INFO) }); } catch (e) {
      if (e?.message === "disconnected") throw e;
    }
  }
  return { frame: frame || null, self: reading(frame, parseSelfInfo) };
}

// Read the companion on `link` (transport.js CompanionLink). `selfInfo` is the SELF_INFO frame detection got
// already, if any. onProgress gets each step's key as it is sent. A lost link (Bluetooth gone) is thrown; any
// other failure is a reading.
export async function readCompanion(link, { selfInfo = null, appName = "konfigkoll", onProgress = () => {} } = {}) {
  const ask = async (key, payload, code) => {
    onProgress(key);
    try { return await link.send(payload, { accept: answers(code) }); } catch (e) {
      if (e?.message === "disconnected") throw e;
      return null;
    }
  };
  const readings = {};
  readings.self = reading(selfInfo || await ask("self", appStart(appName), RESP.SELF_INFO), parseSelfInfo);
  readings.device = reading(await ask("device", deviceQuery(), RESP.DEVICE_INFO), parseDeviceInfo);
  // Every slot up to the firmware's max (an empty slot can sit between two channels), stopping at the
  // first error; without DEVICE_INFO's max, also at the first empty slot.
  const max = readings.device.value?.maxChannels;
  const channels = [];
  let channelState = "unreadable", slots = 0;
  for (let i = 0; i < Math.min(max ?? MAX_CHANNELS, MAX_CHANNELS); i++) {
    const r = reading(await ask("channels", getChannel(i), RESP.CHANNEL_INFO), parseChannel);
    if (r.state !== "ok") { if (i === 0) channelState = r.state; break; }
    channelState = "ok";
    slots = i + 1;
    if (!r.value.name) { if (max == null) break; continue; }
    channels.push(r.value);
  }
  // `slots`: how many slots were answered, so the quick setup (CFG-44) takes no slot it did not read for empty.
  readings.channels = channelState === "ok" ? { state: "ok", value: channels, slots } : { state: channelState };
  readings.scope = reading(await ask("scope", getDefaultFloodScope(), RESP.DEFAULT_FLOOD_SCOPE), parseFloodScope);
  return { readings };
}
