// The config check's reader (CFG-3): one console command at a time over the wizards' SerialLink, nothing
// sent on the air. Firmware differences are found, not assumed: a reply such as "??: ota.branch",
// "unknown config", "Unknown command" or "Error: unsupported" means the build lacks the setting, which is
// then shown as not in this firmware and never written. Which groups are read follows the `ver` string:
// lou builds end in -lou-NN[rcN]-<flavours>-<hash>, and their as, ar and rc switch groups on; any other
// string reads the core groups only.
import { parseRadio } from "../wizard/readback.js";

export const strip = (r) => String(r ?? "").replace(/^>\s?/, "").trim();

export function notInFirmware(reply) {
  return /^(\?\?|unknown config|unknown command|err(or)?\s*[-:]\s*(\?\?|unsupported))/i.test(String(reply ?? "").trim());
}

// "esp32s3-v1.19.0-lou-23rc2-asarrc-observer-915d25df (Build: 20 Dec 2026)"
export function parseVer(reply) {
  const text = String(reply ?? "").trim();
  const build = text.match(/\(Build:\s*([^)]*)\)/)?.[1]?.trim() || "";
  const id = text.replace(/\s*\(Build:[^)]*\)\s*$/, "").trim();
  const version = id.match(/v\d+\.\d+(?:\.\d+)?/)?.[0] || "";
  const lou = id.match(/-lou-(\d+)(rc\d*)?((?:-[a-z]+)*?)(?:-([0-9a-f]{6,}))?$/);
  // CFG-40: an Observer build, the GDPR edition (-gdpr-) included: both have mqtt.iata and the MQTT slots.
  if (!lou) return { text, id, build, version, kind: version ? "stock" : "unknown", flavours: [], observer: /observer|gdpr/i.test(id) };
  const words = lou[3].split("-").filter(Boolean);
  const flavours = [];
  for (const w of words) if (/^(as|ar|rc)+$/.test(w)) for (const code of w.match(/as|ar|rc/g)) if (!flavours.includes(code)) flavours.push(code);
  return { text, id, build, version, kind: "lou", lou: Number(lou[1]), rc: lou[2] || "", flavours, observer: words.includes("observer") || words.includes("gdpr") };
}

