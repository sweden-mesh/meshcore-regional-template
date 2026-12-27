// The site flasher (B-298): flashes lou firmware from this site over Web Serial. ESP32 boards
// through esptool-js (esp32.js, a pinned copy of the firmware page's flasher.js), nRF52 boards
// through the Adafruit bootloader's serial DFU (dfu.js). Images and their sha256 come from
// <flashIndex>fw/hosted.json; nothing is written unless the file matches its checksum.
// Rendered only on a site with params.firmware.flash = true (layouts/_partials/flasher.html).

import { flash as flashEsp32, setEsptool, sha256 } from "./esp32.js";
import { readPackage, touch, flash as flashDfu } from "./dfu.js";

// Pure parts, for tests -----------------------------------------------------------------------

export const familyOf = (mcu) => (/^esp32/.test(mcu) ? "esp32" : /^nrf52/.test(mcu) ? "nrf52" : null);

// The rows this flasher offers: core and Observer. From the lou repositories (L24-57) hosted.json
// also lists the Observer-gdpr lineage, whose files carry the Observer names; it is not offered here.
const offered = (index) => (index.images || []).filter((i) => i.lineage !== "gdpr");

const ORDER = ["core-asarrc", "core-ar", "core-asar", "core-arrc", "core-rc", "core-asrc", "core-as",
  "observer-asarrc", "observer-ar", "observer-arrc", "observer-rc"];

// The boards with an image this flasher offers: [{ hw, family, label }], ESP32 first, then nRF52, by
// label. A board with only a companion image (hosted.json lists those from lou-22) is not one.
export function boards(index) {
  const seen = new Map();
  for (const i of offered(index)) {
    const family = familyOf(i.mcu);
    if (family && ORDER.includes(`${i.base}-${i.features}`) && !seen.has(i.hw)) seen.set(i.hw, { hw: i.hw, family, label: i.hw.replace(/_/g, " ") });
  }
  return [...seen.values()].sort((a, b) => (a.family === b.family ? a.label.localeCompare(b.label, "sv") : a.family === "esp32" ? -1 : 1));
}

// The variants a board has: [{ key: "core-ar" | "observer-ar" | ..., base, features }], the first the
// default: the full image (lou-22), else auto-reply alone, then the other core images, then the
// Observer builds. A board where the full image does not fit has one image per combination that does
// (lou-24), each a choice of its own; a code missing here would hide the image.
export function variants(index, hw) {
  const keys = new Set(offered(index).filter((i) => i.hw === hw).map((i) => `${i.base}-${i.features}`));
  return ORDER.filter((k) => keys.has(k)).map((k) => { const [base, features] = k.split("-"); return { key: k, base, features }; });
}

// Other boards have the full image, this one does not: not everything fits on it.
export const split = (index, hw) => {
  const full = offered(index).filter((i) => i.base === "core" && i.features === "asarrc");
  return full.length > 0 && !full.some((i) => i.hw === hw) && variants(index, hw).some((v) => v.base === "core");
};

// The image for a choice: ESP32 update → the app .bin, new install → -merged.bin; nRF52 → .zip.
export function pick(index, hw, key, fresh) {
  const [base, features] = key.split("-");
  const rows = offered(index).filter((i) => i.hw === hw && i.base === base && i.features === features);
  const family = rows[0] && familyOf(rows[0].mcu);
  const form = family === "nrf52" ? "zip" : fresh ? "merged" : "bin";
  return rows.find((i) => i.form === form) || null;
}

// Remote control without the Observer: the mesh is the node's only road, set up with two lines.
export const meshOnly = (key) => /^core-.*rc$/.test(key);

// An image's own `path` (fw/<lineage>/<tag>/ from the lou repositories, L24-57); a hosted.json
// from before has only the release folder `base`.
export const imageUrl = (flashIndex, index, img) => new URL(img.path || index.base + img.file, flashIndex).href;

// The text for what stopped the flashing, or null when the error says it itself. The browser's own error
// (the cable came out, another program has the port) is not written for the person. A board that has
// begun to take the file has no firmware, and one that has restarted waits: both need the way out.
export function errorKey(e, { family, writing = false, restarted = false }) {
  if (e?.name === "NotFoundError") return restarted ? "fl_nopick" : "fl_noport";
  const own = /^dfu-/.test(e?.message || "");
  if (!own && !(e instanceof DOMException)) return null;
  if (family === "esp32") return "fl_noanswer";
  if (own && e.message !== "dfu-timeout") return e.message.replace(/-/g, "_");
  return writing ? "dfu_closed" : "dfu_timeout";
}

// The page ---------------------------------------------------------------------------------------

const root = globalThis.document?.getElementById("flasher");
if (root) start(root);

