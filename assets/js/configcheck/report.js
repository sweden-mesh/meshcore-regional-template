// The config check's report and Mend plan (CFG-4, CFG-5, CFG-6). Pure: the page (ui.js) draws what this
// returns. Rows come in the report's order: regions first, then radio, airtime, the firmware's options,
// the name. A fault is ticked for Mend from the start, advice is not. Mend sends only the ticked rows'
// lines, and only lines on the writable list: never the key, a password, the position, Wi-Fi, a broker
// slot, the role, erase or cmd.pubkey. Region lines come from the wizards' generator (regionDef), so the
// two tools cannot disagree.
import { check, countyFor, boardLimit } from "./judge.js";
import { positionOf, positionVerdict } from "./position.js";

// Transmit power steps a dropdown offers, in dBm.
export const TX_STEPS = [22, 18, 14, 10, 6, 4, 2, 1];
import { regionDef, LIMITS } from "../wizard/commands.js";

const bytes = (s) => new TextEncoder().encode(s).length;

const NEVER = /prv\.key|password|^set (lat|lon)\b|wifi|^set mqtt\d|^set role|^set cmd|cmd\.pubkey|owner\.info|erase|^advert|^reboot/i;
const WRITABLE = [
  /^set radio [\d.]+,[\d.]+,\d+,\d+$/, /^set tx \d{1,2}$/, /^set path\.hash\.mode [0-3]$/,
  /^region (allowf \*|def [a-z0-9|* -]+|home [a-z0-9-]+|default [a-z0-9-]+|save)$/,
  /^set flood\.max\.unscoped \d+$/, /^set flood\.advert\.interval \d+$/, /^set advert\.interval \d+$/, /^set loop\.detect (off|minimal|moderate|strict)$/, /^set radio\.rxgain (on|off)$/, /^set mqtt\.iata [A-Z0-9]{2,7}$/,
  /^set name [^\r\n]+$/, /^set relay (off|own|any)$/, /^time \d{10}$/,
];
// Two gates, each enough alone: the never-list, and the writable list.
export const never = (line) => NEVER.test(line);
export function writable(line) {
  if (never(line) || !WRITABLE.some((r) => r.test(line))) return false;
  return !line.startsWith("set name ") || bytes(line.slice(9).trim()) <= LIMITS.nameBytes;
}

// CFG-31g: the third gate, over the mesh only: what Mend may write there (companion/remotemend.js). Region lines and
// `region save`, the two flood settings, name, relay, mqtt.iata, and the power behind its own guard (txRefusal).
// Operator 2026-12-23: also path.hash.mode, loop.detect, radio.rxgain (off too) and advert.interval, no limits.
// Never the radio, restart or advert: a line must pass all three gates.
const MESH = [
  /^region (allowf \*|def [a-z0-9|* -]+|home [a-z0-9-]+|default [a-z0-9-]+|save)$/,
  /^set flood\.max\.unscoped \d+$/, /^set flood\.advert\.interval \d+$/, /^set mqtt\.iata [A-Z0-9]{2,7}$/,
  /^set name [^\r\n]+$/, /^set relay (off|own|any)$/, /^set tx \d{1,2}$/,
  /^set path\.hash\.mode [0-3]$/, /^set loop\.detect (off|minimal|moderate|strict)$/, /^set radio\.rxgain (on|off)$/, /^set advert\.interval \d+$/,
  /^time \d{10}$/, // CFG-51: a clock that is behind
];
export const meshWritable = (line) => writable(line) && MESH.some((r) => r.test(line));

export const GROUPS = ["regions", "radio", "airtime", "options", "name", "owner", "clock", "position"];

