// CFG-32e/f: `get config`, format 1: the whole configuration in one answer, or in a few pages, instead of one
// command per setting. The firmware's side is lou-lib src/helpers/GetConfig.h and docs/get-config.md; both sides are
// tested against the same vectors (tests/data/get-config-v1.json, a copy of lou-lib's test/data file).
//
//   c1,<fields>                          the whole line, when it fits in 152 bytes
//   c1<page><pages><crc8>,<part>         one page (base 36, base 36, two hex digits); the CRC-8 is that of all the
//                                        parts joined, the same on every page: another one means the config changed
//
// The values become the readings the single commands give (reader.js reading()), so the judge and the report do not
// know the difference. Whether a build has the command is told by its answer: `??: config`, another format or an
// answer that does not hold together means the single commands. `ver` only says which builds are not worth asking.
import { LOOP_MODES, MQTT_SLOTS } from "../reader.js";

export const CONFIG_CMD = "get config";
export const CONFIG_PAGE_BYTES = 152;
// Asked only when it replaces at least this many commands: a full page and its request take about 1.9 s on air, a
// short command and its reply about 0.8 s.
export const CONFIG_MIN = 3;
const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

export const pageCommand = (n) => (n === 0 ? CONFIG_CMD : `${CONFIG_CMD} ${DIGITS[n]}`);
export const isConfigCommand = (cmd) => /^(\d\d\|)?get config( [0-9a-z])?$/.test(cmd);

// The first lou release with the command. A stock build, another fork or an older lou build cannot have it.
export const mayHaveConfig = (ver) => ver?.kind === "lou" && ver.lou >= 24;

// CRC-8/SMBUS: polynomial 0x07, initial value 0, no reflection, no final xor.
export function crc8(bytes) {
  let crc = 0;
  for (const b of bytes) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
  }
  return crc;
}

// One answer: { page, pages, crc, body } (crc null: the whole line in one), or null when it is not format 1.
export function parsePage(text) {
  if (text.startsWith("c1,")) return { page: 0, pages: 1, crc: null, body: text.slice(3) };
  const m = text.match(/^c1([0-9a-z])([0-9a-z])([0-9a-f]{2}),/);
  if (!m) return null;
  const page = DIGITS.indexOf(m[1]), pages = DIGITS.indexOf(m[2]);
  return page < pages ? { page, pages, crc: parseInt(m[3], 16), body: text.slice(7) } : null;
}

const num = (s) => (s === "" ? null : /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN);

// The joined text after `c1,` as named fields, or null when it is not a whole line. A number or flag the build lacks
// is null, a text "", owner_info null. The owner's text is free text with its length in bytes in front; what follows
// it (a later firmware's new fields) is skipped.
export function parseConfig(body) {
  const f = [];
  let at = 0;
  for (let i = 0; i < 18; i++) {
    const end = body.indexOf(",", at);
    if (end < 0) return null;
    f.push(body.slice(at, end));
    at = end + 1;
  }
  const rest = body.slice(at), size = rest.match(/^(\d{1,4}):/);
  let owner = null, tail = rest;
  if (size) {
    const bytes = new TextEncoder().encode(rest.slice(size[0].length)), n = Number(size[1]);
    if (bytes.length < n) return null;
    const text = (b) => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b);
    try { owner = text(bytes.subarray(0, n)); tail = text(bytes.subarray(n)); } catch { return null; }
  }
  if (tail !== "" && !tail.startsWith(",")) return null;
  const [lat, lon] = [num(f[2]), num(f[3])];
  const [freq_khz, bw, sf, cr, tx, af, flood_max_unscoped, flood_advert_interval, advert_interval, beacon] = f.slice(5, 15).map(num);
  if (!/^[0-9-]{6}/.test(f[15])) return null;
  const [rx_gain, path_hash_mode, loop_detect, cmd, cmd_key, relay] = [...f[15]].map((c) => (c === "-" ? null : Number(c)));
  const out = { board: f[0], name: f[1], lat, lon,
    regions: f[4].split(" ").filter(Boolean).map((r) => {
      const [, name, home, dflt, deny] = r.match(/^(.*?)(@?)(!?)(\.?)$/);
      return { name, home: home !== "", default: dflt !== "", floods: deny === "" };
    }),
    freq_khz, bw, sf, cr, tx, af, flood_max_unscoped, flood_advert_interval, advert_interval, beacon,
    rx_gain, path_hash_mode, loop_detect, cmd, cmd_key, relay, iata: f[16], slots: f[17] ? f[17].split(" ") : [], owner_info: owner };
  return Object.values(out).some((v) => Number.isNaN(v)) ? null : out;
}

// The settings `get config` holds, by the reader's keys.
export const CONFIG_KEYS = new Set(["board", "name", "lat", "lon", "regions", "home", "default", "radio", "tx", "rxgain", "af", "floodMax", "floodAdvert",
  "advert", "pathHash", "loop", "owner", "beacon", "cmd", "cmdKey", "relay", "iata", ...Array.from({ length: MQTT_SLOTS }, (_, i) => `mqtt${i + 1}`)]);

