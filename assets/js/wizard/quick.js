// The quick repeater wizard: place, name, region, password, then apply over
// Web Serial (or copy the commands). Command building, the serial link and the
// map pick are their own tested modules.
import { createPicker } from "./mappick.js";
import { repeaterCommands, repeaterReview, LIMITS } from "./commands.js";
import { initNeighbours } from "./neighbours.js";
import { initMqtt } from "./mqtt.js";
import { initControl } from "./control.js";
import { initObserver } from "./observer.js";
import { buildName, namePrefix, wantsKeySuffix } from "./naming.js";
import { SerialLink } from "./serial.js";
import { applyCommands } from "./apply.js";
import { readBack } from "./readback.js";

const form = document.getElementById("wizard-quick");
if (form) init(form);

function init(form) {
  const t = JSON.parse(document.getElementById("wz-texts").dataset.texts);
  const ds = form.dataset;
  const radio = JSON.parse(ds.radio || "{}");
  const $ = (id) => document.getElementById(id);
  const state = { pos: null, publicKey: null, link: null };
  const bytes = (s) => new TextEncoder().encode(s).length;
  // CONTENT-SV-37: the contact text's byte count, against the firmware's 119.
  const ownerText = (o) => { const b = bytes(o.trim()); return b ? `${b}/${LIMITS.ownerBytes} ${t.bytes}${b > LIMITS.ownerBytes ? ` · ${t.tooLong}` : ""}` : ""; };
  $("wz-prefix").textContent = namePrefix(ds.pattern);
  // Nothing is submitted; Enter in a field must not reload the page.
  form.addEventListener("submit", (e) => e.preventDefault());

  const nb = initNeighbours(form.querySelector(".wz-neighbours"), () => update());
  const mqtt = initMqtt(form.querySelector(".wz-mqtt"), () => update());
  const control = initControl(form.querySelector(".wz-control"), () => update());
  const obs = initObserver(form.querySelector(".wz-observer"), () => update());
  // The regional slot is an Observer's; it reports under the Observer's map code.
  const regional = (o) => { const m = o && mqtt(); return m && { ...m, iata: o.iata || m.iata }; };
  const settings = () => {
    const extra = nb.scopes();
    return { name: buildName(ds.pattern, $("wz-place").value, state.publicKey, $("wz-key").checked), owner: $("wz-owner").value, lat: state.pos?.lat, lon: state.pos?.lon,
      password: $("wz-pass").value, offgrid: $("wz-offgrid").checked, firmware: form.querySelector('input[name="wz-fw"]:checked')?.value, radio, scope: ds.scope, extraScopes: extra, observer: obs.get(), mqtt: regional(obs.get()), control: control() };
  };

  const update = () => {
    const s = settings();
    const b = bytes(s.name);
    let msg = s.name ? `${s.name} · ${b} ${t.bytes}` : "";
    if (b > 31) msg += ` · ${t.tooLong}`; else if (b > 23) msg += ` · ${t.noPos}`;
    if (s.name && $("wz-key").checked && !state.publicKey) msg += ` · ${t.suffix}`;
    $("wz-name").textContent = msg;
    $("wz-owner-out").textContent = ownerText(s.owner);
    $("wz-review").replaceChildren(...repeaterReview(s).map(({ key, value }) => {
      const row = document.createElement("div");
      const dt = document.createElement("dt"); dt.textContent = t.review[key];
      const dd = document.createElement("dd"); dd.textContent = value || t.review.none;
      if (!value) dd.className = "muted";
      row.append(dt, dd);
      return row;
    }));
    const { commands, errors } = repeaterCommands(s);
    $("wz-cmds").textContent = errors.length ? `${t.fix}: ${[...new Set(errors.map((e) => t.fields?.[e.field] || e.field))].join(", ")}` : commands.join("\n");
    $("wz-send").disabled = !state.link;
    return { commands, errors };
  };

  createPicker(form.querySelector(".map-pick"), { onChange: (p) => {
    state.pos = p; $("wz-pos").textContent = `${t.posSet} ${p.lat}, ${p.lon}`; nb.setPosition(p.lat, p.lon); obs.setPosition(p.lat, p.lon);
  } }).catch(() => {});

  for (const id of ["wz-place", "wz-owner", "wz-pass"]) $(id).addEventListener("input", update);
  $("wz-key").checked = wantsKeySuffix(ds.pattern);
  for (const id of ["wz-offgrid", "wz-key"]) $(id).addEventListener("change", update);
  for (const r of form.querySelectorAll('input[name="wz-fw"]')) r.addEventListener("change", update);

  if (!("serial" in navigator)) {
    $("wz-connect").disabled = true;
    $("wz-serial-help").textContent = t.noSerial;
    form.querySelector(".wz-commands").open = true;
  }

  $("wz-connect").addEventListener("click", async () => {
    try {
      state.link = await SerialLink.request();
      await state.link.open();
      const rb = await readBack(state.link);
      state.publicKey = rb.publicKey;
      if (rb.position && !state.pos) state.pos = { lat: rb.position.lat, lon: rb.position.lon };
      $("wz-device").textContent = `${t.connected} ${rb.name || "?"}`;
      update();
    } catch (err) {
      $("wz-device").textContent = String(err.message || err);
    }
  });

  $("wz-send").addEventListener("click", async () => {
    const { commands, errors } = update();
    if (!state.link) return;
    if (errors.length) {
      // Say what to fix and go to the first field that has it; nothing is sent.
      $("wz-device").textContent = $("wz-cmds").textContent;
      const el = { name: $("wz-place"), owner: $("wz-owner"), password: $("wz-pass"),
        wifi: form.querySelector("[data-obs-ssid]"), wifiPwd: form.querySelector("[data-obs-pwd]"), iata: form.querySelector("[data-obs-iata]") }[errors[0].field];
      el?.focus();
      return;
    }
    const log = $("wz-log");
    log.textContent = "";
    $("wz-send").disabled = true;
    const r = await applyCommands(state.link, commands, (p) => {
      if (p.state === "sending") return;
      const li = document.createElement("li");
      li.textContent = `${p.command}${p.reply ? " → " + p.reply : ""}${p.error ? " → " + p.error : ""}`;
      li.className = p.state;
      log.append(li);
    });
    $("wz-device").textContent = r.ok ? t.done : t.failed;
  });

  $("wz-copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("wz-cmds").textContent); $("wz-copy").textContent = t.copied; } catch { /* select manually */ }
  });

  update();
}