// The rows. read: readNode()'s result; county: the one picked on the page when the home region gives
// none (the county-bound rows are then judged as if the home region were its region). place: the county
// shapes and the header's county, for the position (CFG-23), which the repeater's home region does not decide.
export function buildRows(rules, read, picked = null, place = {}) {
  const { readings: r, settings: s } = read;
  const own = countyFor(rules, s.homeRegion);
  const county = own || picked;
  const real = check(rules, s, { radioFix: true });
  const asIf = county && !own ? check(rules, { ...s, homeRegion: county.scope }, { radioFix: true }) : real;
  const f = (setting, list = asIf) => list.find((x) => x.setting === setting);
  const rows = [];
  const row = (key, group, o) => {
    const rd = r[o.reading ?? key];
    if (!rd) return; // not read on this build
    // CFG-32: `from` "contact" or "companion" for a reading taken without a command; `older` the release a stock build lacks.
    const base = { key, group, found: null, expected: "", verdict: "info", fix: () => [], ticked: false, restart: false, warn: null, choices: null, choice: null, note: null, extra: [],
      from: rd.from ?? null, older: rd.older ?? null };
    if (rd.state !== "ok") { rows.push({ ...base, verdict: rd.state }); return; }
    const x = { ...base, ...o.make(rd.value) };
    if (x.finding !== undefined) {
      const fd = x.finding;
      x.verdict = fd ? (fd.weight ?? "ok") : "county";
      x.ticked = fd?.weight === "fault" && (x.fixable ?? fd.fix.length > 0);
      x.restart = fd?.restart || false;
      x.extra = fd?.extra || [];
      // CFG-24: regions beyond the guideline and nothing missing (the judge's fix is empty then) is shown
      // as information, not advice: not counted, not offered for Mend. The rule set's weight is left alone.
      if (key === "regions" && (x.verdict === "advice" || x.verdict === "fault") && x.extra.length && !fd.fix.length) { x.verdict = "note"; x.ticked = false; }
      delete x.finding;
    }
    delete x.fixable;
    rows.push(x);
  };
  const scopeFix = (lines) => (county ? lines : []);

  row("home", "regions", { make: (v) => ({ found: v.region, expected: county?.scope ?? "", finding: f("home_region", real), fixable: Boolean(county),
    fix: () => scopeFix([regionDef(county?.scope), `region home ${county?.scope}`, "region save"]) }) });
  row("regions", "regions", { make: (v) => {
    const allowed = v.filter((l) => l.flood).map((l) => l.name);
    const fd = f("regions");
    return { found: allowed, expected: fd?.expected ?? "", finding: county ? fd : null,
      fix: () => (fd?.fix.length ? [...(allowed.includes("*") ? [] : ["region allowf *"]), regionDef(county.scope), "region save"] : []) };
  } });
  row("default", "regions", { make: (v) => {
    const choices = [...new Set([rules.defaultRegion, county?.scope].filter(Boolean))];
    return { found: v.region, expected: rules.defaultRegion, finding: f("default_region"), choices, choice: choices[0],
      fix: (c) => [`region default ${c}`, "region save"] };
  } });

  row("radio", "radio", { make: (v) => ({ found: v, expected: rules.radio, finding: f("radio"), warn: "radio", fix: () => f("radio")?.fix ?? [] }) });
  row("tx", "radio", { make: (v) => {
    const fd = f("tx_power");
    const limit = boardLimit(rules, s.board);
    const top = Number(fd?.expected) || rules.txPowerMax || 22;
    // The steps offered (operator 2026-12-21), up to the guideline's top.
    const choices = TX_STEPS.filter((x) => x <= top);
    return { found: v, expected: fd?.expected ?? "", finding: fd, choices, choice: choices[0], fix: (c) => [`set tx ${c}`],
      note: limit == null && Object.keys(rules.amplifiedBoards).length ? "amplified" : null };
  } });
  row("rxgain", "radio", { make: (v) => ({ found: v, expected: f("rx_gain")?.expected ?? rules.rxGain ?? "", finding: rules.rxGain == null ? undefined : f("rx_gain"),
    fix: () => f("rx_gain")?.fix ?? [] }) });

  row("af", "airtime", { make: (v) => ({ found: v }) });
  row("floodMax", "airtime", { make: (v) => ({ found: v, expected: rules.floodMaxUnscoped, finding: f("flood_max_unscoped"), fix: () => f("flood_max_unscoped").fix }) });
  row("floodAdvert", "airtime", { make: (v) => ({ found: v, expected: rules.floodAdvertInterval ?? "", finding: rules.floodAdvertInterval == null ? undefined : f("flood_advert_interval"),
    fix: () => f("flood_advert_interval")?.fix ?? [] }) });
  row("advert", "airtime", { make: (v) => ({ found: v, expected: rules.advertInterval ?? "", finding: rules.advertInterval == null ? undefined : f("advert_interval"),
    fix: () => f("advert_interval")?.fix ?? [] }) });
  row("pathHash", "airtime", { make: (v) => {
    const choices = [...new Set([rules.pathHashMode, 2, 1])];
    return { found: v, expected: rules.pathHashMode, finding: f("path_hash_mode"), choices, choice: rules.pathHashMode, fix: (c) => [`set path.hash.mode ${c}`] };
  } });

  row("loop", "airtime", { make: (v) => ({ found: v, expected: rules.loopDetect ?? "", finding: rules.loopDetect == null ? undefined : f("loop_detect"),
    fix: () => f("loop_detect")?.fix ?? [] }) });

  row("beacon", "options", { make: (v) => ({ found: v }) });
  row("cmd", "options", { make: (v) => ({ found: { on: v === "on", key: s.remoteControl?.key ?? null }, finding: s.remoteControl ? f("remote_control") : undefined, fixable: false }) });
  row("relay", "options", { make: (v) => ({ found: v, choices: ["own", "any", "off"], choice: ["own", "any", "off"].includes(v) ? v : "own", fix: (c) => [`set relay ${c}`] }) });
  // CFG-40/41: "" is not set; setting a first code moves nothing on the maps, so only a change warns.
  row("iata", "options", { make: (v) => ({ found: v, expected: county?.iata ?? "", finding: county ? f("observer_iata") : null, fixable: Boolean(county?.iata), warn: v ? "iata" : null,
    fix: () => (county?.iata ? [`set mqtt.iata ${county.iata}`] : []) }) });

  // CONTENT-SV-39: where an Observer reports, slots 1 and 2 always, the others when they hold something. Never mended.
  // CFG-31l: a slot not read over the mesh is listed as such.
  row("mqtt", "options", { reading: "mqtt1", make: () => ({
    found: (s.mqttSlots || []).map((p, i) => ({ n: i + 1, preset: p, ...(r[`mqtt${i + 1}`]?.state === "notread" ? { notread: true } : {}) }))
      .filter((x) => x.n <= 2 || x.notread || (x.preset && x.preset !== "none")),
    finding: rules.observerPresets?.length ? f("mqtt_slots") : undefined, fixable: false }) });

  row("name", "name", { make: (v) => {
    const fd = f("name");
    return { found: v, expected: fd?.expected ?? "", finding: county ? fd : null, choice: v, suggestion: fd ? fd.fix[0].slice("set name ".length) : null, fix: (c) => [`set name ${String(c).trim()}`] };
  } });

  // CONTENT-SV-37: shown and judged (empty is the warning), never mended: only the owner knows the text.
  row("owner", "owner", { make: (v) => ({ found: v, finding: f("owner_info"), fixable: false }) });

  // CFG-51: behind is mended with the time of the moment the lines are made (Mend makes them again when it sends);
  // ahead only gets the words, since the firmware refuses to set a clock back.
  row("clock", "clock", { make: (v) => {
    const fd = rules.clockSlackMinutes == null ? undefined : f("clock"), behind = Boolean(fd?.weight) && v < 0;
    return { found: v, expected: fd?.expected ?? "", finding: fd, fixable: behind, note: fd?.weight && v > 0 ? "clockAhead" : null,
      fix: () => (behind ? [`time ${Math.floor(Date.now() / 1000)}`] : []) };
  } });

  // CFG-23: no answer counts as unset. Never mended: the page does not write the position.
  if (r.lat || r.lon) {
    const pos = positionOf(r);
    const p = positionVerdict(pos, place.geo ?? null, place.lan ?? "");
    rows.push({ key: "position", group: "position", found: pos, expected: "", verdict: p.verdict, place: p, fix: () => [], ticked: false, restart: false,
      warn: null, choices: null, choice: null, note: null, extra: [], from: r.lat?.from ?? null });
  }
  // CFG-31f: a region tree read over the mesh that may be cut (companion/remoteread.js): the region rows say so,
  // and Mend offers no region change from it.
  if (r.regions?.incomplete) for (const x of rows) if (x.group === "regions") Object.assign(x, { note: "incomplete", ticked: false, fix: () => [] });
  return rows;
}

