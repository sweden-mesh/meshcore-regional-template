// The config check's quick setup (CFG-26): a repeater that looks new gets one block above the report where
// the owner only names and places it; everything else the guideline says is sent with it, as one batch. Pure:
// the page (ui.js) draws and sends. "Looks new" is two of three: the name is a build's default (ADVERT_NAME,
// default-names.js), the position is 0,0, the home region is none. A reading that did not come counts as
// neither. Passwords and keys are not touched: the batch is Mend's lines (report.js's writable list) plus the
// position, which only this block writes.
import { DEFAULT_NAMES } from "./default-names.js";
import { mendPlan } from "./report.js";
import { LIMITS } from "../wizard/commands.js";

const DEFAULTS = new Set(DEFAULT_NAMES.map((n) => n.toLowerCase()));
const bytes = (s) => new TextEncoder().encode(s).length;

export const isDefaultName = (name) => DEFAULTS.has(String(name ?? "").trim().toLowerCase());

// Which of the three signals hold. read: readNode()'s result.
export function newSignals(read) {
  const r = read.readings;
  const ok = (k) => r[k]?.state === "ok";
  return {
    name: ok("name") && isDefaultName(r.name.value),
    position: ok("lat") && ok("lon") && r.lat.value === 0 && r.lon.value === 0,
    home: ok("home") && r.home.value.region == null,
  };
}
export const looksNew = (read) => Object.values(newSignals(read)).filter(Boolean).length >= 2;

// The name field's start: the county's first prefix and a dash ("SE-JKP-"), the place left to the owner.
export const namePrefix = (county) => (county?.namePrefixes?.[0] ? `${county.namePrefixes[0]}-` : "");

// A name the batch may send: something beyond the prefix, not a default, within the firmware's bytes.
export function nameReady(name, prefix = "") {
  const n = String(name ?? "").trim();
  const bare = prefix.replace(/-$/, "").toUpperCase();
  return n !== "" && ![bare, `${bare}-`].includes(n.toUpperCase()) && !isDefaultName(n) && !/[\r\n]/.test(n) && bytes(n) <= LIMITS.nameBytes;
}

// A position the batch may send: a number pair on the globe, not 0,0.
export function positionReady(pos) {
  if (!pos) return false;
  const { lat, lon } = pos;
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
}

export const POSITION = /^set (lat|lon) -?\d{1,3}\.\d{5}$/;
const coord = (v) => Number(v).toFixed(5);

// The batch: every judged row the guideline faults or advises against, at the guideline's value (transmit
// power at its limit, not the dropdown's first step), the typed name, then the position. Lines off Mend's
// writable list are dropped as Mend drops them; the position lines have their own shape.
export function quickPlan(rows, { name, pos }) {
  const state = {};
  for (const row of rows) {
    if (row.key === "name") state.name = { ticked: true, choice: String(name ?? "").trim() };
    else {
      const judged = row.verdict === "fault" || row.verdict === "advice";
      const tx = row.key === "tx" && Number(row.expected) ? { choice: Number(row.expected) } : {};
      state[row.key] = { ticked: judged, ...tx };
    }
  }
  const plan = mendPlan(rows, state);
  const position = positionReady(pos) ? [`set lat ${coord(pos.lat)}`, `set lon ${coord(pos.lon)}`].filter((l) => POSITION.test(l)) : [];
  const changed = rows.filter((row) => state[row.key]?.ticked && row.fix(state[row.key].choice ?? row.choice).length).map((r) => r.key);
  // CFG-40: an Observer build (it answered mqtt.iata) with no code set, in a county the page knows no code for: MQTT
  // stays off, and the page says so. A core build has no such row, and so no line and no note.
  const iata = rows.find((row) => row.key === "iata");
  const noIata = Boolean(iata && iata.found === "" && !iata.expected);
  return { ...plan, commands: [...plan.commands, ...position], changed: position.length ? [...changed, "position"] : changed, noIata };
}

// CFG-28: what steps 2 and 3 show. A repeater that looks new shows only the notice with its jump to the quick
// setup, the box with firmware, board and role (and the note when the role is not a repeater's), and the quick
// setup itself; every other part of the report waits until the repeater has a configuration. Element ids of
// the shortcode; true means the part may show (its own rule, e.g. Beacon's box, still decides whether it does).
export const NEW_ONLY = ["cc-quick-notice", "cc-quick"];
export const ALWAYS = ["cc-identity", "cc-role"];
export const FULL_ONLY = ["cc-remote-status", "cc-county-status", "cc-sitecounty", "cc-summary", "cc-rules-date", "cc-rows", "cc-heard", "cc-jump", "cc-mend-step"];
export function reportParts(isNew) {
  const parts = {};
  for (const id of NEW_ONLY) parts[id] = Boolean(isNew);
  for (const id of ALWAYS) parts[id] = true;
  for (const id of FULL_ONLY) parts[id] = !isNew;
  return parts;
}
