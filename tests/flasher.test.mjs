import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { boards, variants, split, pick, imageUrl, familyOf, meshOnly, errorKey } from "../assets/js/flasher/main.js";

// A slice of the hosted index (fw/hosted.json, lou-18).
const index = {
  tag: "v1.18.0-lou-18", base: "fw/v1.18.0-lou-18/",
  images: [
    ...["bin", "merged"].flatMap((form) => ["ar", "rc", "arrc"].map((f) => ({ hw: "heltec_v4", base: "observer", features: f, mcu: "esp32s3", form, file: `heltec_v4_repeater_observer_mqtt-${f}${form === "merged" ? "-merged" : ""}.bin`, sha256: "x" }))),
    ...["bin", "merged"].map((form) => ({ hw: "heltec_v4", base: "core", features: "ar", mcu: "esp32s3", form, file: `heltec_v4_repeater-ar-${form}.bin`, sha256: "y" })),
    { hw: "RAK_4631", base: "core", features: "ar", mcu: "nrf52840", form: "zip", file: "RAK_4631_repeater-ar.zip", sha256: "z" },
    { hw: "Xiao_C3", base: "core", features: "ar", mcu: "esp32c3", form: "bin", file: "xiao.bin", sha256: "w" },
  ],
};

test("boards: ESP32 first, then nRF52, each once", () => {
  assert.deepEqual(boards(index).map((b) => [b.hw, b.family]), [["heltec_v4", "esp32"], ["Xiao_C3", "esp32"], ["RAK_4631", "nrf52"]]);
  assert.equal(boards(index)[0].label, "heltec v4");
  assert.equal(familyOf("rp2040"), null);
});

test("variants: auto-reply alone first, then the Observer builds", () => {
  assert.deepEqual(variants(index, "heltec_v4").map((v) => v.key), ["core-ar", "observer-ar", "observer-arrc", "observer-rc"]);
  assert.deepEqual(variants(index, "RAK_4631").map((v) => v.key), ["core-ar"]);
});

test("variants: remote control on stock MeshCore (lou-20) sits between auto-reply and the Observer builds", () => {
  const more = { ...index, images: [...index.images,
    ...["rc", "arrc"].map((f) => ({ hw: "RAK_4631", base: "core", features: f, mcu: "nrf52840", form: "zip", file: `RAK_4631_repeater-${f}.zip`, sha256: "z" })),
    ...["rc", "arrc"].map((f) => ({ hw: "heltec_v4", base: "core", features: f, mcu: "esp32s3", form: "bin", file: `heltec_v4_repeater-${f}.bin`, sha256: "y" }))] };
  assert.deepEqual(variants(more, "RAK_4631").map((v) => v.key), ["core-ar", "core-arrc", "core-rc"]);
  assert.deepEqual(variants(more, "heltec_v4").map((v) => v.key), ["core-ar", "core-arrc", "core-rc", "observer-ar", "observer-arrc", "observer-rc"]);
  assert.equal(pick(more, "RAK_4631", "core-arrc", false).file, "RAK_4631_repeater-arrc.zip");
  assert.deepEqual(["core-ar", "core-arrc", "core-rc", "observer-ar", "observer-arrc", "observer-rc"].filter(meshOnly), ["core-arrc", "core-rc"]);
});

// Every variant in the flasher's ORDER, read from its source.
const KEYS = [...readFileSync(new URL("../assets/js/flasher/main.js", import.meta.url), "utf8").match(/const ORDER = \[([^\]]+)\]/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);

test("every variant the page can offer has its label and description, in both languages", () => {
  const partial = readFileSync(new URL("../layouts/_partials/flasher.html", import.meta.url), "utf8");
  for (const lang of ["sv", "en"]) {
    const toml = readFileSync(new URL(`../i18n/${lang}.toml`, import.meta.url), "utf8");
    for (const k of KEYS) for (const key of [`fl_v_${k}`, `fl_v_${k}_d`]) {
      assert.ok(toml.includes(`[${key}]\n`), `${lang}: ${key}`);
      assert.ok(partial.includes(`"${key}"`), `flasher.html passes ${key}`);
    }
  }
});