function start(root) {
  const T = JSON.parse(root.dataset.t);
  const t = (key, vars = {}) => (T[key] || key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
  const q = (s) => root.querySelector(s);
  const flashIndex = root.dataset.index;
  setEsptool(root.dataset.esptool);
  const hasSerial = "serial" in navigator;
  q("[data-noserial]").hidden = hasSerial;

  let index = null, busy = false;
  const board = q("#fl-board"), variant = q("[data-variants]"), modeBox = q("[data-mode]"), go = q("#fl-go");
  const status = q("[data-status]"), bar = q("progress"), log = q("[data-log]"), dl = q("[data-download]");
  const step = (text) => { status.textContent = text; log.textContent += text + "\n"; };

  const load = async (retry = true) => {
    const r = await fetch(new URL("fw/hosted.json", flashIndex), { cache: "no-cache" });
    if (!r.ok) { if (retry) return load(false); throw new Error(t("fl_index_fail", { status: r.status })); }
    return r.json();
  };

  const current = () => {
    const hw = board.value;
    const key = variant.querySelector("input:checked")?.value;
    const fresh = q('input[name="fl-mode"]:checked')?.value === "new";
    const img = hw && key ? pick(index, hw, key, fresh) : null;
    return { hw, key, fresh, img };
  };

  const render = () => {
    const { hw } = current();
    const vs = hw ? variants(index, hw) : [];
    // Rebuilt for another board's variants; the choice stays when this board has it, else its first.
    const shown = [...variant.querySelectorAll("input")].map((i) => i.value).join(), chosen = current().key;
    if (shown !== vs.map((v) => v.key).join()) {
      const on = vs.some((v) => v.key === chosen) ? chosen : vs[0]?.key;
      variant.innerHTML = vs.map((v) => `<label class="fl-choice"><input type="radio" name="fl-variant" value="${v.key}"${v.key === on ? " checked" : ""}> <span><strong>${t("fl_v_" + v.key)}</strong><br><small>${t("fl_v_" + v.key + "_d")}</small></span></label>`).join("");
    }
    q("[data-split]").hidden = !(hw && split(index, hw));
    const fam = hw && boards(index).find((b) => b.hw === hw)?.family;
    modeBox.hidden = fam !== "esp32";
    q("[data-nrf]").hidden = fam !== "nrf52";
    q("[data-newwarn]").hidden = !(fam === "esp32" && current().fresh);
    const now = current().img;
    go.disabled = busy || !now || !hasSerial;
    dl.hidden = !now;
    if (now) { dl.href = imageUrl(flashIndex, index, now); dl.textContent = t("fl_download", { file: now.file }); }
  };

  board.addEventListener("change", render);
  variant.addEventListener("change", render);
  modeBox.addEventListener("change", render);

  load().then((data) => {
    index = data;
    const list = boards(index);
    const group = (fam) => list.filter((b) => b.family === fam).map((b) => `<option value="${b.hw}">${b.label}</option>`).join("");
    board.innerHTML = `<option value="">${t("fl_board_pick")}</option><optgroup label="ESP32">${group("esp32")}</optgroup><optgroup label="nRF52">${group("nrf52")}</optgroup>`;
    q("[data-release]").textContent = t("fl_release", { tag: index.tag });
    board.disabled = false;
    render();
  }).catch((e) => { status.textContent = e.message; });

  go.addEventListener("click", async () => {
    const { img, fresh, key } = current();
    if (!img || busy) return;
    if (fresh && !confirm(t("fl_new_confirm"))) return;
    const again = q("[data-again]"), family = familyOf(img.mcu);
    let writing = false, restarted = false;
    busy = go.disabled = true; log.textContent = ""; bar.value = 0; bar.hidden = false;
    q("[data-done]").hidden = true; q("[data-done-mesh]").hidden = true;
    try {
      const url = imageUrl(flashIndex, index, img);
      if (family === "esp32") {
        const port = await navigator.serial.requestPort();
        await flashEsp32({ port, img, url, fresh, t: (k, v) => t(k.replace(/\./g, "_"), v), onStep: step, onProgress: (f) => { bar.value = f; }, onLog: (l) => { log.textContent += l; } });
      } else {
        restarted = q("#fl-inboot").checked;
        // Before the download: the browser opens its port window only a few seconds after the click.
        const app = restarted ? null : await navigator.serial.requestPort();
        step(t("fl_fetch"));
        const lost = () => { throw new Error(t("fl_fetch_fail", { status: "offline" })); };
        const r = await fetch(url, { cache: "no-cache" }).catch(lost);
        if (!r.ok) throw new Error(t("fl_fetch_fail", { status: r.status }));
        const bytes = new Uint8Array(await r.arrayBuffer().catch(lost));
        step(t("fl_check"));
        if (await sha256(bytes) !== img.sha256) throw new Error(t("fl_sha"));
        const pkg = await readPackage(bytes);
        if (app) {
          step(t("fl_touch"));
          await touch(app);
          restarted = true;
          await new Promise((res) => setTimeout(res, 1500));
        }
        step(t("fl_pick_boot"));
        again.hidden = false;
        const port = await new Promise((res, rej) => {
          again.onclick = () => { again.hidden = true; navigator.serial.requestPort().then(res, rej); };
        });
        step(t("fl_write"));
        await flashDfu(port, pkg, { onSent: () => step(t("fl_start")), progress: (s, n) => { writing = true; bar.value = n ? s / n : 0; } });
      }
      bar.value = 1;
      step(t("fl_done"));
      q("[data-done]").hidden = false;
      q("[data-done-mesh]").hidden = !meshOnly(key);
    } catch (e) {
      const k = errorKey(e, { family, writing, restarted });
      step(k ? t(k) : String(e?.message || e));
    } finally {
      busy = false;
      render();
    }
  });
}
