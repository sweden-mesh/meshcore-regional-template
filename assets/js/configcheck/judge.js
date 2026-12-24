// The config check's judge: a repeater's settings held against the national guidelines
// (/data/node-rules.json, meshcoresverige's scripts/node-rules.mjs, `format: 1`). Pure. It mirrors
// Stafett's check() (lib/src/app/national_guidelines.dart): the same findings in the same order with the
// same fix lines, so the site and the app judge alike. The shared vectors
// (meshcoresverige tests/data/node-rules-vectors.json) pin that. Added after Stafett's: TX power, the flood
// advert interval and remote control (CFG-1), and, on request, a fix for the radio (USB only: a repeater
// on the phone's radio cannot be moved off it from the phone).
//
// Settings: a key that is absent was not read; null is "none" (region home `*`, region default <null>).
//   radio {freq, bw, sf, cr}, pathHashMode, defaultRegion, floodMaxUnscoped, homeRegion, allowedRegions [],
//   name, observerIata ("" when not set), txPower, board, floodAdvertInterval, advertInterval, loopDetect, rxGain, remoteControl {on, key},
//   mqttSlots [the preset of mqtt1..mqtt6, null where not read]
//   ownerInfo ("" when empty)
//   clockOff (seconds the clock is ahead of the right time, negative when behind)
// A finding: {setting, weight: "fault"|"advice"|null, fix: [lines], restart, expected, extra: []}.

const SCOPE = /^se[0-9a-z-]*$/;

export function parseCounty(json) {
  if (!json || typeof json !== "object") return null;
  const scope = String(json.scope ?? "").trim().toLowerCase();
  if (!SCOPE.test(scope)) return null;
  const strings = (l) => (Array.isArray(l) ? l.map((x) => String(x)) : []);
  const prefixes = strings(json.name_prefixes).map((p) => p.toUpperCase());
  return {
    scope,
    iata: String(json.iata ?? "").toUpperCase(),
    homeRegions: strings(json.home_regions).map((r) => r.toLowerCase()),
    municipalityPrefix: String(json.municipality_prefix ?? "").toLowerCase(),
    namePrefixes: prefixes.length ? prefixes : [scope.toUpperCase()],
    name: json.name || "",
    short: json.short || "",
  };
}

// Null for anything but a format 1 rule set with the national values.
export function parseRules(json) {
  try {
    if (!json || json.format !== 1) return null;
    const n = json.national, r = n.radio;
    if (![r.freq, r.bw, r.sf, r.cr].every(Number.isFinite) || !Number.isFinite(n.path_hash_mode)) return null;
    const counties = {};
    for (const [scb, c] of Object.entries(json.counties || {})) { const p = parseCounty(c); if (p) counties[scb] = p; }
    return {
      generated: json.generated || "",
      radio: { freq: r.freq, bw: r.bw, sf: r.sf, cr: r.cr },
      radioName: r.preset || "",
      pathHashMode: n.path_hash_mode,
      defaultRegion: n.default_region,
      floodMaxUnscoped: n.flood_max_unscoped,
      regions: (n.regions || []).map((x) => String(x).toLowerCase()),
      txPowerMax: Number.isFinite(n.tx_power_max) ? n.tx_power_max : null,
      amplifiedBoards: n.amplified_boards || {},
      floodAdvertInterval: Number.isFinite(n.flood_advert_interval) ? n.flood_advert_interval : null,
      floodAdvertRange: Array.isArray(n.flood_advert_interval_range) ? n.flood_advert_interval_range : null,
      advertInterval: Number.isFinite(n.advert_interval) ? n.advert_interval : null,
      loopDetect: typeof n.loop_detect === "string" ? n.loop_detect : null,
      rxGain: typeof n.rx_gain === "string" ? n.rx_gain : null,
      rxGainOffBoards: Array.isArray(n.rx_gain_off_boards) ? n.rx_gain_off_boards.map(String) : [],
      clockSlackMinutes: Number.isFinite(n.clock_slack_minutes) ? n.clock_slack_minutes : null,
      observerPresets: Array.isArray(n.observer_presets) ? n.observer_presets.map((x) => String(x).toLowerCase()) : [],
      checks: json.checks || {},
      neverChecked: json.never_checked || [],
      counties,
    };
  } catch {
    return null;
  }
}

export const holds = (c, region) => c.scope === region || c.homeRegions.includes(region)
  || (c.municipalityPrefix !== "" && region.startsWith(c.municipalityPrefix) && region.length > c.municipalityPrefix.length);

export function nameFollows(c, name) {
  const upper = name.trim().toUpperCase();
  return c.namePrefixes.some((p) => upper.startsWith(`${p}-`) && upper.length > p.length + 1);
}

// The first prefix in front of the name's place part, at most the firmware's 31 characters.
export function suggestedName(c, name) {
  const trimmed = name.trim();
  const place = trimmed.replace(/^SE[^-]*-(?:[A-ZÅÄÖ0-9]{2,4}-)?/i, "");
  const s = `${c.namePrefixes[0]}-${place || trimmed}`;
  return s.length > 31 ? s.slice(0, 31) : s;
}