// The fields as readings, each with the value its single command gives. A field the build lacks is `absent`; one that
// does not settle it (no board, name or region at all, a value this page does not know) is left out, and read singly.
export function configReadings(c, ver) {
  const out = {}, absent = { state: "absent", reply: "" };
  const put = (key, value) => { if (value !== undefined) out[key] = value === null ? { ...absent } : { state: "ok", reply: "", value }; };
  const pick = (v, list) => (v == null ? null : list[v]);
  put("board", c.board.trim() || undefined);
  put("name", c.name.trim() || undefined);
  put("lat", c.lat);
  put("lon", c.lon);
  // A set: the firmware writes the regions in its map's order, not the tree's.
  const regions = c.regions.filter((r) => r.name === "*" || (/^[\p{L}0-9$#][\p{L}0-9$#-]*$/u.test(r.name) && r.name.length <= 30));
  if (regions.length) {
    const one = (r) => ({ region: !r || r.name === "*" ? null : r.name });
    put("regions", regions.map((r) => ({ name: r.name, depth: 0, home: r.home, flood: r.floods })));
    put("home", one(regions.find((r) => r.home)));
    put("default", one(regions.find((r) => r.default)));
  }
  put("radio", [c.freq_khz, c.bw, c.sf, c.cr].includes(null) ? null : { freq: c.freq_khz / 1000, bw: c.bw, sf: c.sf, cr: c.cr });
  put("tx", c.tx);
  put("rxgain", pick(c.rx_gain, ["off", "on"]));
  put("af", c.af == null ? null : Number.isInteger(c.af) ? `${c.af}.0` : String(c.af));   // `get af` prints "1.0"
  put("floodMax", c.flood_max_unscoped);
  put("floodAdvert", c.flood_advert_interval);
  put("advert", c.advert_interval);
  put("pathHash", c.path_hash_mode);
  put("loop", pick(c.loop_detect, LOOP_MODES));
  put("owner", c.owner_info == null ? null : c.owner_info.trim());
  put("beacon", c.beacon);
  put("cmd", pick(c.cmd, ["off", "on"]));
  put("cmdKey", pick(c.cmd_key, [{ set: false }, { set: true }]));
  put("relay", pick(c.relay, ["off", "own", "any"]));
  // Empty is "not set" on an Observer build, and "no such setting" on one without MQTT.
  put("iata", c.iata || ver.observer ? c.iata.trim().toUpperCase() : null);
  for (let i = 0; i < MQTT_SLOTS; i++) put(`mqtt${i + 1}`, !c.slots[i] ? "none" : /^[\w.-]+$/.test(c.slots[i]) ? c.slots[i] : undefined);
  return out;
}

// Read the pages. `ask(cmd)` gives { reply } (null: no answer after its retry; `halted`: and the read stops there) or
// { stop } (the airtime guard refused). `prev`: an earlier partial result, so only the missing pages are asked.
// `plan(cmds)` names the commands about to be sent. The result's state:
//   "ok"       { fields }
//   "none"     the build does not have it, or its answer does not hold together twice: read singly
//   "lost"     the first page never came, so nothing is known: read singly
//   "partial"  { pages, total, crc }: some pages are missing; Read the rest goes on from the first of them
export async function fetchConfig(ask, { prev = null, plan = () => {} } = {}) {
  const pages = new Map(prev?.state === "partial" ? prev.pages : []), lost = new Set(), planned = new Set();
  let total = prev?.total ?? null, crc = prev?.crc ?? null, restarts = 0;
  const partial = () => ({ state: "partial", pages: [...pages], total, crc });
  // The pages do not belong together: ask for all of them again, once.
  const restart = () => { pages.clear(); lost.clear(); planned.clear(); total = crc = null; return ++restarts <= 1; };
  const parsed = (body) => { const fields = parseConfig(body); return fields ? { state: "ok", fields } : { state: "none" }; };
  for (;;) {
    const left = Array.from({ length: total ?? 1 }, (_, n) => n).filter((n) => !pages.has(n) && !lost.has(n));
    if (!left.length) {
      if (lost.size) return total == null ? { state: "lost" } : partial();
      const body = Array.from({ length: total }, (_, n) => pages.get(n)).join("");
      if (crc8(new TextEncoder().encode(body)) === crc) return parsed(body);
      if (!restart()) return { state: "none" };
      continue;
    }
    const fresh = left.filter((n) => !planned.has(n));
    if (fresh.length) plan(fresh.map(pageCommand));
    for (const n of fresh) planned.add(n);
    const n = left[0], a = await ask(pageCommand(n));
    if (a.stop) return partial();
    if (a.reply == null) {
      lost.add(n);
      if (a.halted) return partial();
      continue;
    }
    // The config grew shorter since the last page.
    if (/^Err - no page/.test(a.reply)) { if (restart()) continue; return { state: "none" }; }
    const p = parsePage(a.reply);
    if (!p || p.page !== n) return { state: "none" };
    if (p.crc == null) return parsed(p.body);
    // Another CRC or page count: the config changed. This page is the new config's, the others are asked again.
    if (total != null && (p.pages !== total || p.crc !== crc) && !restart()) return { state: "none" };
    pages.set(n, p.body);
    planned.add(n);
    ({ pages: total, crc } = p);
  }
}
