// CFG-29d: a companion held against the county guideline: the radio preset, the transmit power, the name
// prefix and the region (operator 2026-12-22; not the advert interval or the flood limits, a companion has
// none of a repeater's). Pure. No rule set of its own: the readings become the settings judge.js's check()
// takes for a repeater, so the same rules (node-rules.json `checks`) give the same weights. The region is
// the default flood scope, judged as a repeater's home region; where the firmware did not report it the
// row says what the reading says (not supported, could not be read), and the county for the name is the
// one picked on the page. A scope still learning with nothing learned is shown, not judged.
import { check, countyFor } from "../judge.js";

// The judged rows (reader rows' keys) and the rule each is held against.
export const RULES = Object.freeze({ radio: "radio", tx: "tx_power", name: "name", scope: "home_region" });

// readCompanion()'s readings as check()'s settings: a key only where it was read.
export function companionSettings(r) {
  const s = {}, self = r.self?.state === "ok" ? r.self.value : null;
  if (self?.radio) s.radio = self.radio;
  if (self) { s.txPower = self.tx; s.name = self.name; }
  if (r.device?.state === "ok" && r.device.value.model) s.board = r.device.value.model;
  if (r.scope?.state === "ok") s.homeRegion = r.scope.value.name;
  return s;
}

// {radio, tx, name, scope}: each {verdict: "ok"|"fault"|"advice"|"info"|"county"|<the reading's state>, expected}.
export function judgeCompanion(rules, readings, picked = null) {
  const s = companionSettings(readings);
  const own = countyFor(rules, s.homeRegion);
  const county = own || picked;
  const real = check(rules, s);
  const asIf = county && !own ? check(rules, { ...s, homeRegion: county.scope }) : real;
  const out = {};
  for (const [key, rule] of Object.entries(RULES)) {
    const rd = key === "scope" ? readings.scope : readings.self;
    const fd = (key === "scope" ? real : asIf).find((x) => x.setting === rule);
    if (rd?.state !== "ok") out[key] = { verdict: rd?.state ?? "unreadable", expected: "" };
    else if (key === "scope" && rd.value.name === "<auto>") out[key] = { verdict: "info", expected: county?.scope ?? "" };
    else if (key === "radio" && !s.radio) out[key] = { verdict: "unreadable", expected: "" };
    else if (key === "name" && !county) out[key] = { verdict: "county", expected: "" };
    else out[key] = { verdict: fd ? (fd.weight ?? "ok") : "info", expected: key === "scope" ? county?.scope ?? "" : fd?.expected ?? "" };
  }
  return out;
}

// CFG-29f: the tooltip texts (cc_why_<key>) for a companion row, in a companion's words; the power's text names
// no device and is the repeater's. A judged row gets its rule's text, also when shown not judged (a scope still
// learning); a row only shown gets the "not judged" text; a row not read gets none.
export const WHY = Object.freeze({ radio: "comp_radio", tx: "tx_power", name: "comp_name", scope: "comp_scope" });
export function companionWhy(key, verdict) {
  if (WHY[key]) return ["ok", "fault", "advice", "info"].includes(verdict) ? [WHY[key]] : [];
  return verdict === "info" ? ["info"] : [];
}