// The county whose region or local regions are the home region, else the one holding it.
export function countyFor(rules, homeRegion) {
  const region = (homeRegion ?? "").trim().toLowerCase();
  if (!region) return null;
  const all = Object.values(rules.counties);
  return all.find((c) => c.scope === region || c.homeRegions.includes(region)) || all.find((c) => holds(c, region)) || null;
}

const weightOf = (rules, setting, finding) => {
  const w = rules.checks[setting]?.[finding];
  return w === "fault" || w === "advice" ? w : null;
};
const has = (rules, setting) => Object.hasOwn(rules.checks, setting);
const finding = (setting, o = {}) => ({ setting, weight: null, fix: [], restart: false, expected: "", extra: [], ...o });
const read = (s, k) => s[k] !== undefined;
// CFG-32c: a radio taken from the companion has no coding rate (cr null): the rest is compared.
const sameRadio = (a, b) => Math.round(a.freq * 1000) === Math.round(b.freq * 1000) && Math.round(a.bw * 1000) === Math.round(b.bw * 1000)
  && a.sf === b.sf && (a.cr == null || a.cr === b.cr);

// The parents the guides build the regions with (`region def eu|* europe|eu se <county>`).
const parent = (r) => (r === "eu" ? "" : r === "europe" || r === "se" ? "eu" : "se");
const put = (r) => (r === "*" ? "region allowf *" : `region put ${r} ${parent(r)}`.trim());

function regions(rules, county, have) {
  const want = [...rules.regions, county.scope];
  const missing = want.filter((r) => !have.includes(r));
  const here = new Set([...want, ...county.homeRegions]);
  const extra = have.filter((r) => !here.has(r) && !holds(county, r));
  return finding("regions", {
    weight: missing.length ? weightOf(rules, "regions", "missing") : extra.length ? weightOf(rules, "regions", "extra") : null,
    fix: missing.length ? [...missing.map(put), "region save"] : [],
    expected: want.join(" "),
    extra,
  });
}

// Whether [board] (the `board` reply) is the rule set's [name] or a variant of it ("Heltec V4.3", "Station G3 ESP32").
function boardIs(name, board) {
  const b = String(board || "").trim().toLowerCase(), n = String(name).toLowerCase();
  return b !== "" && (b === n || (b.startsWith(n) && /[\s.]/.test(b[n.length])));
}

// The `set tx` that stays inside the limit on [board], if its amplifier is in the rule set.
export function boardLimit(rules, board) {
  for (const [name, tx] of Object.entries(rules.amplifiedBoards)) if (boardIs(name, board)) return tx;
  return null;
}