// One line of the bare `region` tree: "* F", " se F", "  se-jkp^ F" (a child one space under its parent,
// ^ after the home region, F when it lets floods through). The same rule as Stafett's regionLines().
// Over serial the first line comes after the console's reply marker: "  -> * F".
export function parseRegionTree(text) {
  const out = [];
  for (const raw of String(text ?? "").replace(/^\s*-> ?/, "").split("\n")) {
    const m = raw.replace(/\s+$/, "").match(/^(\s*)([^\s^]+)(\^?)( F)?$/);
    if (!m || !(m[2] === "*" || /^[\p{L}0-9$#][\p{L}0-9$#-]*$/u.test(m[2])) || m[2].length > 30) continue;
    out.push({ name: m[2], depth: m[1].length, home: m[3] === "^", flood: Boolean(m[4]) });
  }
  return out;
}

// " home is se-jkp", " default scope is se": the last word, "*" and "<null>" being none.
export function regionIn(reply) {
  const last = String(reply ?? "").trim().split(" ").pop();
  return last === "*" || last === "<null>" || !last ? null : last;
}

export const LOOP_MODES = ["off", "minimal", "moderate", "strict"];

const int = (r) => { const v = strip(r); return /^-?\d+$/.test(v) ? Number(v) : null; };

// The commands, in the report's order: identity, regions first among the settings, radio, airtime, the
// flavours. `text` marks a command that prints its answer straight to the console.
// CFG-32b: `since`, the first upstream repeater release whose console answers the read (the repeater-v* tags:
// owner.info in v1.12.0, loop.detect and path.hash.mode in v1.14.0, radio.rxgain in v1.14.1, flood.max.unscoped in
// v1.16.0). CFG-32c: `quick`, the quick check over the mesh: every reading that can give a fault, and every advice
// Mend can fix over the mesh.
export const COMMANDS = [
  { key: "ver", cmd: "ver", group: "identity", quick: true },
  { key: "board", cmd: "board", group: "identity", quick: true },
  { key: "role", cmd: "get role", group: "identity" },
  { key: "name", cmd: "get name", group: "identity" },
  { key: "lat", cmd: "get lat", group: "position" },
  { key: "lon", cmd: "get lon", group: "position" },
  { key: "pubkey", cmd: "get public.key", group: "identity" },
  { key: "regions", cmd: "region", group: "regions", text: true, quick: true },
  { key: "home", cmd: "region home", group: "regions", quick: true },
  { key: "default", cmd: "region default", group: "regions", quick: true },
  { key: "radio", cmd: "get radio", group: "radio" },
  { key: "tx", cmd: "get tx", group: "radio", quick: true },
  { key: "rxgain", cmd: "get radio.rxgain", group: "radio", since: "v1.14.1" },
  { key: "af", cmd: "get af", group: "airtime" },
  { key: "floodMax", cmd: "get flood.max.unscoped", group: "airtime", since: "v1.16.0", quick: true },
  { key: "floodAdvert", cmd: "get flood.advert.interval", group: "airtime", quick: true },
  { key: "advert", cmd: "get advert.interval", group: "airtime" },
  { key: "pathHash", cmd: "get path.hash.mode", group: "airtime", since: "v1.14.0", quick: true },
  { key: "loop", cmd: "get loop.detect", group: "airtime", since: "v1.14.0" },
  { key: "owner", cmd: "get owner.info", group: "owner", since: "v1.12.0" },
  // CFG-51: "10:05 - 24/12/2026 UTC", in every release. The only read whose answer depends on when it was asked.
  // Over USB only: over the mesh every answer carries it (companion/remoteread.js).
  { key: "clock", cmd: "clock", group: "clock" },
  { key: "beacon", cmd: "region beacon", group: "as", flavour: "as" },
  { key: "cmd", cmd: "get cmd", group: "rc", flavour: "rc" },
  { key: "cmdKey", cmd: "get cmd.pubkey", group: "rc", flavour: "rc" },
  { key: "relay", cmd: "get relay", group: "rc", flavour: "rc" },
  { key: "iata", cmd: "get mqtt.iata", group: "ar", flavour: "ar", quick: true },
  // CONTENT-SV-39: the Observer's six MQTT slots, the preset name only (CommonCLI_Observer.cpp `get mqttN.preset`);
  // never a server, login, token or password. Observer builds only. Slots 3-6 are `optional` (CFG-31k): the
  // report shows them only when they hold something, so they are read last.
  ...[1, 2, 3, 4, 5, 6].map((n) => ({ key: `mqtt${n}`, cmd: `get mqtt${n}.preset`, group: "observer", observer: true, ...(n > 2 ? { optional: true } : {}) })),
];
export const MQTT_SLOTS = 6;

// Which commands this build gets: the core ones always, a flavour's when `ver` names it. The Observer's
// map code also on an Observer build without auto-reply. The optional reads come last (CFG-31k), so a read
// over the mesh that meets the airtime budget has read every other row first.
export function commandsFor(ver) {
  const list = COMMANDS.filter((c) => (c.observer ? ver.observer : !c.flavour || ver.flavours.includes(c.flavour) || (c.key === "iata" && ver.observer)));
  return [...list.filter((c) => !c.optional), ...list.filter((c) => c.optional)];
}

// CFG-32b: the release a stock build would need for `c` ("v1.14.0"), or null when it has it or may have it. Only for a
// stock `ver`: a lou build or another fork may have taken a setting in before upstream did.
const parts = (v) => String(v).replace(/^v/, "").split(".").map(Number);
export function olderThan(c, ver) {
  if (!c.since || ver?.kind !== "stock" || !ver.version) return null;
  const [a, b] = [parts(ver.version), parts(c.since)];
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) < (b[i] || 0) ? c.since : null;
  return null;
}

// CFG-51: how many seconds the clock in a `clock` answer is ahead of `now` (negative: behind), or null. The answer has
// whole minutes (CommonCLI.cpp "%02d:%02d - %d/%d/%d UTC", day first), so half a minute is added: right within 30 s.
export function clockOff(reply, now) {
  const m = String(reply ?? "").match(/(\d\d):(\d\d) - (\d{1,2})\/(\d{1,2})\/(\d{4}) UTC/);
  return m ? Math.round((Date.UTC(+m[5], m[4] - 1, +m[3], +m[1], +m[2], 30) - now) / 1000) : null;
}

// What a reply holds: ok with a value, absent (not in this firmware), or unreadable (no answer, an error,
// or an answer of the wrong shape).
export function reading(c, reply, now = Date.now()) {
  if (reply == null) return { state: "unreadable", reply: "" };
  if (notInFirmware(reply)) return { state: "absent", reply };
  const ok = (value) => (value == null ? { state: "unreadable", reply } : { state: "ok", reply, value });
  switch (c.key) {
    case "ver": return ok(reply.trim() ? parseVer(reply) : null);
    case "board": return ok(reply.trim() || null);
    case "regions": { const lines = parseRegionTree(reply); return ok(lines.length ? lines : null); }
    case "home": return ok(/ home is /.test(` ${reply}`) ? { region: regionIn(reply) } : null);
    case "default": return ok(/ scope is /.test(` ${reply}`) ? { region: regionIn(reply) } : null);
    case "radio": return ok(reply.startsWith(">") ? parseRadio(reply) : null);
    case "tx": case "floodMax": case "floodAdvert": case "advert": case "pathHash": return ok(reply.startsWith(">") ? int(reply) : null);
    case "cmd": { const v = strip(reply).split(",")[0].trim(); return ok(reply.startsWith(">") && /^(on|off)$/.test(v) ? v : null); }
    // Only whether a key is set: the key itself is dropped here, never shown or kept.
    case "cmdKey": return reply.startsWith(">") ? { state: "ok", reply: "", value: { set: !/\(not set\)/.test(reply) && strip(reply) !== "" } } : { state: "unreadable", reply: "" };
    case "relay": { const v = strip(reply).split(",")[0].trim(); return ok(reply.startsWith(">") && v ? v : null); }
    // "> moderate" (CommonCLI, 1.14 and later); older firmware answers "??: loop.detect".
    // CONTENT-SV-38: "> on" or "> off" (1.14.1 and later). Before 1.14.1, and up to 1.16 on a radio without
    // boosted gain, the command falls through to `get radio` and answers "> 869.618,62.5,8,8": not in this firmware.
    case "rxgain": { const v = strip(reply); return /^[\d.]+,/.test(v) ? { state: "absent", reply } : ok(reply.startsWith(">") && /^(on|off)$/.test(v) ? v : null); }
    // CONTENT-SV-37: "> text" with each new line as `|`, "> " when empty (1.12 and later); older answers "??: owner.info".
    case "owner": return reply.startsWith(">") ? { state: "ok", reply, value: strip(reply) } : { state: "unreadable", reply };
    case "loop": { const v = strip(reply); return ok(reply.startsWith(">") && LOOP_MODES.includes(v) ? v : null); }
    case "clock": { const off = clockOff(reply, now); return ok(off); }
    case "beacon": { const m = reply.match(/beacon every (\d+)/); return ok(m ? Number(m[1]) : null); }
    // The public key (CFG-9): asked of the site's Beacon after the read, never shown or sent elsewhere.
    case "pubkey": { const v = strip(reply).toLowerCase(); return ok(reply.startsWith(">") && /^[0-9a-f]{64}$/.test(v) ? v : null); }
    // "> 57.78260" (StrHelper::ftoa); unset is 0.
    case "lat": case "lon": { const v = strip(reply); return ok(reply.startsWith(">") && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : null); }
    // CFG-41: "> " is an IATA that is not set (CommonCLI_Observer.cpp prints "> %s"): a value, "", not a failed read.
    case "iata": return reply.startsWith(">") ? { state: "ok", reply, value: strip(reply).toUpperCase() } : { state: "unreadable", reply };
    // "> analyzer-eu", "> none", "> custom" (a preset name has no spaces). "> " is a slot with no preset (slots 4-6
    // after an upgrade from the old prefs): none, as the bridge treats it.
    case "mqtt1": case "mqtt2": case "mqtt3": case "mqtt4": case "mqtt5": case "mqtt6": {
      const v = strip(reply);
      return ok(reply.startsWith(">") && (v === "" || /^[\w.-]+$/.test(v)) ? v || "none" : null);
    }
    default: return ok(reply.startsWith(">") ? strip(reply) || null : null);
  }
}

// The readings as the judge's settings (judge.js): what was not read stays absent.
export function toSettings(r) {
  const s = {};
  const v = (k) => (r[k]?.state === "ok" ? r[k].value : undefined);
  if (v("home") !== undefined) s.homeRegion = v("home").region;
  if (v("default") !== undefined) s.defaultRegion = v("default").region;
  const allowed = v("regions")?.filter((l) => l.flood).map((l) => l.name);
  if (allowed?.length) s.allowedRegions = allowed;
  if (v("name") !== undefined) s.name = v("name");
  if (v("iata") !== undefined) s.observerIata = v("iata");
  if (v("radio") !== undefined) s.radio = v("radio");
  if (v("pathHash") !== undefined) s.pathHashMode = v("pathHash");
  if (v("floodMax") !== undefined) s.floodMaxUnscoped = v("floodMax");
  if (v("tx") !== undefined) s.txPower = v("tx");
  if (v("board") !== undefined) s.board = v("board");
  if (v("floodAdvert") !== undefined) s.floodAdvertInterval = v("floodAdvert");
  if (v("advert") !== undefined) s.advertInterval = v("advert");
  if (v("loop") !== undefined) s.loopDetect = v("loop");
  if (v("rxgain") !== undefined) s.rxGain = v("rxgain");
  if (v("owner") !== undefined) s.ownerInfo = v("owner");
  if (v("clock") !== undefined) s.clockOff = v("clock");
  const slots = Array.from({ length: MQTT_SLOTS }, (_, i) => v(`mqtt${i + 1}`) ?? null);
  if (slots.some((x) => x != null)) s.mqttSlots = slots;
  if (v("cmd") !== undefined && (v("cmdKey") !== undefined || v("cmd") === "off")) s.remoteControl = { on: v("cmd") === "on", key: v("cmdKey")?.set ?? null };
  return s;
}

// The read as a decision tree (CFG-13, the plan's "The read as a decision tree"): a reading that makes
// another certain or irrelevant. `value` gives the certain reading; without it the command is skipped.
// The tree marks the home region with ^ (RegionMap::printChildRegions, the wildcard * included); remote
// control off, or on without a key, leaves the key and the relay nothing to decide.
const homeLine = (r) => r.value.find((l) => l.home);
export const FOLLOWS = [
  { key: "home", from: "regions", when: (r) => Boolean(homeLine(r)),
    value: (r) => ({ state: "ok", reply: "", value: { region: homeLine(r).name === "*" ? null : homeLine(r).name } }) },
  { key: "cmdKey", from: "cmd", when: (r) => r.value === "off" },
  { key: "relay", from: "cmd", when: (r) => r.value === "off" },
  { key: "relay", from: "cmdKey", when: (r) => r.value.set === false },
];
export function follows(key, readings) {
  for (const f of FOLLOWS) {
    const r = readings[f.from];
    if (f.key === key && r?.state === "ok" && f.when(r)) return { ...(f.value ? f.value(r) : { state: "skipped", reply: "" }), from: f.from };
  }
  return null;
}

// A reading's value in a few characters, for the list of commands as they are answered (CFG-12). Null for a
// reading that is not ok, and for the owner key, which the page words itself (set or not, never the key).
export function shortValue(key, rd) {
  if (rd?.state !== "ok" || key === "cmdKey") return null;
  const v = rd.value;
  switch (key) {
    case "ver": return v.id;
    case "regions": return v.filter((l) => l.flood).map((l) => l.name).join(" ");
    case "home": return v.region ?? "*";
    case "default": return v.region ?? "<null>";
    case "radio": return `${v.freq},${v.bw},${v.sf},${v.cr}`;
    case "pubkey": return `${v.slice(0, 8)}…`;
    case "clock": return rd.reply.replace(/^>\s?/, "").trim();
    default: return String(v);
  }
}

// One exchange for the raw log (CFG-14): `> command`, then what the console printed after its echo, as
// received (carriage returns dropped, trailing blank lines cut). The owner key's value never shows: the
// answer to `get cmd.pubkey` has every long hex run replaced by [hidden].
export function rawEntry(command, received, hidden = "hidden") {
  const text = String(received ?? "").replace(/\r/g, "");
  const nl = text.indexOf("\n");
  let out = nl < 0 ? "" : text.slice(nl + 1).replace(/\n+$/, "");
  if (/cmd\.pubkey/i.test(command)) out = out.replace(/[0-9a-f]{16,}/gi, `[${hidden}]`);
  return `> ${command}${out ? `\n${out}` : ""}`;
}

// Read the node: `ver` first (it decides the rest), then one command at a time. onProgress gets each
// command as it is sent (state `sending`) and its reading as it comes. `ver` is also the check that a console answers at all (CFG-11): without an answer
// nothing more is sent, and the result says `stopped`.
export async function readNode(link, onProgress = () => {}, onPlan = () => {}) {
  // Each command is announced as `sending` before it goes out, then reported with its reading.
  const ask = async (c) => {
    onProgress({ key: c.key, state: "sending" });
    try { return await (c.text ? link.sendText(c.cmd) : link.send(c.cmd)); } catch { return null; }
  };
  const readings = {};
  const verCmd = COMMANDS[0];
  readings.ver = reading(verCmd, await ask(verCmd));
  onProgress({ key: "ver", ...readings.ver });
  if (readings.ver.state !== "ok") return { ver: parseVer(""), readings, settings: {}, stopped: true };
  const ver = readings.ver.value;
  const list = commandsFor(ver).slice(1);
  onPlan(list.map((c) => ({ key: c.key, cmd: c.cmd })));
  for (const c of list) {
    readings[c.key] = follows(c.key, readings) || reading(c, await ask(c));
    onProgress({ key: c.key, ...readings[c.key] });
  }
  return { ver, readings, settings: toSettings(readings) };
}