// lou-22 and later: one full image per board; from lou-24 every combination that fits on the boards
// where it does not. hosted.json lists the companion images too, which this page does not offer.
const row = (hw, base, features, mcu, form) => ({ hw, base, features, mcu, form, lineage: base === "observer" ? "observer" : "core", file: `${hw}-${base}-${features}-${form}`, path: `fw/${hw}-${base}-${features}-${form}`, sha256: "x" });
const SPLIT = ["as", "ar", "rc", "asar", "asrc", "arrc"];
const lou24 = { tag: "v1.19.0-lou-24", base: "fw/v1.19.0-lou-24/", images: ["bin", "merged"].flatMap((form) => [
  row("Heltec_v3", "core", "asarrc", "esp32s3", form), row("Heltec_v3", "observer", "asarrc", "esp32s3", form), row("Heltec_v3", "companion", "co", "esp32s3", form),
  row("Xiao_C3", "companion", "co", "esp32c3", form), ...SPLIT.map((f) => row("Xiao_C3", "core", f, "esp32c3", form)),
  row("T_Deck", "companion", "co", "esp32s3", form)]).concat([row("RAK_4631", "core", "asarrc", "nrf52840", "zip")]) };

test("the full image is offered, the default, and a companion-only board is not listed", () => {
  assert.deepEqual(boards(lou24).map((b) => b.hw), ["Heltec_v3", "Xiao_C3", "RAK_4631"]);
  assert.deepEqual(variants(lou24, "Heltec_v3").map((v) => v.key), ["core-asarrc", "observer-asarrc"]);
  assert.equal(pick(lou24, "RAK_4631", "core-asarrc", false).form, "zip");
});

test("a board with split images: each combination once, each its own file, none chosen unseen", () => {
  const vs = variants(lou24, "Xiao_C3");
  assert.deepEqual(vs.map((v) => v.features), ["ar", "asar", "arrc", "rc", "asrc", "as"]);
  for (const v of vs) for (const fresh of [false, true]) {
    const img = pick(lou24, "Xiao_C3", v.key, fresh);
    assert.equal(img.features, v.features); assert.equal(img.form, fresh ? "merged" : "bin"); assert.equal(img.base, "core");
  }
  assert.deepEqual(["Xiao_C3", "Heltec_v3", "RAK_4631"].map((hw) => split(lou24, hw)), [true, false, false]);
  assert.equal(split(index, "RAK_4631"), false);   // a release without full images: nothing to explain
  assert.deepEqual(vs.map((v) => v.key).filter(meshOnly), ["core-arrc", "core-rc", "core-asrc"]);
  assert.deepEqual(["core-asarrc", "observer-asarrc", "core-asar"].map(meshOnly), [true, false, false]);
});

test("pick: update writes the app image, a new install the merged one, nRF52 the DFU package", () => {
  assert.equal(pick(index, "heltec_v4", "observer-rc", false).file, "heltec_v4_repeater_observer_mqtt-rc.bin");
  assert.equal(pick(index, "heltec_v4", "observer-rc", true).form, "merged");
  assert.equal(pick(index, "RAK_4631", "core-ar", false).form, "zip");
  assert.equal(pick(index, "RAK_4631", "core-ar", true).form, "zip");
  assert.equal(pick(index, "RAK_4631", "observer-ar", false), null);
  assert.equal(imageUrl("https://fw.example/", index, pick(index, "RAK_4631", "core-ar", false)), "https://fw.example/fw/v1.18.0-lou-18/RAK_4631_repeater-ar.zip");
});

