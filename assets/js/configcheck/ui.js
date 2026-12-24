// The config check page (B-381, CFG-4..6): connect over Web Serial, read, report, Mend, restart, one
// confirmed advert, the neighbours. The logic is in reader.js, judge.js, report.js and beacon.js; this file
// only draws and wires. The only thing about the node that leaves the browser is its public key, sent to the
// site's Beacon after the read (CFG-9); the other fetches are the site's own rule set and county shapes. The
// position's map (CFG-25) is the front page's map, loaded once a position is read; the drawing from the
// county shapes (CFG-23) is kept for when the map library does not load.
import { SerialLink } from "../wizard/serial.js";
import { requestUsb, requestBluetooth, serialAvailable, bluetoothAvailable, bluetoothBlocked, bluetoothWhy, bluetoothError } from "./transport.js";
import { detectUsb, probeAgain } from "./detect.js";
import { readCompanion, readSelf, rawFrames } from "./companion/reader.js";
import { judgeCompanion, companionWhy } from "./companion/judge.js";
import { mendRows, mendCompanion } from "./companion/mend.js";
import { readContacts, repeaterList, pathText, advertText, searchRepeaters } from "./companion/contacts.js";
import { RemoteLink, MIN_WAIT_MS } from "./companion/remote.js";
import { loginSession, passwordProblem, clockWarning, loginText } from "./companion/login.js";
import { peekQueue, dropQueue, hold, heldLines } from "./companion/queue.js";
import { AirtimeGuard, GuardedLink, PRESET } from "./companion/airtime.js";
import { readOverMesh } from "./companion/remoteread.js";
import { meshRows, meshOrder, mendOverMesh, rowOutcome, readBackKeys } from "./companion/remotemend.js";
import { MeshProgress } from "./companion/progress.js";
import { applyCommands } from "../wizard/apply.js";
import { decimal } from "../wizard/commands.js";
import { parseRules, countyFor } from "./judge.js";
import { readNode, COMMANDS, rawEntry, shortValue } from "./reader.js";
import { buildRows, mendPlan, summary, parseNeighbours, compare, GROUPS, whyKeys, tickedCount } from "./report.js";
import { howHeard } from "./beacon.js";
import { positionMap, positionVerdict } from "./position.js";
import { newSignals, looksNew, namePrefix, nameReady, positionReady, quickPlan, reportParts } from "./quicksetup.js";
import { newSignals as cqSignals, looksNew as cqLooksNew, nameReady as cqNameReady, positionReady as cqPositionReady, roundPos as cqRound, isDefaultCompanionName,
  quickItems as cqItemsOf, quickAllowed as cqAllowed, quickCompanion, channelPlan as cqChannelPlan } from "./companion/quick.js";
import { createMap } from "../map/basemap.js";
import { addBorderLayers } from "../map/region.js";
import { palette } from "../map/palette.js";
import { createClient } from "../beacon/rest.js";
import { utf8Bytes, verdict as nameFit } from "../namecheck.js";
import { LIMITS } from "../wizard/commands.js";
import { releaseWhenIdle } from "./idle.js";