export function check(rules, s, { radioFix = false } = {}) {
  const county = countyFor(rules, s.homeRegion);
  const out = [];
  if (Object.keys(rules.counties).length && read(s, "homeRegion") && has(rules, "home_region")) {
    out.push(finding("home_region", { weight: county ? null : weightOf(rules, "home_region", s.homeRegion == null ? "missing" : "outside"), expected: county?.scope ?? "" }));
  }
  if (s.allowedRegions != null && county && has(rules, "regions")) out.push(regions(rules, county, s.allowedRegions));
  if (s.pathHashMode != null) {
    const m = s.pathHashMode;
    out.push(finding("path_hash_mode", { weight: m === rules.pathHashMode ? null : (weightOf(rules, "path_hash_mode", String(m)) ?? weightOf(rules, "path_hash_mode", "differs")),
      fix: [`set path.hash.mode ${rules.pathHashMode}`] })); // no restart: the firmware reads it at every send
  }
  if (read(s, "defaultRegion")) {
    out.push(finding("default_region", { weight: s.defaultRegion === rules.defaultRegion ? null : weightOf(rules, "default_region", "differs"),
      fix: [`region default ${rules.defaultRegion}`, "region save"] }));
  }
  if (s.floodMaxUnscoped != null) {
    out.push(finding("flood_max_unscoped", { weight: s.floodMaxUnscoped === rules.floodMaxUnscoped ? null : weightOf(rules, "flood_max_unscoped", "differs"),
      fix: [`set flood.max.unscoped ${rules.floodMaxUnscoped}`] }));
  }
  if (s.name != null && county && has(rules, "name")) {
    out.push(finding("name", { weight: nameFollows(county, s.name) ? null : weightOf(rules, "name", "pattern"),
      fix: [`set name ${suggestedName(county, s.name)}`], expected: `${county.namePrefixes[0]}-<place>` }));
  }
  // CFG-40: a county with no map code is not judged; the quick setup says MQTT stays off until one is set.
  if (s.observerIata != null && county?.iata && has(rules, "observer_iata")) {
    out.push(finding("observer_iata", { weight: s.observerIata === county.iata ? null : weightOf(rules, "observer_iata", "differs"), expected: county.iata }));
  }
  if (s.radio != null) {
    const r = rules.radio;
    out.push(finding("radio", { weight: sameRadio(s.radio, r) ? null : weightOf(rules, "radio", "differs"),
      ...(radioFix ? { fix: [`set radio ${r.freq},${r.bw},${r.sf},${r.cr}`], restart: true } : {}) }));
  }
  // CFG-1: above the national maximum is a fault; an amplified board above its own value advice.
  if (s.txPower != null && rules.txPowerMax != null && has(rules, "tx_power")) {
    const limit = boardLimit(rules, s.board);
    const to = limit ?? rules.txPowerMax;
    out.push(finding("tx_power", { weight: s.txPower > rules.txPowerMax ? weightOf(rules, "tx_power", "above") : limit != null && s.txPower > limit ? weightOf(rules, "tx_power", "amplified") : null,
      fix: [`set tx ${to}`], expected: String(to) }));
  }
  if (s.floodAdvertInterval != null && rules.floodAdvertInterval != null && has(rules, "flood_advert_interval")) {
    const h = s.floodAdvertInterval, [lo, hi] = rules.floodAdvertRange || [h, h];
    out.push(finding("flood_advert_interval", { weight: h < lo || h > hi ? weightOf(rules, "flood_advert_interval", "outside") : h !== rules.floodAdvertInterval ? weightOf(rules, "flood_advert_interval", "differs") : null,
      fix: [`set flood.advert.interval ${rules.floodAdvertInterval}`], expected: String(rules.floodAdvertInterval) }));
  }
  // CFG-42: the local zero-hop advert, in minutes; 0 (off) is the firmware's documented default and the guide's value.
  if (s.advertInterval != null && rules.advertInterval != null && has(rules, "advert_interval")) {
    out.push(finding("advert_interval", { weight: s.advertInterval === rules.advertInterval ? null : weightOf(rules, "advert_interval", "differs"),
      fix: [`set advert.interval ${rules.advertInterval}`], expected: String(rules.advertInterval) }));
  }
  // CONTENT-SV-36: loop detection, any other mode than the guideline's is advice.
  if (s.loopDetect != null && rules.loopDetect != null && has(rules, "loop_detect")) {
    out.push(finding("loop_detect", { weight: s.loopDetect === rules.loopDetect ? null : weightOf(rules, "loop_detect", "differs"),
      fix: [`set loop.detect ${rules.loopDetect}`], expected: rules.loopDetect }));
  }
  // CONTENT-SV-38: receive gain on, off on the boards whose maker wants it off; the other value is advice.
  if (s.rxGain != null && rules.rxGain != null && has(rules, "rx_gain")) {
    const want = rules.rxGainOffBoards.some((b) => boardIs(b, s.board)) ? "off" : rules.rxGain;
    out.push(finding("rx_gain", { weight: s.rxGain === want ? null : weightOf(rules, "rx_gain", "differs"),
      fix: [`set radio.rxgain ${want}`], expected: want }));
  }
  // CONTENT-SV-39: an Observer's MQTT slots. A preset that is not none, not custom (a server the owner typed in) and
  // not one of the site's own (the map's and the command plane's) reports to an outside service: advice, never a fix,
  // since the slots are not written here. `extra` names those slots, "mqtt2 analyzer-eu".
  if (s.mqttSlots != null && rules.observerPresets.length && has(rules, "mqtt_slots")) {
    const outside = s.mqttSlots.flatMap((p, i) => {
      const name = String(p ?? "").toLowerCase();
      return name && name !== "none" && name !== "custom" && !rules.observerPresets.includes(name) ? [`mqtt${i + 1} ${name}`] : [];
    });
    out.push(finding("mqtt_slots", { weight: outside.length ? weightOf(rules, "mqtt_slots", "outside") : null, extra: outside }));
  }
  // The owner key itself is never read or written here: no fix.
  if (s.remoteControl != null && has(rules, "remote_control")) {
    out.push(finding("remote_control", { weight: s.remoteControl.on && !s.remoteControl.key ? weightOf(rules, "remote_control", "no_key") : null }));
  }
  // CONTENT-SV-37: the owner's contact text, free text the owner chooses. Empty is the warning; never a fix,
  // since only the owner knows what to write.
  if (s.ownerInfo != null && has(rules, "owner_info")) {
    out.push(finding("owner_info", { weight: s.ownerInfo.trim() ? null : weightOf(rules, "owner_info", "empty") }));
  }
  // CFG-51: the clock. No fix line here: the line that sets it holds the time of sending, and a clock that is ahead
  // cannot be set back (the firmware refuses it).
  if (s.clockOff != null && rules.clockSlackMinutes != null && has(rules, "clock")) {
    const off = s.clockOff, limit = rules.clockSlackMinutes * 60;
    out.push(finding("clock", { weight: off > limit ? weightOf(rules, "clock", "ahead") : off < -limit ? weightOf(rules, "clock", "behind") : null,
      expected: String(rules.clockSlackMinutes) }));
  }
  return out;
}