// hosted.json from the lou repositories (L24-57): a path per image, each lineage in its own folder;
// the Observer and gdpr files share a name, and the gdpr lineage is not offered here.
const lineages = {
  tag: "v1.19.0-lou-24", base: "fw/v1.19.0-lou-24/",
  images: ["observer", "gdpr"].flatMap((lineage) => ["bin", "merged"].map((form) => {
    const file = `Heltec_v3_repeater_observer_mqtt-esp32s3-v1.19.0-lou-24-ar-1a2b3c4${form === "merged" ? "-merged" : ""}.bin`;
    return { hw: "Heltec_v3", base: "observer", features: "ar", mcu: "esp32s3", form, file, sha256: lineage, lineage, path: `fw/${lineage}/v1.19.0-lou-24/${file}` };
  })).concat([{ hw: "Heltec_v3", base: "core", features: "ar", mcu: "esp32s3", form: "bin", file: "Heltec_v3_repeater-ar.bin", sha256: "c", lineage: "core", path: "fw/core/v1.18.9-lou-24/Heltec_v3_repeater-ar.bin" }]),
};

test("hosted.json per lineage: each image from its own path, gdpr not offered, the old shape still read", () => {
  // gdpr rows first: a flasher picking the first match would take them
  lineages.images.sort((a, b) => (a.lineage === "gdpr" ? -1 : 0) - (b.lineage === "gdpr" ? -1 : 0));
  assert.deepEqual(variants(lineages, "Heltec_v3").map((v) => v.key), ["core-ar", "observer-ar"]);
  const obs = pick(lineages, "Heltec_v3", "observer-ar", false);
  assert.equal(obs.lineage, "observer");
  assert.equal(imageUrl("https://fw.example/", lineages, obs), "https://fw.example/fw/observer/v1.19.0-lou-24/Heltec_v3_repeater_observer_mqtt-esp32s3-v1.19.0-lou-24-ar-1a2b3c4.bin");
  assert.equal(imageUrl("https://fw.example/", lineages, pick(lineages, "Heltec_v3", "observer-ar", true)).includes("/fw/observer/"), true);
  assert.equal(imageUrl("https://fw.example/", lineages, pick(lineages, "Heltec_v3", "core-ar", false)), "https://fw.example/fw/core/v1.18.9-lou-24/Heltec_v3_repeater-ar.bin");
  assert.deepEqual(boards({ images: lineages.images.filter((i) => i.lineage === "gdpr") }), []);
  // the old hosted.json (no path, no lineage): base + file, as before
  assert.equal(imageUrl("https://fw.example/", index, pick(index, "heltec_v4", "observer-ar", false)), "https://fw.example/fw/v1.18.0-lou-18/heltec_v4_repeater_observer_mqtt-ar.bin");
});

// The ESP32 flasher is a copy of the firmware page's flasher.js (sweden-mesh/firmware 7e8ae7b), changed in two
// places: the esptool-js URL comes from the page, and a download without a connection is said as one, as there.
// Pinned so the two cannot drift.
test("esp32.js is the firmware page's flasher.js but for the esptool URL", () => {
  const src = readFileSync(new URL("../assets/js/flasher/esp32.js", import.meta.url), "utf8");
  const back = src.replace(/\/\/ The vendored esptool-js bundle; the template passes its fingerprinted URL \(setEsptool\)\.\nlet ESPTOOL = "";\nexport function setEsptool\(url\)\{ ESPTOOL = url; \}/, "const ESPTOOL = './vendor/esptool-js-0.7.0/bundle.js';");
  assert.equal(createHash("sha256").update(back).digest("hex"), "187f01b71975b88dbaefa9b67d1467bc3c95232ff2e618f3ac665516848a2239");
  const bundle = readFileSync(new URL("../assets/lib/esptool-js-0.7.0/bundle.js", import.meta.url));
  assert.equal(bundle.length, 313171);
});