const root = document.getElementById("config-check");
if (root) init(root);

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "text") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, "");
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kids.filter((x) => x != null));
  return e;
}
const fill = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ""));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function init(root) {
  const t = JSON.parse(document.getElementById("cc-texts").dataset.texts);
  const $ = (id) => document.getElementById(id);
  const state = { link: null, rules: null, geo: null, read: null, rows: [], picked: null, choices: {}, before: null, compTicks: {}, compRows: [] };
  const num = (x) => decimal(x);

  // CFG-29a: USB where the browser has Web Serial, Bluetooth where it has Web Bluetooth.
  const usb = serialAvailable(), ble = bluetoothAvailable();
  // UX-SV-26: without Web Bluetooth the button stays, off but focusable, with the reason on hover,
  // focus or tap, and as its description for a screen reader.
  // UX-SV-30: the reason floats under the button as a tooltip, moving nothing; the pointer may rest on it,
  // Escape closes it, and it is pulled left to stay inside a narrow screen.
  const bleBtn = $("cc-connect-ble"), bleHint = $("cc-ble-why"), bleWrap = $("cc-ble-wrap");
  let bleOff = false;
  bleBtn.hidden = false;
  const bleShow = (on) => {
    bleHint.hidden = !(on && bleOff);
    if (bleHint.hidden) return;
    bleHint.style.left = "";
    const r = bleHint.getBoundingClientRect(), room = document.documentElement.clientWidth - 8;
    if (r.right > room) bleHint.style.left = `${-Math.min(r.right - room, r.left - 8)}px`;
  };
  for (const [node, ev, on] of [[bleWrap, "mouseenter", true], [bleWrap, "mouseleave", false], [bleBtn, "focus", true], [bleBtn, "click", true], [bleBtn, "blur", false]]) node.addEventListener(ev, () => bleShow(on));
  document.addEventListener("click", (e) => { if (!bleWrap.contains(e.target)) bleShow(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") bleShow(false); });
  bluetoothBlocked().then((reason) => {
    if (!reason) return;
    // CFG-34: the browser says Bluetooth is unavailable, which it gets wrong on some machines: warn, and let
    // the visitor try. A connection that fails is explained by bluetoothError().
    if (reason === "off") {
      $("cc-ble-off").textContent = bluetoothWhy(t, reason);
      $("cc-ble-off").hidden = false;
      bleBtn.setAttribute("aria-describedby", "cc-ble-off");
      return;
    }
    bleOff = true;
    bleHint.textContent = bluetoothWhy(t, reason);
    bleBtn.disabled = false;
    bleBtn.setAttribute("aria-disabled", "true");
    bleBtn.setAttribute("aria-describedby", "cc-ble-why");
  });
  if (!usb) {
    $("cc-connect").disabled = true;
    $("cc-status").textContent = t.noSerial;
    $("cc-status").classList.add("cc-bad");
    if (!ble) return;
  }

  // Values as words.
  const none = (v) => (v == null || v === "" ? t.none : v);
  const radioText = (r) => (r ? `${num(r.freq)} MHz · BW ${num(r.bw)} kHz · SF${r.sf}${r.cr == null ? "" : ` · CR${r.cr}`}` : "");
  // CFG-51: "28 h ahead", in the largest unit that is at least 2 (the answer has whole minutes: under 1 is right).
  function clockText(off) {
    const min = Math.round(Math.abs(off) / 60);
    if (min < 1) return t.clockRight;
    const [n, unit] = min < 120 ? [min, "min"] : min < 2880 ? [Math.round(min / 60), "h"] : [Math.round(min / 1440), t.clockDays];
    return fill(off > 0 ? t.clockIsAhead : t.clockIsBehind, { n: `${n} ${unit}` });
  }
  function foundText(row) {
    const v = row.found;
    switch (row.key) {
      case "home": case "default": return none(v);
      case "regions": return v.join(" ");
      case "radio": return radioText(v);
      case "tx": return `${v} dBm`;
      case "floodAdvert": return `${v} h`;
      case "advert": case "beacon": return v === 0 ? t.off : `${v} min`;
      case "floodMax": return fill(t.hops, { n: v });
      case "pathHash": return fill(t.bytes, { n: v + 1 });
      case "cmd": return v.on ? (v.key === false ? t.rcNoKey : v.key ? t.rcKey : t.on) : t.off;
      case "mqtt": return v.map((x) => `${x.n}: ${x.notread ? t.verdict.notread : x.preset ?? "?"}`).join(" · ");
      case "position": return v ? `${coord(v.lat)}, ${coord(v.lon)}` : t.posUnset;
      case "iata": return v || t.notSet; // CFG-41
      case "clock": return clockText(v);
      default: return none(v);
    }
  }
  function expectedText(row) {
    const e = row.expected;
    if (e === "" || e == null) return "";
    switch (row.key) {
      case "radio": return `${state.rules.radioName ? state.rules.radioName + ": " : ""}${radioText(e)}`;
      case "tx": return fill(t.atMost, { n: e });
      case "floodAdvert": return `${e} h`;
      case "clock": return fill(t.clockLimit, { n: e });
      case "floodMax": return fill(t.hops, { n: e });
      case "pathHash": return fill(t.bytes, { n: e + 1 });
      default: return String(e);
    }
  }
  const choiceText = (row, c) => {
    if (row.key === "tx") return `${c} dBm`;
    if (row.key === "pathHash") return fill(t.bytes, { n: c + 1 });
    if (row.key === "relay") return t.relay[c] || c;
    return c;
  };

  // The report.
  function drawIdentity() {
    const r = state.read.readings, ver = state.read.ver;
    const kind = ver.kind === "lou" ? fill(t.kindLou, { n: ver.lou, rc: ver.rc, flavours: ver.flavours.join(" ") || t.none })
      : ver.kind === "stock" ? fill(t.kindStock, { version: ver.version }) : t.kindUnknown;
    const items = [[t.firmware, r.ver.state === "ok" ? `${ver.id}${ver.build ? ` (${ver.build})` : ""}` : t.verdict.unreadable], [t.kind, kind]];
    if (r.board?.state === "ok") items.push([t.board, r.board.value]);
    if (r.role?.state === "ok") items.push([t.role, r.role.from === "contact" ? `${r.role.value} (${t.fromContactShort})` : r.role.value]);
    $("cc-identity").replaceChildren(...items.map(([k, v]) => el("div", {}, el("dt", { text: k }), el("dd", { text: v }))));
    const role = r.role?.state === "ok" ? r.role.value : "";
    $("cc-role").hidden = !role || /repeater/i.test(role);
    $("cc-role").textContent = fill(t.roleNote, { role });
  }


  // A dropdown never offers, or starts on, the value the repeater already has: that value is shown
  // disabled, and the row starts on the first other choice.
  const isCurrent = (row, c) => row.found != null && String(c) === String(row.found);
  function startOnOther(rows) {
    for (const row of rows) {
      if (!row.choices || !isCurrent(row, row.choice)) continue;
      const other = row.choices.find((c) => !isCurrent(row, c));
      if (other !== undefined) row.choice = other;
      else row.choices = null;
    }
    return rows;
  }

  function control(row) {
    const st = state.choices[row.key] || {};
    const fixable = (c) => row.fix(c).length > 0;
    const judged = row.verdict === "fault" || row.verdict === "advice";
    const canChange = row.choices && (judged || row.verdict === "ok" || row.verdict === "info");
    if (row.key === "name" && row.verdict !== "absent" && row.verdict !== "unreadable") return nameControl(row);
    if (!(judged && fixable(row.choice)) && !(canChange && fixable(st.choice ?? row.choice))) return null;
    const id = `cc-tick-${row.key}`;
    const box = el("input", { type: "checkbox", id, checked: st.ticked ?? row.ticked, onchange: (e) => set(row.key, { ticked: e.target.checked }) });
    const wrap = el("div", { class: "cc-control" }, el("label", { class: "wz-check", for: id }, box, el("span", { text: judged ? t.mend : t.change })));
    if (row.choices) {
      const sel = el("select", { id: `cc-choice-${row.key}`, "aria-label": fill(t.valueFor, { name: t.label[row.key] }), onchange: (e) => set(row.key, { choice: row.choices[e.target.selectedIndex], ticked: true }) },
        ...row.choices.map((c) => el("option", { value: String(c), text: choiceText(row, c), selected: c === (st.choice ?? row.choice), disabled: isCurrent(row, c) })));
      if (row.found != null) sel.dataset.current = String(row.found);
      wrap.append(sel);
    }
    return wrap;
  }

  // CFG-19: the name gets a wide input and its byte count, the same count as the name guide's checker.
  const bytesText = (name) => {
    const n = utf8Bytes(name.trim());
    return n ? fill(t.nameBytes, { n, max: LIMITS.nameBytes, fit: t.nameFit[nameFit(n)] }) : "";
  };
  function nameControl(row) {
    const st = state.choices.name || {};
    const id = "cc-name";
    const value = st.choice ?? row.choice ?? "";
    const count = el("p", { class: "cc-bytes", id: "cc-name-bytes", "data-fit": nameFit(utf8Bytes(value.trim())), text: bytesText(value) });
    const input = el("input", { type: "text", id, value, maxlength: String(LIMITS.nameBytes), spellcheck: "false", autocomplete: "off", "aria-describedby": "cc-name-bytes",
      oninput: (e) => {
        count.textContent = bytesText(e.target.value);
        count.dataset.fit = nameFit(utf8Bytes(e.target.value.trim()));
        set("name", { choice: e.target.value, ticked: e.target.value.trim() !== (row.found || "") }, false);
      } });
    const box = el("input", { type: "checkbox", id: "cc-tick-name", checked: st.ticked ?? false, onchange: (e) => set("name", { ticked: e.target.checked }) });
    const actions = el("div", { class: "cc-name-actions" }, el("label", { class: "wz-check", for: "cc-tick-name" }, box, el("span", { text: t.mend })));
    if (row.suggestion && row.suggestion !== row.found) {
      actions.append(el("button", { type: "button", class: "button button-secondary cc-small", text: fill(t.useSuggestion, { name: row.suggestion }),
        onclick: () => set("name", { choice: row.suggestion, ticked: true }) }));
    }
    return el("div", { class: "cc-control cc-name-control" }, el("label", { for: id, text: t.newName }), input, count, actions);
  }

  function nameBlock(row) {
    const absent = row.verdict === "absent" || row.verdict === "unreadable";
    const facts = [[t.colFound, absent ? "" : foundText(row)], [t.colExpected, expectedText(row)]].filter(([, v]) => v)
      .map(([k, v]) => el("div", {}, el("dt", { text: k }), el("dd", { text: v })));
    facts.push(el("div", {}, el("dt", { text: t.colVerdict }), el("dd", { class: "cc-verdict" }, ...verdictContent(row))));
    return el("div", { class: "cc-namebox", "data-verdict": row.verdict, "data-key": "name" },
      el("dl", { class: "settings cc-name-facts" }, ...facts), ...notes(row), control(row));
  }

  // CFG-23: the position in its own block, with a map drawn from the site's county shapes.
  const coord = (v) => num(Number(v.toFixed(5)));
  const countyName = (scb) => state.rules?.counties[scb]?.name || window.meshcoreLan?.county?.(scb)?.name
    || state.geo?.features.find((f) => f.properties.scb === scb)?.properties.name || scb;
  const NS = "http://www.w3.org/2000/svg";
  const svg = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  // CFG-25: the front page's map (MapLibre, the site's basemap) zoomed to the position, with a pin and the
  // header's county outlined. One map for the page: the report is redrawn often, so the same element is moved
  // into each new block and the map only follows the position and the county. If the library does not load,
  // the drawing from the county shapes stands in.
  const live = { fig: null, map: null, marker: null, failed: false, pos: null, lan: null };
  const ZOOM = 12;
  // The style may still be loading (it throws then): its "load" or "style.load" draws the outline instead.
  const outline = () => {
    const m = live.map;
    if (!m) return;
    const f = state.geo?.features.find((x) => x.properties.scb === live.lan);
    try { addBorderLayers(m, f ? [f] : []); m.getContainer().dataset.outline = f ? live.lan : ""; } catch { /* drawn on load */ }
  };
  function liveMap(pos, lan, label) {
    if (live.failed) return null;
    const moved = !live.pos || live.pos.lat !== pos.lat || live.pos.lon !== pos.lon;
    live.pos = pos; live.lan = lan;
    if (live.fig) {
      live.fig.firstChild.setAttribute("aria-label", label);
      if (live.map) {
        if (moved) { live.marker.setLngLat([pos.lon, pos.lat]); live.map.jumpTo({ center: [pos.lon, pos.lat], zoom: ZOOM }); }
        outline();
        requestAnimationFrame(() => live.map?.resize());
      }
      return live.fig;
    }
    const box = el("div", { class: "map cc-livemap", role: "region", "aria-label": label });
    for (const k of ["maplibre", "maplibreCss", "styleLight", "styleDark"]) if (root.dataset[k]) box.dataset[k] = root.dataset[k];
    box.dataset.center = JSON.stringify([pos.lat, pos.lon]);
    box.dataset.zoom = String(ZOOM);
    live.fig = el("figure", { class: "cc-posmap cc-posmap-live" }, box);
    createMap(box).then(({ map, maplibregl }) => {
      live.map = map; box.mapInstance = map;
      live.marker = new maplibregl.Marker({ color: palette().pick }).setLngLat([live.pos.lon, live.pos.lat]).addTo(map);
      map.jumpTo({ center: [live.pos.lon, live.pos.lat], zoom: ZOOM });
      // A style switch (dark mode, colour-blind mode) drops the outline: put it back.
      map.on("style.load", outline);
      map.once("load", outline);
      outline();
      box.dataset.ready = "true";
    }).catch(() => { live.failed = true; live.fig = null; drawRows(); });
    return live.fig;
  }

  function positionBlock(row) {
    const p = row.place, pos = row.found;
    const area = /^\d\d$/.test(siteLan()) ? (siteCountyName() || countyName(siteLan())) : t.posSweden;
    const items = pos ? [[t.posLat, coord(pos.lat)], [t.posLon, coord(pos.lon)]] : [[t.colFound, t.posUnset]];
    if (pos && p.reason !== "noshapes") items.push([t.posCounty, p.county ? countyName(p.county) : t.posAbroad]);
    const facts = items.map(([k, v]) => el("div", {}, el("dt", { text: k }), el("dd", { text: v })));
    facts.push(el("div", {}, el("dt", { text: t.colVerdict }), el("dd", { class: "cc-verdict" }, ...verdictContent(row))));
    const note = { unset: t.posUnsetNote, outside: fill(t.posOutside, { county: p.county ? countyName(p.county) : "", site: area }), abroad: t.posAbroadNote, noshapes: t.posNoShapes }[p.reason];
    let map = pos && root.dataset.maplibre ? liveMap(pos, siteLan(), fill(t.posMap, { area })) : null;
    if (!map && pos && state.geo) {
      const m = positionMap(state.geo, siteLan(), pos);
      const pic = svg("svg", { viewBox: m.viewBox, role: "img", "aria-label": fill(t.posMap, { area }) });
      for (const x of m.paths) { const path = svg("path", { d: x.d }); if (x.own) path.classList.add("cc-own"); pic.append(path); }
      pic.append(svg("circle", { cx: m.point.x, cy: m.point.y, r: m.point.r * 2, class: "cc-ring" }), svg("circle", { cx: m.point.x, cy: m.point.y, r: m.point.r, class: "cc-dot" }));
      map = el("figure", { class: "cc-posmap" }, pic);
    }
    return el("div", { class: map ? `cc-posbox ${map === live.fig ? "cc-has-live" : "cc-has-map"}` : "cc-posbox", "data-verdict": row.verdict, "data-reason": p.reason, "data-key": "position" },
      el("dl", { class: "settings cc-pos-facts" }, ...facts), note ? el("p", { class: "muted cc-note", text: note }) : null, ...notes(row), map);
  }

  // CFG-26: a repeater that looks new gets one block above the report: the owner names it and clicks where
  // it stands, and one confirmed batch sends that and every guideline value Mend can write. Its own map, framed
  // on the header's county; number fields when the map library does not load.
  const quickCounty = () => countyFor(state.rules, state.read?.settings.homeRegion) || siteCounty();
  const countyBounds = (scb) => {
    const f = state.geo?.features.find((x) => x.properties.scb === scb);
    if (!f) return null;
    let w = 180, s = 90, e = -180, n = -90;
    for (const poly of f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) for (const [x, y] of poly[0]) {
      if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y;
    }
    return [[w, s], [e, n]];
  };
  // CFG-43: the position's picker, one for the repeater's quick setup (ids cc-quick-*) and one for the companion's
  // (cc-cquick-*): its own map framed on the header's county, number fields when the map library does not load.
  // `ready`: is a position one to send; `round`: how it is kept; `onChange`: after each pick.
  function picker(pre, { ready, round, onChange }) {
    const q = { map: null, marker: null, pos: null, fields: false, lan: null, loading: false };
    const id = (x) => $(`${pre}-${x}`);
    function frame() {
      const m = q.map;
      if (!m) return;
      m.resize();
      const f = state.geo?.features.find((x) => x.properties.scb === siteLan());
      try { addBorderLayers(m, f ? [f] : []); } catch { /* drawn on load */ }
      const b = countyBounds(siteLan());
      if (b && q.lan !== siteLan()) { m.fitBounds(b, { padding: 16, duration: 0 }); q.lan = siteLan(); }
    }
    function fields() {
      q.fields = true;
      id("map-fig").hidden = true;
      id("fields").hidden = false;
      id("pos-help").textContent = t.quickFieldsHelp;
    }
    function show() {
      if (q.map || q.fields) { frame(); return; }
      if (q.loading) return;
      if (!root.dataset.maplibre) { fields(); return; }
      const box = id("map");
      for (const k of ["maplibre", "maplibreCss", "styleLight", "styleDark"]) if (root.dataset[k]) box.dataset[k] = root.dataset[k];
      const b = countyBounds(siteLan());
      box.dataset.center = JSON.stringify(b ? [(b[0][1] + b[1][1]) / 2, (b[0][0] + b[1][0]) / 2] : [62, 15]);
      box.dataset.zoom = b ? "7" : "4";
      id("map-fig").hidden = false;
      q.loading = true;
      createMap(box).then(({ map, maplibregl }) => {
        q.loading = false;
        q.map = map; box.mapInstance = map;
        q.marker = new maplibregl.Marker({ color: palette().pick });
        if (q.pos) q.marker.setLngLat([q.pos.lon, q.pos.lat]).addTo(map);
        map.on("click", (e) => set({ lat: e.lngLat.lat, lon: e.lngLat.lng }));
        map.on("style.load", frame);
        map.once("load", frame);
        frame();
        box.dataset.ready = "true";
      }).catch(() => { q.loading = false; fields(); });
    }
    function set(pos, fromFields = false) {
      q.pos = pos && ready(pos) ? { lat: round(pos.lat), lon: round(pos.lon) } : null;
      if (q.pos && q.marker && q.map) q.marker.setLngLat([q.pos.lon, q.pos.lat]).addTo(q.map);
      if (!fromFields && q.pos) { id("lat").value = coord(q.pos.lat); id("lon").value = coord(q.pos.lon); }
      where();
      onChange();
    }
    function where() {
      const box = id("where");
      if (!q.pos) { box.dataset.verdict = ""; box.replaceChildren(el("p", { class: "muted", text: t.quickNoPos })); return; }
      const p = positionVerdict(q.pos, state.geo, siteLan());
      const area = siteCountyName() || countyName(siteLan());
      const text = p.reason === "inside" ? fill(t.quickInside, { county: countyName(p.county) }) : p.reason === "outside" ? fill(t.posOutside, { county: countyName(p.county), site: area })
        : p.reason === "abroad" ? t.posAbroadNote : t.posNoShapes;
      box.dataset.verdict = p.verdict;
      const sign = signOf(p.verdict);
      box.replaceChildren(el("dl", { class: "settings cc-pos-facts" },
        el("div", {}, el("dt", { text: t.posLat }), el("dd", { text: coord(q.pos.lat) })),
        el("div", {}, el("dt", { text: t.posLon }), el("dd", { text: coord(q.pos.lon) }))),
        el("p", { class: "cc-quick-county" }, sign, sign ? " " : null, el("span", { class: "cc-sr", text: `${t.verdict[p.verdict]}: ` }), text));
    }
    function reset() { q.map?.remove(); Object.assign(q, { map: null, marker: null, pos: null, lan: null }); }
    function clear() { set(null); id("lat").value = ""; id("lon").value = ""; }
    const fieldNum = (x) => { const v = id(x).value.trim().replace(",", "."); return v === "" ? NaN : Number(v); };
    for (const x of ["lat", "lon"]) id(x).addEventListener("input", () => set({ lat: fieldNum("lat"), lon: fieldNum("lon") }, true));
    return { get pos() { return q.pos; }, show, set, where, reset, clear, frame };
  }
  const round5 = (v) => Math.round(v * 1e5) / 1e5;
  const quick = picker("cc-quick", { ready: positionReady, round: round5, onChange: () => drawQuickReady() });
  const quickName = () => $("cc-quick-name").value;
  function drawQuickReady() {
    const n = quickName();
    const count = $("cc-quick-bytes");
    count.textContent = bytesText(n);
    count.dataset.fit = nameFit(utf8Bytes(n.trim()));
    $("cc-quick-go").disabled = !state.link || !nameReady(n, namePrefix(quickCounty())) || !quick.pos;
    $("cc-quick-confirm").hidden = true;
    $("cc-quick-go").hidden = false;
  }
  // Shown only when the node looks new; on a new read the name field starts again from the county's pattern.
  // CFG-28: then the rest of steps 2 and 3 is put away (cc-off) until a read shows a configuration.
  function drawQuick(fresh = false) {
    const box = $("cc-quick");
    const show = Boolean(state.read && !state.read.stopped && !state.overMesh && looksNew(state.read));
    for (const [id, on] of Object.entries(reportParts(show))) $(id)?.classList.toggle("cc-off", !on);
    root.classList.toggle("cc-new", show);
    drawJump();
    box.hidden = !show;
    $("cc-quick-notice").hidden = !show;
    if (!show) { quick.reset(); return; }
    const sig = newSignals(state.read);
    const list = [sig.name ? fill(t.quickSigName, { name: state.read.readings.name.value }) : null, sig.position ? t.quickSigPos : null, sig.home ? t.quickSigHome : null].filter(Boolean);
    $("cc-quick-why").textContent = fill(t.quickWhy, { list: list.join(", ") });
    const prefix = namePrefix(quickCounty());
    const input = $("cc-quick-name");
    if (fresh || !input.value.trim() || input.dataset.prefix === input.value) { input.value = prefix; input.dataset.prefix = prefix; }
    if (fresh) { quick.clear(); $("cc-quick-status").textContent = ""; }
    quick.show();
    quick.where();
    drawQuickReady();
  }
  $("cc-quick-name").addEventListener("input", drawQuickReady);
  $("cc-quick-jump").addEventListener("click", (e) => {
    e.preventDefault();
    const still = document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    $("cc-quick").scrollIntoView({ behavior: still ? "instant" : "smooth", block: "start" });
    $("cc-quick-name").focus({ preventScroll: true });
  });
  const quickNow = () => quickPlan(state.rows, { name: quickName(), pos: quick.pos });
  $("cc-quick-go").addEventListener("click", () => {
    const plan = quickNow();
    $("cc-quick-commands").textContent = plan.commands.join("\n");
    $("cc-quick-warn").replaceChildren(...[...plan.warn.map((w) => t.warn[w]), plan.restart ? t.warn.restart : null, plan.noIata ? t.quickNoIata : null].filter(Boolean).map((w) => el("li", { text: w })));
    $("cc-quick-confirm").hidden = false;
    $("cc-quick-go").hidden = true;
    $("cc-quick-yes").focus();
  });
  $("cc-quick-no").addEventListener("click", () => { $("cc-quick-confirm").hidden = true; $("cc-quick-go").hidden = false; $("cc-quick-go").focus(); });
  $("cc-quick-yes").addEventListener("click", async () => {
    const plan = quickNow();
    $("cc-quick-yes").disabled = true;
    $("cc-quick-status").textContent = t.checking;
    await runBatch(plan, plan.changed);
    $("cc-quick-yes").disabled = false;
    // Still new after the read back (a line failed): step 3 stays put away, so its status is said here.
    const still = root.classList.contains("cc-new");
    $("cc-quick-status").textContent = still ? $("cc-mend-status").textContent : "";
    if (!still) $("cc-mend-step").scrollIntoView({ block: "start" });
  });

  function notes(row) {
    const out = [];
    if (row.note === "amplified") out.push(t.amplified);
    if (row.note === "incomplete") out.push(t.regionsIncomplete);
    if (row.note === "clockAhead") out.push(t.clockAheadNote);
    // CFG-32a, CFG-32c: a reading taken without a command says where it came from.
    if (row.from === "contact") out.push(t.fromContact);
    if (row.from === "companion") out.push(t.radioFromCompanion);
    if (row.usb) out.push(t.meshUsb);
    if (row.key === "cmd" && row.verdict === "advice") out.push(t.rcNoKeyNote);
    if (row.key === "mqtt" && row.verdict === "advice") {
      out.push(fill(t.mqttOutside, { list: row.extra.join(", "), cmd: row.extra.map((e) => `set ${e.split(" ")[0]}.preset none`).join(", ") }));
    }
    if (row.key === "name" && row.verdict === "county") out.push(t.needCounty);
    if (row.key === "home" && row.verdict === "fault" && !state.picked) out.push(t.homeNote);
    return out.map((n) => el("p", { class: "muted cc-note", text: n }));
  }

  // CFG-16: right and advice as a sign, the word kept for screen readers; the other verdicts as words.
  // CFG-24: information (regions beyond the guideline only) as an "i" in a circle, drawn in CSS.
  const SIGNS = { ok: "\u2705", advice: "\u26A0\uFE0F" };
  const signOf = (v) => (v === "note" ? el("span", { class: "cc-sign cc-info", "aria-hidden": "true", text: "i" })
    : SIGNS[v] ? el("span", { class: "cc-sign", "aria-hidden": "true", text: SIGNS[v] }) : null);
  function verdictContent(row) {
    if (row.verdict === "skipped") return [fill(t.followsFrom, { from: t.label[row.from] || row.from })];
    if (row.verdict === "absent" && row.older) return [fill(t.olderThan, { version: row.older })];
    const word = t.verdict[row.verdict];
    const sign = signOf(row.verdict);
    const face = sign ? [sign, el("span", { class: "cc-sr", text: word })] : [word];
    // CFG-18: a toggletip with the rule behind the verdict, shown on hover, keyboard focus and tap.
    // CFG-24: the regions beyond the guideline are said there, before the rule.
    const extra = row.key === "regions" && row.extra?.length ? [fill(t.extra, { list: row.extra.join(" ") })] : [];
    return tipped(face, [...extra, ...whyKeys(row).map((k) => t.why[k])].filter(Boolean).join(" "), `cc-why-${row.key}`);
  }
  function tipped(face, why, id) {
    if (!why) return face;
    const button = el("button", { type: "button", class: "cc-tip", "aria-expanded": "false", "aria-controls": id }, ...face);
    return [button, el("span", { class: "cc-tiptext", id, role: "tooltip", text: why })];
  }
  // One tip open at a time; Escape closes it, even while hovered or focused, until the pointer or focus leaves.
  const closeTips = (except) => { for (const b of root.querySelectorAll('.cc-tip[aria-expanded="true"]')) if (b !== except) b.setAttribute("aria-expanded", "false"); };
  root.addEventListener("click", (e) => {
    const b = e.target.closest(".cc-tip");
    if (!b) { closeTips(); return; }
    b.parentElement.classList.remove("cc-tip-dismissed");
    const open = b.getAttribute("aria-expanded") !== "true";
    closeTips(b);
    b.setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    closeTips();
    for (const w of root.querySelectorAll(".cc-verdict:hover, .cc-verdict:focus-within")) w.classList.add("cc-tip-dismissed");
  });
  root.addEventListener("mouseout", (e) => { const w = e.target.closest?.(".cc-verdict"); if (w && !w.contains(e.relatedTarget)) w.classList.remove("cc-tip-dismissed"); });
  root.addEventListener("focusout", (e) => { const w = e.target.closest?.(".cc-verdict"); if (w && !w.contains(e.relatedTarget)) { w.classList.remove("cc-tip-dismissed"); e.target.setAttribute?.("aria-expanded", "false"); } });

  function drawRows() {
    const groups = GROUPS.map((g) => {
      const rows = state.rows.filter((r) => r.group === g);
      if (!rows.length) return null;
      if (g === "name") return el("section", { class: "cc-group" }, el("h3", { text: t.group[g] }), ...rows.map(nameBlock));
      if (g === "position") return el("section", { class: "cc-group" }, el("h3", { text: t.group[g] }), ...rows.map(positionBlock));
      return el("section", { class: "cc-group" }, el("h3", { text: t.group[g] }),
        el("div", { class: "cc-head", "aria-hidden": "true" }, ...[t.colSetting, t.colFound, t.colExpected, t.colVerdict, ""].map((h) => el("span", { text: h }))),
        ...rows.map((row) => el("div", { class: "cc-row", "data-verdict": row.verdict, "data-key": row.key },
          el("span", { class: "cc-name", text: t.label[row.key] }),
          el("span", { class: "cc-found" }, ...(row.verdict === "absent" || row.verdict === "unreadable" || row.verdict === "notread" || row.verdict === "notquick" ? [] : [el("span", { class: "cc-sr", text: `${t.colFound}: ` }), foundText(row)])),
          el("span", { class: "cc-expected" }, expectedText(row) ? el("span", { class: "cc-sr", text: `${t.colExpected}: ` }) : null, expectedText(row)),
          el("span", { class: "cc-verdict" }, ...verdictContent(row)),
          control(row),
          ...notes(row))));
    });
    $("cc-rows").replaceChildren(...groups.filter(Boolean));
    const s = summary(state.rows);
    $("cc-summary").textContent = s.faults + s.advice ? fill(t.summary, s) : t.allRight;
    drawRemoteStatus();
  }

  // CFG-20: a corner hint with how many settings step 3 will update; it hides once step 3 is on screen.
  let mendInView = false;
  function drawJump() {
    const n = tickedCount(state.rows, state.choices);
    const show = n > 0 && !state.overMesh && !mendInView && !$("cc-report-step").hidden && $("cc-after-step").hidden && !root.classList.contains("cc-new");
    $("cc-jump-text").textContent = fill(n === 1 ? t.jumpOne : t.jumpMany, { n });
    $("cc-jump").hidden = !show;
    root.classList.toggle("cc-jump-on", show);
  }
  new IntersectionObserver((entries) => { mendInView = entries.some((e) => e.isIntersecting); drawJump(); }).observe($("cc-mend-step"));
  $("cc-jump").addEventListener("click", (e) => {
    e.preventDefault();
    const still = document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    $("cc-mend-step").scrollIntoView({ behavior: still ? "instant" : "smooth", block: "start" });
    $("cc-send").focus({ preventScroll: true });
  });

  function drawPlan() {
    const plan = mendPlan(state.rows, state.choices, { mesh: Boolean(state.overMesh) });
    // CFG-31g: over the mesh the power goes last.
    if (state.overMesh) plan.commands = meshOrder(plan.commands);
    drawJump();
    $("cc-commands").textContent = plan.commands.length ? plan.commands.join("\n") : t.nothingTicked;
    $("cc-warn").replaceChildren(...[...plan.warn.map((w) => t.warn[w]), plan.restart ? t.warn.restart : null].filter(Boolean).map((w) => el("li", { text: w })));
    $("cc-send").disabled = !plan.commands.length || !state.link || (state.overMesh && (state.meshWritesOff || !state.remote));
    return plan;
  }

  function set(key, patch, redraw = true) {
    state.choices[key] = { ...state.choices[key], ...patch };
    if (redraw) { const active = document.activeElement?.id; drawRows(); document.getElementById(active || `cc-tick-${key}`)?.focus(); }
    else { const box = document.getElementById(`cc-tick-${key}`); if (box && "ticked" in patch) box.checked = patch.ticked; }
    drawPlan();
  }

  // CFG-21: the county the visitor chose for the site (html[data-lan], an SCB code or "se"). The repeater's own
  // home region still decides; the page says so when the two differ. CFG-23: the header's county is the only
  // county picker. Without one ("se" or nothing chosen) the page says a county is needed, offers the header's
  // county modal, and does not read: the regions cannot be checked without it.
  const siteLan = () => document.documentElement.getAttribute("data-lan") || "";
  const siteCounty = () => state.rules?.counties[siteLan()] || null;
  const siteCountyName = () => siteCounty()?.name || window.meshcoreLan?.county?.(siteLan())?.name || "";
  function drawSiteCounty() {
    const box = $("cc-sitecounty");
    const own = state.read && countyFor(state.rules, state.read.settings.homeRegion);
    const site = /^\d\d$/.test(siteLan()) ? siteLan() : "";
    const ownScb = own && Object.keys(state.rules.counties).find((k) => state.rules.counties[k] === own);
    box.hidden = !own || !site || ownScb === site;
    if (!box.hidden) box.textContent = fill(t.siteCounty, { node: own.name, scope: own.scope, site: siteCountyName() || site });
  }
  const countyChosen = () => /^\d\d$/.test(siteLan());
  function gate() {
    $("cc-needlan").hidden = countyChosen();
    $("cc-connect").disabled = !countyChosen() || !usb;
    $("cc-connect-ble").disabled = !countyChosen() && !bleOff;
  }
  gate();
  // The county to judge by when the home region gives none: the header's.
  function pickFromSite() {
    const own = countyFor(state.rules, state.read.settings.homeRegion);
    state.picked = own ? null : siteCounty();
    $("cc-county-status").textContent = state.picked ? fill(t.countyFromSite, { name: state.picked.name }) : "";
  }
  // The header's county changed: the gate, and the report follows it, the focus kept.
  document.addEventListener("lan:change", () => {
    gate();
    if (state.path === "companion" && state.companion?.readings.device) drawCompanion(state.companion);
    if (!state.read) return;
    pickFromSite();
    drawSiteCounty();
    const active = document.activeElement?.id;
    state.rows = rowsNow();
    drawRows(); drawPlan(); drawQuick();
    if (active) document.getElementById(active)?.focus();
  });

  // CFG-31g: over the mesh, only what Mend may write there (companion/remotemend.js meshRows).
  const rowsNow = () => {
    const rows = buildRows(state.rules, state.read, state.picked, { geo: state.geo, lan: siteLan() });
    return startOnOther(state.overMesh ? meshRows(state.rules, rows, { board: state.read.settings.board ?? null }) : rows);
  };
  function rebuild() {
    state.rows = rowsNow();
    drawIdentity(); drawSiteCounty(); drawRows(); drawPlan(); drawQuick();
  }


  // The raw log (CFG-14): every command any step sends, and what came back.
  let raw = [];
  const addRaw = (started, text) => {
    if (text == null) return;
    raw.push({ started, text });
    raw.sort((a, b) => a.started - b.started);
    $("cc-raw-log").textContent = raw.map((x) => x.text).join("\n");
    $("cc-raw").hidden = false;
  };
  const watch = (link) => { link.onExchange = (cmd, received, started) => {
    addRaw(started, link.kind === "companion" ? rawFrames(cmd, received, t.rawHidden) : rawEntry(cmd, received, t.rawHidden));
  }; return releaseWhenIdle(link, 2 * 60 * 1000, () => { $("cc-status").textContent = link.kind === "companion" ? t.releasedCompanion : t.released; }); };
  $("cc-raw-copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("cc-raw-log").textContent); $("cc-raw-status").textContent = t.rawCopied; }
    catch { $("cc-raw-status").textContent = t.rawNoCopy; }
  });

  // Connect and read. The commands are listed once `ver` has answered, and ticked off with what each
  // read (CFG-12).
  const progressItem = (key, cmd) => el("li", { "data-key": key, "data-state": "waiting" }, el("code", { text: cmd }), el("span", { class: "cc-pv" }));
  function progress(rd) {
    const li = $("cc-progress").querySelector(`li[data-key="${rd.key}"]`);
    if (!li) return;
    li.dataset.state = rd.state;
    if (rd.state === "sending") { li.querySelector(".cc-pv").replaceChildren(); return; }
    const v = rd.key === "cmdKey" && rd.state === "ok" ? (rd.value.set ? t.keySet : t.keyNotSet) : rd.key === "iata" && rd.value === "" ? t.notSet : shortValue(rd.key, rd);
    const from = rd.from ? ` (${fill(t.followsFrom, { from: t.label[rd.from] || rd.from })})` : "";
    li.querySelector(".cc-pv").replaceChildren(...(rd.state === "ok" ? [el("span", { class: "cc-sr", text: `${t.progressDone}: ` }), `${v ?? ""}${from}`]
      : [rd.state === "skipped" ? fill(t.followsFrom, { from: t.label[rd.from] || rd.from }) : t.verdict[rd.state] || ""]));
  }
  // CFG-31f: over the mesh, readOverMesh: partial over a weak link, and `from` an earlier read to finish.
  async function read(link = state.link, from = null, opts = {}) {
    // CFG-37: over the mesh the progress bar in the login's step follows the read, not the list in step 1.
    if (link.kind === "remote") return readOverMesh(link, { from, ...opts, onProgress: barRead, onPlan: barPlan });
    $("cc-status").textContent = "";
    const list = $("cc-progress");
    list.replaceChildren(progressItem("ver", "ver"));
    list.hidden = false;
    const onProgress = (rd) => {
      progress(rd);
      if (rd.state !== "sending") return;
      const c = COMMANDS.find((x) => x.key === rd.key);
      $("cc-status").textContent = fill(t.reading, { cmd: c ? c.cmd : rd.key });
    };
    const onPlan = (plan) => list.append(...plan.map((c) => progressItem(c.key, c.cmd)));
    const r = await readNode(link, onProgress, onPlan);
    $("cc-status").textContent = "";
    return r;
  }

  // CFG-29b: what the page talks to, shown once known. CFG-35: with its name once read, as text.
  function drawDevice(kind, name = "") {
    const box = $("cc-device");
    box.hidden = !kind;
    if (!kind) { box.replaceChildren(); return; }
    const word = kind === "companion" ? t.deviceCompanion : t.deviceRepeater;
    if (!name) { box.textContent = fill(t.device, { kind: word }); return; }
    const [before, after = ""] = fill(t.deviceNamed, { kind: word, name: "\u0000" }).split("\u0000");
    box.replaceChildren(before, el("span", { class: "cc-devname", text: name }), after);
  }
  const readName = (read) => (read?.readings.name?.state === "ok" ? read.readings.name.value : "");

  // CFG-36: the steps' numbers follow the path: a repeater over USB (report 2, Mend 3, after 4), a companion
  // (the choice 2, report 3, Mend 4) or a repeater through it (the choice 2, the login 3, report 4, Mend 5).
  const NUMS = { usb: { "cc-report-step": 2, "cc-mend-step": 3, "cc-after-step": 4 },
    companion: { "cc-choice-step": 2, "cc-companion-step": 3, "cc-comp-mend": 4 },
    remote: { "cc-choice-step": 2, "cc-remote-step": 3, "cc-report-step": 4, "cc-mend-step": 5 } };
  function setPath(path) {
    state.path = path;
    for (const [id, n] of Object.entries(NUMS[path] || {})) $(id).querySelector(".wz-num").textContent = n;
    $("cc-mend-title").textContent = path === "remote" ? t.stepMeshMend : t.stepMend;
  }
  // The choice, or once made, one line with the other road as a link.
  function drawChoice(chosen) {
    $("cc-choice-step").hidden = false;
    $("cc-choice").hidden = Boolean(chosen);
    $("cc-choice-nothing").hidden = Boolean(chosen);
    $("cc-choice-done").hidden = !chosen;
    $("cc-choice-said").textContent = chosen === "companion" ? t.chosenComp : chosen ? t.chosenRemote : "";
    $("cc-choice-other").textContent = chosen === "companion" ? t.switchRemote : chosen ? t.switchComp : "";
  }

  // CFG-29c: a companion is read and its readings shown. CFG-29d: the radio, the power, the name and the
  // region (the default flood scope) judged against the county guideline (companion/judge.js); the other
  // rows are shown, not judged.
  const STEP = { self: "CMD_APP_START", device: "CMD_DEVICE_QUERY", channels: "CMD_GET_CHANNEL", scope: "CMD_GET_DEFAULT_FLOOD_SCOPE" };
  function companionRows(r) {
    const self = r.self.value;
    const pos = self && self.lat != null && (self.lat !== 0 || self.lon !== 0) ? `${coord(self.lat)}, ${coord(self.lon)}` : t.posUnset;
    const scope = (v) => (v.name == null ? t.none : v.name === "<auto>" ? t.compLearningNone : v.learning ? fill(t.compLearning, { name: v.name }) : v.name);
    return [
      ["name", t.label.name, r.self, () => none(self.name)],
      ["radio", t.label.radio, self?.radio ? r.self : { state: "unreadable" }, () => radioText(self.radio)],
      ["tx", t.label.tx, r.self, () => fill(t.compTx, { n: self.tx, max: self.maxTx })],
      ["position", t.group.position, self?.lat != null ? r.self : { state: "unreadable" }, () => pos],
      ["channels", t.compChannels, r.channels, () => (r.channels.value.length ? r.channels.value.map((c) => c.name).join(", ") : t.none)],
      ["scope", t.label.default, r.scope, () => scope(r.scope.value)],
    ];
  }
  // CFG-29f: firmware, board and key above the table, as drawIdentity does for a repeater.
  function drawCompIdentity(r) {
    const self = r.self.state === "ok" ? r.self.value : null, dev = r.device.state === "ok" ? r.device.value : null;
    const items = [[t.firmware, dev?.version ? `${dev.version}${dev.build ? ` (${dev.build})` : ""}` : t.verdict.unreadable]];
    if (dev?.model) items.push([t.board, dev.model]);
    if (self) items.push([t.compKey, `${self.publicKey.slice(0, 8)}…`]);
    $("cc-comp-identity").replaceChildren(...items.map(([k, v]) => el("div", {}, el("dt", { text: k }), el("dd", { text: v }))));
  }
  function drawCompanion(result) {
    const answer = { ok: t.verdict.info, absent: t.compAbsent, unreadable: t.verdict.unreadable };
    const judged = judgeCompanion(state.rules, result.readings, siteCounty());
    const rows = mendRows(state.rules, result.readings, siteCounty());
    const expected = (key, e) => (!e ? "" : key === "radio" ? `${state.rules.radioName ? state.rules.radioName + ": " : ""}${radioText(e)}` : key === "tx" ? fill(t.atMost, { n: e }) : String(e));
    const word = (v) => (v === "absent" ? t.compAbsent : t.verdict[v] || "");
    drawCompIdentity(result.readings);
    drawDevice("companion", result.readings.self.value?.name);
    $("cc-companion-soon").textContent = t.companionSoon;
    $("cc-comp-rules-date").textContent = fill(t.rulesDate, { date: String(state.rules.generated).slice(0, 10) });
    const s = summary(Object.values(judged));
    $("cc-comp-summary").textContent = s.faults + s.advice ? fill(t.summary, s) : t.allRight;
    $("cc-companion-rows").replaceChildren(
      el("div", { class: "cc-head", "aria-hidden": "true" }, ...[t.colSetting, t.compColFound, t.colExpected, t.colVerdict, ""].map((h) => el("span", { text: h }))),
      ...companionRows(result.readings).map(([key, label, rd, value]) => {
        const j = judged[key];
        const v = j ? j.verdict : rd.state === "ok" ? "info" : rd.state;
        const e = j && rd.state === "ok" ? expected(key, key === "radio" ? state.rules.radio : j.expected) : "";
        const sign = signOf(v);
        return el("div", { class: "cc-row", "data-verdict": v, "data-key": key },
          el("span", { class: "cc-name", text: label }),
          el("span", { class: "cc-found" }, ...(rd.state === "ok" ? [el("span", { class: "cc-sr", text: `${t.compColFound}: ` }), value()] : [])),
          el("span", { class: "cc-expected" }, e ? el("span", { class: "cc-sr", text: `${t.colExpected}: ` }) : null, e),
          el("span", { class: "cc-verdict" }, ...tipped(j ? (sign ? [sign, el("span", { class: "cc-sr", text: word(v) })] : [word(v)]) : [answer[rd.state] || ""],
            companionWhy(key, v).map((k) => t.why[k]).join(" "), `cc-comp-why-${key}`)),
          compControl(rows.find((m) => m.key === key), label));
      }));
    drawCompMend(rows);
    drawCQuick();
  }
  // CFG-29e: Mend for a companion: a box per row companion/mend.js offers (a fault ticked, advice not).
  const compValue = (key, v) => (key === "radio" ? radioText(v) : key === "tx" ? `${v} dBm` : String(v));
  const compTicked = (m) => state.compTicks[m.key] ?? m.ticked;
  function compControl(m, label) {
    if (!m) return null;
    const id = `cc-comp-tick-${m.key}`;
    const box = el("input", { type: "checkbox", id, checked: compTicked(m), "aria-label": `${label}: ${fill(t.compSet, { value: compValue(m.key, m.value) })}`,
      onchange: (e) => { state.compTicks[m.key] = e.target.checked; drawCompMend(state.compRows); } });
    return el("div", { class: "cc-control" }, el("label", { class: "wz-check", for: id }, box, el("span", { text: fill(t.compSet, { value: compValue(m.key, m.value) }) })));
  }
  function drawCompMend(rows) {
    state.compRows = rows;
    $("cc-comp-mend").hidden = !rows.length && !$("cc-comp-log").children.length;
    $("cc-comp-mend-help").textContent = t.compMendHelp;
    $("cc-comp-send").textContent = t.compMend;
    const ticked = rows.filter(compTicked);
    $("cc-comp-send").disabled = !ticked.length || !state.link;
    $("cc-comp-warn").replaceChildren(...(ticked.some((m) => m.key === "radio") ? [el("li", { text: t.compWarnRadio })] : []));
  }
  $("cc-comp-send").addEventListener("click", async () => {
    const result = state.companion;
    if (!result || !state.link) return;
    const link = state.link, labels = { radio: t.label.radio, tx: t.label.tx, name: t.label.name, scope: t.label.default };
    $("cc-comp-send").disabled = true;
    $("cc-comp-log").replaceChildren();
    $("cc-comp-status").classList.remove("cc-bad");
    let r;
    try {
      r = await mendCompanion(link, state.rules, result.readings, { picked: siteCounty(), ticks: state.compTicks,
        onProgress: (p) => { $("cc-comp-status").textContent = p.state === "checking" ? t.compChecking : fill(t.compWriting, { name: labels[p.key] }); } });
    } catch { companionGone(); return; }
    $("cc-comp-log").replaceChildren(...r.results.map((x) => el("li", { class: x.back === "ok" ? "ok" : "error",
      text: fill(x.back === "ok" ? t.compOk : t.compFailed, { name: labels[x.key], value: compValue(x.key, x.value) }) })));
    const good = r.results.every((x) => x.back === "ok");
    state.companion = { readings: r.readings };
    state.compTicks = {};
    drawCompanion(state.companion);
    $("cc-comp-status").textContent = good ? t.compMended : t.compNotMended;
    $("cc-comp-status").classList.toggle("cc-bad", !good);
  });
  // CFG-43: the companion's quick setup (companion/quick.js). In Konfigkollen it opens by itself when the companion
  // looks new (and the report waits until it is sent, as a new repeater's does, CFG-28), and from the report's
  // button; on /wizard/companion-snabb/ (data-mode companion-quick) it is the page, the report shown after the send.
  const wizard = root.dataset.mode === "companion-quick";
  const cq = { open: false, sent: false };
  const cqCounty = () => countyFor(state.rules, state.companion?.readings.scope?.value?.name) || siteCounty();
  const cqPrefix = () => namePrefix(cqCounty());
  const cqName = () => $("cc-cquick-name").value;
  const cqPos = picker("cc-cquick", { ready: cqPositionReady, round: cqRound, onChange: () => drawCQReady() });
  const cqReadings = () => state.companion?.readings;
  const cqHasRead = () => Boolean(cqReadings()?.device);
  const cqShown = () => cqHasRead() && (wizard || cq.open || cqLooksNew(cqReadings()));
  const cqOnly = () => cqShown() && !cq.sent && (wizard || cqLooksNew(cqReadings()));
  const cqLabels = () => ({ name: t.label.name, radio: t.label.radio, pathHash: t.label.pathHash, tx: t.label.tx, scope: t.label.default, position: t.group.position, channel: t.cquickChannel });
  const cqValue = (key, v) => (key === "radio" ? `${state.rules.radioName ? state.rules.radioName + ": " : ""}${radioText(v)}` : key === "tx" ? `${v} dBm`
    : key === "pathHash" ? fill(t.bytes, { n: v + 1 }) : key === "position" ? `${coord(v.lat)}, ${coord(v.lon)}`
    : key === "channel" ? fill(t.cquickChAdd, { name: v.name, slot: v.slot + 1 }) : String(v));
  // CFG-44: the region's channels (data-channels, by scope, from the county data), sent only when the box is ticked.
  const regionChannels = (() => { try { return JSON.parse(root.dataset.channels || "{}"); } catch { return {}; } })();
  const cqRegionChannels = () => regionChannels[cqCounty()?.scope] || [];
  const cqChannels = () => ($("cc-cquick-ch").checked ? cqRegionChannels() : []);
  const cqItems = () => cqItemsOf(state.rules, cqReadings(), siteCounty(), { name: cqName(), pos: cqPos.pos, channels: cqChannels() });
  function cqNumber() {
    const base = wizard ? 2 : 3, on = cqShown();
    $("cc-cquick-step").querySelector(".wz-num").textContent = base;
    $("cc-companion-step").querySelector(".wz-num").textContent = on ? base + 1 : base;
    $("cc-comp-mend").querySelector(".wz-num").textContent = on ? base + 2 : base + 1;
  }
  function drawCQReady() {
    const n = cqName();
    const count = $("cc-cquick-bytes");
    count.textContent = bytesText(n);
    count.dataset.fit = nameFit(utf8Bytes(n.trim()));
    $("cc-cquick-go").disabled = !state.link || !cqNameReady(n, cqReadings()?.self?.value?.publicKey);
    $("cc-cquick-confirm").hidden = true;
    $("cc-cquick-go").hidden = false;
  }
  // The radio's and the region's lines: what the companion has, and what the send changes.
  function drawCQLines() {
    const items = cqItems(), by = Object.fromEntries(items.map((i) => [i.key, i]));
    const line = (key, text, st) => el("li", { "data-key": key, "data-state": by[key].state }, el("span", { text }), st ? " " : null, st ? el("span", { class: "muted", text: `(${st})` }) : null);
    const word = (i) => (i.state === "set" ? t.cquickWillSet : t.cquickIsSet);
    const lines = [line("radio", cqValue("radio", by.radio.value), word(by.radio)),
      line("pathHash", `${t.label.pathHash}: ${cqValue("pathHash", by.pathHash.value)}`, by.pathHash.state === "absent" ? t.cquickPathAbsent : word(by.pathHash)),
      line("tx", `${t.label.tx}: ${by.tx.state === "set" ? fill(t.cquickTxSet, { n: by.tx.value }) : by.tx.value == null ? t.verdict.unreadable : fill(t.cquickTxOk, { n: by.tx.value })}`, by.tx.state === "set" ? t.cquickWillSet : "")];
    $("cc-cquick-radio").replaceChildren(...lines);
    const sc = by.scope;
    const scText = sc.state === "learning" ? t.cquickLearning : sc.state === "absent" ? t.cquickScopeAbsent : sc.state === "unreadable" || !sc.value ? t.cquickScopeNone : sc.value;
    $("cc-cquick-scope").replaceChildren(line("scope", scText, sc.state === "set" || sc.state === "ok" ? word(sc) : ""));
    // CFG-44: which channels the box adds, and in which slot, before anything is sent.
    const names = cqRegionChannels(), ch = cqReadings()?.channels;
    const plan = cqChannelPlan(cqReadings(), names);
    const on = $("cc-cquick-ch").checked;
    const chLine = (text, st) => el("li", { "data-state": st }, el("span", { text }));
    $("cc-cquick-chlist").replaceChildren(...(!names.length ? [chLine(t.cquickChNone, "none")]
      : ch?.state !== "ok" ? [chLine(t.cquickChUnread, "unreadable")]
      : [...plan.add.map((c) => el("li", { "data-state": on ? "set" : "off" }, el("span", { text: fill(t.cquickChAdd, { name: c.name, slot: c.slot + 1 }) }),
          on ? " " : null, on ? el("span", { class: "muted", text: `(${t.cquickWillSet})` }) : null)),
        ...plan.have.map((n) => chLine(fill(t.cquickChHave, { name: n }), "ok")),
        ...plan.noRoom.map((n) => chLine(fill(t.cquickChNoRoom, { name: n }), "full"))]));
  }
  function drawCQuick(fresh = false) {
    const step = $("cc-cquick-step");
    const show = cqShown();
    step.hidden = !show;
    $("cc-cquick-offer").hidden = show || wizard || !cqHasRead();
    const only = cqOnly();
    for (const id of ["cc-companion-step", "cc-comp-mend"]) $(id).classList.toggle("cc-off", only);
    cqNumber();
    if (!show) { cqPos.reset(); return; }
    const sig = cqSignals(cqReadings());
    const list = [sig.name ? fill(t.cquickSigName, { name: cqReadings().self.value.name }) : null, sig.position ? t.cquickSigPos : null, sig.scope ? t.cquickSigScope : null].filter(Boolean);
    $("cc-cquick-why").textContent = cqLooksNew(cqReadings()) ? fill(t.cquickWhy, { list: list.join(", ") }) : "";
    $("cc-cquick-why").hidden = !cqLooksNew(cqReadings());
    // CFG-45: the county prefix is an example in the placeholder, never asked for.
    $("cc-cquick-name").placeholder = cqPrefix() ? `${cqPrefix()}…` : "";
    if (fresh) {
      const self = cqReadings().self?.value;
      const input = $("cc-cquick-name");
      input.value = self && !isDefaultCompanionName(self.name, self.publicKey) ? self.name : "";
      $("cc-cquick-ch").checked = false;
      cqPos.clear();
      $("cc-cquick-posbox").open = false;
      $("cc-cquick-status").textContent = "";
      $("cc-cquick-log").replaceChildren();
    }
    drawCQLines();
    drawCQReady();
  }
  $("cc-cquick-name").addEventListener("input", drawCQReady);
  $("cc-cquick-ch").addEventListener("change", () => { drawCQLines(); drawCQReady(); });
  $("cc-cquick-posbox").addEventListener("toggle", () => { if ($("cc-cquick-posbox").open) { cqPos.show(); cqPos.where(); } });
  $("cc-cquick-pos-clear").addEventListener("click", () => cqPos.clear());
  $("cc-cquick-open").addEventListener("click", () => {
    cq.open = true;
    drawCQuick(true);
    $("cc-cquick-step").scrollIntoView({ block: "start" });
    $("cc-cquick-name").focus({ preventScroll: true });
  });
  $("cc-cquick-go").addEventListener("click", () => {
    const labels = cqLabels();
    const plan = cqItems().filter((i) => i.state === "set" && cqAllowed(state.rules, cqReadings(), siteCounty(), i));
    $("cc-cquick-status").classList.remove("cc-bad");
    if (!plan.length) { $("cc-cquick-status").textContent = t.cquickNothing; return; }
    $("cc-cquick-status").textContent = "";
    $("cc-cquick-plan").replaceChildren(...plan.map((i) => el("li", { "data-key": i.key, text: `${labels[i.key]}: ${cqValue(i.key, i.value)}` })),
      ...(plan.some((i) => i.key === "position") ? [el("li", { class: "muted", text: t.cquickShare })] : []));
    $("cc-cquick-confirm").hidden = false;
    $("cc-cquick-go").hidden = true;
    $("cc-cquick-yes").focus();
  });
  $("cc-cquick-no").addEventListener("click", () => { $("cc-cquick-confirm").hidden = true; $("cc-cquick-go").hidden = false; $("cc-cquick-go").focus(); });
  $("cc-cquick-yes").addEventListener("click", async () => {
    const link = state.link, readings = cqReadings();
    if (!link || !readings) return;
    const labels = cqLabels(), status = $("cc-cquick-status");
    $("cc-cquick-yes").disabled = true;
    $("cc-cquick-log").replaceChildren();
    status.classList.remove("cc-bad");
    let r;
    try {
      r = await quickCompanion(link, state.rules, readings, { county: siteCounty(), name: cqName(), pos: cqPos.pos, channels: cqChannels(),
        onProgress: (p) => { status.textContent = p.state === "checking" ? t.compChecking : fill(t.compWriting, { name: labels[p.key] }); } });
    } catch { $("cc-cquick-yes").disabled = false; companionGone(); return; }
    $("cc-cquick-yes").disabled = false;
    $("cc-cquick-confirm").hidden = true;
    $("cc-cquick-go").hidden = false;
    $("cc-cquick-log").replaceChildren(...r.results.map((x) => el("li", { class: x.back === "ok" ? "ok" : "error",
      text: x.reply === "unsupported" ? fill(t.cquickUnsupported, { name: labels[x.key] }) : fill(x.back === "ok" ? t.compOk : t.compFailed, { name: labels[x.key], value: cqValue(x.key, x.value) }) })));
    const good = r.results.every((x) => x.back === "ok");
    cq.sent = true; cq.open = true;
    state.companion = { readings: r.readings };
    state.compTicks = {};
    drawCompanion(state.companion);
    $("cc-companion-step").hidden = false;
    drawCQuick(false);
    status.textContent = good ? t.cquickDone : t.cquickNotDone;
    status.classList.toggle("cc-bad", !good);
  });
  // CFG-31c: the repeater to check over the mesh, from the companion's contacts (a read: nothing goes on the air,
  // nothing is added). The choice is kept for the login (CFG-31d); nothing logs in here.
  const pathWords = { pathNone: t.remotePathNone, pathOne: t.remotePathOne, pathMany: t.remotePathMany };
  const advertWords = { ago: t.remoteAdvertAgo, none: t.remoteAdvertNone, secs: t.secs, mins: t.mins, hours: t.hours, days: t.days };
  function resetRemote() {
    state.remote = null;
    state.remoteLink = null;
    state.repeaters = [];
    $("cc-login").hidden = true;
    $("cc-login-pw").value = "";
    $("cc-login-clock").textContent = "";
    $("cc-login-status").textContent = "";
    $("cc-queue").hidden = true;
    $("cc-queue-done").textContent = "";
    $("cc-remote-rest-box").hidden = true;
    state.waiting = [];
    $("cc-remote-body").hidden = true;
    $("cc-remote-again").hidden = true;
    $("cc-remote-search").value = "";
    $("cc-remote-list").replaceChildren();
    $("cc-remote-picked").textContent = "";
    $("cc-remote-status").hidden = true;
    $("cc-meshprog").hidden = true;
    state.prog = null;
    state.remoteSaid = null;
  }
  function drawRepeaters() {
    const shown = searchRepeaters(state.repeaters, $("cc-remote-search").value);
    $("cc-remote-list").replaceChildren(...shown.map((r) => el("li", {},
      el("label", {}, el("input", { type: "radio", name: "cc-remote-pick", value: r.key, checked: state.remote?.key === r.key,
        onchange: () => { state.remote = r; $("cc-remote-picked").textContent = fill(t.remotePicked, { name: r.name, key: r.short }); $("cc-login").hidden = false; } }),
      el("span", { class: "cc-remote-name", text: r.name }), " ", el("code", { text: r.short }), " ",
      el("span", { class: "cc-remote-path", text: pathText(r.hops, pathWords) }),
      // CFG-31j: a name held by more than one contact (an old key beside a new one): when each was last heard.
      ...(r.twin ? [", ", el("span", { class: "cc-remote-path cc-remote-advert", text: advertText(r.lastAdvert, Date.now() / 1000, advertWords) })] : [])))));
    const empty = $("cc-remote-empty");
    empty.hidden = shown.length > 0;
    empty.textContent = state.repeaters.length ? t.remoteNoMatch : t.remoteNone;
  }
  $("cc-remote-search").addEventListener("input", drawRepeaters);
  $("cc-remote-open").addEventListener("click", () => openRemote());
  async function openRemote() {
    const link = state.link;
    if (!link || link.kind !== "companion" || link.busy) return;
    const status = $("cc-status");
    status.classList.remove("cc-bad");
    status.textContent = t.remoteReading;
    $("cc-remote-open").disabled = true;
    try {
      const r = await readContacts(link);
      if (r.state !== "ok") { status.textContent = t.remoteUnreadable; status.classList.add("cc-bad"); return; }
      state.contacts = r.value;
      state.repeaters = repeaterList(r.value);
      if (state.remote && !state.repeaters.some((x) => x.key === state.remote.key)) { state.remote = null; $("cc-remote-picked").textContent = ""; $("cc-login").hidden = true; }
      status.textContent = "";
      $("cc-remote-body").hidden = false;
      drawRepeaters();
    } catch { /* the link went away: onGone said so */ } finally { $("cc-remote-open").disabled = false; $("cc-remote-again").hidden = false; }
  }

  // CFG-36: what the visitor chose to check through the companion. Its own report and Mend, or the repeater's steps;
  // never both on the page. A companion read once is read again (APP_START then), so a Mend since is shown.
  async function chooseCompanion() {
    const link = state.link;
    if (!link || link.kind !== "companion" || link.busy) return;
    setPath("companion");
    if (!wizard) { drawChoice("companion"); $("cc-choice-other").focus(); }
    for (const id of ["cc-remote-step", "cc-report-step", "cc-mend-step", "cc-after-step"]) $(id).hidden = true;
    drawJump();
    const status = $("cc-status");
    status.classList.remove("cc-bad");
    const selfInfo = state.selfFrame;
    state.selfFrame = null;
    let result;
    try {
      result = await readCompanion(link, { selfInfo, onProgress: (key) => { status.textContent = fill(t.reading, { cmd: STEP[key] }); } });
    } catch { return; /* the link went away: onGone said so */ }
    if (state.path !== "companion" || state.link !== link) return;
    state.companion = result;
    state.channels = result.readings.channels.value || [];
    state.compTicks = {};
    Object.assign(cq, { open: false, sent: false });
    drawCompanion(result);
    $("cc-companion-step").hidden = false;
    drawCQuick(true);
    status.textContent = t.compDone;
    $(cqShown() ? "cc-cquick-step" : "cc-companion-step").scrollIntoView({ block: "start" });
  }
  async function chooseRemote() {
    const link = state.link;
    if (!link || link.kind !== "companion" || link.busy) return;
    setPath("remote");
    drawChoice("remote");
    $("cc-choice-other").focus();
    for (const id of ["cc-companion-step", "cc-comp-mend", "cc-after-step", "cc-cquick-step"]) $(id).hidden = true;
    const read = Boolean(state.overMesh && state.read && !state.read.stopped);
    $("cc-report-step").hidden = !read;
    $("cc-mend-step").hidden = !read;
    $("cc-remote-step").hidden = false;
    $("cc-remote-step").scrollIntoView({ block: "start" });
    if (!state.repeaters.length) await openRemote();
  }
  $("cc-pick-comp").addEventListener("click", chooseCompanion);
  $("cc-pick-remote").addEventListener("click", chooseRemote);
  $("cc-choice-other").addEventListener("click", () => (state.path === "companion" ? chooseRemote() : chooseCompanion()));
  // CFG-31d: the admin password and the login. The password is read from the field once, the field emptied
  // before anything is sent, and the value kept in no variable beyond this handler: nothing is stored and the
  // raw log gets "login → <result>" only. The page logs out at the end.
  // CFG-31h: messages waiting on the companion block the login (operator 2026-12-22): false stops it and shows the
  // blocker, with "Try again" (the login again, which asks the queue again) and "Drop the messages". A message the
  // peek took is kept aside in state.waiting: on upstream firmware the peek takes it off the radio. It joins the
  // held list when the check starts and is thrown away by "Drop the messages". Tab memory only.
  state.held = [];
  state.waiting = [];
  const queueClear = async (link) => {
    $("cc-queue-status").textContent = "";
    const r = await peekQueue(link);
    if (r.state === "empty") {
      $("cc-queue").hidden = true;
      for (const m of state.waiting.splice(0)) hold(state.held, m);
      return true;
    }
    if (r.message) hold(state.waiting, r.message);
    $("cc-queue-done").textContent = "";
    $("cc-queue-what").textContent = r.state === "waiting" ? t.queueWhat : t.queueUnreadable;
    for (const id of ["cc-queue-why", "cc-queue-do"]) $(id).hidden = r.state !== "waiting";
    $("cc-queue").hidden = false;
    $("cc-queue-retry").focus();
    return false;
  };
  $("cc-queue-retry").addEventListener("click", () => $("cc-login-go").click());
  $("cc-queue-drop").addEventListener("click", async () => {
    const link = state.link;
    if (!link || link.kind !== "companion" || link.busy) return;
    const buttons = [$("cc-queue-retry"), $("cc-queue-drop")];
    for (const b of buttons) b.disabled = true;
    try {
      state.waiting = [];
      const r = await dropQueue(link);
      if (r.state !== "empty") { $("cc-queue-status").textContent = t.queueUnreadable; return; }
      $("cc-queue-done").textContent = t.queueDropped;
    } catch { return; /* the link went away: onGone said so */ } finally { for (const b of buttons) b.disabled = false; }
    $("cc-login-go").click();
  });
  // The messages held at the end of a check: who sent each and its text, on the page only.
  function drawHeld() {
    for (const m of state.remoteLink?.others.splice(0) ?? []) hold(state.held, m);
    const names = Object.fromEntries((state.contacts || []).map((c) => [c.publicKey.slice(0, 12), c.name]));
    const channels = Object.fromEntries((state.channels || []).map((c) => [c.index, c.name]));
    $("cc-held").hidden = !state.held.length;
    $("cc-held-list").replaceChildren(...heldLines(state.held, t, names, channels).map((m) => el("li", {}, el("strong", { text: m.who }), `: ${m.text}`)));
  }
  // CFG-31e: the airtime guard, one for the page load (companion/airtime.js): logins, the flooded-login gap and each
  // repeater's airtime budget. The preset is the companion's: a repeater it reaches shares it.
  const guard = new AirtimeGuard();
  const guardText = (g) => (g.why === "logins" ? fill(t.guardLogins, { n: guard.limits.logins })
    : g.why === "flood-wait" ? fill(t.guardFloodWait, { m: Math.ceil(g.waitMs / 60000) })
    : g.why === "flooded" ? t.guardFlooded : g.why === "nopath" ? t.guardNoPath : fill(t.guardBudget, { budget: guard.limits.budgetS }));
  // CFG-37: the progress bar over the mesh (companion/progress.js MeshProgress, in state.prog). One step for the login,
  // one per command of the session's plan; GuardedLink's hooks move them, readOverMesh's plan adds the read's. Beneath
  // it: the step in words and its command, the wait for the reply, the airtime used and the lost replies.
  const stepWord = (key, cmd) => t.label[key] || { ver: t.firmware, board: t.board, role: t.role, lat: t.posLat, lon: t.posLon, pubkey: t.stepPubkey, config: t.stepConfig }[key]
    || (/^mqtt\d$/.test(key || "") ? fill(t.stepMqtt, { n: key.slice(4) }) : cmd);
  const readStep = (key, cmd) => {
    const page = key === "config" ? cmd.match(/ ([0-9a-z])$/)?.[1] : null;   // CFG-32e: page 0 has no number
    return { key, cmd, label: page ? fill(t.stepConfigPart, { n: parseInt(page, 36) + 1 }) : stepWord(key, cmd) };
  };
  const bar = { timer: null, since: 0, quietAt: 0 };
  const barPlan = (plan) => { if (state.prog) { state.prog.add("read", plan.map((c) => readStep(c.key, c.cmd))); state.prog.planned = true; } drawProg(); };
  // A planned reading that followed from another one was not sent.
  const barRead = (rd) => {
    const c = rd.from && rd.state !== "notread" ? COMMANDS.find((x) => x.key === rd.key) : null;
    const st = c && state.prog?.skip(c.cmd);
    if (st) { st.from = rd.from; drawProg(); }
  };
  const barHooks = {
    onSend: (cmd) => { state.prog?.start(cmd); bar.since = Date.now(); drawProg(); },
    onRetry: (cmd) => { state.prog?.retry(cmd); bar.since = Date.now(); drawProg(); },
    onReply: (cmd, reply, err) => { state.prog?.reply(cmd, reply != null, { refused: err?.code === "budget" || err?.code === "flooded" }); drawProg(); },
  };
  function startProg(p, head, mend) {
    state.prog = p;
    const box = $("cc-meshprog");
    if (mend) $("cc-mend-status").before(box); else $("cc-login-status").after(box);
    $("cc-meshprog-head").textContent = head;
    box.hidden = false;
    clearInterval(bar.timer);
    bar.timer = setInterval(drawWait, 1000);
    bar.since = Date.now();
    drawProg();
  }
  // A step still running when the session ends (the link went away) got no answer.
  function endProg() {
    clearInterval(bar.timer);
    bar.timer = null;
    for (const x of state.prog?.steps || []) if (x.state === "now") x.state = "lost";
    drawProg();
  }
  function nowParts(p) {
    const n = p.commands.length;
    // Between two commands the next one is named, so the line does not blink; while the plan is not known yet
    // (`ver` decides it) the line says so and keeps its text.
    const c = p.current || (bar.timer ? p.steps.find((x) => x.state === "waiting") : null);
    if (!c && bar.timer) return null;
    if (c?.kind === "login") return [fill(t.nowLogin, { name: state.remote?.name || "" })];
    // The command in code, where the text puts {cmd}.
    const coded = (text, vars) => { const [a, b = ""] = fill(text, { ...vars, cmd: "\u0000" }).split("\u0000"); return [a, el("code", { text: `(${c.cmd})` }), b]; };
    if (c && !p.planned) return coded(t.nowFirst, { what: c.label });
    if (c) return coded(c.kind === "write" ? t.nowWrite : t.nowRead, { i: p.commands.indexOf(c) + 1, n, what: c.label });
    const done = p.commands.filter((x) => x.state !== "waiting").length;
    return [done === n && p.steps[0]?.state === "done" ? fill(t.nowDone, { n }) : fill(t.nowStopped, { i: done, n })];
  }
  function drawWait() {
    const c = state.prog?.current, w = $("cc-wait");
    // CFG-32f: after a flooded login the page waits for the mesh before its first command.
    const quiet = Math.ceil((bar.quietAt - Date.now()) / 1000);
    if (!c && bar.timer && quiet > 0) { w.textContent = fill(t.barFlood, { s: quiet }); return; }
    if (!c || !bar.timer) { w.textContent = ""; return; }
    const last = state.remoteLink?.last;
    const max = Math.round((last ? state.remoteLink._waitMs(last) : MIN_WAIT_MS) / 1000);
    w.textContent = fill(c.kind === "read" ? (c.retried ? t.barRetry : t.barWait) : t.barWaitWrite, { s: Math.max(0, Math.round((Date.now() - bar.since) / 1000)), max });
  }
  function drawProg() {
    const p = state.prog;
    if (!p) return;
    const b = $("cc-bar");
    b.replaceChildren(...p.steps.map((x) => el("span", { class: [x.kind === "login" ? "login" : "", x.retried ? "retried" : ""].join(" ").trim() || null, "data-state": x.state })));
    const parts = nowParts(p), text = parts ? parts.map((x) => (typeof x === "string" ? x : x.textContent)).join("") : $("cc-now").textContent;
    b.setAttribute("aria-valuemax", String(p.total));
    b.setAttribute("aria-valuenow", String(p.finished));
    b.setAttribute("aria-valuetext", text);
    if (parts && $("cc-now").textContent !== text) $("cc-now").replaceChildren(...parts);
    $("cc-barend").textContent = fill(t.barEnd, { n: p.commands.length });
    $("cc-fact-air").textContent = fill(t.airValue, { used: num(Math.round(guard.usedS(state.remote?.key || "") * 10) / 10), budget: guard.limits.budgetS });
    $("cc-fact-lost").textContent = fill(t.lostValue, { retried: p.retried, lost: p.lost });
    const note = (x) => (x.state === "now" ? (x.retried ? t.stepRetried : t.stepWaiting) : x.state === "lost" ? t.stepLost
      : x.state === "skipped" ? fill(t.followsFrom, { from: t.label[x.from] || x.from }) : x.retried ? t.stepRetried : "");
    $("cc-steps").replaceChildren(...p.steps.map((x) => el("li", { class: x.retried ? "retried" : null, "data-state": x.state, "data-cmd": x.cmd },
      x.label, ...(x.kind === "login" ? [] : [" ", el("code", { text: x.cmd })]), ...(note(x) ? [" ", el("span", { class: "muted", text: note(x) })] : []))));
    drawWait();
  }
  // CFG-38: the read's status at the top of the repeater's report: what was read, then the faults and advice "in the
  // table just below", and Mend only when it has something to change over the mesh.
  const meshFixable = () => state.rows.filter((r) => (r.verdict === "fault" || r.verdict === "advice") && r.fix(state.choices[r.key]?.choice ?? r.choice).length > 0).length;
  function drawRemoteStatus() {
    const box = $("cc-remote-status");
    if (!state.overMesh || !state.remoteSaid) { box.hidden = true; return; }
    const s = summary(state.rows), n = meshFixable();
    const text = [...state.remoteSaid, s.faults + s.advice ? fill(t.remoteTable, s) : t.remoteTableOk, n && !state.meshWritesOff ? fill(t.remoteMend, { n }) : ""].filter(Boolean).join(" ");
    if (box.textContent !== text) box.textContent = text;
    box.hidden = false;
  }

  // The read over the mesh, shown as the report, with Mend over the mesh (CFG-31g); the quick setup, the hint and the
  // after-Mend step (restart, advert) stay off.
  function showRemoteRead(r) {
    state.overMesh = true;
    state.read = r;
    if (r.stopped) return;
    state.choices = {};
    pickFromSite();
    $("cc-rules-date").textContent = fill(t.rulesDate, { date: String(state.rules.generated).slice(0, 10) });
    rebuild();
    $("cc-report-step").hidden = false;
    $("cc-mend-step").hidden = false;
    $("cc-after-step").hidden = true;
    $("cc-compare").hidden = true;
    $("cc-log").replaceChildren();
    $("cc-mend-status").classList.toggle("cc-bad", Boolean(state.meshWritesOff));
    $("cc-mend-status").textContent = state.meshWritesOff ? t.meshTxFailed : "";
    heard();
  }
  // CFG-31f: "Read the rest" logs in again and reads only what the last read over the mesh left not read.
  // CFG-31l: not offered when the guard has no login left for it (3 logins, or the budget spent).
  const restLeft = () => {
    const pick = state.remote, radio = state.companion?.readings.self?.value?.radio || PRESET;
    const why = pick && guard.canLogin(pick.key, { flood: pick.hops < 0, hops: pick.hops, radio })?.why;
    return why !== "logins" && why !== "budget";
  };
  const restable = () => Boolean(state.overMesh && state.read && !state.read.stopped && state.read.unread?.length && state.readKey === state.remote?.key && restLeft());
  const drawRest = () => { $("cc-remote-rest-box").hidden = !restable(); };
  $("cc-login-go").addEventListener("click", () => login(null));
  // CFG-32c: the quick check, the same login with fewer reads.
  $("cc-login-quick").addEventListener("click", () => login(null, null, { quick: true }));
  // CFG-31g: Mend over the mesh logs in again with the password in the field, writes, reads back what it changed.
  async function meshMend(plan, changed) {
    // The rows are the repeater read last: a repeater picked since is not the one Mend would write to.
    if (!state.remote || state.readKey !== state.remote.key) {
      $("cc-mend-status").classList.add("cc-bad");
      $("cc-mend-status").textContent = t.meshOtherRepeater;
      return;
    }
    if (passwordProblem($("cc-login-pw").value) === "empty") {
      $("cc-mend-status").classList.add("cc-bad");
      $("cc-mend-status").textContent = t.meshMendPw;
      $("cc-login-pw").focus();
      return;
    }
    await login(null, { plan, changed });
  }
  $("cc-remote-rest").addEventListener("click", () => {
    if (!restable()) return;
    if (passwordProblem($("cc-login-pw").value) === "empty") { $("cc-login-status").textContent = t.remoteRestPw; $("cc-login-pw").focus(); return; }
    login(state.read);
  });
  async function login(from, mend = null, { quick = false } = {}) {
    const link = state.link, pick = state.remote;
    const status = $("cc-login-status"), clock = $("cc-login-clock"), field = $("cc-login-pw");
    if (!link || link.kind !== "companion" || link.busy || !pick) return;
    status.classList.remove("cc-bad");
    clock.textContent = "";
    const problem = passwordProblem(field.value);
    if (problem) { status.textContent = problem === "long" ? t.loginLong : t.loginEmpty; status.classList.add("cc-bad"); return; }
    // The companion's preset as last read (its Mend may have changed it): a repeater it reaches shares it.
    const radio = state.companion?.readings.self?.value?.radio || PRESET;
    const refused = guard.canLogin(pick.key, { flood: pick.hops < 0, hops: pick.hops, radio });
    if (refused) { status.textContent = guardText(refused); status.classList.add("cc-bad"); return; }
    status.textContent = ""; // an earlier refusal must not stand beside the queue check's own answer
    try { if (!(await queueClear(link))) return; } catch { return; /* the link went away: onGone said so */ }
    let password = field.value;
    field.value = "";
    $("cc-login-go").disabled = true;
    $("cc-login-quick").disabled = true;
    $("cc-remote-rest").disabled = true;
    status.textContent = fill(t.loginSending, { name: pick.name });
    let stopped = null, got = null;
    // CFG-37: the session's steps: the login, then Mend's lines and read-backs, or `ver` (the read's plan follows it).
    const p = new MeshProgress().add("login", [{ kind: "login", cmd: "login", label: t.barLogin }]);
    if (mend) {
      const lines = (k) => { const row = state.rows.find((r) => r.key === k); return row ? row.fix(state.choices[k]?.choice ?? row.choice) : []; };
      const write = (cmd) => { const k = mend.changed.find((x) => lines(x).includes(cmd)); return { kind: "write", cmd, label: (k && (t.label[k] || t.group[k])) || cmd }; };
      const order = meshOrder(mend.plan.commands), power = order.filter((l) => /^set tx /.test(l));
      p.add("write", order.filter((l) => !power.includes(l)).map(write));
      p.add("rb", readBackKeys(mend.changed.filter((k) => k !== "tx")).map((k) => COMMANDS.find((c) => c.key === k)).filter(Boolean).map((c) => readStep(c.key, c.cmd)));
      p.add("power", [...power.map(write), ...(power.length ? [readStep("tx", "get tx")] : [])]);
    } else if (from?.readings.ver?.state !== "ok") p.add("read", [readStep("ver", "ver")]);
    p.planned = Boolean(mend);
    p.start("login");
    startProg(p, fill(mend ? t.meshMendHead : t.meshHead, { name: pick.name }), Boolean(mend));
    try {
      state.remoteLink ??= new RemoteLink(link);
      const r = await loginSession({ companion: link, remote: state.remoteLink, key: pick.key, password,
        onClock: (secs, now) => { clock.textContent = clockWarning(secs, now, t); },
        onRaw: (text) => addRaw(performance.now(), text),
        onLogin: (sent) => { guard.loginSent(pick.key, { flood: sent.flood, hops: pick.hops, radio, again: sent.again }); drawProg(); },
        onRetry: () => {
          if (!guard.canRetryLogin(pick.key, { hops: pick.hops, radio })) return false;
          status.textContent = fill(t.loginAgain, { name: pick.name });
          barHooks.onRetry("login");
          return true;
        },
        onFloodWait: (ms) => { bar.quietAt = Date.now() + ms; p.reply("login", true); drawProg(); },
        work: async () => {
          p.reply("login", true);
          drawProg();
          // The path after the login: none, and no command goes (the page never sends one by flood).
          const c = await readContacts(link);
          const me = c.state === "ok" ? c.value.find((x) => x.publicKey === pick.key) : null;
          if (me) pick.hops = me.hops;
          if (!me || me.hops < 0) { stopped = "nopath"; return; }
          const guarded = new GuardedLink(state.remoteLink, guard, { hops: me.hops, radio, hidden: t.rawHidden, onRaw: (text) => addRaw(performance.now(), text), ...barHooks });
          try {
            if (mend) { got = await meshMendRun(guarded, mend); return; }
            got = await read(guarded, from, { contact: me, quick, radio: quick ? state.companion?.readings.self?.value?.radio ?? null : null });
            state.readKey = pick.key;
            showRemoteRead(got);
          } finally {
            await state.remoteLink.settle(pick.key.slice(0, 12)).catch(() => {});
            stopped = got?.halted || guarded.stopped;
            drawProg();
          }
        } });
      password = null;
      if (r.result !== "admin") p.reply("login", r.result !== "silent");
      const said = [loginText(r.result, t)];
      if (stopped) said.push(stopped === "unanswered" ? t.remoteUnanswered : guardText({ why: stopped }));
      const n = got && Object.values(got.readings).filter((x) => x.state === "ok").length;
      const out = r.result === "admin" || r.result === "guest" ? (r.loggedOut ? t.loginLoggedOut : t.loginNoLogout) : "";
      // CFG-38: a read's status goes to the top of its report (drawRemoteStatus); this step keeps the login's.
      if (got && !mend && !got.stopped) {
        said.push(fill(!got.unread.length ? t.remoteReadDone : got.quick && !got.halted && got.config?.state !== "partial" ? t.remoteQuickDone : restable() ? t.remotePartial : t.remotePartialEnd, { n }));
        if (p.retried) said.push(fill(t.remoteRetried, { n: p.retried }));
        said.push(fill(t.remoteAir, { used: num(Math.round(guard.usedS(pick.key) * 10) / 10), budget: guard.limits.budgetS }));
        state.remoteSaid = [...said, out].filter(Boolean);
        drawRemoteStatus();
        $("cc-remote-status").classList.toggle("cc-bad", Boolean(stopped));
        status.textContent = [loginText(r.result, t), out].filter(Boolean).join(" ");
      } else {
        if (got && mend) said.push(t.meshMendDone);
        else if (got) said.push(t.noAnswer);
        status.textContent = [...said, out].filter(Boolean).join(" ");
      }
      if (r.result !== "admin" || stopped) status.classList.add("cc-bad");
    } catch { /* the link went away: onGone said so */ } finally { password = null; endProg(); $("cc-login-go").disabled = false; $("cc-login-quick").disabled = false; $("cc-remote-rest").disabled = false; drawHeld(); drawRest(); }
  }
  // One Mend over the mesh inside the login: the lines, the rows read back, ok or failed per row (CFG-31g).
  async function meshMendRun(guarded, { plan, changed }) {
    $("cc-send").disabled = true;
    const log = $("cc-log"), status = $("cc-mend-status");
    log.replaceChildren();
    status.classList.remove("cc-bad");
    const before = state.rows;
    const asked = Object.fromEntries(changed.map((k) => { const row = before.find((r) => r.key === k); const c = state.choices[k]?.choice ?? row.choice; return [k, { choice: c, lines: row.fix(c) }]; }));
    const r = await mendOverMesh(guarded, plan.commands, { rules: state.rules, rows: before, board: state.read.settings.board ?? null, session: { txChanges: 0 },
      before: state.read, changed, onRead: { onPlan: (plan) => { state.prog?.replace("rb", plan.map((c) => readStep(c.key, c.cmd))); drawProg(); }, onProgress: barRead }, onProgress: (p) => {
        if (p.state === "sending") { status.textContent = fill(t.sending, { i: p.index + 1, n: p.total, cmd: p.command }); return; }
        log.append(el("li", { class: p.state, text: `${p.command}${p.reply ? " → " + p.reply : ""}${p.error ? " → " + p.error : ""}` }));
      } });
    for (const x of r.results.filter((x) => x.refused)) log.append(el("li", { class: "error", text: `${x.command} → ${t.meshRefused}` }));
    if (r.txBack === "failed") state.meshWritesOff = true;
    state.read = r.read;
    state.choices = {};
    pickFromSite();
    rebuild();
    const rows = compare(before, state.rows, changed);
    for (const { key, after: a } of rows) {
      const lines = asked[key].lines.map((l) => r.results.find((x) => x.command === l) || { ok: false });
      const good = rowOutcome(key, asked[key].choice, a, lines) === "ok";
      log.append(el("li", { class: good ? "done" : "error", "data-row": key, text: fill(good ? t.meshRowOk : t.meshRowFailed, { name: t.label[key] || key }) }));
    }
    $("cc-compare-body").replaceChildren(...rows.map(({ key, before: b, after: a }) => el("tr", {},
      el("th", { scope: "row", text: t.label[key] || t.group[key] }), el("td", { text: b ? foundText(b) : "" }), el("td", { text: ["ok", "info", "note", "fault", "advice", "county"].includes(a?.verdict) ? foundText(a) : t.verdict[a?.verdict] || "" }))));
    $("cc-compare").hidden = false;
    const bad = state.meshWritesOff || r.stopped || r.results.some((x) => !x.ok);
    status.classList.toggle("cc-bad", Boolean(bad));
    status.textContent = state.meshWritesOff ? t.meshTxFailed : r.stopped ? guardText({ why: r.stopped }) : bad ? t.meshNotMended : t.mended;
    drawPlan();
    return r.read;
  }
  function companionGone() { $("cc-status").textContent = t.bleGone; $("cc-status").classList.add("cc-bad"); }
  async function companionFound(link, frame) {
    state.read = null;
    state.companion = null;
    state.compTicks = {};
    $("cc-comp-log").replaceChildren();
    $("cc-comp-status").textContent = "";
    state.overMesh = false;
    state.link = watch(link);
    link.onGone = () => { if (state.link === link) state.link = null; companionGone(); };
    for (const id of ["cc-report-step", "cc-mend-step", "cc-after-step", "cc-comp-mend", "cc-companion-step", "cc-remote-step", "cc-cquick-step"]) $(id).hidden = true;
    resetRemote();
    state.path = null;
    // CFG-36: only SELF_INFO (the name, and the preset a repeater it reaches shares); the visitor chooses the rest.
    const s = await readSelf(link, { selfInfo: frame });
    state.selfFrame = s.frame;
    state.companion = { readings: { self: s.self } };
    state.channels = [];
    const name = s.self.value?.name || "";
    drawDevice("companion", name);
    $("cc-pick-comp-note").textContent = fill(t.chooseCompNote, { name: name || t.deviceCompanion });
    $("cc-connect-step").classList.add("cc-connected");
    // CFG-43: the companion's own quick setup page has no choice: the companion is read at once.
    if (wizard) { await chooseCompanion(); return; }
    drawChoice(null);
    $("cc-status").textContent = name ? t.choosing : t.noSelf;
  }
  // Back to the full step 1: both connect buttons and their notes. The companion stays connected until one is used.
  $("cc-again").addEventListener("click", () => {
    $("cc-connect-step").classList.remove("cc-connected");
    $("cc-connect").focus();
  });
  // CFG-29c: a USB device that comes back after a restart may be a new port (the same USB ids): opened, or null.
  async function reopenUsb(old) {
    const info = old.port.getInfo?.() || {};
    try { await old.close(); } catch { /* already gone */ }
    for (let i = 0; i < 20; i++) {
      await sleep(500);
      let ports = [];
      try { ports = await navigator.serial.getPorts(); } catch { return null; }
      for (const p of ports.filter((x) => { const y = x.getInfo?.() || {}; return y.usbVendorId === info.usbVendorId && y.usbProductId === info.usbProductId; })) {
        const link = new SerialLink(p);
        try { await link.open(); return link; } catch { /* not back yet */ }
      }
    }
    return null;
  }

  const connect = (road) => async () => {
    const status = $("cc-status");
    status.classList.remove("cc-bad");
    $("cc-nover").hidden = true;
    $("cc-connect-step").classList.remove("cc-connected");
    drawDevice(null);
    for (const id of ["cc-companion-step", "cc-comp-mend", "cc-choice-step", "cc-remote-step", "cc-cquick-step"]) $(id).hidden = true;
    if (wizard) $("cc-cquick-repeater").hidden = true;
    state.companion = null;
    if (!countyChosen()) { gate(); return; }
    try {
      // The county shapes, the site's own file, for the position (CFG-23); the check goes on without them.
      const geo = state.geo ? null : fetch(root.dataset.geo).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (!state.rules) {
        const res = await fetch(root.dataset.rules);
        state.rules = res.ok ? parseRules(await res.json()) : null;
        if (!state.rules) throw new Error(t.noRules);
      }
      if (geo) state.geo = await geo;
      if (state.link) { const old = state.link; state.link = null; await old.close(); }
      if (road === "bluetooth") {
        status.textContent = t.pickBle;
        const link = await requestBluetooth();
        raw = [];
        $("cc-raw-log").textContent = "";
        $("cc-raw-status").textContent = "";
        status.textContent = "";
        await link.open();
        drawDevice("companion");
        await companionFound(link, null);
        return;
      }
      if (navigator.serial) status.textContent = t.pickPort;
      const usbLink = await requestUsb();
      raw = [];
      $("cc-raw-log").textContent = "";
      $("cc-raw-status").textContent = "";
      status.textContent = "";
      await usbLink.open();
      status.textContent = t.detecting;
      const found = await detectUsb(usbLink);
      drawDevice(found.kind);
      if (found.kind === "companion") { await companionFound(found.link, found.frame); return; }
      // CFG-43: a repeater on the companion's quick setup page: pointed to the repeater's, nothing read.
      // A companion that restarted when the port opened answers only on a second try (CFG-29c).
      if (wizard) {
        status.textContent = t.detectingAgain;
        const again = await probeAgain(usbLink, { reopen: reopenUsb });
        if (again.kind === "companion") { usbLink.stopIdle?.(); drawDevice("companion"); await companionFound(again.link, again.frame); return; }
        state.link = watch(again.link);
        status.textContent = "";
        $("cc-cquick-repeater").hidden = false;
        return;
      }
      state.link = watch(usbLink);
      state.overMesh = false;
      setPath("usb");
      state.remoteSaid = null;
      $("cc-remote-status").hidden = true;
      $("cc-meshprog").hidden = true;
      state.read = await read();
      if (state.read.stopped) {
        // CFG-29c: a companion that restarted when the port opened answers only now.
        status.textContent = t.detectingAgain;
        const again = await probeAgain(usbLink, { reopen: reopenUsb });
        if (again.kind === "companion") { usbLink.stopIdle(); state.link = null; $("cc-progress").hidden = true; drawDevice("companion"); await companionFound(again.link, again.frame); return; }
        state.link = again.link === usbLink ? usbLink : watch(again.link);
        $("cc-nover").hidden = false;
        throw new Error(t.noAnswer);
      }
      state.choices = {};
      pickFromSite();
      $("cc-rules-date").textContent = fill(t.rulesDate, { date: String(state.rules.generated).slice(0, 10) });
      rebuild();
      for (const id of ["cc-report-step", "cc-mend-step"]) $(id).hidden = false;
      drawQuick(true);
      $("cc-after-step").hidden = true;
      $("cc-compare").hidden = true;
      $("cc-log").replaceChildren();
      $("cc-mend-status").textContent = "";
      status.textContent = fill(t.readDone, { n: Object.values(state.read.readings).filter((x) => x.state === "ok").length });
      drawDevice("repeater", readName(state.read));
      $("cc-report-step").scrollIntoView({ block: "start" });
      heard();
    } catch (err) {
      status.textContent = err.message === "no-web-serial" ? t.noSerial : err.message === "disconnected" ? t.bleGone
        : (road === "bluetooth" && bluetoothError(err, t)) || (err.name === "NotFoundError" ? t.noPort : String(err.message || err));
      status.classList.add("cc-bad");
    }
  };
  $("cc-connect").addEventListener("click", connect("usb"));
  $("cc-connect-ble").addEventListener("click", (e) => { if (!bleOff) connect("bluetooth")(e); });

  // How the repeater is heard (CFG-9): asked of the site's Beacon after a read, with the public key only.
  const when = new Intl.DateTimeFormat(document.documentElement.lang || "sv", { dateStyle: "medium", timeStyle: "short" });
  const date = (ms) => when.format(new Date(ms));
  const snr = (v) => (v == null ? t.heardNoSnr : `${num(v)} dB`);
  async function heard() {
    const box = $("cc-heard");
    if (!box || !root.dataset.beacon) return;
    box.hidden = false;
    const status = $("cc-heard-status"), body = $("cc-heard-body"), again = $("cc-heard-again");
    body.replaceChildren();
    status.classList.remove("cc-bad");
    const key = state.read?.readings.pubkey?.state === "ok" ? state.read.readings.pubkey.value : null;
    if (!key) { status.textContent = t.heardNoKey; again.hidden = true; return; }
    status.textContent = t.heardAsking;
    again.disabled = true;
    try {
      const r = await howHeard(createClient(root.dataset.beacon, { retries: 1 }), key);
      status.textContent = r.found ? "" : t.heardNone;
      if (r.found) {
        body.append(el("h4", { text: t.heardNeighbours }));
        body.append(r.neighbours.length
          ? el("ul", { class: "cc-heard-list" }, ...r.neighbours.map((n) => el("li", { text: fill(t.heardNeighbour, { name: n.name, snr: snr(n.snr), count: n.count, date: date(n.lastSeen) }) })))
          : el("p", { class: "muted", text: t.heardNoNeighbours }));
        if (!r.advert) body.append(el("p", { class: "muted", text: t.heardNoAdvert }));
        else {
          body.append(el("h4", { text: fill(t.heardAdvert, { date: date(r.advert.heardAt) }) }));
          body.append(r.advert.hearings.length
            ? el("ul", { class: "cc-heard-list" }, ...r.advert.hearings.map((h) => el("li", { text: fill(h.hops ? t.heardVia : t.heardDirect, { name: h.observer, n: h.hops, snr: snr(h.snr), time: date(h.heardAt) }) })))
            : el("p", { class: "muted", text: t.heardNoObservers }));
        }
      }
    } catch (err) {
      status.textContent = fill(t.heardFailed, { error: err.message || String(err) });
      status.classList.add("cc-bad");
    }
    again.hidden = false;
    again.disabled = false;
  }
  $("cc-heard-again")?.addEventListener("click", heard);

  // Mend.
  $("cc-send").addEventListener("click", async () => {
    const plan = drawPlan();
    if (!plan.commands.length) return;
    const changed = state.rows.filter((row) => (state.choices[row.key]?.ticked ?? row.ticked) && row.fix(state.choices[row.key]?.choice ?? row.choice).length).map((r) => r.key);
    if (state.overMesh) { await meshMend(plan, changed); return; }
    await runBatch(plan, changed);
  });
  // Send a batch (Mend's, or the quick setup's, CFG-26), then read back and show before and after.
  async function runBatch(plan, changed) {
    $("cc-send").disabled = true;
    const log = $("cc-log");
    log.replaceChildren();
    const r = await applyCommands(state.link, plan.commands, (p) => {
      if (p.state === "sending") { $("cc-mend-status").textContent = fill(t.sending, { i: p.index + 1, n: p.total, cmd: p.command }); return; }
      log.append(el("li", { class: p.state, text: `${p.command}${p.reply ? " → " + p.reply : ""}${p.error ? " → " + p.error : ""}` }));
    });
    if (!r.ok) {
      const last = r.results.at(-1);
      $("cc-mend-status").textContent = fill(t.failed, { cmd: last.command, reply: last.reply || last.error || "" });
      $("cc-mend-status").classList.add("cc-bad");
    } else {
      $("cc-mend-status").classList.remove("cc-bad");
      $("cc-mend-status").textContent = t.checking;
    }
    // Read back what Mend touched, failed or not, and show before and after.
    const before = state.rows;
    state.read = await read();
    state.choices = {};
    pickFromSite();
    rebuild();
    drawDevice("repeater", readName(state.read));
    $("cc-status").textContent = "";
    const rows = compare(before, state.rows, changed);
    $("cc-compare-body").replaceChildren(...rows.map(({ key, before: b, after: a }) => el("tr", {},
      el("th", { scope: "row", text: t.label[key] || t.group[key] }), el("td", { text: b ? foundText(b) : "" }), el("td", { text: a?.verdict === "ok" || a?.verdict === "info" || a?.verdict === "note" || a?.verdict === "fault" || a?.verdict === "advice" || a?.verdict === "county" ? foundText(a) : t.verdict[a?.verdict] || "" }))));
    $("cc-compare").hidden = false;
    if (r.ok) $("cc-mend-status").textContent = t.mended;
    $("cc-after-step").hidden = false;
    $("cc-restart-note").hidden = !plan.restart;
  }

  // After Mend: restart, wait for the console, one confirmed advert, the neighbours.
  async function reconnect() {
    const old = state.link;
    const info = old.port.getInfo?.() || {};
    await old.close();
    for (let i = 0; i < 30; i++) {
      await sleep(1000);
      const ports = await navigator.serial.getPorts();
      const same = ports.filter((p) => { const x = p.getInfo?.() || {}; return x.usbVendorId === info.usbVendorId && x.usbProductId === info.usbProductId; });
      for (const p of same.length ? same : ports) {
        const link = watch(new SerialLink(p));
        try {
          await link.open();
          if (await link.send("ver")) return link;
        } catch { /* not back yet */ }
        await link.close();
      }
    }
    return null;
  }

  $("cc-restart").addEventListener("click", async () => {
    $("cc-restart").disabled = true;
    $("cc-after-status").textContent = t.restarting;
    state.link.send("reboot").catch(() => {});
    await sleep(1500);
    const link = await reconnect();
    if (!link) { $("cc-after-status").textContent = t.lost; $("cc-restart").disabled = false; return; }
    state.link = link;
    $("cc-after-status").textContent = t.back;
    $("cc-advert-box").hidden = false;
    $("cc-neighbours-box").hidden = false;
  });

  $("cc-advert").addEventListener("click", () => { $("cc-advert-confirm").hidden = false; $("cc-advert").hidden = true; $("cc-advert-yes").focus(); });
  $("cc-advert-no").addEventListener("click", () => { $("cc-advert-confirm").hidden = true; $("cc-advert").hidden = false; });
  $("cc-advert-yes").addEventListener("click", async () => {
    $("cc-advert-yes").disabled = true;
    let reply = "";
    try { reply = await state.link.send("advert"); } catch (e) { reply = e.message; }
    $("cc-advert-confirm").hidden = true;
    $("cc-advert-status").textContent = /^ok/i.test(reply) ? t.advertSent : fill(t.advertFailed, { reply });
  });

  $("cc-neighbours").addEventListener("click", async () => {
    let list = [];
    try { list = parseNeighbours(await state.link.sendText("neighbors")); } catch { /* shown as none */ }
    $("cc-neighbours-list").replaceChildren(...list.map((n) => el("li", { text: fill(t.neighbour, { id: n.id, ago: ago(n.secsAgo), snr: num(n.snr) }) })));
    $("cc-neighbours-status").textContent = list.length ? "" : t.noNeighbours;
  });
  const ago = (s) => (s < 120 ? fill(t.secs, { n: s }) : s < 7200 ? fill(t.mins, { n: Math.round(s / 60) }) : fill(t.hours, { n: Math.round(s / 3600) }));
}