// CFG-18: the rule (rules.checks) each judged row is held against, for its tooltip; one text per rule,
// the cc_why_<rule> strings. The regions row adds the `*` sentence when `*` is what is missing.
export const RULE_OF = {
  home: "home_region", regions: "regions", default: "default_region", radio: "radio", tx: "tx_power",
  floodMax: "flood_max_unscoped", floodAdvert: "flood_advert_interval", advert: "advert_interval", pathHash: "path_hash_mode", loop: "loop_detect", rxgain: "rx_gain",
  cmd: "remote_control", iata: "observer_iata", mqtt: "mqtt_slots", name: "name", owner: "owner_info", clock: "clock", position: "position",
};
export function whyKeys(row) {
  if (row.verdict === "info") return row.key === "position" ? [] : ["info"];
  if (!["ok", "fault", "advice", "note"].includes(row.verdict) || !RULE_OF[row.key]) return [];
  const rule = RULE_OF[row.key];
  if (rule === "regions" && String(row.expected).split(" ").includes("*") && !(row.found || []).includes("*")) return ["regions_star", rule];
  return [rule];
}

export function summary(rows) {
  return { faults: rows.filter((r) => r.verdict === "fault").length, advice: rows.filter((r) => r.verdict === "advice").length };
}

// How many settings Mend would change: the ticked rows that have lines to send (CFG-20).
export function tickedCount(rows, state = {}) {
  return rows.filter((row) => (state[row.key]?.ticked ?? row.ticked) && row.fix(state[row.key]?.choice ?? row.choice).length > 0).length;
}