test("what stopped the flashing is said for a person, by how far the board had come", () => {
  const nrf = (e, at = {}) => errorKey(e, { family: "nrf52", ...at });
  const gone = new DOMException("The device has been lost.", "NetworkError");
  const cancelled = new DOMException("No port selected by the user.", "NotFoundError");
  assert.equal(nrf(cancelled), "fl_noport");
  assert.equal(nrf(cancelled, { restarted: true }), "fl_nopick");
  assert.equal(errorKey(cancelled, { family: "esp32" }), "fl_noport");
  assert.equal(nrf(gone), "dfu_timeout");
  assert.equal(nrf(gone, { restarted: true, writing: true }), "dfu_closed");
  assert.equal(nrf(new Error("dfu-timeout")), "dfu_timeout");
  assert.equal(nrf(new Error("dfu-timeout"), { writing: true }), "dfu_closed");
  assert.equal(nrf(new Error("dfu-not-started"), { writing: true }), "dfu_not_started");
  assert.equal(errorKey(gone, { family: "esp32" }), "fl_noanswer");
  assert.equal(nrf(new Error("The file could not be fetched (404).")), null);
  assert.equal(errorKey(undefined, { family: "esp32" }), null);
});

// The page itself, with stand-ins for its elements and for the serial port.
test("the page: one flashing at a time, and the port is asked for once per click", async () => {
  const els = new Map();
  const el = (s) => els.get(s) || els.set(s, { hidden: false, disabled: false, textContent: "", innerHTML: "", value: "", checked: false, on: {},
    addEventListener(k, f) { this.on[k] = f; }, querySelector: () => ({ value: "core-ar" }), querySelectorAll: () => [{ checked: true, value: "core-ar" }] }).get(s);
  let asked = 0, choose;
  const said = { document: { getElementById: () => ({ dataset: { t: "{}", index: "https://fw.example/", esptool: "" }, querySelector: el }) },
    navigator: { serial: { requestPort: () => { asked += 1; return new Promise((_, rej) => { choose = rej; }); } } },
    fetch: async () => ({ ok: true, json: async () => index }) };
  const kept = Object.fromEntries(Object.keys(said).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  for (const [k, value] of Object.entries(said)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  const tick = () => new Promise((r) => setTimeout(r, 5));
  try {
    await import("../assets/js/flasher/main.js?page");
    await tick();
    const go = el("#fl-go"), board = el("#fl-board");
    board.value = "heltec_v4";
    board.on.change();
    assert.equal(go.disabled, false);
    const first = go.on.click();
    assert.equal(go.disabled, true);
    board.on.change(); // another choice while it runs must not open the button
    assert.equal(go.disabled, true);
    await go.on.click();
    assert.equal(asked, 1);
    choose(new DOMException("No port selected by the user.", "NotFoundError"));
    await first;
    assert.equal(el("[data-status]").textContent, "fl_noport");
    assert.equal(go.disabled, false);
    // nRF52: the port is asked for before the download, while the click still counts.
    let fetched = 0;
    globalThis.fetch = async () => { fetched += 1; throw new TypeError("Failed to fetch"); };
    board.value = "RAK_4631";
    board.on.change();
    const second = go.on.click();
    await tick();
    assert.deepEqual([asked, fetched], [2, 0]);
    choose(new DOMException("No port selected by the user.", "NotFoundError"));
    await second;
    assert.equal(fetched, 0);
    // A board in its bootloader needs no port yet; a download without a connection is said as one.
    el("#fl-inboot").checked = true;
    await go.on.click();
    assert.deepEqual([asked, fetched], [2, 1]);
    assert.equal(el("[data-status]").textContent, "fl_fetch_fail");
    // A file that is not the one in the index stops before the board is touched.
    globalThis.fetch = async () => new Response("other bytes");
    await go.on.click();
    assert.equal(el("[data-status]").textContent, "fl_sha");
    assert.equal(asked, 2);
  } finally {
    for (const [k, d] of Object.entries(kept)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k];
  }
});