// The lines Mend sends, in order: the ticked rows' lines, each once, the region lines together with one
// `region save` after them. Lines off the writable list are dropped and reported.
// Over the mesh (`mesh`) the third gate applies too.
export function mendPlan(rows, state = {}, { mesh = false } = {}) {
  const gate = mesh ? meshWritable : writable;
  const lines = [], refused = [], warn = new Set();
  let restart = false;
  for (const row of rows) {
    const st = state[row.key] || {};
    const ticked = st.ticked ?? row.ticked;
    if (!ticked) continue;
    const out = row.fix(st.choice ?? row.choice);
    if (!out.length) continue;
    if (row.warn) warn.add(row.warn);
    if (row.restart) restart = true;
    for (const l of out) {
      if (!gate(l)) { refused.push(l); continue; }
      if (!lines.includes(l)) lines.push(l);
    }
  }
  const region = lines.filter((l) => l.startsWith("region ") && l !== "region save");
  const rest = lines.filter((l) => !l.startsWith("region "));
  const commands = region.length || lines.includes("region save") ? [...region, "region save", ...rest] : rest;
  return { commands, refused, warn: [...warn], restart };
}

// `neighbors`: "AABBCCDD:120:24" a line (4 key bytes, seconds since heard, SNR times 4), or "-none-".
export function parseNeighbours(text) {
  const out = [];
  for (const raw of String(text ?? "").replace(/^\s*-> ?/m, "").split(/\r?\n/)) {
    const m = raw.trim().replace(/^->\s*/, "").match(/^([0-9A-F]{8}):(\d+):(-?\d+)$/i);
    if (m) out.push({ id: m[1].toUpperCase(), secsAgo: Number(m[2]), snr: Number(m[3]) / 4 });
  }
  return out;
}

// Before and after Mend, for the rows Mend changed.
export function compare(before, after, keys) {
  const at = (rows, k) => rows.find((r) => r.key === k);
  return keys.map((k) => ({ key: k, before: at(before, k), after: at(after, k) }));
}
