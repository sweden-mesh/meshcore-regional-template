#!/usr/bin/env node
// The config check in a browser (B-381, CFG-7), on the built exampleNational site, with a fake repeater
// behind navigator.serial: read, report, pick the county, Mend, read back, restart, one confirmed advert,
// the neighbours. The rule set is the shared vectors' (tests/data/node-rules-vectors.json). Checks that
// Mend sent only writable lines, that the advert went out once and only after the confirmation, that the
// page asked no other origin than the site's Beacon, that the position (CFG-23) is judged against the
// header's county on the front page's map (CFG-25; the drawing from the site's county shapes when the library is blocked), that only the public key goes to Beacon (CFG-9; answered from
// tests/data/configcheck-beacon-*.json), and that the page threw nothing. Screenshots at 1440 and 390 px.
// Needs Puppeteer and Chrome: PUPPETEER=<path to puppeteer> CHROME=/usr/bin/google-chrome
//   node scripts/check-configcheck-browser.mjs [--shots DIR]   (after exampleNational is built)
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync, mkdirSync } from "node:fs";
import { join, extname } from "node:path";
import { fileURLToPath } from "node:url";

// CC_ROOT: another built site to check (its public/); CC_HEADERS: a Cloudflare Pages _headers file whose `/*` headers go
// with every answer, so a site's own Content-Security-Policy and Permissions-Policy are in force as when it is live.
const ROOT = process.env.CC_ROOT ? join(process.env.CC_ROOT, "/") : fileURLToPath(new URL("../exampleNational/public/", import.meta.url));
const HEADERS = {};
if (process.env.CC_HEADERS) {
  let all = false;
  for (const line of readFileSync(process.env.CC_HEADERS, "utf8").split("\n")) {
    if (/^\S/.test(line)) all = line.trim() === "/*";
    else if (all && line.includes(":")) HEADERS[line.slice(0, line.indexOf(":")).trim()] = line.slice(line.indexOf(":") + 1).trim();
  }
  delete HEADERS["Strict-Transport-Security"];   // served over http here
}
const RULES = JSON.stringify(JSON.parse(readFileSync(new URL("../tests/data/node-rules-vectors.json", import.meta.url), "utf8")).rules);
// CFG-51: the channels the companion's quick setup offers in the county the runs pick (06): the site's own, from its
// data beside its public/, then the region's test channel.
const LAN = join(ROOT, "../data/lan/06.toml");
const OFFERED = [...(existsSync(LAN) ? [...readFileSync(LAN, "utf8").matchAll(/^\[\[channels\]\]\s*\n(?:(?!\[)[^\n]*\n)*?\s*name\s*=\s*"([^"]+)"/gm)].map((m) => m[1]) : []), "#test-se-jkp"];
const BEACON = "https://beacon.meshcoresverige.se/api/v1";
// CFG-25: the position's map is the front page's: its library from the site, its basemap from the tile host
// (exampleNational's params.map), the one other origin the page may ask. The tiles are fetched for real.
const TILES = new URL(readFileSync(new URL("../hugo.toml", import.meta.url), "utf8").match(/style_light = "([^"]+)"/)[1]).origin;
const KEY = "f415473dd701a5b949a039991c672fcf119c564799f0ade1e1b73150696f66a7";
const ID = "ce47fe54-bf1c-447e-ba25-1dd3e7f7a1e7";
const fixture = (f) => readFileSync(new URL(`../tests/data/configcheck-beacon-${f}.json`, import.meta.url), "utf8");
const BEACON_ANSWERS = { [`/nodes?pubkey=${KEY}`]: fixture("lookup"), [`/nodes/${ID}/neighbors`]: fixture("neighbors"),
  [`/nodes/${ID}/observations?limit=200`]: fixture("observations"), "/packets/d5d75effb7f48fc1": fixture("packet") };
const shots = process.argv.includes("--shots") ? process.argv[process.argv.indexOf("--shots") + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
const mod = await import(process.env.PUPPETEER || "puppeteer");
const puppeteer = mod.default || mod;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".geojson": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/data/node-rules.json") { res.writeHead(200, { ...HEADERS, "Content-Type": "application/json" }); res.end(RULES); return; }
  if (p.endsWith("/")) p += "index.html";
  const f = join(ROOT, p);
  if (!f.startsWith(ROOT) || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { ...HEADERS, "Content-Type": TYPES[extname(f)] || "application/octet-stream" });
  res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

// The fake repeater, installed before the page's scripts: a lou-23rc2 asarrc Observer on a Heltec V4.3 that
// breaks several guidelines. It answers as examples/simple_repeater/main.cpp does (echo, then "  -> reply";
// bare `region` and `neighbors` print several lines, the first after the reply marker: "  -> * F").
function fakeSerial() {
  const dev = { name: window.__ccName || "Torpa repeater", radio: "869.525,250.0,11,5", tx: 22, pathHash: 0, floodAdvert: 12, floodMax: 8, loop: "off", home: null, def: null,
    regions: [{ name: "*", parent: null }, { name: "se-sth", parent: null }], iata: window.__ccIata ?? "GOT", relay: "own", advert: window.__ccAdvert ?? 0 };
  const log = [], wire = [], probes = [];
  const OWNER = "0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0"; // the owner key: must never show
  window.__cc = { dev, log, wire, OWNER, probes };
  const tree = () => {
    const out = [];
    const walk = (parent, depth) => { for (const r of dev.regions.filter((x) => x.parent === parent)) { out.push(`${" ".repeat(depth)}${r.name}${r.name === dev.home ? "^" : ""} F`); walk(r.name, depth + 1); } };
    walk(null, 0);
    return out.join("\n") + "\n";
  };
  const put = (name, parent) => { if (!dev.regions.some((r) => r.name === name)) dev.regions.push({ name, parent }); };
  function answer(cmd) {
    log.push(cmd);
    const gets = { ver: window.__ccVer || "esp32s3-v1.19.0-lou-23rc2-asarrc-observer-915d25df (Build: 20 Dec 2026)", board: "Heltec V4.3 TFT", "get role": "> repeater",
      "get name": `> ${dev.name}`, "get lat": `> ${window.__ccPos?.lat ?? "0.0"}`, "get lon": `> ${window.__ccPos?.lon ?? "0.0"}`, "get public.key": "> F415473DD701A5B949A039991C672FCF119C564799F0ADE1E1B73150696F66A7", "get radio": `> ${dev.radio}`, "get tx": `> ${dev.tx}`, "get af": "> 1.0", "get flood.max.unscoped": `> ${dev.floodMax}`,
      "get flood.advert.interval": `> ${dev.floodAdvert}`, "get advert.interval": `> ${dev.advert}`, "get path.hash.mode": `> ${dev.pathHash}`, "get loop.detect": `> ${dev.loop}`, "get owner.info": "> ",
      "region beacon": " beacon every 0 min (0: off)", "get cmd": "> on, counter 0, no slot", "get cmd.pubkey": `> ${OWNER}`,
      "get relay": `> ${dev.relay}, forwarded 0`, "get mqtt.iata": `> ${dev.iata}`, "region home": ` home is ${dev.home || "*"}`,
      "region default": ` default scope is ${dev.def || "<null>"}`, advert: "OK - Advert sent", "region save": "OK", "region allowf *": "OK",
      // CONTENT-SV-39: a new Observer's slot 2, left on LetsMesh EU; the map's server in slot 1.
      "get mqtt1.preset": "> meshat.se", "get mqtt2.preset": "> analyzer-eu", "get mqtt3.preset": "> none", "get mqtt4.preset": "> none", "get mqtt5.preset": "> none", "get mqtt6.preset": "> none" };
    if (cmd in gets) return { reply: gets[cmd] };
    // CFG-32e: __ccConfig: the answers to `get config` and its pages, by command; a list: one answer a time, the last kept.
    const conf = window.__ccConfig?.[cmd];
    if (conf) return { reply: Array.isArray(conf) ? (conf.length > 1 ? conf.shift() : conf[0]) : conf };
    if (cmd === "region") return { text: tree() };
    if (cmd === "neighbors") return { reply: "AABBCCDD:3600:24\nEE00FF11:20000:-10" };
    if (cmd === "reboot") return { drop: true };
    let m;
    // CFG-26: the quick setup writes the position.
    if ((m = cmd.match(/^set (lat|lon) (-?\d+\.\d+)$/))) { window.__ccPos = { lat: "0.0", lon: "0.0", ...window.__ccPos, [m[1]]: m[2] }; return { reply: "OK" }; }
    if ((m = cmd.match(/^set (\S+) (.+)$/))) {
      const k = { name: "name", radio: "radio", tx: "tx", "path.hash.mode": "pathHash", "flood.advert.interval": "floodAdvert", "flood.max.unscoped": "floodMax", "loop.detect": "loop", "mqtt.iata": "iata", relay: "relay", "advert.interval": "advert" }[m[1]];
      if (!k) return { reply: `unknown config: ${m[1]}` };
      dev[k] = /^\d+$/.test(m[2]) ? Number(m[2]) : m[2];
      return { reply: m[1] === "radio" ? "OK - reboot to apply" : "OK" };
    }
    if ((m = cmd.match(/^region def (.+)$/))) {
      let parent = null;
      for (const tok of m[1].split(" ")) { const [name, back] = tok.split("|"); if (name !== "*") put(name, parent === "*" ? null : parent); parent = back ? (back === "*" ? null : back) : name; }
      return { reply: "OK" };
    }
    if ((m = cmd.match(/^region home (\S+)$/))) { dev.home = m[1]; return { reply: ` home is now ${m[1]}` }; }
    if ((m = cmd.match(/^region default (\S+)$/))) { dev.def = m[1]; put(m[1], null); return { reply: ` default scope is now ${m[1]}` }; }
    if (cmd.startsWith("get ")) return { reply: `??: ${cmd.slice(4)}` };
    return { reply: "Unknown command" };
  }
  const enc = new TextEncoder(), dec = new TextDecoder();
  const port = {
    getInfo: () => ({ usbVendorId: 0x303a, usbProductId: 0x1001 }),
    async open() {
      let ctrl, line = "";
      this.readable = new ReadableStream({ start(c) { ctrl = c; } });
      this.writable = new WritableStream({ write(chunk) {
        // CFG-29b: a companion on the port (__ccCompanion) answers the companion's frames and nothing else.
        if (window.__ccCompanion) { companion(new Uint8Array(chunk), (b) => setTimeout(() => { try { ctrl.enqueue(b); } catch { /* closed */ } }, 5)); return; }
        // A console keeps what it is sent until the line ends.
        line += dec.decode(chunk);
        if (!line.endsWith("\r")) return;
        const cmd = line.replace(/\r$/, "");
        line = "";
        // CFG-29b: the page's companion probe (APP_START) ended by the page: kept apart, not a command of the read.
        if (cmd.startsWith("<")) {
          probes.push(cmd);
          if (!window.__ccSilent) setTimeout(() => { try { ctrl.enqueue(enc.encode(cmd.replace(/[\x00-\x1f]/g, "") + "\r\n  -> Unknown command\r\n")); } catch { /* closed */ } }, 5);
          return;
        }
        if (window.__ccSilent) { log.push(cmd); return; } // a port held elsewhere, or a charge-only cable: no echo, no answer
        const a = answer(cmd);
        setTimeout(() => {
          try {
            ctrl.enqueue(enc.encode(cmd + "\r\n"));
            const out = a.text ? "  -> " + a.text.replace(/\n/g, "\r\n") : a.reply ? `  -> ${a.reply.replace(/\n/g, "\r\n")}\r\n` : "";
            if (out) ctrl.enqueue(enc.encode(out));
            wire.push([cmd, out]);
          } catch { /* closed */ }
        }, 5);
      } });
    },
    async close() {},
  };
  // CFG-29b/c: a companion: '<' len payload in, '>' len payload out. It answers as
  // examples/companion_radio/MyMesh.cpp builds its frames (the lines in assets/js/configcheck/companion/reader.js):
  // APP_START (after some boot text) SELF_INFO, DEVICE_QUERY DEVICE_INFO with a PIN, GET_CHANNEL every slot of 8
  // (a secret in each used one), GET_DEFAULT_FLOOD_SCOPE the lou answer, or ERR unsupported with __ccScopeOld.
  // __ccBoot: it restarted when the port opened and ignores frames for that many ms (an ESP32-S3 on native USB).
  const u32 = (n) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];
  const pad = (text, n) => { const b = [...enc.encode(text)].slice(0, n); return [...b, ...new Array(n - b.length).fill(0)]; };
  const SECRET = Array.from({ length: 16 }, (_, i) => 0xa0 + i), PIN = u32(123456);
  window.__cc.secrets = { channel: SECRET.map((b) => b.toString(16)).join(""), pin: PIN.map((b) => b.toString(16).padStart(2, "0")).join("") };
  // CFG-44: __ccCompChannels: other slots to start with.
  const CHANNELS = window.__ccCompChannels || ["Public", "#test-se-jkp", "", "#wardriving"];
  // CFG-29f: the settings it keeps (window.__cc.comp), changed by the writes Mend sends (companion/mend.js), as
  // MyMesh.cpp applies them to _prefs at once; __ccCompCr: it starts on another coding rate (a fault).
  const comp = { tx: 22, name: window.__ccCompName || "SE-JKP-Kompis", freq: 869618, bw: 62500, sf: 8, cr: window.__ccCompCr || 8, scope: "se-jkp", written: [],
    lat: 57782600, lon: 14161800, pathHash: 2, other: [1, 0, 0x15, 1] };
  // CFG-43: __ccCompFresh: as it comes from the flasher: named by its key, no position, no region, another radio, 1-byte path hash.
  if (window.__ccCompFresh) Object.assign(comp, { name: "01020304", tx: 14, lat: 0, lon: 0, scope: null, freq: 868100, bw: 250000, sf: 11, cr: 5, pathHash: 0 });
  window.__cc.comp = comp;
  window.__ccCompChannelsNow = () => CHANNELS.slice();
  const selfInfo = () => Uint8Array.from([5, 1, comp.tx, 30, ...Array.from({ length: 32 }, (_, i) => i + 1), ...u32(comp.lat), ...u32(comp.lon), ...comp.other,
    ...u32(comp.freq), ...u32(comp.bw), comp.sf, comp.cr, ...enc.encode(comp.name)]);
  const text = (b) => new TextDecoder().decode(Uint8Array.from(b.slice(0, b.indexOf(0) < 0 ? b.length : b.indexOf(0))));
  // CFG-31j: `ago`, the seconds since its last advert (0: none stored).
  const contact = (first, type, plen, name, ago = 0) => Uint8Array.from([3, ...Array.from({ length: 32 }, (_, i) => (first + i) & 0xff), type, 0, plen,
    ...new Array(64).fill(0), ...pad(name, 32), ...(ago ? u32(Math.floor(Date.now() / 1000) - ago) : [0, 0, 0, 0]), ...new Array(12).fill(0)]);
  // CFG-31j: LOUTEST twice, as on 2026-12-22: the key heard three hours ago and a stale one from three days back.
  const CONTACTS = [contact(0x7d, 2, 2, "SE-JKG-Lindby-7D7E"), contact(0xaa, 1, 0, "SE-JKG-LouHome-AA04"), contact(0x7a, 2, 0xff, "SE-JKG-LOUTEST", 3 * 86400),
    contact(0xf4, 2, 0xff, "SE-JKG-LOUTEST", 3 * 3600), contact(0x30, 3, 1, "Exempel BBS"), contact(0x01, 2, 1, "se-jkg-björkhult")];
  window.__ccContacts = CONTACTS;   // CFG-32: a scenario may lengthen a path (byte 35)
  // CFG-31h: the companion's queue, kept as the lou fork keeps it: a message leaves only when the app asks for the
  // next one, and APP_START starts that afresh. __ccMsg(text): a message from the chat contact LouHome.
  const queue = window.__ccQueue = [];
  let handed = false;
  window.__ccMsg = (text) => Uint8Array.from([0x10, 20, 0, 0, ...Array.from({ length: 6 }, (_, i) => 0xaa + i), 2, 0, ...u32(Math.floor(Date.now() / 1000)), ...enc.encode(text)]);
  function companionAnswer(p) {
    if (p[0] === 1) { handed = false; return [Uint8Array.of(0x83), selfInfo()]; }
    if ([8, 11, 12, 63, 14, 38, 61].includes(p[0])) {
      comp.written.push([...p].map((b) => b.toString(16).padStart(2, "0")).join(""));
      const v = new DataView(Uint8Array.from(p).buffer);
      if (p[0] === 8) comp.name = text([...p].slice(1));
      if (p[0] === 12) comp.tx = p[1];
      if (p[0] === 11) Object.assign(comp, { freq: v.getUint32(1, true), bw: v.getUint32(5, true), sf: p[9], cr: p[10] });
      if (p[0] === 63) comp.scope = text([...p].slice(1, 32));
      // CFG-43: the position (int32 x 1e6), sharing it (the other-params bytes), the path hash size.
      if (p[0] === 14) Object.assign(comp, { lat: v.getInt32(1, true), lon: v.getInt32(5, true) });
      if (p[0] === 38) comp.other = [p[4], p[3], p[2], p[1]];
      if (p[0] === 61) comp.pathHash = p[2];
      return [Uint8Array.of(0)];
    }
    // CFG-44: a channel into a slot (MyMesh.cpp:1762-1774), kept with its secret; 01 02 past the 8 slots.
    if (p[0] === 32) {
      comp.written.push([...p].map((b) => b.toString(16).padStart(2, "0")).join(""));
      if (p[1] >= 8) return [Uint8Array.of(1, 2)];
      CHANNELS[p[1]] = text([...p].slice(2, 34));
      return [Uint8Array.of(0)];
    }
    if (p[0] === 0x0a) {
      if (handed) { queue.shift(); handed = false; }
      if (queue.length) { handed = true; return [queue[0]]; }
      return [Uint8Array.of(0x0a)];
    }
    if (p[0] === 22) return [Uint8Array.from([13, 14, 175, 8, ...PIN, ...pad("3 Dec 2026", 12), ...pad("Heltec V4", 40), ...pad("v1.19.0", 20), 0, comp.pathHash])];
    if (p[0] === 31) return [p[1] >= 8 ? Uint8Array.of(1, 2) : Uint8Array.from([18, p[1], ...pad(CHANNELS[p[1]] || "", 32), ...(CHANNELS[p[1]] ? SECRET : new Array(16).fill(0))])];
    if (p[0] === 64) return [window.__ccScopeOld ? Uint8Array.of(1, 1) : comp.scope == null ? Uint8Array.of(28) : Uint8Array.from([28, ...pad(comp.scope, 31), ...new Array(16).fill(0xcc), 0])];
    // CFG-31c: GET_CONTACTS: three repeaters (one with no path), a room server and a chat contact.
    if (p[0] === 4) return [Uint8Array.of(2, CONTACTS.length, 0, 0, 0), ...CONTACTS, Uint8Array.of(4, 0, 0, 0, 0)];
    // CFG-31d: the clock (05 -> 09, __ccClockBehind seconds behind the browser's), the login (1A -> 06 SENT, then
    // the 85 push for the key's first 6 bytes: admin; a picked key it does not hold: 01 02) and the logout (1D -> 00).
    if (p[0] === 5) return [Uint8Array.from([9, ...u32(Math.floor(Date.now() / 1000) - (window.__ccClockBehind || 0))])];
    if (p[0] === 0x1a) {
      const c = CONTACTS.find((x) => x[0] === 3 && x[1] === p[1] && x[2] === p[2]);
      if (!c) return [Uint8Array.of(1, 2)];
      const flood = c[35] === 0xff;
      // CFG-49: __ccLoseLogin: how many logins get no answer.
      window.__cc.logins = (window.__cc.logins || 0) + 1;
      if (window.__ccLoseLogin > 0) { window.__ccLoseLogin--; return [Uint8Array.from([6, flood ? 1 : 0, 1, 2, 3, 4, ...u32(400)])]; }
      c[35] = flood ? 1 : c[35];   // CFG-31e: a flooded login teaches the companion the path back (1 hop)
      return [Uint8Array.from([6, flood ? 1 : 0, 1, 2, 3, 4, ...u32(400)]), Uint8Array.from([0x85, 1, ...p.slice(1, 7), 0, 0, 0, 0])];
    }
    // CFG-31e: a CLI text (02 01 00 ts prefix text) to the logged-in repeater: 06 SENT direct, then the console's
    // answer (the fake repeater above, the `NN|` tag reflected) as a CLI message in the queue and the 83 push.
    // __ccDuring: a chat message that arrives with the first command.
    if (p[0] === 2 && p[1] === 1) {
      let text = dec.decode(Uint8Array.from(p.slice(13))), tagged = "";   // over USB the payload is a plain array
      if (/^\d\d\|/.test(text)) { tagged = text.slice(0, 3); text = text.slice(3); }
      window.__cc.remote = (window.__cc.remote || 0) + 1;
      if (window.__ccDuring) { queue.push(window.__ccMsg(window.__ccDuring)); window.__ccDuring = null; }
      const a = answer(text);
      // CFG-31f: __ccLose: commands whose replies the mesh loses.
      if (window.__ccLose?.includes(text)) return [Uint8Array.from([6, 0, 5, 6, 7, 8, ...u32(400)])];
      // CFG-37: __ccLoseOnce: commands whose first reply only is lost (the page's one retry gets the second).
      if (window.__ccLoseOnce?.includes(text)) { window.__ccLoseOnce = window.__ccLoseOnce.filter((x) => x !== text); return [Uint8Array.from([6, 0, 5, 6, 7, 8, ...u32(400)])]; }
      const reply = enc.encode(tagged + (a.text ?? a.reply ?? ""));
      queue.push(Uint8Array.from([0x10, 30, 0, 0, ...p.slice(7, 13), 1, 1, ...u32(Math.floor(Date.now() / 1000)), ...reply]));
      return [Uint8Array.from([6, 0, 5, 6, 7, 8, ...u32(400)]), Uint8Array.of(0x83)];
    }
    if (p[0] === 0x1d) return [Uint8Array.of(0)];
    return [Uint8Array.of(1, 1)];
  }
  const framed = (p) => Uint8Array.from([0x3e, p.length & 0xff, p.length >> 8, ...p]);
  const born = Date.now();
  let cbuf = [];
  function companion(bytes, emit) {
    cbuf.push(...bytes);
    for (;;) {
      const s = cbuf.indexOf(0x3c);
      if (s < 0) { cbuf = []; return; }
      cbuf = cbuf.slice(s);
      if (cbuf.length < 3 || cbuf.length < 3 + (cbuf[1] | (cbuf[2] << 8))) return;
      const len = cbuf[1] | (cbuf[2] << 8), payload = cbuf.slice(3, 3 + len);
      cbuf = cbuf.slice(3 + len);
      probes.push(payload.map((b) => b.toString(16).padStart(2, "0")).join(""));
      if (window.__ccBoot && Date.now() - born < window.__ccBoot) { emit(enc.encode("ESP-ROM:esp32s3-20210327\r\n")); continue; }
      if (payload[0] === 1) emit(enc.encode("boot > ok\r\n"));
      for (const a of companionAnswer(payload)) emit(framed(a));
    }
  }
  // CFG-29a: a Bluetooth companion with the Nordic UART service, for the Bluetooth button.
  const NUS = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
  let notify = null;
  const tx = { addEventListener: (_, fn) => { notify = fn; }, removeEventListener: () => { notify = null; }, startNotifications: async () => {} };
  // __ccBleDrop: the device drops the link after that many writes and answers nothing more.
  const bleListeners = new Set();
  const rx = { writeValueWithResponse: async (b) => {
    probes.push("ble " + [...b].map((x) => x.toString(16).padStart(2, "0")).join(""));
    if (window.__ccBleDrop != null && probes.length > window.__ccBleDrop) { gatt.connected = false; window.__cc.bleDropped = true; for (const fn of bleListeners) fn(); return; }
    for (const a of companionAnswer(b)) setTimeout(() => notify?.({ target: { value: new DataView(a.slice().buffer) } }), 5);
  } };
  // __ccBleFail: the first connect fails as Chrome's does out of range (CFG-31j).
  const gatt = { connected: false, async connect() { if (window.__ccBleFail) { window.__ccBleFail = false; throw new DOMException("Connection Error: Connection attempt failed.", "NetworkError"); } this.connected = true; window.__cc.ble = (window.__cc.ble || 0) + 1; return { getPrimaryService: async () => ({ getCharacteristic: async (u) => (u === NUS.replace("0001", "0002") ? rx : tx) }) }; }, disconnect() { this.connected = false; window.__cc.bleGone = true; for (const fn of bleListeners) fn(); } };
  const bleDevice = { name: "MeshCore-Kompis", gatt, addEventListener: (_, fn) => bleListeners.add(fn), removeEventListener: (_, fn) => bleListeners.delete(fn) };
  if (window.__ccBluetooth) Object.defineProperty(navigator, "bluetooth", { value: { requestDevice: async () => bleDevice, ...(window.__ccBleOff ? { getAvailability: async () => false } : {}) } });
  Object.defineProperty(navigator, "serial", { value: { requestPort: async () => { if (window.__ccCancel) { window.__ccCancel = false; throw new DOMException("No port selected by the user.", "NotFoundError"); } return port; }, getPorts: async () => [port] } });
}

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
let fail = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) fail = 1; };
// CFG-28: what of steps 2 and 3 is on screen: step 2's parts by id (an element without one by its tag), whether
// step 3 and the corner hint show, and how many maps the report draws outside the quick setup.
const onScreen = (page) => page.evaluate(() => {
  const seen = (e) => !!e && e.checkVisibility();
  const step2 = [...document.getElementById("cc-report-step").children].filter((e) => e.tagName !== "LEGEND" && seen(e)).map((e) => e.id || e.tagName.toLowerCase());
  const maps = [...document.querySelectorAll("#cc-report-step .map, #cc-report-step svg[role=img]")].filter((e) => seen(e) && !e.closest("#cc-quick")).length;
  return { step2, step3: seen(document.getElementById("cc-mend-step")), jump: seen(document.getElementById("cc-jump")), maps };
});
const NEW_VIEW = '["cc-quick-notice","cc-identity","cc-quick"]';

// pos: the repeater's position as `get lat`/`get lon` answer it, or null for unset (0 and 0).
// noMap: the map library is blocked, so the drawing from the county shapes stands in (only the position is checked).
async function run(path, width, full, dark = false, lan = null, pos = null, noMap = false) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: 900, hasTouch: width < 500 });
  // The dark run also asks for reduced motion (CFG-20).
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }, { name: "prefers-reduced-motion", value: dark ? "reduce" : "no-preference" }]);
  const errors = [], foreign = [], beacon = [], shapes = [];
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    if (noMap && /maplibre-gl\.mjs$/.test(r.url())) { r.abort(); return; }
    if (!r.url().startsWith(BEACON)) { r.continue(); return; }
    const path = r.url().slice(BEACON.length);
    beacon.push(path);
    const body = BEACON_ANSWERS[path];
    r.respond(body ? { status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body }
      : { status: 404, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: '{"error":{"code":"not_found"}}' });
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  // /p/s.js is the analytics proxy, a Pages Function in production and not in the static build.
  page.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith("/p/s.js")) errors.push(`${r.status()} ${r.url()}`); });
  page.on("request", (r) => { if (!r.url().startsWith(base) && !r.url().startsWith("data:") && !r.url().startsWith(BEACON) && !r.url().startsWith(TILES)) foreign.push(r.url()); });
  page.on("request", (r) => { if (/se-lan[^/]*\.geojson$/.test(r.url())) shapes.push(r.url()); });
  if (pos) await page.evaluateOnNewDocument((p) => { window.__ccPos = p; }, pos);
  await page.evaluateOnNewDocument(fakeSerial);
  if (lan) await page.evaluateOnNewDocument((v) => { try { localStorage.setItem("lan", v); } catch { /* blocked */ } }, lan);
  await page.goto(base + path, { waitUntil: "networkidle0" });
  // A shot waits for the position's map, if there is one, to finish drawing its tiles.
  const shot = async (name, full = true) => {
    if (!shots) return;
    await page.evaluate(() => new Promise((done) => {
      const m = document.querySelector(".cc-livemap")?.mapInstance;
      if (!m) { done(); return; }
      // After a theme switch the style reloads: wait for the map to be idle again, at most 15 s.
      setTimeout(() => { setTimeout(done, 15000); m.once("idle", done); m.triggerRepaint(); }, 400);
    }));
    await page.screenshot({ path: join(shots, `cc-${width}-${name}.png`), fullPage: full });
  };
  // CFG-23: no read without a county in the header; the page offers the header's county modal.
  const gateState = () => page.evaluate(() => ({ lan: document.documentElement.getAttribute("data-lan"), need: !document.getElementById("cc-needlan").hidden,
    disabled: document.getElementById("cc-connect").disabled, text: document.getElementById("cc-needlan").textContent, same: window.__ccSamePage === true }));
  const pickCounty = async (v, open = () => page.evaluate(() => window.meshcoreLan.open())) => {
    await open();
    const opened = await page.waitForSelector("dialog.lan-modal[open]", { timeout: 5000 }).then(() => true).catch(() => false);
    if (opened) await page.click(`dialog.lan-modal button[data-lan="${v}"]`);
    await page.waitForFunction((x) => document.documentElement.getAttribute("data-lan") === x, { timeout: 5000 }, v).catch(() => {});
    return opened;
  };
  await page.evaluate(() => { window.__ccSamePage = true; });
  let g = await gateState();
  if (lan === "se") {
    ok(g.lan === "se" && g.need && g.disabled && /wardriving/.test(g.text), `${width}: header on Sweden: a county is asked for, and the read is off: ${JSON.stringify(g)}`);
    await page.$eval("#cc-needlan", (e) => e.scrollIntoView({ block: "center" }));
    await shot("0a-needlan", false);
    ok(await pickCounty("06", async () => { await page.click("#cc-lan-open"); }), `${width}: the page's button opens the header's county modal`);
    g = await gateState();
    ok(g.lan === "06" && !g.need && !g.disabled && g.same, `${width}: a county picked in the modal: the notice goes, the read is on, no reload: ${JSON.stringify(g)}`);
  } else ok(!g.need && !g.disabled, `${width}: a county in the header: no notice, the read is on`);
  await page.evaluate(() => { window.__ccCancel = true; });
  await page.click("#cc-connect");
  await page.waitForFunction(() => document.getElementById("cc-status").classList.contains("cc-bad"), { timeout: 10000 });
  ok(/Ingen port vald|No port chosen/.test(await page.$eval("#cc-status", (e) => e.textContent)), `${width}: a cancelled port pick says so in the page's language`);
  // CFG-11: a silent console gets `ver` and nothing more, and the page says why.
  await page.evaluate(() => { window.__ccSilent = true; });
  await page.click("#cc-connect");
  // CFG-29c: after `ver` the page asks APP_START again for 12 s, for a companion that restarted on open.
  await page.waitForFunction(() => document.getElementById("cc-status").classList.contains("cc-bad"), { timeout: 30000 });
  ok(JSON.stringify(await page.evaluate(() => window.__cc.log)) === '["ver"]', `${width}: a silent console gets ver and nothing more`);
  ok(!(await page.$eval("#cc-nover", (e) => e.hidden)) && (await page.$eval("#cc-report-step", (e) => e.hidden)), `${width}: the causes shown, no report`);
  await shot("0-silent");
  await page.evaluate(() => {
    window.__ccSilent = false; window.__cc.log.length = 0;
    // CFG-12: what the list looked like the first time it held more than `ver`.
    const list = document.getElementById("cc-progress");
    new MutationObserver((_, obs) => {
      if (list.children.length > 1) { window.__ccFirstList = [...list.children].map((li) => li.dataset.state); obs.disconnect(); }
    }).observe(list, { childList: true });
    // Each item's states in order, and how the bullet looked while it waited for the answer.
    window.__ccStates = {}; window.__ccSendingLook = null;
    new MutationObserver((muts) => {
      for (const m of muts) {
        const li = m.target; if (li.tagName !== "LI" || m.attributeName !== "data-state") continue;
        (window.__ccStates[li.dataset.key] ||= []).push(li.dataset.state);
        if (li.dataset.state === "sending" && !window.__ccSendingLook) { const b = getComputedStyle(li, "::before"); window.__ccSendingLook = { anim: b.animationName, bg: b.backgroundColor, still: matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off" }; }
      }
    }).observe(list, { subtree: true, attributes: true, attributeFilter: ["data-state"] });
  });
  await page.click("#cc-connect");
  await page.waitForFunction(() => !document.getElementById("cc-report-step").hidden && document.getElementById("cc-summary").textContent, { timeout: 30000 });
  ok(await page.$eval("#cc-nover", (e) => e.hidden), `${width}: the causes hidden once ver answers`);
  // CFG-29b: each USB connect tried the companion's APP_START first, then read the console; the page says Repeater.
  const probed = await page.evaluate(() => ({ probes: window.__cc.probes.length, device: document.getElementById("cc-device").textContent, shown: !document.getElementById("cc-device").hidden }));
  ok(probed.probes === 2 && probed.shown && /Repeater \(Torpa repeater\)$/.test(probed.device), `${width}: the companion probe once a connect, then the console; the page says Repeater and its name (CFG-35): ${JSON.stringify(probed)}`);
  const first = await page.evaluate(() => window.__ccFirstList);
  ok(first?.[0] === "ok" && first.length > 10 && first.slice(1).every((x) => x === "waiting" || x === "sending") && first.filter((x) => x === "sending").length <= 1, `${width}: after ver, the commands listed and waiting: ${first?.length}`);
  const states = await page.evaluate(() => window.__ccStates);
  const look = await page.evaluate(() => window.__ccSendingLook);
  ok(JSON.stringify(states.tx) === JSON.stringify(["sending", "ok"]) && JSON.stringify(states.ver?.slice(-1)) === '["ok"]', `${width}: a command goes waiting, sending, then its answer: ${JSON.stringify(states.tx)}`);
  ok(look && look.anim === (look.still ? "none" : "cc-pulse") && look.bg !== "rgba(0, 0, 0, 0)", `${width}: the bullet is yellow while it waits, pulsing unless motion is reduced: ${JSON.stringify(look)}`);
  const doneLook = await page.$$eval("#cc-progress li", (l) => Object.fromEntries(l.map((li) => [li.dataset.state, getComputedStyle(li, "::before").backgroundColor])));
  ok(doneLook.ok && doneLook.ok !== "rgba(0, 0, 0, 0)" && doneLook.ok !== look?.bg, `${width}: an answered command's bullet is filled in another colour: ${doneLook.ok}`);
  const items = await page.$$eval("#cc-progress li", (l) => l.map((li) => ({ cmd: li.querySelector("code").textContent, state: li.dataset.state, value: li.querySelector(".cc-pv").textContent })));
  const asked = await page.evaluate(() => window.__cc.log.slice());
  ok(JSON.stringify(items.map((i) => i.cmd)) === JSON.stringify(asked) && items.every((i) => i.state !== "waiting"), `${width}: every command sent is listed and ticked off`);
  const item = (cmd) => items.find((i) => i.cmd === cmd);
  ok(/22$/.test(item("get tx").value) && /Finns inte|Not in this/.test(item("get radio.rxgain").value) && /inte satt|not set|satt$|set$/.test(item("get cmd.pubkey").value) && !item("get cmd.pubkey").value.includes("0f1e"),
    `${width}: each with its value, the absent one and the key as set or not: ${item("get tx").value} / ${item("get radio.rxgain").value} / ${item("get cmd.pubkey").value}`);
  ok(await page.$eval("#cc-rows", (e) => e.querySelectorAll(".cc-row").length >= 14), `${width}: the report has a row a setting`);
  ok(await page.$eval('.cc-row[data-verdict="absent"]', (e) => !!e), `${width}: a setting not in this firmware is shown as such`);
  // CFG-26: with a position this node has one sign of being new (no home region), not two: no notice, no quick setup.
  // Without one it has two, and both show.
  const quickShown = await page.evaluate(() => [!document.getElementById("cc-quick").hidden, !document.getElementById("cc-quick-notice").hidden]);
  ok(JSON.stringify(quickShown) === JSON.stringify([!pos, !pos]), `${width}: the quick setup and its notice ${pos ? "hidden for a node that does not look new" : "shown for two signs"}: ${quickShown}`);
  // CFG-28: two signs: only the notice, the firmware box and the quick setup; the rest waits for a configuration.
  // Then the same repeater with a home region (one sign left, the position) is read again: the full report.
  if (!pos) {
    const v = await onScreen(page);
    ok(JSON.stringify(v.step2) === NEW_VIEW && !v.step3 && !v.jump && v.maps === 0, `${width}: a new repeater: only the notice, the firmware box and the quick setup: ${JSON.stringify(v)}`);
    await shot("1n-new");
    // Beacon's answer to the first read, put away with the rest, is let finish so the count below is the second read's.
    await page.waitForFunction(() => document.querySelectorAll("#cc-heard-body li").length === 7, { timeout: 10000 });
    beacon.length = 0;
    // A home region that names no county (se): no longer new, and the header's county is still the one judged by.
    await page.evaluate(() => { const { dev } = window.__cc; dev.home = "se"; dev.regions.push({ name: "se", parent: null }); window.__cc.log.length = 0; window.__cc.wire.length = 0; });
    await page.click("#cc-connect");
    await page.waitForFunction(() => window.__cc.log.length > 5 && document.getElementById("cc-quick").hidden && document.getElementById("cc-summary").textContent, { timeout: 30000 });
  }
  const all = await onScreen(page);
  ok(["cc-identity", "cc-summary", "cc-rules-date", "cc-rows"].every((id) => all.step2.includes(id)) && !all.step2.includes("cc-quick") && !all.step2.includes("cc-quick-notice") && all.step3,
    `${width}: a configured repeater: the full report and step 3: ${JSON.stringify(all)}`);
  const dropdowns = () => page.$$eval("#cc-rows .cc-row select", (l) => l.map((sel) => ({ key: sel.closest(".cc-row").dataset.key, current: sel.dataset.current ?? null,
    selectedOk: !sel.selectedOptions[0]?.disabled && sel.value !== sel.dataset.current, currentOff: [...sel.options].filter((o) => o.value === sel.dataset.current).every((o) => o.disabled),
    hasCurrent: [...sel.options].some((o) => o.value === sel.dataset.current) })));
  const dd = await dropdowns();
  ok(dd.length > 0 && dd.every((x) => x.selectedOk && x.currentOff), `${width}: no dropdown starts on, or offers, the value the repeater has: ${JSON.stringify(dd.map((x) => [x.key, x.current]))}`);
  // CONTENT-SV-37: an empty owner contact text is advice, under its own heading, and has no Mend control.
  const owner = await page.$eval('.cc-row[data-key="owner"]', (r) => ({ verdict: r.dataset.verdict, control: !!r.querySelector(".cc-control") }));
  ok(owner.verdict === "advice" && !owner.control, `${width}: the empty owner contact text is advice and never mended: ${JSON.stringify(owner)}`);
  ok(/: \*/.test(await page.$eval('.cc-row[data-key="regions"]', (e) => e.textContent)), `${width}: the root region * is read from the tree's first line`);
  // CFG-24: what the regions row says about a region beyond the guideline (se-sth): in the tooltip, not in the row.
  const regionsRow = () => page.$eval('.cc-row[data-key="regions"]', (r) => ({ verdict: r.dataset.verdict, info: r.querySelector('.cc-verdict .cc-sign.cc-info[aria-hidden="true"]')?.textContent || "",
    word: r.querySelector(".cc-verdict .cc-sr")?.textContent || "", tip: r.querySelector(".cc-verdict .cc-tiptext")?.textContent || "", notes: [...r.querySelectorAll(".cc-note")].map((n) => n.textContent).join(" "),
    tick: !!r.querySelector(".cc-control input"), colour: getComputedStyle(r.querySelector(".cc-sign") || r).backgroundColor,
    want: getComputedStyle(document.documentElement).getPropertyValue("--info").trim() }));
  const rr = await regionsRow();
  ok(rr.verdict === "advice" && /se-sth/.test(rr.tip) && /Utöver|Beyond/.test(rr.tip) && !/se-sth|Utöver|Beyond/.test(rr.notes),
    `${width}: regions missing and one beyond the guideline: advice, the extra one said in the tooltip, not the row: ${rr.verdict} "${rr.tip}" "${rr.notes}"`);
  // CONTENT-SV-39: where the Observer reports; LetsMesh EU in slot 2 as advice, with the command to turn it off, never ticked.
  const mq = await page.$eval('.cc-row[data-key="mqtt"]', (r) => ({ verdict: r.dataset.verdict, found: r.querySelector(".cc-found")?.textContent || "",
    notes: [...r.querySelectorAll(".cc-note")].map((n) => n.textContent).join(" "), tip: r.querySelector(".cc-verdict .cc-tiptext")?.textContent || "",
    tick: !!r.querySelector(".cc-control input") })).catch(() => null);
  ok(mq && mq.verdict === "advice" && /1: meshat\.se/.test(mq.found) && /2: analyzer-eu/.test(mq.found) && !/3:/.test(mq.found) && /set mqtt2\.preset none/.test(mq.notes) && /LetsMesh/.test(mq.tip) && !mq.tick,
    `${width}: the MQTT slots row: advice for slot 2, the command in the note, nothing to tick: ${JSON.stringify(mq)}`);
  // CFG-21, CFG-23: no home region, so the header's county is the county; the page has no picker of its own.
  const pre = await page.evaluate(() => ({ lan: document.documentElement.getAttribute("data-lan"), picker: !!document.getElementById("cc-county-select"), status: document.getElementById("cc-county-status").textContent,
    planned: document.getElementById("cc-commands").textContent, line: document.getElementById("cc-sitecounty").hidden }));
  const siteWant = lan === "14" ? ["Västra Götaland", "se-vgr"] : ["Jönköping", "se-jkp"];
  ok(!pre.picker && new RegExp(siteWant[0]).test(pre.status) && pre.planned.includes(`region home ${siteWant[1]}`) && pre.line, `${width}: the header's county is the county: ${pre.lan} ${pre.status}`);
  // CFG-23: the position in its own block, judged against the header's county, a map drawn from the site's shapes.
  const isSv = path.startsWith("/wizard");
  const posBox = () => page.$eval(".cc-posbox", (b) => ({ verdict: b.dataset.verdict, reason: b.dataset.reason, sign: b.querySelector(".cc-verdict .cc-sign")?.textContent || "",
    word: b.querySelector(".cc-verdict .cc-sr")?.textContent || "", tip: !!b.querySelector(".cc-verdict .cc-tip + .cc-tiptext[role=tooltip]"),
    paths: b.querySelectorAll("svg path").length, own: b.querySelectorAll("svg path.cc-own").length, dot: !!b.querySelector("svg circle.cc-dot"),
    label: (b.querySelector(".cc-livemap") || b.querySelector("svg"))?.getAttribute("aria-label") || "", live: !!b.querySelector(".cc-livemap"), note: b.querySelector(".cc-note")?.textContent || "", text: b.textContent,
    last: b.closest(".cc-group") === document.querySelector("#cc-rows > .cc-group:last-child"), row: !!b.closest(".cc-row") }));
  const SIGN = { ok: ["\u2705", isSv ? "Rätt" : "Right"], advice: ["\u26A0\uFE0F", isSv ? "Råd" : "Advice"] };
  const signed = (p) => p.sign === SIGN[p.verdict]?.[0] && p.word === SIGN[p.verdict]?.[1] && p.tip;
  // CFG-25: the front page's map, centred on the point with its pin, the header's county outlined; tiles from the tile host.
  const mapState = async () => {
    await page.waitForFunction(() => { const m = document.querySelector(".cc-livemap")?.mapInstance; return m && m.getLayer("region-line"); }, { timeout: 30000 }).catch(() => {});
    return page.evaluate(() => {
      const box = document.querySelector(".cc-livemap"), m = box?.mapInstance;
      if (!m) return { live: !!box };
      const c = m.getCenter(), pin = box.querySelector(".maplibregl-marker");
      const at = pin && m.project([c.lng, c.lat]), r = pin?.getBoundingClientRect(), cr = box.getBoundingClientRect();
      return { live: true, lat: c.lat, lon: c.lng, zoom: m.getZoom(), canvas: !!box.querySelector("canvas.maplibregl-canvas"), nav: !!box.querySelector(".maplibregl-ctrl-zoom-in"),
        pin: !!pin && [...pin.querySelectorAll("path")].some((x) => getComputedStyle(x).fill === "rgb(47, 138, 95)"), pinOffset: pin ? Math.round(Math.hypot(r.left + r.width / 2 - cr.left - at.x, r.bottom - cr.top - at.y)) : -1,
        outline: m.getLayer("region-line") && m.getSource("region-border") ? box.dataset.outline : "no layer",
        pan: m.dragPan.isEnabled() && m.scrollZoom.isEnabled(), width: Math.round(cr.width), height: Math.round(cr.height), svg: !!document.querySelector(".cc-posbox svg circle.cc-dot") };
    });
  };
  // The pin's tip against the point, in px: MapLibre's default pin draws its shadow about 9 px below the tip.
  const near = (a, b) => Math.abs(a - Number(b)) < 1e-4;
  const tileAsked = () => page.evaluate((h) => performance.getEntriesByType("resource").some((e) => e.name.startsWith(h)), TILES);
  let p = await posBox();
  ok(p.last && !p.row, `${width}: the position is its own block, after the name, not a table row`);
  if (noMap) {
    ok(p.verdict === "ok" && !p.live && p.paths === 21 && p.own === 1 && p.dot && /Jönköping/.test(p.label), `${width}: the map library blocked: the drawing from the county shapes stands in: ${p.paths} "${p.label}"`);
    ok(!errors.length, `${width}: no errors with the map library blocked: ${errors.join(" | ")}`);
    await page.close();
    return;
  }
  if (pos) {
    const ms = await mapState();
    ok(p.verdict === "ok" && p.reason === "inside" && signed(p) && /57[,.]7826/.test(p.text) && /Jönköping/.test(p.text) && /Jönköping/.test(p.label),
      `${width}: a position in the header's county is right: ${p.verdict} ${p.reason} "${p.label}"`);
    ok(ms.live && ms.canvas && ms.nav && ms.pin && ms.pinOffset <= 12 && near(ms.lat, pos.lat) && near(ms.lon, pos.lon) && ms.zoom === 12 && ms.outline === "06" && ms.pan && !ms.svg && await tileAsked(),
      `${width}: the front page's map, centred on the point at zoom 12, the pin on it, Jönköping outlined, pan and zoom on, basemap from ${TILES}: ${JSON.stringify(ms)}`);
  }
  else ok(p.verdict === "advice" && p.reason === "unset" && signed(p) && p.paths === 0 && !p.live && /set lat/.test(p.note) && /Not set|Inte satt/.test(p.text),
    `${width}: an unset position is advice with what to do, and no map: ${p.verdict} ${p.reason} "${p.note}"`);
  ok(shapes.length >= 1 && shapes.every((u) => u.startsWith(base)) && new Set(shapes).size === 1, `${width}: the county shapes come from the site, one file: ${[...new Set(shapes)].join(" ")}`);
  await page.$eval(".cc-posbox", (e) => e.scrollIntoView({ block: "center" }));
  await shot("2e-position", false);
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "light" : "dark" }]);
  await shot(`2e-position-${dark ? "light" : "dark"}`, false);
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }, { name: "prefers-reduced-motion", value: dark ? "reduce" : "no-preference" }]);
  await page.waitForFunction(() => document.querySelectorAll("#cc-heard-body li").length === 7, { timeout: 10000 });
  const heard = await page.$eval("#cc-heard-body", (e) => e.textContent);
  ok(/Rosenhult-99AC/.test(heard) && /LouHome-AA04/.test(heard) && /14,25 dB|14\.25 dB/.test(heard) && !/LOUTEST:/.test(heard), `${width}: Beacon's neighbours and the advert's hearings, its own observer left out`);
  ok(beacon.length === 4 && beacon.every((p) => Object.hasOwn(BEACON_ANSWERS, p)), `${width}: Beacon asked four times, with the public key only: ${beacon.join(" ")}`);
  await page.$eval("#cc-heard", (e) => e.scrollIntoView());
  await shot("1-report");
  if (lan !== "se") await pickCounty("06");
  await page.waitForFunction(() => document.getElementById("cc-commands").textContent.includes("region home se-jkp"));
  const sugg = await page.$(".cc-control .cc-small");
  if (sugg) await sugg.click();
  // CFG-19: the name in its own block, edited in a wide input with its byte count.
  const nameInput = async (text) => { await page.click("#cc-name", { clickCount: 3 }); await page.keyboard.press("Backspace"); await page.type("#cc-name", text); };
  ok(await page.$eval(".cc-namebox", (b) => !!b.querySelector(".cc-name-facts .cc-verdict") && b.querySelector("#cc-name").getBoundingClientRect().width > b.getBoundingClientRect().width * 0.8), `${width}: the name block has its facts, verdict and a wide input`);
  await nameInput("SE-JKP-Torpa kyrkbackens topp");
  ok(await page.$eval("#cc-name-bytes", (e) => e.dataset.fit === "no-position" && /^29 /.test(e.textContent)), `${width}: 29 bytes counted, too long for the position`);
  await nameInput("SE-JKP-Torpaås");
  ok(await page.$eval("#cc-name-bytes", (e) => e.dataset.fit === "ok" && /^15 /.test(e.textContent)), `${width}: å counted as two bytes: ${await page.$eval("#cc-name-bytes", (e) => e.textContent)}`);
  await page.$eval(".cc-namebox", (e) => e.scrollIntoView({ block: "center" }));
  await shot("2c-name", false);
  await shot("2-ticked");
  // CFG-20: the corner hint counts the ticked settings and takes the reader to step 3.
  await page.$eval("#cc-report-step", (e) => e.scrollIntoView({ block: "start", behavior: "instant" }));
  await page.waitForFunction(() => !document.getElementById("cc-jump").hidden, { timeout: 5000 }).catch(() => {});
  const ticks = () => page.$$eval(".cc-control input[type=checkbox]", (b) => b.filter((x) => x.checked).length);
  const jump = () => page.$eval("#cc-jump", (e) => ({ hidden: e.hidden, text: e.textContent, rect: e.getBoundingClientRect().toJSON(), pad: parseFloat(getComputedStyle(document.getElementById("config-check")).paddingBottom) }));
  let j = await jump();
  const n0 = await ticks();
  ok(!j.hidden && j.text.startsWith(`${n0} `) && /↓/.test(j.text), `${width}: the hint shows ${n0} ticked: ${j.text}`);
  ok(j.rect.right <= width && j.rect.bottom <= 900 && j.rect.height < 70 && j.rect.width < width * 0.75 && j.pad >= j.rect.height, `${width}: the hint sits in the corner, and the page has room below for it`);
  ok(await page.$eval("#cc-jump", (e) => { const c = getComputedStyle(e); return c.color !== c.backgroundColor; }), `${width}: the hint's text stands out from its background`);
  await shot("2d-jump", false);
  await page.click(".cc-row[data-key=iata] .cc-control input[type=checkbox]");
  j = await jump();
  ok(j.text.startsWith(`${n0 - 1} `), `${width}: unticking one counts down: ${j.text}`);
  await page.click(".cc-row[data-key=iata] .cc-control input[type=checkbox]");
  const jumped = await page.evaluate(() => { const y = scrollY; document.getElementById("cc-jump").click(); return { before: y, after: scrollY }; });
  ok(dark ? jumped.after !== jumped.before : jumped.after === jumped.before, `${width}: the scroll is ${dark ? "instant with reduced motion" : "eased, not a jump"}: ${jumped.before} -> ${jumped.after}`);
  await page.waitForFunction(() => { const r = document.getElementById("cc-mend-step").getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }, { timeout: 5000 });
  await page.waitForFunction(() => document.getElementById("cc-jump").hidden, { timeout: 5000 }).catch(() => {});
  ok(await page.$eval("#cc-jump", (e) => e.hidden), `${width}: step 3 on screen, the hint hides`);
  const planned = await page.$eval("#cc-commands", (e) => e.textContent.split("\n"));
  ok(planned.includes("set mqtt.iata JKG") && planned.includes("set name SE-JKP-Torpaås") && planned.includes("set path.hash.mode 2") && planned.includes("set radio 869.618,62.5,8,8"), `${width}: faults ticked: ${planned.join(" | ")}`);
  ok(!planned.some((l) => l.startsWith("set flood.advert.interval")), `${width}: advice not ticked`);
  ok(await page.$eval("#cc-warn", (e) => e.children.length === 3), `${width}: warnings for the radio, the IATA and the restart`);
  const faults = await page.$$eval('.cc-row[data-verdict="fault"] .cc-verdict', (v) => v.map((x) => [(x.querySelector(".cc-tip") || x).textContent, x.querySelector(".cc-sign")]));
  ok(faults.length > 0 && faults.every(([text, sign]) => !sign && text === (path.startsWith("/wizard") ? "Fel" : "Fault")), `${width}: a fault stays a word`);
  // An unset repeater given a position by hand (in Göteborg) before Mend: the read-back judges it.
  if (!pos) await page.evaluate(() => { window.__ccPos = { lat: "57.70890", lon: "11.97460" }; });
  // CFG-39: the hint's eased scroll may still run here (it timed out once in CI): a click is aimed at where the button
  // was, so wait until the page has stopped moving and the button is on.
  await page.waitForFunction(() => new Promise((done) => {
    let y = scrollY, still = 0;
    const tick = () => { still = scrollY === y ? still + 1 : 0; y = scrollY; if (still >= 6) done(!document.getElementById("cc-send").disabled); else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }), { timeout: 10000 });
  await page.click("#cc-send");
  await page.waitForFunction(() => !document.getElementById("cc-compare").hidden, { timeout: 30000 });
  if (!pos) {
    // Västra Götaland is not in the example site's county list, so it is chosen as the header's list would.
    await page.evaluate(() => window.meshcoreLan.set("14"));
    await page.waitForFunction(() => document.documentElement.getAttribute("data-lan") === "14", { timeout: 5000 });
    p = await posBox();
    const ms = await mapState();
    ok(p.verdict === "ok" && p.reason === "inside" && signed(p) && /Västra Götaland/.test(p.label), `${width}: read back with a position in the header's county: right: ${p.verdict} "${p.label}"`);
    ok(ms.live && ms.canvas && ms.pin && ms.pinOffset <= 12 && near(ms.lat, "57.70890") && near(ms.lon, "11.97460") && ms.outline === "14" && !ms.svg && await tileAsked(),
      `${width}: the map appears once the position is read, on the point, Västra Götaland outlined: ${JSON.stringify(ms)}`);
    await page.$eval(".cc-posbox", (e) => e.scrollIntoView({ block: "center" }));
    await shot("3b-position", false);
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
    await shot("3b-position-light", false);
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }, { name: "prefers-reduced-motion", value: "reduce" }]);
  }
  const dev = await page.evaluate(() => window.__cc.dev);
  ok(dev.pathHash === 2 && dev.iata === "JKG" && dev.home === "se-jkp" && dev.radio === "869.618,62.5,8,8" && dev.name === "SE-JKP-Torpaås", `${width}: Mend wrote the ticked settings, the edited name too`);
  ok(await page.$eval("#cc-compare-body", (e) => e.children.length >= 5), `${width}: before and after shown`);
  const ri = await regionsRow();
  const hex = (c) => { const m = c.match(/\d+/g); return m ? "#" + m.slice(0, 3).map((x) => Number(x).toString(16).padStart(2, "0")).join("") : c; };
  ok(ri.verdict === "note" && ri.info === "i" && ri.word === (isSv ? "Information" : "Information") && hex(ri.colour) === ri.want.toLowerCase() && /se-sth/.test(ri.tip) && /Utöver|Beyond/.test(ri.tip)
    && /regioner som finns|regions in its list/.test(ri.tip) && !ri.notes && !ri.tick,
    `${width}: after Mend only se-sth is beyond the guideline: a blue i, named Information, the list and the rule in the tooltip, no Mend: ${JSON.stringify(ri)}`);
  const counted = await page.evaluate(() => ({ text: document.getElementById("cc-summary").textContent, advice: document.querySelectorAll('#cc-rows [data-verdict="advice"]').length }));
  ok(new RegExp(`(Råd|Advice): ${counted.advice}\\.`).test(counted.text) || (!counted.advice && /Allt|Everything/.test(counted.text)), `${width}: the information is not counted as advice: "${counted.text}" (${counted.advice} advice shown)`);
  if (width >= 500) { await page.$eval('.cc-row[data-key="regions"]', (e) => e.scrollIntoView({ block: "center" })); await page.hover('.cc-row[data-key="regions"] .cc-tip'); await shot("3c-info-tip", false); await page.mouse.move(5, 5); }
  else { await page.$eval('.cc-row[data-key="regions"]', (e) => e.scrollIntoView({ block: "center" })); await page.tap('.cc-row[data-key="regions"] .cc-tip'); await shot("3c-info-tip", false); await page.tap("h1"); }
  const ddAfter = await dropdowns();
  ok(ddAfter.some((x) => x.hasCurrent) && ddAfter.every((x) => x.selectedOk && x.currentOff), `${width}: after Mend, a dropdown holding the repeater's value shows it disabled and starts on another: ${JSON.stringify(ddAfter.map((x) => [x.key, x.current, x.hasCurrent]))}`);
  // CFG-18: every judged or shown-only verdict has its rule as a tip, by hover, keyboard and tap.
  const tips = await page.$$eval(".cc-row", (rows) => rows.map((r) => [r.dataset.verdict, !!r.querySelector(".cc-verdict .cc-tip + .cc-tiptext[role=tooltip]")]));
  ok(tips.length && tips.every(([v, has]) => has === ["ok", "fault", "advice", "info", "note"].includes(v)), `${width}: a tip on every verdict that has a rule`);
  const sv2 = path.startsWith("/wizard");
  ok((await page.$$(`aria/${sv2 ? "Rätt" : "Right"}[role="button"]`)).length > 0 && (await page.$$(`aria/${sv2 ? "Råd" : "Advice"}[role="button"]`)).length > 0, `${width}: the signs' buttons are named by their words`);
  const tipSel = '.cc-row[data-key="floodMax"] .cc-tip';
  const shown = () => page.$eval(tipSel, (b) => getComputedStyle(b.nextElementSibling).display !== "none");
  await page.$eval(tipSel, (b) => b.scrollIntoView({ block: "center" }));
  const tipText = await page.$eval(tipSel, (b) => b.nextElementSibling.textContent);
  ok(/hopp|hops/.test(tipText), `${width}: the flood limit's tip says why: ${tipText}`);
  if (width >= 500) {
    await page.hover(tipSel);
    ok(await shown(), `${width}: hover shows the tip`);
    await page.mouse.move(5, 5);
    ok(!(await shown()), `${width}: leaving hides it`);
  } else {
    await page.tap(tipSel);
    ok(await shown() && (await page.$eval(tipSel, (b) => b.getAttribute("aria-expanded"))) === "true", `${width}: a tap shows the tip`);
    await page.$eval(tipSel, (b) => b.nextElementSibling.getBoundingClientRect().left >= 0 && b.nextElementSibling.getBoundingClientRect().right <= innerWidth) || ok(false, `${width}: the tip fits the screen`);
    await shot("2b-tip", false);
    await page.tap("h1");
    ok(!(await shown()), `${width}: a tap elsewhere hides it`);
  }
  await page.$eval(tipSel, (b) => {
    const all = [...document.querySelectorAll("button, input, select, a[href]")].filter((e) => e.offsetParent && !e.disabled);
    all[all.indexOf(b) - 1].focus();
  });
  await page.keyboard.press("Tab");
  ok(await page.$eval(tipSel, (b) => b === document.activeElement) && await shown(), `${width}: Tab to the verdict shows the tip`);
  if (width >= 500) await shot("2b-tip", false);
  await page.keyboard.press("Escape");
  ok(!(await shown()), `${width}: Escape hides it`);
  await page.keyboard.press("Tab");
  // CFG-21: the repeater now says Jönköpings län; a line only when the site's county differs.
  const line = () => page.$eval("#cc-sitecounty", (e) => (e.hidden ? "" : e.textContent));
  if (lan === "14") ok(/Jönköpings län \(se-jkp\).*Västra Götalands län/.test(await line()), `${width}: the repeater's county and the site's differ, said once: ${await line()}`);
  else {
    ok(!(await line()), `${width}: site on "se", no line`);
    const setLan = (v) => page.evaluate((x) => { document.documentElement.setAttribute("data-lan", x); document.dispatchEvent(new CustomEvent("lan:change", { detail: { lan: x } })); }, v);
    await setLan("06");
    ok(!(await line()), `${width}: site on the repeater's own county, no line`);
    p = await posBox();
    const m06 = await mapState();
    ok(p.verdict === "ok" && m06.outline === "06" && /Jönköping/.test(p.label), `${width}: header on the position's county: right, that county outlined on the map: ${p.verdict} ${m06.outline} "${p.label}"`);
    await setLan("14");
    ok(/Jönköpings län \(se-jkp\).*Västra Götalands län/.test(await line()), `${width}: site switched to another county, the line appears`);
    p = await posBox();
    const m14 = await mapState();
    ok(p.verdict === "advice" && p.reason === "outside" && signed(p) && /Jönköpings län.*Västra Götalands län/.test(p.note) && m14.outline === "14" && near(m14.lat, pos.lat) && m14.pin,
      `${width}: header on another county: advice naming the county it is in, that county outlined, the map still on the point: "${p.note}" ${m14.outline}`);
    await page.$eval(".cc-posbox", (e) => e.scrollIntoView({ block: "center" }));
    await shot("2f-position-outside", false);
    await setLan("se");
    g = await gateState();
    ok(g.need && g.disabled, `${width}: header back on Sweden: the notice is back and the read is off`);
  }
  // CFG-13: after Mend the tree marks se-jkp, so the read-back takes the home region from it.
  const homeItem = await page.$eval('#cc-progress li[data-key="home"]', (li) => li.textContent);
  ok(/se-jkp \((följer av|follows from) /.test(homeItem) && !(await page.evaluate(() => window.__cc.log.slice(window.__cc.log.lastIndexOf("ver")).includes("region home"))),
    `${width}: the home region follows from the tree and is not asked: ${homeItem}`);
  // CFG-16: a sign for right and advice, the word as the accessible name; a fault stays a word.
  const verdicts = await page.$$eval(".cc-row", (rows) => rows.map((r) => {
    const v = r.querySelector(".cc-verdict");
    return { verdict: r.dataset.verdict, sign: v.querySelector('.cc-sign[aria-hidden="true"]')?.textContent || "", word: v.querySelector(".cc-sr")?.textContent || "", text: v.textContent };
  }));
  const sv = path.startsWith("/wizard");
  const want = { ok: ["\u2705", sv ? "Rätt" : "Right"], advice: ["\u26A0\uFE0F", sv ? "Råd" : "Advice"] };
  ok(["ok", "advice"].every((k) => verdicts.some((v) => v.verdict === k)) && verdicts.filter((v) => want[v.verdict]).every((v) => v.sign === want[v.verdict][0] && v.word === want[v.verdict][1]),
    `${width}: right and advice shown as signs, named by their words`);
  ok(await page.$$eval(".cc-control .wz-check span", (s) => s.some((x) => x.textContent === "Uppdatera" || x.textContent === "Update")), `${width}: "Uppdatera" in place of "Ändra"`);
  await shot("3-mended");
  if (full) {
    await page.click("#cc-restart");
    await page.waitForFunction(() => !document.getElementById("cc-advert-box").hidden, { timeout: 30000 });
    ok(!(await page.evaluate(() => window.__cc.log.includes("advert"))), `${width}: no advert before it is confirmed`);
    await page.click("#cc-advert");
    await shot("4-confirm");
    await page.click("#cc-advert-yes");
    await page.waitForFunction(() => document.getElementById("cc-advert-status").textContent);
    await page.click("#cc-neighbours");
    await page.waitForFunction(() => document.getElementById("cc-neighbours-list").children.length === 2, { timeout: 10000 });
    await shot("5-after");
  }
  // CFG-14: the raw log is the exchange as sent and received, in order, the owner key replaced.
  const raw = await page.evaluate(() => {
    const { wire, OWNER } = window.__cc;
    const want = wire.map(([cmd, out]) => {
      const text = out.replace(/\r/g, "").replace(/\n+$/, "");
      return `> ${cmd}${text ? `\n${text}` : ""}`.replace(OWNER, `[${document.documentElement.lang.startsWith("sv") ? "dold" : "hidden"}]`);
    }).join("\n");
    return { want, got: document.getElementById("cc-raw-log").textContent, owner: OWNER };
  });
  ok(raw.got === raw.want && raw.got.includes("> get cmd.pubkey") && raw.got.includes("> set path.hash.mode 2"), `${width}: the raw log matches what was sent and answered`);
  ok(!raw.got.includes(raw.owner) && !(await page.content()).includes(raw.owner), `${width}: the owner key is nowhere on the page`);
  if (width === 1440) { await page.$eval("#cc-raw", (d) => { d.open = true; d.scrollIntoView(); }); await shot("6-raw"); }
  const log = await page.evaluate(() => window.__cc.log);
  ok(log.filter((c) => c === "advert").length === (full ? 1 : 0), `${width}: adverts sent: ${log.filter((c) => c === "advert").length}`);
  const never = /prv\.key|password|^set (lat|lon)|wifi|mqtt\d|cmd\.pubkey|^set cmd|erase|^set role/;
  ok(!log.some((c) => !c.startsWith("get ") && never.test(c)), `${width}: nothing from the never-list was sent`);
  ok(!foreign.length, `${width}: no other origin asked: ${foreign.join(" ")}`);
  ok(!beacon.some((p) => /name|Torpa|869|GOT/i.test(decodeURIComponent(p))), `${width}: nothing else about the node went to Beacon`);
  ok(!errors.length, `${width}: no errors: ${errors.join(" | ")}`);
  await page.close();
}

// CFG-26: a fresh repeater (a build's default name, 0,0, no home region): the notice, the quick setup, its map
// click (number fields with the map library blocked), one confirmed batch, the read-back.
// CFG-40/41/42: the fake is a factory-reset Observer: no IATA ("> "), the zero-hop advert every 2 minutes. `noIata`: the
// site knows no code for the header's county (the rule set's county 06 without one): the confirm says MQTT stays off.
async function runFresh(width, dark, en, noMap = false, noIata = false) {
  const tag = `${width} new${noMap ? " no map" : ""}${noIata ? " no iata" : ""}`;
  const page = await browser.newPage();
  await page.setViewport({ width, height: 900, hasTouch: width < 500 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }, { name: "prefers-reduced-motion", value: dark ? "reduce" : "no-preference" }]);
  const errors = [], foreign = [];
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    if (noMap && /maplibre-gl\.mjs$/.test(r.url())) { r.abort(); return; }
    if (r.url().startsWith(BEACON)) { r.respond({ status: 404, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: '{"error":{"code":"not_found"}}' }); return; }
    if (noIata && r.url() === `${base}/data/node-rules.json`) { const x = JSON.parse(RULES); x.counties["06"].iata = ""; r.respond({ status: 200, contentType: "application/json", body: JSON.stringify(x) }); return; }
    if (!r.url().startsWith(base) && !r.url().startsWith("data:") && !r.url().startsWith(TILES)) foreign.push(r.url());
    r.continue();
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith("/p/s.js") && !r.url().startsWith(BEACON)) errors.push(`${r.status()} ${r.url()}`); });
  await page.evaluateOnNewDocument(() => { window.__ccName = "Heltec Repeater"; window.__ccIata = ""; window.__ccAdvert = 2; });
  await page.evaluateOnNewDocument(fakeSerial);
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem("lan", "06"); } catch { /* blocked */ } });
  await page.goto(base + (en ? "/en/wizard/config-check/" : "/wizard/konfigkoll/"), { waitUntil: "networkidle0" });
  const shot = async (name) => {
    if (!shots) return;
    await page.evaluate(() => new Promise((done) => {
      const m = document.getElementById("cc-quick-map")?.mapInstance;
      if (!m || document.getElementById("cc-quick").hidden) { done(); return; }
      setTimeout(() => { setTimeout(done, 15000); m.once("idle", done); m.triggerRepaint(); }, 400);
    }));
    await page.screenshot({ path: join(shots, `cc-${width}-${dark ? "dark" : "light"}-new${noMap ? "-nomap" : ""}-${name}.png`), fullPage: true });
  };
  await page.click("#cc-connect");
  await page.waitForFunction(() => !document.getElementById("cc-report-step").hidden, { timeout: 30000 });
  // Long words carry soft hyphens (scripts/long-words.sh): read the text without them.
  const q = await page.evaluate(() => ({ notice: !document.getElementById("cc-quick-notice").hidden, noticeText: document.getElementById("cc-quick-notice").textContent.replace(/\u00ad/g, ""),
    block: !document.getElementById("cc-quick").hidden, head: document.getElementById("cc-quick-head").textContent.replace(/\u00ad/g, ""), why: document.getElementById("cc-quick-why").textContent,
    name: document.getElementById("cc-quick-name").value, go: document.getElementById("cc-quick-go").disabled,
    first: Boolean(document.getElementById("cc-quick-notice").compareDocumentPosition(document.getElementById("cc-identity")) & Node.DOCUMENT_POSITION_FOLLOWING),
    above: Boolean(document.getElementById("cc-quick").compareDocumentPosition(document.getElementById("cc-rows")) & Node.DOCUMENT_POSITION_FOLLOWING) }));
  const head = en ? "Quick setup" : "Snabbkonfiguration";
  ok(q.notice && q.noticeText.includes(head) && q.first, `${tag}: the notice at the top of the report names the block: ${q.noticeText.trim()}`);
  ok(q.block && q.head === head && q.above, `${tag}: the block, above the report's rows`);
  ok(/Heltec Repeater/.test(q.why) && q.why.split(",").length === 3, `${tag}: the three signs said: ${q.why}`);
  ok(q.name === "SE-JKP-" && q.go, `${tag}: the name starts with the county's pattern, the place empty; nothing to send yet`);
  // CFG-41: the empty IATA was read: not set, not "could not be read".
  const iataRead = await page.$eval('#cc-progress li[data-key="iata"]', (li) => ({ state: li.dataset.state, text: li.textContent }));
  ok(iataRead.state === "ok" && iataRead.text.includes(en ? "Not set" : "Inte satt"), `${tag}: an empty IATA is read as not set: ${JSON.stringify(iataRead)}`);
  const v = await onScreen(page);
  ok(JSON.stringify(v.step2) === NEW_VIEW && !v.step3 && !v.jump && v.maps === 0, `${tag}: only the notice, the firmware box and the quick setup: ${JSON.stringify(v)}`);
  if (!noMap) await page.waitForSelector('#cc-quick-map[data-ready="true"]', { timeout: 20000 });
  await shot("1-block");
  await page.click("#cc-quick-jump");
  ok(await page.evaluate(() => document.activeElement?.id === "cc-quick-name"), `${tag}: the notice's button takes the reader to the block's name field`);
  await page.keyboard.press("End");
  await page.keyboard.type("Torpa");
  let want;
  if (noMap) {
    await page.waitForFunction(() => !document.getElementById("cc-quick-fields").hidden, { timeout: 10000 });
    ok(await page.$eval("#cc-quick-map-fig", (e) => e.hidden), `${tag}: the map library blocked: number fields instead of the map`);
    await page.type("#cc-quick-lat", "57,78260");
    await page.type("#cc-quick-lon", "14.16180");
    want = { lat: 57.7826, lon: 14.1618 };
  } else {
    await page.waitForSelector('#cc-quick-map[data-ready="true"]', { timeout: 20000 });
    await page.$eval("#cc-quick-map", (e) => e.scrollIntoView({ block: "center" }));
    const at = await page.$eval("#cc-quick-map canvas", (c) => { const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    want = await page.$eval("#cc-quick-map", (e, p) => { const r = e.getBoundingClientRect(); const ll = e.mapInstance.unproject([p.x - r.x, p.y - r.y]); return { lat: ll.lat, lon: ll.lng }; }, at);
    await page.mouse.click(at.x, at.y);
    await page.waitForFunction(() => document.querySelector("#cc-quick-where dl"), { timeout: 5000 });
    ok(await page.$eval("#cc-quick-map", (e) => !!e.querySelector(".maplibregl-marker")), `${tag}: a click on the map puts the pin there`);
  }
  const where = await page.$eval("#cc-quick-where", (e) => ({ text: e.textContent, verdict: e.dataset.verdict }));
  // A click lands within a pixel of where it was aimed: at the county's zoom that is under 0.02 degrees.
  const near = (a, b) => Math.abs(a - b) < (noMap ? 0.000001 : 0.02);
  const shown = where.text.match(/(\d+[,.]\d+)/g)?.map((x) => Number(x.replace(",", "."))) || [];
  ok(shown.length >= 2 && near(shown[0], want.lat) && near(shown[1], want.lon), `${tag}: the coordinates shown, where the click was: ${where.text} ${JSON.stringify(want)}`);
  ok(where.verdict === "ok" && /Jönköping/.test(where.text), `${tag}: the county check says the point is in the header's county: ${where.verdict} ${where.text}`);
  ok(!(await page.$eval("#cc-quick-go", (b) => b.disabled)), `${tag}: a name and a place: the button is on`);
  await page.click("#cc-quick-go");
  const cmds = (await page.$eval("#cc-quick-commands", (e) => e.textContent)).split("\n");
  const lat = shown[0].toFixed(5), lon = shown[1].toFixed(5);
  ok(!(await page.$eval("#cc-quick-confirm", (e) => e.hidden)) && ["set name SE-JKP-Torpa", `set lat ${lat}`, `set lon ${lon}`, "region home se-jkp", "region default se", "set radio 869.618,62.5,8,8", "set path.hash.mode 2", "set tx 16"].every((l) => cmds.includes(l)),
    `${tag}: the confirm lists the batch: ${cmds.join(" | ")}`);
  // CFG-40: the Observer's map code from the header's county, or, where the site knows none, the plain note; CFG-42: the
  // zero-hop advert off.
  const warns = await page.$eval("#cc-quick-warn", (e) => e.textContent);
  const noCode = en ? "MQTT stays off until it is set" : "MQTT förblir avstängt tills den är satt";
  ok(noIata ? !cmds.some((l) => /mqtt/.test(l)) && warns.includes(noCode) : cmds.includes("set mqtt.iata JKG") && !warns.includes(noCode),
    `${tag}: ${noIata ? "no mqtt line, MQTT said to stay off" : "set mqtt.iata JKG, no note"}: ${warns}`);
  ok(cmds.includes("set advert.interval 0"), `${tag}: the zero-hop advert turned off`);
  if (noIata) { ok(!errors.length, `${tag}: no errors: ${errors.join(" | ")}`); await page.close(); return; }
  ok(!(await page.evaluate(() => window.__cc.log.some((c) => !c.startsWith("get ") && !["ver", "board", "clock", "region", "region home", "region default", "region beacon"].includes(c)))), `${tag}: nothing sent before the confirm`);
  await shot("2-confirm");
  await page.click("#cc-quick-yes");
  await page.waitForFunction(() => !document.getElementById("cc-after-step").hidden, { timeout: 30000 });
  const dev = await page.evaluate(() => ({ ...window.__cc.dev, pos: window.__ccPos }));
  ok(dev.name === "SE-JKP-Torpa" && dev.home === "se-jkp" && dev.radio === "869.618,62.5,8,8" && dev.tx === 16 && dev.iata === "JKG" && dev.advert === 0 && dev.pos?.lat === lat && dev.pos?.lon === lon, `${tag}: the batch written: ${JSON.stringify(dev)}`);
  const after = await page.evaluate(() => ({ block: document.getElementById("cc-quick").hidden, notice: document.getElementById("cc-quick-notice").hidden,
    compare: document.getElementById("cc-compare-body").textContent, rows: document.getElementById("cc-compare-body").children.length,
    reread: window.__cc.log.filter((c) => c === "ver").length }));
  ok(after.reread === 2 && after.block && after.notice, `${tag}: read back; the node no longer looks new, block and notice gone`);
  const full = await onScreen(page);
  ok(["cc-identity", "cc-summary", "cc-rules-date", "cc-rows"].every((id) => full.step2.includes(id)) && full.step3 && full.maps === 1,
    `${tag}: read back configured: the full report, step 3 and the position's map: ${JSON.stringify(full)}`);
  ok(after.rows >= 5 && /SE-JKP-Torpa/.test(after.compare) && after.compare.replace(/,/g, ".").includes(lat.slice(0, 5)), `${tag}: before and after, the name and the position among them: ${after.compare}`);
  await shot("3-done");
  const log = await page.evaluate(() => window.__cc.log);
  const never = /prv\.key|password|wifi|mqtt\d|cmd\.pubkey|^set cmd|erase|^set role/;
  ok(!log.some((c) => !c.startsWith("get ") && never.test(c)), `${tag}: nothing from the never-list was sent`);
  ok(!foreign.length, `${tag}: no other origin asked: ${foreign.join(" ")}`);
  ok(!errors.length, `${tag}: no errors: ${errors.join(" | ")}`);
  await page.close();
}

// CFG-29b/c: a companion, on USB and on Bluetooth: the page says Companion, reads it with companion frames only
// (no console command), shows the readings with the radio, power and region judged (CFG-29d; the name shown, CFG-45); the raw log
// has no channel secret and no PIN. `variant`: "boot" (an ESP32-S3 that restarted when the port opened: found
// by the retry after `ver`), "drop" (the Bluetooth device drops the link mid-read: the page says so).
async function runCompanion(road, en, variant = "") {
  const tag = `companion ${road}${en ? " en" : ""}${variant ? ` ${variant}` : ""}`;
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  // CFG-37: the mend run asks for reduced motion, so the bar is seen standing still too.
  if (variant === "mend") await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  // CFG-31e: a read over the mesh asks Beacon how the repeater is heard: answered here, never sent out.
  await page.setRequestInterception(true);
  page.on("request", (r) => (r.url().startsWith(BEACON) ? r.respond({ status: 404, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: '{"error":{"code":"not_found"}}' }) : r.continue()));
  await page.evaluateOnNewDocument((road, variant) => {
    if (road === "usb") window.__ccCompanion = true; else window.__ccBluetooth = true;
    if (variant === "boot") window.__ccBoot = 7000;
    if (variant === "drop") window.__ccBleDrop = 4;
    if (variant === "fail") window.__ccBleFail = true;
    if (variant === "stock") { window.__ccScopeOld = true; window.__ccCompCr = 5; }
    if (variant === "stock") window.__ccClockBehind = 300;
  }, road, variant);
  await page.evaluateOnNewDocument(fakeSerial);
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem("lan", "06"); } catch { /* blocked */ } });
  await page.goto(base + (en ? "/en/wizard/config-check/" : "/wizard/konfigkoll/"), { waitUntil: "networkidle0" });
  const ble = await page.$eval("#cc-connect-ble", (b) => ({ shown: b.checkVisibility(), disabled: b.disabled, aria: b.getAttribute("aria-disabled"), hint: document.getElementById("cc-ble-why").hidden }));
  if (road === "bluetooth") ok(ble.shown && !ble.disabled && !ble.aria && ble.hint, `${tag}: Web Bluetooth: the Bluetooth button is offered, no reason under it: ${JSON.stringify(ble)}`);
  const clicked = Date.now();
  await page.click(road === "usb" ? "#cc-connect" : "#cc-connect-ble");
  if (variant === "fail") {
    // CFG-31j: the browser's English failure in the page's words.
    await page.waitForFunction(() => document.getElementById("cc-status").classList.contains("cc-bad"), { timeout: 8000 });
    const st = await page.$eval("#cc-status", (e) => e.textContent);
    ok((en ? /^The Bluetooth connection could not be opened\. Move the companion closer/ : /^Bluetooth-anslutningen gick inte att öppna\. Flytta companionen närmare/).test(st) && !/Connection Error|attempt failed/.test(st),
      `${tag}: a failed connect said in the page's words: ${st}`);
    ok(!errors.length, `${tag}: no errors: ${errors.join(" | ")}`);
    await page.close();
    return;
  }
  // CFG-36: after the connect only SELF_INFO is read: the name, in parentheses (CFG-35), and the choice; nothing judged.
  await page.waitForFunction(() => !document.getElementById("cc-choice-step").hidden, { timeout: 30000 });
  const chosen = await page.evaluate(() => {
    const pick = document.getElementById("cc-pick-remote"), box = pick.getBoundingClientRect();
    return { device: document.getElementById("cc-device").textContent, name: document.querySelector("#cc-device .cc-devname")?.textContent,
      status: document.getElementById("cc-status").textContent, sent: window.__cc.probes.map((x) => x.replace(/^ble /, "")),
      steps: ["cc-companion-step", "cc-comp-mend", "cc-remote-step", "cc-report-step", "cc-mend-step"].filter((id) => !document.getElementById(id).hidden),
      buttons: [...document.querySelectorAll("#cc-choice button")].filter((b) => b.checkVisibility()).map((b) => b.querySelector("strong").textContent),
      note: document.getElementById("cc-pick-comp-note").textContent, legend: document.querySelector("#cc-choice-step > legend").textContent.trim(),
      bottom: Math.round(box.bottom + scrollY), log: window.__cc.log.length };
  });
  ok((en ? /^Connected device: Companion \(SE-JKP-Kompis\)$/ : /^Ansluten enhet: Companion \(SE-JKP-Kompis\)$/).test(chosen.device) && chosen.name === "SE-JKP-Kompis",
    `${tag}: the device and its name in parentheses: ${chosen.device}`);
  ok(chosen.sent.length === (variant === "boot" ? chosen.sent.length : 1) && chosen.sent.every((x) => x.startsWith("0103")) && chosen.log === 0 && !chosen.steps.length,
    `${tag}: after the connect nothing but APP_START (the name) was sent, and nothing shows but the choice: ${JSON.stringify(chosen.sent)} ${JSON.stringify(chosen.steps)}`);
  ok(chosen.buttons.length === 2 && chosen.legend === (en ? "2 What do you want to check?" : "2 Vad vill du kontrollera?") && chosen.note.includes("SE-JKP-Kompis") && /(steg 2|step 2)/.test(chosen.status),
    `${tag}: the choice, two buttons, step 2: ${JSON.stringify([chosen.buttons, chosen.legend, chosen.status])}`);
  ok(chosen.bottom <= 900, `${tag}: the repeater path's button is on the first screen at 1440x900: its bottom at ${chosen.bottom} px`);
  if (shots && !variant) {
    await page.screenshot({ path: `${shots}/choice-${road}${en ? "-en" : ""}.png`, fullPage: false });
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
    await page.screenshot({ path: `${shots}/choice-${road}${en ? "-en" : ""}-dark.png`, fullPage: false });
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
  }
  await page.click("#cc-pick-comp");
  if (variant === "drop") {
    await page.waitForFunction(() => document.getElementById("cc-status").classList.contains("cc-bad"), { timeout: 8000 });
    const r = await page.evaluate(() => ({ status: document.getElementById("cc-status").textContent, step: document.getElementById("cc-companion-step").hidden, dropped: window.__cc.bleDropped === true }));
    ok(r.dropped && /Bluetooth/.test(r.status) && r.step, `${tag}: the device dropped the link; the page says so in ${Math.round((Date.now() - clicked) / 100) / 10} s, no half table: ${r.status}`);
    ok(!errors.length, `${tag}: no errors: ${errors.join(" | ")}`);
    await page.close();
    return;
  }
  await page.waitForFunction(() => !document.getElementById("cc-companion-step").hidden, { timeout: 30000 });
  const r = await page.evaluate(() => {
    const rows = Object.fromEntries([...document.querySelectorAll("#cc-companion-rows .cc-row")].map((x) => [x.dataset.key,
      { found: [...x.querySelector(".cc-found").childNodes].filter((n) => !n.classList?.contains("cc-sr")).map((n) => n.textContent).join(""), answer: x.querySelector(".cc-verdict").textContent, expected: x.querySelector(".cc-expected").textContent, state: x.dataset.verdict, shown: x.checkVisibility() }]));
    return { device: document.getElementById("cc-device").textContent, status: document.getElementById("cc-status").textContent,
      bad: document.getElementById("cc-status").classList.contains("cc-bad"), soon: document.getElementById("cc-companion-soon").textContent,
      hidden: ["cc-report-step", "cc-mend-step", "cc-after-step", "cc-remote-step"].every((id) => document.getElementById(id).hidden),
      identity: Object.fromEntries([...document.querySelectorAll("#cc-comp-identity > div")].map((d) => [d.querySelector("dt").textContent, d.querySelector("dd").textContent])),
      legends: ["cc-report-step", "cc-companion-step", "cc-mend-step", "cc-comp-mend"].map((id) => document.querySelector(`#${id} > legend`).textContent),
      summary: document.getElementById("cc-comp-summary").textContent, date: document.getElementById("cc-comp-rules-date").textContent,
      cols: [document.querySelector("#cc-companion-rows .cc-head"), document.querySelector("#cc-companion-rows .cc-row")].map((x) => getComputedStyle(x).gridTemplateColumns.split(" ").length),
      tips: Object.fromEntries([...document.querySelectorAll("#cc-companion-rows .cc-row")].map((x) => [x.dataset.key, x.querySelector(".cc-verdict .cc-tip + .cc-tiptext[role=tooltip]")?.textContent || ""])),
      log: window.__cc.log.slice(), probes: window.__cc.probes.slice(), raw: document.getElementById("cc-raw-log").textContent, secrets: window.__cc.secrets, rows,
      head: document.querySelector("#cc-companion-rows .cc-head")?.textContent || "" };
  });
  ok(/Companion \(SE-JKP-Kompis\)$/.test(r.device) && !r.bad && r.status.length > 5, `${tag}: the page says Companion and its name, and that it is read: ${r.device} / ${r.status}`);
  ok(/(riktlinjer|guideline)/.test(r.soon), `${tag}: a line that four settings are held against the county guideline: ${r.soon}`);
  ok(r.hidden && r.log.length === 0, `${tag}: no console command, no repeater report, no Mend: ${JSON.stringify(r.log)}`);
  const f = (k) => r.rows[k]?.found || "";
  const id = Object.values(r.identity);
  ok(f("name") === "SE-JKP-Kompis" && id[0] === "v1.19.0 (3 Dec 2026)" && id[1] === "Heltec V4" && /^01020304…$/.test(id[2]),
    `${tag}: name read; firmware, board and key above the table, as for a repeater: ${JSON.stringify([f("name"), r.identity])}`);
  // CFG-29f: the repeater's layout: step 2 Report, step 3 Mend, the summary, the guidelines' date, five columns.
  const word = (l) => l.replace(/^\d\s*/, "").trim();
  ok(word(r.legends[0]) === word(r.legends[1]) && word(r.legends[2]) === word(r.legends[3]) && word(r.legends[0]) !== word(r.legends[2]) && /^3\s/.test(r.legends[1]) && /^4\s/.test(r.legends[3]) && /\d{4}-\d\d-\d\d/.test(r.date) && r.cols[0] === 5 && r.cols[1] === 5
    && r.summary === (variant === "stock" ? (en ? "Faults: 1. Advice: 1." : "Fel: 1. Råd: 1.") : (en ? "Faults: 0. Advice: 1." : "Fel: 0. Råd: 1.")),
    `${tag}: the steps, summary, date and columns as for a repeater: ${JSON.stringify([r.legends, r.summary, r.date, r.cols])}`);
  ok(/869[.,]618 MHz · BW 62[.,]5 kHz · SF8 · CR(8|5)/.test(f("radio")) && /^22 dBm .*30 dBm\)$/.test(f("tx")) && /57[.,]7826, 14[.,]1618/.test(f("position")),
    `${tag}: radio, power and position read: ${JSON.stringify([f("radio"), f("tx"), f("position")])}`);
  ok(f("channels") === "Public, #test-se-jkp, #wardriving", `${tag}: the channels by name, the empty slot left out: ${f("channels")}`);
  ok(variant === "stock" ? r.rows.scope.state === "absent" && /(Stöds inte|Not supported)/.test(r.rows.scope.answer) && !f("scope") : f("scope") === "se-jkp",
    `${tag}: the default scope: ${JSON.stringify(r.rows.scope)}`);
  ok(Object.values(r.rows).every((x) => x.shown) && Object.keys(r.rows).length === 6 && /(Bedömning|Verdict)/.test(r.head), `${tag}: six rows and a verdict column: ${r.head}`);
  // CFG-29d: the fake is on the guideline but for 22 dBm on a Heltec V4 (an amplified board: advice); the rest shown, not judged.
  // CFG-45: the name among them: shown, never judged.
  const st = Object.fromEntries(Object.entries(r.rows).map(([k, x]) => [k, x.state]));
  ok(st.radio === (variant === "stock" ? "fault" : "ok") && st.tx === "advice" && st.scope === (variant === "stock" ? "absent" : "ok")
    && ["name", "position", "channels"].every((k) => st[k] === "info") && /16/.test(r.rows.tx.expected), `${tag}: radio, power and region judged, the name shown: ${JSON.stringify(st)} / ${r.rows.tx.expected}`);
  const bytes = r.probes.map((p) => p.replace(/^ble /, ""));
  ok(bytes.filter((p) => p.startsWith("1f")).length === 8 && bytes.some((p) => p === "1603") && bytes.some((p) => p === "40"), `${tag}: DEVICE_QUERY, 8 GET_CHANNEL, GET_DEFAULT_FLOOD_SCOPE sent: ${bytes.join(" ")}`);
  ok(variant === "boot" ? bytes.filter((p) => p.startsWith("0103")).length >= 2 : bytes.filter((p) => p.startsWith("0103")).length === 1,
    `${tag}: APP_START ${variant === "boot" ? "again after `ver` got no answer" : "once"}: ${bytes.filter((p) => p.startsWith("0103")).length}`);
  ok(r.raw.includes("> 1f01") && !r.raw.includes(r.secrets.channel) && !r.raw.includes(r.secrets.pin) && /\[(dold|hidden)\]/.test(r.raw), `${tag}: the raw log has every frame, no channel secret, no PIN`);
  // CFG-29f: a tip on every row read, in a companion's words; none on the row the firmware does not support.
  ok(["radio", "tx", "name", "position", "channels"].every((k) => r.tips[k].length > 20) && (variant === "stock" ? !r.tips.scope : /(companion|Companion)/.test(r.tips.scope))
    && /companion/.test(r.tips.radio + r.tips.name) && !Object.values(r.tips).some((x) => /repeatern|repeater (has|is|stands|hears)/.test(x)),
    `${tag}: the tips in a companion's words: ${JSON.stringify(r.tips)}`);
  // CFG-29e/f: Mend in step 3. The fake's power (22 dBm on a Heltec V4) is advice: not ticked; the stock one's CR5 is
  // a fault: ticked, with the radio warning. Tick the power, write, and the companion is read back.
  const pre = await page.evaluate(() => ({ shown: !document.getElementById("cc-comp-mend").hidden, warn: document.getElementById("cc-comp-warn").textContent,
    boxes: Object.fromEntries([...document.querySelectorAll("#cc-companion-rows .cc-row input[type=checkbox]")].map((b) => [b.closest(".cc-row").dataset.key, b.checked])) }));
  ok(pre.shown && pre.boxes.tx === false && (variant === "stock" ? pre.boxes.radio === true && pre.warn.length > 10 : !("radio" in pre.boxes) && !pre.warn)
    && Object.keys(pre.boxes).length === (variant === "stock" ? 2 : 1), `${tag}: Mend offers ${JSON.stringify(pre)}`);
  await page.click("#cc-comp-tick-tx");
  await page.click("#cc-comp-send");
  await page.waitForFunction(() => document.getElementById("cc-comp-log").children.length, { timeout: 20000 });
  const mended = await page.evaluate(() => ({ written: window.__cc.comp.written.slice(), log: [...document.querySelectorAll("#cc-comp-log li")].map((li) => [li.className, li.textContent]),
    bad: document.getElementById("cc-comp-status").classList.contains("cc-bad"), allRight: JSON.parse(document.getElementById("cc-texts").dataset.texts).allRight, summary: document.getElementById("cc-comp-summary").textContent,
    st: Object.fromEntries([...document.querySelectorAll("#cc-companion-rows .cc-row")].map((x) => [x.dataset.key, x.dataset.verdict])),
    tx: document.querySelector('#cc-companion-rows .cc-row[data-key="tx"] .cc-found').textContent }));
  const want = variant === "stock" ? ["0c10", "0bf2440d0024f400000808"] : ["0c10"];
  ok(JSON.stringify(mended.written.map((w) => w.slice(0, 22))) === JSON.stringify(want) && mended.log.length === want.length && mended.log.every(([c]) => c === "ok") && !mended.bad,
    `${tag}: Mend wrote ${JSON.stringify(mended.written)} and read each back: ${JSON.stringify(mended.log)}`);
  ok(mended.st.tx === "ok" && mended.st.radio === "ok" && /16 dBm/.test(mended.tx) && mended.summary === mended.allRight,
    `${tag}: the table read back: ${JSON.stringify(mended.st)} ${mended.tx} / ${mended.summary}`);
  // CFG-31c: "Check a repeater over the mesh": the contacts read with 04 alone, the three repeaters listed by name
  // with key and path, search by name and key, the advice for one that is missing, a pick kept and nothing sent.
  // CFG-36: the other road, from the line the choice left: the companion's report and Mend go, the repeater's step 3 comes.
  await page.click("#cc-choice-other");
  await page.waitForFunction(() => !document.getElementById("cc-remote-body").hidden, { timeout: 15000 });
  const swapped = await page.evaluate(() => ({ gone: ["cc-companion-step", "cc-comp-mend"].every((id) => document.getElementById(id).hidden),
    legend: document.querySelector("#cc-remote-step > legend").textContent.trim(), line: document.getElementById("cc-choice-done").textContent.trim() }));
  ok(swapped.gone && /^3\s/.test(swapped.legend) && (en ? /^A repeater through the companion\. Check the companion instead$/ : /^En repeater genom companionen\. Kontrollera companionen i stället$/).test(swapped.line),
    `${tag}: switched to the repeater: the companion's report and Mend gone, step 3 shown: ${JSON.stringify(swapped)}`);
  const items = () => [...document.querySelectorAll("#cc-remote-list li")].map((li) => li.textContent.replace(/\s+/g, " ").trim());
  const listed = await page.evaluate(items);
  const sv = !en;
  ok(listed.length === 4 && /^se-jkg-björkhult 01020304 (direkt|direct), 1 (hopp|hop)$/.test(listed[0]) && /^SE-JKG-Lindby-7D7E 7D7E7F80 (direkt, 2 hopp|direct, 2 hops)$/.test(listed[1]),
    `${tag}: the repeaters, by name, key and path; no room, no chat: ${JSON.stringify(listed)}`);
  // CFG-31j: the two LOUTEST contacts told apart by their last advert, the one heard last first; a lone name has none.
  ok((sv ? /^SE-JKG-LOUTEST F4F5F6F7 ingen väg: inloggningen floodas, senaste advert för 3 h sedan$/ : /^SE-JKG-LOUTEST F4F5F6F7 no path: the login floods, last advert 3 h ago$/).test(listed[2])
    && (sv ? /^SE-JKG-LOUTEST 7A7B7C7D ingen väg: inloggningen floodas, senaste advert för 3 dygn sedan$/ : /^SE-JKG-LOUTEST 7A7B7C7D no path: the login floods, last advert 3 d ago$/).test(listed[3])
    && !/advert/.test(listed[0] + listed[1]), `${tag}: same-name repeaters by their last advert, newest first: ${JSON.stringify(listed.slice(2))}`);
  const missing = await page.$eval("#cc-remote-missing", (x) => ({ text: x.textContent, shown: x.checkVisibility() }));
  ok(missing.shown && /advert/.test(missing.text) && /(MeshCore-appen|MeshCore app)/.test(missing.text), `${tag}: what to do when the repeater is missing: ${missing.text}`);
  await page.type("#cc-remote-search", "lindby");
  const byName = await page.evaluate(items);
  await page.$eval("#cc-remote-search", (x) => { x.value = ""; });
  await page.type("#cc-remote-search", "f4f5");
  const byKey = await page.evaluate(items);
  await page.type("#cc-remote-search", "zz");
  const none = await page.evaluate(() => ({ n: document.querySelectorAll("#cc-remote-list li").length, empty: document.getElementById("cc-remote-empty").textContent, shown: !document.getElementById("cc-remote-empty").hidden }));
  ok(byName.length === 1 && byName[0].startsWith("SE-JKG-Lindby") && byKey.length === 1 && byKey[0].startsWith("SE-JKG-LOUTEST") && none.n === 0 && none.shown && none.empty.length > 5,
    `${tag}: search by name, by key, and no match: ${JSON.stringify([byName, byKey, none])}`);
  await page.$eval("#cc-remote-search", (x) => { x.value = ""; x.dispatchEvent(new Event("input")); });
  await page.click("#cc-remote-list li:nth-child(3) input");
  const picked = await page.evaluate(() => ({ text: document.getElementById("cc-remote-picked").textContent, probes: window.__cc.probes.slice() }));
  const sent = picked.probes.map((x) => x.replace(/^ble /, ""));
  ok(/^(Vald|Chosen): SE-JKG-LOUTEST \(F4F5F6F7\)/.test(picked.text), `${tag}: the pick is kept: ${picked.text}`);
  ok(sent.filter((x) => x === "04").length === 1 && !sent.some((x) => /^(1a|02|1d|0a)/.test(x)), `${tag}: contacts read once, no login, no message sent: ${sent.join(" ")}`);
  // CFG-31d: before the login the page says the repeater keeps the companion's key; a password over 15 bytes is
  // refused with nothing sent; a login sends 05, 1A, 1D, says admin and that it logged out, empties the field,
  // and the raw log, the storage and the URL hold no password. The "stock" run's companion clock is 300 s behind.
  const before = await page.evaluate(() => ({ shown: document.getElementById("cc-login").checkVisibility(), acl: document.querySelector("#cc-login > p").textContent, n: window.__cc.probes.length }));
  ok(before.shown && /(åtkomstlista|access list)/.test(before.acl), `${tag}: before the login, the repeater keeps the companion's key: ${before.acl}`);
  await page.type("#cc-login-pw", "x".repeat(16));
  await page.click("#cc-login-go");
  const long = await page.evaluate(() => ({ status: document.getElementById("cc-login-status").textContent, n: window.__cc.probes.length }));
  ok(/15 (byte|bytes)/.test(long.status) && long.n === before.n, `${tag}: a password over 15 bytes refused, nothing sent: ${long.status}`);
  const PW = "hemlig-7Q";
  await page.$eval("#cc-login-pw", (x) => { x.value = ""; });
  await page.type("#cc-login-pw", PW);
  // CFG-31h: a message waiting on the companion: the blocker says what, why and what to do, with Try again and
  // Drop the messages; no login is sent. Try again with the message still there: the blocker again. Then the chat
  // app collects it (the default runs: the queue emptied, Try again starts) or the owner drops it (the "stock" run).
  const MSG = "middag kl 6? /Kalle";
  await page.evaluate((m) => window.__ccQueue.push(window.__ccMsg(m)), MSG);
  await page.click("#cc-login-go");
  await page.waitForFunction(() => document.getElementById("cc-queue").checkVisibility(), { timeout: 10000 });
  const blocker = () => page.evaluate(() => ({ what: document.getElementById("cc-queue-what").textContent, why: document.getElementById("cc-queue-why").checkVisibility() && document.getElementById("cc-queue-why").textContent,
    todo: document.getElementById("cc-queue-do").checkVisibility() && document.getElementById("cc-queue-do").textContent, retry: document.getElementById("cc-queue-retry").textContent.trim(),
    drop: document.getElementById("cc-queue-drop").textContent.trim(), note: document.getElementById("cc-queue-dropnote").textContent, field: document.getElementById("cc-login-pw").value,
    sent: window.__cc.probes.map((x) => x.replace(/^ble /, "").slice(0, 2)), queued: window.__ccQueue.length, raw: document.getElementById("cc-raw-log").textContent,
    status: document.getElementById("cc-login-status").textContent }));
  const b1 = await blocker();
  ok(!/15 (byte|bytes)/.test(b1.status), `${tag}: the earlier refusal no longer stands beside the blocker: ${b1.status}`);
  ok((sv ? /väntar meddelanden/ : /Messages are waiting/).test(b1.what) && (sv ? /chattapp aldrig/ : /chat app would then never/).test(b1.why) && (sv ? /chattapp.*Försök igen/ : /chat app.*Try again/).test(b1.todo),
    `${tag}: the blocker says what, why and what to do: ${b1.what} / ${b1.why} / ${b1.todo}`);
  ok(b1.retry === (sv ? "Försök igen" : "Try again") && b1.drop === (sv ? "Släng meddelandena" : "Drop the messages") && (sv ? /borta för gott/ : /lost for good/).test(b1.note),
    `${tag}: Try again and Drop the messages, and dropping is for good: ${b1.retry} / ${b1.drop} / ${b1.note}`);
  ok(!b1.sent.includes("1a") && b1.queued === 1 && b1.field === PW && !b1.raw.includes(MSG) && !b1.raw.includes("6d6964646167"),
    `${tag}: no login sent, the message still on the radio, the password kept for Try again, the message not in the raw log: ${b1.sent.join(" ")}`);
  await page.click("#cc-queue-retry");
  await page.waitForFunction(() => window.__cc.probes.filter((x) => x.replace(/^ble /, "").startsWith("0a")).length === 2, { timeout: 10000 });
  const b2 = await blocker();
  ok(b2.sent.filter((x) => x === "0a").length === 2 && !b2.sent.includes("1a") && b2.queued === 1 && await page.$eval("#cc-queue", (e) => e.checkVisibility()),
    `${tag}: Try again with the message still there: asked again, the blocker again, nothing taken: ${b2.sent.join(" ")}`);
  const dropping = variant === "stock";
  if (!dropping) await page.evaluate(() => { window.__ccQueue.length = 0; });
  const DURING = "kaffe? /Anna";
  await page.evaluate((m) => { window.__ccDuring = m; }, DURING);
  // CFG-37: every text the progress bar's line shows during the session.
  const cliBefore = await page.evaluate(() => {
    window.__ccNow = [];
    const now = document.getElementById("cc-now");
    new MutationObserver(() => { if (window.__ccNow.at(-1) !== now.textContent) window.__ccNow.push(now.textContent); }).observe(now, { childList: true, subtree: true, characterData: true });
    // The segment being sent: how it moves, with motion allowed or reduced.
    window.__ccBlink = null;
    const bar = document.getElementById("cc-bar");
    window.__ccAria = [];
    new MutationObserver(() => { const v = bar.getAttribute("aria-valuenow"), d = [...bar.children].filter((x) => ["done", "skipped", "lost"].includes(x.dataset.state)).length;
      if (window.__ccAria.at(-1)?.[0] !== v) window.__ccAria.push([v, d, bar.getAttribute("aria-valuemax")]); }).observe(bar, { attributes: true, attributeFilter: ["aria-valuenow"] });
    new MutationObserver(() => { const n = bar.querySelector('[data-state="now"]'); if (n && !window.__ccBlink) window.__ccBlink = { anim: getComputedStyle(n).animationName, still: matchMedia("(prefers-reduced-motion: reduce)").matches }; }).observe(bar, { childList: true, subtree: true, attributes: true });
    return window.__cc.log.length;
  });
  await page.click(dropping ? "#cc-queue-drop" : "#cc-queue-retry");
  if (shots && road === "usb" && !variant) {
    // The bar mid-read, at 1440 and 390 px, light and dark.
    await page.waitForFunction(() => /^Läser 1\d /.test(document.getElementById("cc-now").textContent), { timeout: 40000 });
    for (const [w, dark] of [[1440, false], [1440, true], [390, true], [390, false]]) {
      await page.setViewport({ width: w, height: 900 });
      await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }]);
      await page.$eval("#cc-meshprog", (e) => e.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: `${shots}/bar-${w}-${dark ? "dark" : "light"}.png` });
    }
    await page.setViewport({ width: 1440, height: 900 });
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
  }
  await page.waitForFunction(() => /(utloggad|logged out|loggat ut)/i.test(document.getElementById("cc-login-status").textContent), { timeout: 40000 });   // a flooded login: 10 s more (CFG-32f)
  const after = await page.evaluate(() => ({ status: document.getElementById("cc-login-status").textContent, clock: document.getElementById("cc-login-clock").textContent,
    field: document.getElementById("cc-login-pw").value, raw: document.getElementById("cc-raw-log").textContent, url: location.href,
    local: JSON.stringify(Object.entries(localStorage)), session: JSON.stringify(Object.entries(sessionStorage)), probes: window.__cc.probes.slice() }));
  const pwHex = [...new TextEncoder().encode(PW)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const loginSent = after.probes.slice(b2.sent.length).map((x) => x.replace(/^ble /, "").slice(0, 2));
  const queueSent = dropping ? "01 0a 0a 01 0a" : "01 0a";
  const head = `${queueSent} 05 1a 04`;
  ok(/^(Inloggad som admin\. Sidan har loggat ut\.|Logged in as admin\. The page has logged out\.)$/.test(after.status)
    && loginSent.join(" ").startsWith(head) && loginSent.at(-1) === "1d" && loginSent.filter((x) => x === "02").length === 28,
    `${tag}: logged in as admin, the path read (04), 28 commands, logged out: ${after.status} / ${loginSent.join(" ")}`);
  const tx32 = await page.$eval("#cc-texts", (e) => JSON.parse(e.dataset.texts));
  // CFG-38: one report and one Mend, numbered 4 and 5; the read's status first in the report, above the rows, pointing
  // at the table just below, Mend named because it has something to change; nothing says "below" of a report above.
  const shape = await page.evaluate((c) => {
    const st = document.getElementById("cc-remote-status"), bar = document.getElementById("cc-bar");
    return { legends: [...document.querySelectorAll("#config-check > fieldset")].filter((f) => f.checkVisibility()).map((f) => f.querySelector("legend").textContent.trim()),
      status: st.textContent, first: [...document.getElementById("cc-report-step").children].find((e) => e.tagName !== "LEGEND" && e.checkVisibility())?.id,
      above: Boolean(st.compareDocumentPosition(document.getElementById("cc-rows")) & Node.DOCUMENT_POSITION_FOLLOWING),
      bar: { role: bar.getAttribute("role"), max: bar.getAttribute("aria-valuemax"), now: bar.getAttribute("aria-valuenow"), text: bar.getAttribute("aria-valuetext"),
        states: [...bar.children].map((x) => x.dataset.state), login: bar.children[0]?.classList.contains("login"), shown: bar.checkVisibility(),
        inLogin: Boolean(bar.closest("#cc-login")) },
      steps: [...document.querySelectorAll("#cc-steps li")].map((li) => ({ cmd: li.dataset.cmd, text: li.textContent })),
      live: document.getElementById("cc-now").getAttribute("aria-live"), now: window.__ccNow.slice(), blink: window.__ccBlink, aria: window.__ccAria.slice(), asked: window.__cc.log.slice(c),
      remoteTexts: Object.entries(JSON.parse(document.getElementById("cc-texts").dataset.texts)).filter(([k]) => /^remote|^mesh/.test(k)).map(([, v]) => v) };
  }, cliBefore);
  const stepWords = en ? ["Report", "Mend"] : ["Rapport", "Rätta"];
  ok(shape.aria.length > 10 && shape.aria.every(([v, d]) => Number(v) === d) && shape.aria.some(([v, , m]) => Number(v) < Number(m)),
    `${tag}: aria-valuenow counts the finished segments as the bar moves: ${JSON.stringify(shape.aria.slice(0, 6))}`);
  ok(shape.blink && shape.blink.anim === (shape.blink.still ? "none" : "cc-blink"), `${tag}: the segment being sent blinks, and stands still under reduced motion: ${JSON.stringify(shape.blink)}`);
  ok(JSON.stringify(shape.legends.slice(1)) === JSON.stringify(en ? ["2 What do you want to check?", "3 Choose the repeater and log in", "4 Report", "5 Mend over the mesh"]
    : ["2 Vad vill du kontrollera?", "3 Välj repeater och logga in", "4 Rapport", "5 Rätta via meshen"]) && stepWords.every((w) => shape.legends.filter((l) => l.includes(w)).length === 1),
    `${tag}: one report and one Mend, numbered for the repeater's road: ${JSON.stringify(shape.legends)}`);
  ok(shape.first === "cc-remote-status" && shape.above && (en ? /^Logged in as admin\. Read over the mesh: \d+ settings\. Airtime about [\d.]+ s of 180 s\. The page has logged out\. Faults: \d+, advice: \d+, in the table just below\. Mend in the next step can change \d+ of them over the mesh;/
    : /^Inloggad som admin\. Läst via meshen: \d+ inställningar\. Sändtid ungefär [\d,]+ s av 180 s\. Sidan har loggat ut\. Fel: \d+, råd: \d+, i tabellen här under\. Rätta i nästa steg kan ändra \d+ av dem via meshen;/).test(shape.status),
    `${tag}: the status at the top of the report, above the rows, pointing at the table just below: ${shape.status}`);
  ok(![shape.status, after.status, ...shape.remoteTexts].some((x) => /nedan|report below|shown below/.test(x)), `${tag}: no "nedan" ("in the report below") in the status or the texts over the mesh`);
  // CFG-37: the bar: the login, then one segment per command the read planned and sent, each named in words, stepped
  // through one by one; accessible as a progress bar with its text in a live line.
  const NOW = en ? /^Reading (\d+) of (\d+): (.+) \((.+)\)$/ : /^Läser (\d+) av (\d+): (.+) \((.+)\)$/;
  const nows = shape.now.map((x) => x.match(NOW)).filter(Boolean);
  const label = (k) => tx32.label[k];
  ok(shape.bar.role === "progressbar" && shape.bar.login && shape.bar.inLogin && shape.bar.shown && shape.bar.states.length === shape.steps.length && shape.bar.states.length === 1 + 28
    && JSON.stringify(shape.steps.slice(1).map((x) => x.cmd)) === JSON.stringify(shape.asked) && shape.bar.states.every((x) => x === "done")
    && shape.bar.max === "29" && shape.bar.now === "29" && shape.bar.text === tx32.nowDone.replace("{n}", "28") && shape.live === "polite",
    `${tag}: the bar: the login and one segment a command sent (${shape.asked.length}), all done, aria ${JSON.stringify(shape.bar)}`);
  const idx = nows.map((m) => Number(m[1]));
  ok(shape.now[0] === tx32.nowLogin.replace("{name}", "SE-JKG-LOUTEST") && shape.now[1] === tx32.nowFirst.replace("{what}", tx32.firmware).replace("{cmd}", "(ver)")
    && nows.length === 27 && idx.every((v, i) => v === i + 2) && nows.every((m) => m[2] === "28") && nows[0][4] === "board" && nows.find((m) => m[4] === "get tx")?.[3] === label("tx") && nows.find((m) => m[4] === "get mqtt.iata")?.[3] === label("iata"),
    `${tag}: the line steps through every command, the setting in words and the command: ${shape.now.slice(0, 4).join(" | ")} … (${nows.length})`);
  ok(shape.steps.find((x) => x.cmd === "get tx")?.text.startsWith(label("tx")) && shape.steps[0].text === tx32.barLogin, `${tag}: All steps lists each in words: ${shape.steps.slice(0, 3).map((x) => x.text).join(" | ")}`);
  // CFG-31e: the read over the mesh is the report; the quick setup and the hint stay off; the airtime used is shown.
  // CFG-31g: Mend is on over the mesh.
  const meshRead = await page.evaluate(() => ({ report: !document.getElementById("cc-report-step").hidden, mend: document.getElementById("cc-mend-step").checkVisibility(),
    quick: document.getElementById("cc-quick").checkVisibility(), jump: document.getElementById("cc-jump").checkVisibility(), rows: document.querySelectorAll("#cc-rows .cc-row").length,
    air: document.getElementById("cc-fact-air").textContent, raw: document.getElementById("cc-raw-log").textContent, owner: window.__cc.OWNER }));
  ok(meshRead.report && meshRead.mend && !meshRead.quick && !meshRead.jump && meshRead.rows >= 14, `${tag}: the report from the mesh, Mend, no quick setup, no hint: ${JSON.stringify({ ...meshRead, raw: undefined })}`);
  // CFG-39: the airtime used is the progress bar's fact only; the old line under the login is gone.
  const oldAir = await page.evaluate(() => ({ el: Boolean(document.getElementById("cc-remote-airtime")), text: /Sändtid i meshen för|Airtime used on the mesh for/.test(document.getElementById("config-check").textContent) }));
  ok(!oldAir.el && !oldAir.text, `${tag}: the airtime shows once, in the progress bar: ${JSON.stringify(oldAir)}`);
  const used = Number((meshRead.air.match(/(\d+(?:[.,]\d)?) s (av|of) 180 s/) || [])[1]?.replace(",", "."));
  ok(used > 60 && used < 130, `${tag}: the airtime used, a flooded login and 28 direct commands over 1 hop: ${meshRead.air}`);
  ok(meshRead.raw.includes("> get tx\n> 22") && meshRead.raw.includes("> get cmd.pubkey") && !meshRead.raw.toLowerCase().includes(meshRead.owner), `${tag}: the raw log has the commands as text, no owner key`);
  ok(variant === "stock" ? /\b30\d s\b/.test(after.clock) : after.clock === "", `${tag}: the clock warning ${variant === "stock" ? "for 300 s behind, and up to 9 s of a slow run" : "absent"}: ${after.clock}`);
  ok(after.field === "" && after.raw.includes("login → admin") && !after.raw.includes(PW) && !after.raw.includes(pwHex) && !/^> 1a/m.test(after.raw),
    `${tag}: the field emptied; the raw log says login → admin, no password, no 1A frame`);
  ok(![after.url, after.local, after.session].some((x) => x.includes(PW)), `${tag}: no password in the URL, localStorage or sessionStorage`);
  // CFG-31h: dropped, the message is gone and not shown; collected by the chat app, the page still lists the one
  // its peek saw (upstream firmware takes it off with the peek), on the page only.
  const held = await page.evaluate(() => ({ shown: document.getElementById("cc-held").checkVisibility(), list: [...document.querySelectorAll("#cc-held-list li")].map((li) => li.textContent),
    queued: window.__ccQueue.length, blocker: document.getElementById("cc-queue").checkVisibility(), status: document.getElementById("cc-queue-done").textContent }));
  ok(!held.blocker && held.queued === 0 && (dropping ? held.shown && /(borttagna|deleted)/.test(held.status) : held.shown && held.list.join() === `SE-JKG-LouHome-AA04: ${MSG},SE-JKG-LouHome-AA04: ${DURING}`) && (!dropping || held.list.join() === `SE-JKG-LouHome-AA04: ${DURING}`),
    `${tag}: ${dropping ? "dropped: not shown; the one that came during the check listed" : "the peeked message and the one that came during the check listed at the end"}: ${JSON.stringify(held)}`);
  ok(![after.raw, after.url, after.local, after.session].some((x) => x.includes(MSG) || x.includes(DURING)), `${tag}: the message in no raw log, URL or storage`);
  // CFG-32d: the slow-and-unreliable text, a plain paragraph under the heading, before the first button.
  // CFG-32a: role, key and name from the contact, not asked (its position is 0, 0: asked); the rows say so.
  const lean = await page.evaluate(() => {
    const box = document.getElementById("cc-remote-step"), p = box.querySelector("legend + p");
    return { p: p?.textContent || "", plain: p?.className === "" && !p.querySelector("*"), before: Boolean(p && p.compareDocumentPosition(document.getElementById("cc-remote-open")) & Node.DOCUMENT_POSITION_FOLLOWING),
      log: window.__cc.log.slice(), name: document.querySelector('#cc-rows [data-key="name"] .cc-note')?.textContent || "", role: document.getElementById("cc-identity").textContent };
  });
  const SLOW = en ? "The check over the mesh is slow and sometimes unreliable. Each setting travels over the radio, and replies can get lost. Use it only when you cannot get to the repeater. If you can reach it, connect it with USB instead."
    : "Kontrollen över meshen är långsam och ibland opålitlig. Varje inställning skickas över radio, och svar kan gå förlorade. Använd den bara när du inte kan komma åt repeatern. Kommer du åt den, anslut den med USB i stället.";
  ok(lean.p === SLOW && lean.plain && lean.before, `${tag}: the slow text, plain, before the first button: ${lean.p}`);
  ok(!["get role", "get public.key", "get name"].some((c) => lean.log.includes(c)) && lean.log.includes("get lat") && lean.log.includes("get lon"),
    `${tag}: role, key and name from the contact; the position (0, 0 in the contact) asked: ${lean.log.join(", ")}`);
  ok(lean.name === tx32.fromContact && lean.role.includes(`repeater (${tx32.fromContactShort})`), `${tag}: the rows say they came from the contact: ${lean.name} / ${lean.role}`);
  if (road === "usb" && !variant) {
    // CFG-31e: a second and a third login (direct now: the path is known); the third read stops at the 180 s budget;
    // a fourth login is refused with nothing sent.
    for (const n of [2, 3]) {
      const sentBefore = await page.evaluate(() => window.__cc.remote);
      // CFG-49: the second login's first try is lost: the page says so, tries once more by itself, and it is not one of the 3.
      const logins = await page.evaluate((lost) => { window.__ccLoseLogin = lost; return window.__cc.logins; }, n === 2 ? 1 : 0);
      await page.type("#cc-login-pw", PW);
      await page.click("#cc-login-go");
      if (n === 2) {
        const again = await page.waitForFunction(() => /(en gång till|once more)/.test(document.getElementById("cc-login-status").textContent) && document.getElementById("cc-login-status").textContent, { timeout: 30000 }).then((h) => h.jsonValue(), () => "");
        await page.waitForFunction((k) => window.__cc.remote > k, { timeout: 30000 }, sentBefore);
        ok(again && await page.evaluate(() => window.__cc.logins) === logins + 2, `${tag}: a lost login is tried once more: ${again}`);
      }
      await page.waitForFunction((k) => /(utloggad|logged out|loggat ut)/i.test(document.getElementById("cc-login-status").textContent) && window.__cc.remote > k, { timeout: 30000 }, sentBefore);
      await page.waitForFunction(() => !document.getElementById("cc-login-go").disabled, { timeout: 10000 });
      const r = await page.evaluate((k) => ({ status: `${document.getElementById("cc-login-status").textContent} ${document.getElementById("cc-remote-status").textContent}`, air: document.getElementById("cc-fact-air").textContent, n: window.__cc.remote - k }), sentBefore);
      const usedN = Number((r.air.match(/(\d+(?:[.,]\d)?) s (av|of) 180 s/) || [])[1]?.replace(",", "."));
      if (n === 2) ok(r.n === 28 && usedN > used && usedN <= 180, `${tag}: login 2, direct: the whole read again: ${r.n} commands, ${r.air}`);
      else ok(r.n > 0 && r.n < 28 && usedN <= 180 && /(sändtidsbudget|airtime budget)/.test(r.status), `${tag}: login 3: the read stops at the budget after ${r.n} commands: ${r.status} / ${r.air}`);
    }
    const before4 = await page.evaluate(() => window.__cc.probes.length);
    await page.type("#cc-login-pw", PW);
    await page.click("#cc-login-go");
    const r4 = await page.evaluate((k) => ({ status: document.getElementById("cc-login-status").textContent, sent: window.__cc.probes.length - k }), before4);
    ok(r4.sent === 0 && /(3 inloggningar|3 logins)/.test(r4.status), `${tag}: a fourth login refused, nothing sent: ${r4.status}`);
    await page.$eval("#cc-login-pw", (x) => { x.value = ""; });
  }
  if (road === "bluetooth" && !variant) {
    // CFG-31f: a weak link: three replies in a row lost (each tried twice, 8 s a try) stop the read; the report shows
    // what was read and "Not read over the mesh" for the rest; a region tree of 155 bytes or more is marked and
    // offers no region change. Read the rest, with the link good again, asks only the commands not read.
    await page.evaluate(() => {
      window.__ccLose = ["get radio", "get tx", "get radio.rxgain"];
      for (let i = 0; i < 20; i++) window.__cc.dev.regions.push({ name: `se-x${i}`, parent: null });
    });
    const k2 = await page.evaluate(() => window.__cc.remote);
    await page.type("#cc-login-pw", PW);
    await page.click("#cc-login-go");
    // The status still says "logged out" from the first login until this one has sent something.
    await page.waitForFunction((k) => window.__cc.remote > k && /(utloggad|logged out|loggat ut)/i.test(document.getElementById("cc-login-status").textContent) && !document.getElementById("cc-login-go").disabled, { timeout: 120000 }, k2);
    const part = await page.evaluate((k) => ({ status: `${document.getElementById("cc-login-status").textContent} ${document.getElementById("cc-remote-status").textContent}`, n: window.__cc.remote - k,
      rows: Object.fromEntries([...document.querySelectorAll("#cc-rows .cc-row")].map((x) => [x.dataset.key, { v: x.dataset.verdict, word: x.querySelector(".cc-verdict").textContent, note: x.querySelector(".cc-note")?.textContent || "", tick: !!x.querySelector("input[type=checkbox]") }])),
      rest: document.getElementById("cc-remote-rest-box").checkVisibility(), mend: document.getElementById("cc-mend-step").checkVisibility() }), k2);
    const notRead = Object.entries(part.rows).filter(([, x]) => x.v === "notread").map(([k]) => k);
    ok(/(Three commands in a row|Tre kommandon i rad)/.test(part.status) && /(Not read over the mesh|Inte läst via meshen)/.test(part.status) && part.n === 7 + 6,
      `${tag}: three lost in a row: the read stops after ${part.n} sends: ${part.status}`);
    ok(["radio", "tx", "rxgain", "af", "floodMax", "pathHash"].every((k) => notRead.includes(k)) && part.rows.radio.word === (en ? "Not read over the mesh" : "Inte läst via meshen") && part.rows.default.v !== "notread",
      `${tag}: the report: what was read, "not read over the mesh" for the rest: ${notRead.join(" ")}`);
    ok(/(may be incomplete|kan vara ofullständig)/.test(part.rows.regions.note) && !part.rows.regions.tick && !part.rows.home.tick && part.rest && part.mend,
      `${tag}: the cut region tree marked, no region tick; Read the rest offered: ${JSON.stringify(part.rows.regions)}`);
    // CFG-37: the three lost replies on the bar and beneath it; the rest of the plan left, the line says where it stopped.
    const lostBar = await page.evaluate(() => ({ states: [...document.getElementById("cc-bar").children].map((x) => x.dataset.state), lost: document.getElementById("cc-fact-lost").textContent,
      now: document.getElementById("cc-now").textContent, radio: document.querySelector('#cc-steps li[data-cmd="get radio"]')?.textContent || "",
      texts: JSON.parse(document.getElementById("cc-texts").dataset.texts) }));
    ok(lostBar.states.filter((x) => x === "lost").length === 3 && lostBar.states.filter((x) => x === "waiting").length > 5
      && lostBar.lost === lostBar.texts.lostValue.replace("{retried}", "0").replace("{lost}", "3") && lostBar.radio.endsWith(lostBar.texts.stepLost)
      && lostBar.now.startsWith(lostBar.texts.nowStopped.split("{i}")[0]),
      `${tag}: three lost replies on the bar, said beneath it and in All steps: ${JSON.stringify({ ...lostBar, texts: undefined })}`);
    // CFG-32a: the path is 2 hops now, so the leaner read (28 commands) still meets the budget.
    await page.evaluate(() => { window.__ccLose = null; window.__ccContacts.find((c) => c[1] === 0xf4)[35] = 2; });
    const k3 = await page.evaluate(() => window.__cc.remote);
    const cli = await page.evaluate(() => window.__cc.log.length);
    await page.click("#cc-remote-rest");
    const askPw = await page.$eval("#cc-login-status", (e) => e.textContent);
    ok(/(admin password again|adminlösenordet igen)/.test(askPw), `${tag}: Read the rest asks for the password again: ${askPw}`);
    await page.type("#cc-login-pw", PW);
    await page.click("#cc-remote-rest");
    await page.waitForFunction((k) => window.__cc.remote > k && /(utloggad|logged out|loggat ut)/i.test(document.getElementById("cc-login-status").textContent) && !document.getElementById("cc-login-go").disabled, { timeout: 60000 }, k3);
    const rest = await page.evaluate((c) => ({ asked: window.__cc.log.slice(c), rest: document.getElementById("cc-remote-rest-box").checkVisibility(),
      notread: document.querySelectorAll('#cc-rows .cc-row[data-verdict="notread"]').length, status: `${document.getElementById("cc-login-status").textContent} ${document.getElementById("cc-remote-status").textContent}`,
      mqtt: document.querySelector('#cc-rows .cc-row[data-key="mqtt"] .cc-found')?.textContent || "", air: document.getElementById("cc-fact-air").textContent }), cli);
    // An Observer build is 28 commands over the mesh: after the weak-link read and a new login, Read the rest meets the 180 s
    // budget at the optional reads (CFG-31k: MQTT slots 3-6, read last), here one short (get mqtt6.preset). Every other row
    // is read. CFG-31l: the slot left is shown as not read, and Read the rest is gone: the page's 3 logins are used.
    const optional = ["get mqtt3.preset", "get mqtt4.preset", "get mqtt5.preset", "get mqtt6.preset"];
    const required = ["get radio", "get tx", "get radio.rxgain", "get af", "get flood.max.unscoped", "get flood.advert.interval", "get advert.interval",
      "get path.hash.mode", "get loop.detect", "get owner.info", "region beacon", "get cmd", "get cmd.pubkey", "get relay", "get mqtt.iata", "get mqtt1.preset", "get mqtt2.preset"];
    const unreadSlots = optional.filter((c) => !rest.asked.includes(c)).map((c) => c.match(/mqtt(\d)/)[1]);
    ok(rest.asked[0] === "get radio" && required.every((c) => rest.asked.includes(c)) && !rest.asked.includes("ver") && rest.asked.length < 28 - 7
      && rest.asked.slice(required.length).every((c) => optional.includes(c)) && rest.notread === 0 && /(sändtidsbudget|airtime budget)/.test(rest.status),
      `${tag}: Read the rest: from the first not read, every required row, stopped at the budget in the optional slots: ${rest.asked.join(", ")} / ${rest.status}`);
    ok(unreadSlots.length > 0 && unreadSlots.every((n) => rest.mqtt.includes(`${n}: ${en ? "Not read over the mesh" : "Inte läst via meshen"}`)),
      `${tag}: slot ${unreadSlots.join(" ")} shown as not read: ${rest.mqtt}`);
    ok(!rest.rest && /(cannot read them now|kan inte läsa dem nu)/.test(rest.status), `${tag}: Read the rest hidden, no login left: rest ${rest.rest} / ${rest.air}`);
  }
  if (variant === "stock") {
    // CFG-32c: the quick check: 9 reads on this build, the radio from the companion (its coding rate 5 not judged), the
    // other rows "not in the quick check", and Read the rest offered for them.
    const cli = await page.evaluate(() => window.__cc.log.length), k = await page.evaluate(() => window.__cc.remote);
    await page.type("#cc-login-pw", PW);
    await page.click("#cc-login-quick");
    await page.waitForFunction((x) => window.__cc.remote > x && /(logged out|loggat ut)/i.test(document.getElementById("cc-login-status").textContent) && !document.getElementById("cc-login-quick").disabled, { timeout: 60000 }, k);
    const q = await page.evaluate((c) => ({ asked: window.__cc.log.slice(c), status: `${document.getElementById("cc-login-status").textContent} ${document.getElementById("cc-remote-status").textContent}`,
      rows: Object.fromEntries([...document.querySelectorAll("#cc-rows .cc-row")].map((x) => [x.dataset.key, { v: x.dataset.verdict, found: x.querySelector(".cc-found").textContent, note: [...x.querySelectorAll(".cc-note")].map((n) => n.textContent).join(" ") }])),
      rest: document.getElementById("cc-remote-rest-box").checkVisibility(), note: document.getElementById("cc-login-quicknote").textContent }), cli);
    const QUICK = ["region", "region default", "get tx", "get flood.max.unscoped", "get flood.advert.interval", "get path.hash.mode", "get mqtt.iata"];
    // The fake's tree marks no home (dev.home unset), so `region home` is asked as well: not counted.
    const q9 = q.asked.filter((c) => c !== "region home");
    ok(q9.length === 9 && q.asked[0] === "ver" && q.asked[1] === "board" && QUICK.every((c) => q.asked.includes(c)), `${tag}: the quick check: 9 reads: ${q.asked.join(", ")}`);
    ok(q.rows.radio.v === "ok" && q.rows.radio.note.includes(tx32.radioFromCompanion) && !/CR/.test(q.rows.radio.found), `${tag}: the radio from the companion, no coding rate: ${JSON.stringify(q.rows.radio)}`);
    const nq = Object.entries(q.rows).filter(([, x]) => x.v === "notquick").map(([key]) => key);
    ok(["af", "advert", "loop", "rxgain", "beacon", "cmd", "mqtt"].every((x) => nq.includes(x)) && q.rows.tx.v !== "notquick", `${tag}: the rest not in the quick check: ${nq.join(" ")}`);
    ok(q.status.includes(tx32.remoteQuickDone.split("{n}")[0]) && q.rest, `${tag}: the quick check's status; Read the rest offered: ${q.status}`);
  }
  if (variant === "boot") {
    // CFG-32b: a stock v1.13 repeater: no read it cannot have; the rows say the firmware is older.
    await page.evaluate(() => { window.__ccVer = "v1.13.0 (Build: 1 Jan 2026)"; });
    const cli = await page.evaluate(() => window.__cc.log.length), k = await page.evaluate(() => window.__cc.remote);
    await page.type("#cc-login-pw", PW);
    await page.click("#cc-login-go");
    await page.waitForFunction((x) => window.__cc.remote > x && /(logged out|loggat ut)/i.test(document.getElementById("cc-login-status").textContent) && !document.getElementById("cc-login-go").disabled, { timeout: 60000 }, k);
    const o = await page.evaluate((c) => ({ asked: window.__cc.log.slice(c),
      rows: Object.fromEntries([...document.querySelectorAll("#cc-rows .cc-row")].map((x) => [x.dataset.key, { v: x.dataset.verdict, word: x.querySelector(".cc-verdict").textContent }])) }), cli);
    ok(!["get loop.detect", "get path.hash.mode", "get radio.rxgain", "get flood.max.unscoped"].some((c) => o.asked.includes(c)) && o.asked.includes("get owner.info") && o.asked.filter((c) => c !== "region home").length === 12,
      `${tag}: stock v1.13: 12 reads, none it cannot have: ${o.asked.join(", ")}`);
    ok(o.rows.floodMax.v === "absent" && o.rows.floodMax.word === tx32.olderThan.replace("{version}", "v1.16.0") && o.rows.loop.word === tx32.olderThan.replace("{version}", "v1.14.0"),
      `${tag}: the rows say older than the release: ${o.rows.floodMax.word} / ${o.rows.loop.word}`);
    await page.evaluate(() => { window.__ccVer = null; });
  }
  if (variant === "mend") {
    // CFG-31g: Mend over the mesh. The radio fault says "change this over USB" and has no box; the home region,
    // the IATA and the path hash size are ticked; the plan has no radio, restart or advert line. Without the
    // password nothing is sent. With it: one login, each write once, the power last and read back with get tx, only
    // the changed rows read back, ok per row; the fake repeater keeps what it is told. Then a power change whose
    // read-back is lost: the page says so and offers no other write over the mesh.
    const texts = await page.$eval("#cc-texts", (e) => JSON.parse(e.dataset.texts));
    const rowsNow = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#cc-rows .cc-row")].map((x) => [x.dataset.key,
      { box: !!x.querySelector("input[type=checkbox]"), ticked: !!x.querySelector("input[type=checkbox]")?.checked, note: [...x.querySelectorAll(".cc-note")].map((n) => n.textContent).join(" ") }])));
    const pre = { rows: await rowsNow(), ...(await page.evaluate(() => ({ commands: document.getElementById("cc-commands").textContent, send: document.getElementById("cc-send").disabled }))) };
    ok(["radio"].every((k) => !pre.rows[k].box && pre.rows[k].note.includes(texts.meshUsb)) && pre.rows.home.ticked && pre.rows.iata.ticked && pre.rows.pathHash.ticked && pre.rows.tx.box && !pre.send
      && !/set radio |reboot|advert/.test(pre.commands) && /set path\.hash\.mode 2/.test(pre.commands) && /set mqtt\.iata JKG/.test(pre.commands),
      `${tag}: Mend over the mesh offers the remote list; the radio over USB: ${JSON.stringify(pre)}`);
    await page.click("#cc-tick-tx");
    const plan = await page.$eval("#cc-commands", (e) => e.textContent.split("\n"));
    ok(plan.at(-1) === "set tx 14", `${tag}: the power last in the plan: ${plan.join(" | ")}`);
    const n0 = await page.evaluate(() => window.__cc.probes.length);
    await page.click("#cc-send");
    const nopw = await page.evaluate((n) => ({ status: document.getElementById("cc-mend-status").textContent, sent: window.__cc.probes.length - n }), n0);
    ok(nopw.status === texts.meshMendPw && nopw.sent === 0, `${tag}: no password: asked for it, nothing sent: ${nopw.status}`);
    const done = (k) => page.waitForFunction((x) => window.__cc.remote > x && /(utloggad|logged out|loggat ut)/i.test(document.getElementById("cc-login-status").textContent) && !document.getElementById("cc-login-go").disabled, { timeout: 120000 }, k);
    let cli = await page.evaluate(() => window.__cc.log.length), k = await page.evaluate(() => window.__cc.remote);
    // CFG-37: the IATA's read-back loses its first reply; the retry gets it. What the wait line says meanwhile.
    await page.evaluate(() => {
      window.__ccLoseOnce = ["get mqtt.iata"];
      window.__ccWait = [];
      const w = document.getElementById("cc-wait");
      new MutationObserver(() => { if (window.__ccWait.at(-1) !== w.textContent) window.__ccWait.push(w.textContent); }).observe(w, { childList: true, subtree: true, characterData: true });
    });
    await page.type("#cc-login-pw", PW);
    await page.click("#cc-send");
    await done(k);
    const mb = await page.evaluate((c) => ({ asked: [...new Set(window.__cc.log.slice(c))], inMend: Boolean(document.getElementById("cc-meshprog").closest("#cc-mend-step")) && document.getElementById("cc-meshprog").checkVisibility(),
      head: document.getElementById("cc-meshprog-head").textContent,
      steps: [...document.querySelectorAll("#cc-steps li")].map((li) => [li.dataset.cmd, li.dataset.state, li.classList.contains("retried")]),
      lost: document.getElementById("cc-fact-lost").textContent, now: document.getElementById("cc-now").textContent, wait: window.__ccWait.slice() }), cli);
    ok(JSON.stringify(mb.steps.filter(([c, st]) => c !== "login" && st !== "skipped").map(([c]) => c)) === JSON.stringify(mb.asked),
      `${tag}: Mend's bar lists exactly the commands sent, the read-back as the read planned it: ${mb.asked.join(", ")}`);
    const iataStep = mb.steps.find(([c]) => c === "get mqtt.iata");
    ok(mb.inMend && mb.head === texts.meshMendHead.replace("{name}", "SE-JKG-LOUTEST") && mb.steps[0][0] === "login" && mb.steps.at(-2)[0] === "set tx 14" && mb.steps.at(-1)[0] === "get tx"
      && mb.steps.some(([c]) => c === "set mqtt.iata JKG") && iataStep?.[1] === "done" && iataStep[2] && mb.steps.every(([, st]) => st === "done" || st === "skipped")
      && mb.lost === texts.lostValue.replace("{retried}", "1").replace("{lost}", "0") && mb.now === texts.nowDone.replace("{n}", String(mb.steps.length - 1)),
      `${tag}: the same bar in step 5 for Mend: the login, the lines, the read-backs, the power and its read-back; the lost reply fetched again: ${JSON.stringify(mb)}`);
    ok(mb.wait.some((x) => x.startsWith(texts.barRetry.split("{s}")[0])) && mb.wait.some((x) => x.startsWith(texts.barWaitWrite.split("{s}")[0])),
      `${tag}: the wait line said a retry and a write's wait: ${[...new Set(mb.wait.map((x) => x.slice(0, 30)))].join(" | ")}`);
    const m = await page.evaluate((c) => ({ asked: window.__cc.log.slice(c), dev: { tx: window.__cc.dev.tx, pathHash: window.__cc.dev.pathHash, iata: window.__cc.dev.iata, home: window.__cc.dev.home },
      rows: [...document.querySelectorAll("#cc-log li[data-row]")].map((li) => [li.dataset.row, li.className]), status: document.getElementById("cc-mend-status").textContent,
      compare: !document.getElementById("cc-compare").hidden, after: document.getElementById("cc-after-step").checkVisibility(), login: document.getElementById("cc-login-status").textContent }), cli);
    const writes = m.asked.filter((x) => /^set |^region \S+ \S|^region save$/.test(x));
    ok(writes.length >= 4 && new Set(writes).size === writes.length && m.asked.at(-2) === "set tx 14" && m.asked.at(-1) === "get tx" && writes.at(-1) === "set tx 14"
      && !m.asked.some((x) => /^(ver|get radio|reboot|advert|set radio)/.test(x)) && m.asked.includes("get path.hash.mode"),
      `${tag}: each write once, the power last and read back, only changed rows read back: ${m.asked.join(", ")}`);
    ok(m.dev.tx === 14 && m.dev.iata === "JKG" && m.dev.home === "se-jkp" && m.dev.pathHash === 2, `${tag}: the fake repeater kept what it was told: ${JSON.stringify(m.dev)}`);
    ok(m.rows.length === 4 && m.rows.every(([, c]) => c === "done") && ["home", "iata", "pathHash", "tx"].every((x) => m.rows.some(([r]) => r === x)) && m.status === texts.mended && m.compare && !m.after
      && m.login.includes(texts.meshMendDone), `${tag}: ok per row, before and after, no restart step: ${JSON.stringify(m.rows)} / ${m.status} / ${m.login}`);
    // The power again, its read-back lost: said, and no other write over the mesh.
    await page.click("#cc-tick-tx");
    await page.evaluate(() => { window.__ccLose = ["get tx"]; });
    cli = await page.evaluate(() => window.__cc.log.length); k = await page.evaluate(() => window.__cc.remote);
    await page.type("#cc-login-pw", PW);
    await page.click("#cc-send");
    await done(k);
    const f = await page.evaluate((c) => ({ asked: window.__cc.log.slice(c), status: document.getElementById("cc-mend-status").textContent, bad: document.getElementById("cc-mend-status").classList.contains("cc-bad"),
      send: document.getElementById("cc-send").disabled, tx: document.querySelector('#cc-log li[data-row="tx"]')?.className }), cli);
    ok(f.status === texts.meshTxFailed && f.bad && f.send && f.tx === "error" && f.asked.filter((x) => x.startsWith("set ")).length === 1 && f.asked.filter((x) => x === "get tx").length === 2,
      `${tag}: the power's read-back lost: said, no other write offered: ${f.asked.join(", ")} / ${f.status}`);
    // CFG-38: Mend has nothing it may offer now, so the report's status no longer names it.
    const st38 = await page.$eval("#cc-remote-status", (e) => e.textContent);
    ok(st38 && !st38.includes(texts.remoteMend.split("{n}")[0]) && st38.includes(texts.remoteTable.split("{faults}")[0]), `${tag}: the status names Mend only when it has something to change: ${st38}`);
    await page.evaluate(() => { window.__ccLose = null; });
  }
  if (shots) await page.screenshot({ path: `${shots}/remote-${road}${en ? "-en" : ""}${variant ? `-${variant}` : ""}.png`, fullPage: true });
  ok(!errors.length, `${tag}: no errors: ${errors.join(" | ")}`);
  await page.close();
}

// CFG-32e/f: a check over the mesh of a build with `get config`, each case on a page of its own: the commands sent, the
// report's rows, the bar and Read the rest. The strings are the firmware's (tests/data/get-config-v1.json).
const LOU24 = "esp32s3-v1.19.0-lou-24-asarrc-observer-aa69225 (Build: 23 Dec 2026)";
const CONFIGS = JSON.parse(readFileSync(new URL("../tests/data/get-config-v1.json", import.meta.url), "utf8")).vectors;
const configPages = (name) => Object.fromEntries(CONFIGS.find((v) => v.name === name).pages.map((p, i) => [i ? `get config ${i}` : "get config", p]));
async function runConfig(name, { config = null, ver = LOU24, quick = false, flood = false, lose = null, en = false, width = 1440, dark = false }, check) {
  const tag = `get config, ${name}${en ? " en" : ""}`;
  const page = await browser.newPage();
  await page.setViewport({ width, height: 900, hasTouch: width < 500 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }]);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.setRequestInterception(true);
  page.on("request", (r) => (r.url().startsWith(BEACON) ? r.respond({ status: 404, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: "{}" }) : r.continue()));
  await page.evaluateOnNewDocument((c, v, l) => { window.__ccBluetooth = true; window.__ccConfig = c; window.__ccVer = v; window.__ccLose = l; }, config, ver, lose);
  await page.evaluateOnNewDocument(fakeSerial);
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem("lan", "06"); } catch { /* blocked */ } });
  await page.goto(base + (en ? "/en/wizard/config-check/" : "/wizard/konfigkoll/"), { waitUntil: "networkidle0" });
  await page.click("#cc-connect-ble");
  await page.waitForFunction(() => !document.getElementById("cc-choice-step").hidden, { timeout: 30000 });
  await page.evaluate((f) => { if (!f) window.__ccContacts.find((c) => c[1] === 0xf4)[35] = 0; }, flood);
  await page.click("#cc-pick-remote");
  await page.waitForFunction(() => document.querySelectorAll("#cc-remote-list li").length > 0, { timeout: 15000 });
  await page.$eval("#cc-remote-list input[value^=F4F5F6]", (x) => x.click());
  await page.evaluate(() => { window.__ccWait = []; const w = document.getElementById("cc-wait"); new MutationObserver(() => window.__ccWait.push(w.textContent)).observe(w, { childList: true, subtree: true, characterData: true }); });
  const login = async (button) => {
    const k = await page.evaluate(() => window.__cc.remote || 0), n = await page.evaluate(() => window.__cc.log.length), t = Date.now();
    await page.type("#cc-login-pw", "hemlig-7Q");
    await page.click(button);
    await page.waitForFunction((x) => window.__cc.remote > x && /(logged out|loggat ut)/i.test(document.getElementById("cc-login-status").textContent) && !document.getElementById("cc-login-go").disabled, { timeout: 90000 }, k);
    return page.evaluate((c, ms) => ({ ms, asked: window.__cc.log.slice(c), status: document.getElementById("cc-remote-status").textContent, rest: document.getElementById("cc-remote-rest-box").checkVisibility(),
      rows: Object.fromEntries([...document.querySelectorAll("#cc-rows .cc-row")].map((x) => [x.dataset.key, { v: x.dataset.verdict, found: x.querySelector(".cc-found").textContent, html: x.querySelector(".cc-found").innerHTML }])),
      steps: [...document.querySelectorAll("#cc-steps li")].map((li) => [li.dataset.cmd, li.dataset.state, li.textContent]), air: document.getElementById("cc-fact-air").textContent, wait: window.__ccWait.slice(),
      wide: document.documentElement.scrollWidth <= innerWidth, texts: JSON.parse(document.getElementById("cc-texts").dataset.texts) }), n, Date.now() - t);
  };
  const r = await login(quick ? "#cc-login-quick" : "#cc-login-go");
  await check(r, tag, { page, login });
  if (shots) await page.screenshot({ path: `${shots}/config-${name.replace(/\W+/g, "-")}${en ? "-en" : ""}-${width}.png`, fullPage: true });
  ok(!errors.length, `${tag}: no errors: ${errors.join(" | ")}`);
  await page.close();
}
async function runConfigAll() {
  const noneOf = (r, v) => !Object.values(r.rows).some((x) => x.v === v);
  const singles = (r) => ["board", "region", "get tx", "get owner.info", "get mqtt6.preset"].every((c) => r.asked.includes(c));
  // One page, after a flooded login: the wait said, two commands, and an owner's text with markup shown as text.
  const EVIL = "<img src=x onerror=window.__ccRun=1>";
  const one = `c1,Heltec V3,SE-JKP-Torpa,57.7826,14.1618,se-jkp@ * eu europe se!,869618,62.5,8,8,16,1,1,47,0,10,121100,JKG,meshat.se,${EVIL.length}:${EVIL}`;
  await runConfig("one page", { config: { "get config": one }, flood: true }, async (r, tag, { page }) => {
    ok(r.asked.join() === "ver,get config" && r.steps.map((x) => x[0]).join() === "login,ver,get config" && r.steps[2][2].startsWith(r.texts.stepConfig), `${tag}: two commands: ${JSON.stringify(r.steps)}`);
    ok(r.ms >= 10000 && r.wait.some((x) => x === r.texts.barFlood.replace("{s}", "10")), `${tag}: the wait after the flooded login, said: ${r.ms} ms, ${r.wait.find((x) => /10/.test(x))}`);
    ok(!r.rest && noneOf(r, "notread") && noneOf(r, "notquick") && r.rows.tx.found.includes("16") && r.rows.home.v === "ok" && r.rows.regions.v === "ok" && r.rows.default.v === "ok" && r.rows.radio.v === "ok", `${tag}: every row read and judged: ${JSON.stringify(Object.entries(r.rows).map(([k, x]) => [k, x.v]))}`);
    ok(r.rows.owner.found.includes(EVIL) && !/<img/.test(r.rows.owner.html) && !(await page.evaluate(() => window.__ccRun)), `${tag}: the owner's text is text: ${r.rows.owner.html}`);
  });
  await runConfig("one page, quick", { config: { "get config": one }, quick: true, en: true, width: 390, dark: true }, (r, tag) => {
    ok(r.asked.join() === "ver,get config" && !r.rest && noneOf(r, "notquick") && r.ms < 10000 && r.wide, `${tag}: two commands, nothing left, no wait after a direct login: ${r.asked.join(", ")} / ${r.ms} ms / ${r.status}`);
  });
  await runConfig("several pages", { config: configPages("heavy") }, (r, tag) => {
    ok(r.asked.join() === "ver,get config,get config 1,get config 2" && r.steps.every((x) => x[1] === "done") && r.steps[4][2].startsWith(r.texts.stepConfigPart.replace("{n}", "3")), `${tag}: three pages, named on the bar: ${JSON.stringify(r.steps)}`);
    ok(!r.rest && noneOf(r, "notread") && /Lars Öberg/.test(r.rows.owner.found) && /se-jkp-aneby/.test(r.rows.regions.found), `${tag}: the pages joined: ${r.rows.owner.found}`);
  });
  await runConfig("a lost page", { config: configPages("heavy"), lose: ["get config 1"], quick: true }, async (r, tag, { page, login }) => {
    ok(r.asked.join() === "ver,get config,get config 1,get config 1,get config 2" && r.rows.tx.v === "notread" && r.rest && r.status.includes(r.texts.remotePartial.split("{n}")[1]), `${tag}: not read, Read the rest offered: ${r.asked.join(", ")} / ${r.status}`);
    await page.evaluate(() => { window.__ccLose = null; });
    const rest = await login("#cc-remote-rest");
    ok(rest.asked.join() === "get config 1" && !rest.rest && noneOf(rest, "notread") && /Lars Öberg/.test(rest.rows.owner.found), `${tag}: Read the rest asks for that page alone: ${rest.asked.join(", ")} / ${rest.status}`);
  });
  const owner40 = configPages("loutest-owner-40"), bad = owner40["get config 1"].replace("070", "071");
  await runConfig("a bad crc once", { config: { ...owner40, "get config 1": [bad, owner40["get config 1"]] } }, (r, tag) => {
    ok(r.asked.join() === "ver,get config,get config 1,get config,get config 1" && r.rows.owner.found.includes("070-000") && r.steps.length === 6, `${tag}: all pages once more: ${r.asked.join(", ")}`);
  });
  await runConfig("a bad crc twice", { config: { ...owner40, "get config 1": bad } }, (r, tag) => {
    ok(r.asked.filter((c) => c.startsWith("get config")).length === 4 && singles(r) && noneOf(r, "notread") && !r.rows.owner.found.includes("071"), `${tag}: the single commands: ${r.asked.join(", ")}`);
  });
  for (const [name, config, ver, asks] of [["unsupported", null, LOU24, 1], ["an unknown version", { "get config": one.replace("c1,", "c2,") }, LOU24, 1], ["a stock build", { "get config": one }, "v1.19.0 (Build: 1 Jan 2026)", 0]]) {
    await runConfig(name, { config, ver }, (r, tag) => {
      ok(r.asked.filter((c) => c.startsWith("get config")).length === asks && ["board", "region", "get tx", "get owner.info"].every((c) => r.asked.includes(c)) && noneOf(r, "notread") && r.rows.tx.found.includes("22"), `${tag}: ${asks ? "asked once, then" : "not asked;"} the single commands: ${r.asked.join(", ")}`);
    });
  }
}

// CFG-35: a companion whose name holds markup: shown as text after the kind, in parentheses, and nowhere run as HTML.
async function runName() {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const NAME = '<img src=x onerror="window.__xss=1">Kompis';
  await page.evaluateOnNewDocument((n) => { window.__ccBluetooth = true; window.__ccCompName = n; }, NAME);
  await page.evaluateOnNewDocument(fakeSerial);
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem("lan", "06"); } catch { /* blocked */ } });
  await page.goto(base + "/wizard/konfigkoll/", { waitUntil: "networkidle0" });
  await page.click("#cc-connect-ble");
  await page.waitForFunction(() => !document.getElementById("cc-choice-step").hidden, { timeout: 20000 });
  const r = await page.evaluate(() => ({ text: document.getElementById("cc-device").textContent, imgs: document.querySelectorAll("#config-check img").length,
    span: document.querySelector("#cc-device .cc-devname")?.textContent, note: document.getElementById("cc-pick-comp-note").textContent, xss: window.__xss === 1 }));
  ok(r.text === `Ansluten enhet: Companion (${NAME})` && r.span === NAME && r.note.includes(NAME) && !r.imgs && !r.xss, `name with markup: shown as text: ${JSON.stringify(r)}`);
  if (shots) await page.screenshot({ path: `${shots}/choice-390.png`, fullPage: false });
  ok(!errors.length, `name with markup: no errors: ${errors.join(" | ")}`);
  await page.close();
}

// UX-SV-26: a browser without Web Bluetooth (Firefox, Safari, an iPhone): the button shown but off, focusable,
// the reason under it on hover, focus or tap, and as its description; a click connects nothing.
// UX-SV-30: the reason is a tooltip: nothing after it moves, it stays inside the screen, the pointer may rest on it,
// Escape closes it.
async function runNoBle(ua, en, width, dark, want) {
  const tag = `no Bluetooth ${width}${en ? " en" : ""}${dark ? " dark" : ""}`;
  const page = await browser.newPage();
  await page.setViewport({ width, height: 900, hasTouch: width < 500 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }]);
  await page.setUserAgent(ua);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.evaluateOnNewDocument(() => { delete Navigator.prototype.bluetooth; delete navigator.bluetooth; });
  await page.evaluateOnNewDocument(fakeSerial);
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem("lan", "06"); } catch { /* blocked */ } });
  await page.goto(base + (en ? "/en/wizard/config-check/" : "/wizard/konfigkoll/"), { waitUntil: "networkidle0" });
  const look = () => page.evaluate(() => {
    const b = document.getElementById("cc-connect-ble"), h = document.getElementById("cc-ble-why");
    return { has: "bluetooth" in navigator, shown: b.checkVisibility(), disabled: b.disabled, aria: b.getAttribute("aria-disabled"), desc: b.getAttribute("aria-describedby"),
      hint: h.checkVisibility(), text: h.textContent, focused: document.activeElement === b,
      below: Math.round(b.closest("p").nextElementSibling.getBoundingClientRect().top * 10) / 10,
      left: Math.round(h.getBoundingClientRect().left), right: Math.round(h.getBoundingClientRect().right), screen: document.documentElement.clientWidth };
  });
  let r = await look();
  const still = r.below;
  ok(!r.has && r.shown && !r.disabled && r.aria === "true" && r.desc === "cc-ble-why" && !r.hint && r.text === want, `${tag}: the button off, its reason as its description: ${JSON.stringify(r)}`);
  if (width < 500) await page.tap("#cc-connect-ble"); else await page.hover("#cc-connect-ble");
  r = await look();
  ok(r.hint, `${tag}: ${width < 500 ? "a tap" : "hover"} shows the reason`);
  ok(r.below === still, `${tag}: the reason moves nothing below it: ${still} -> ${r.below} px`);
  ok(r.left >= 0 && r.right <= r.screen, `${tag}: the reason stays inside the screen: ${r.left}..${r.right} of ${r.screen}`);
  if (width >= 500) {
    const h = await page.$eval("#cc-ble-why", (e) => { const q = e.getBoundingClientRect(); return { x: q.left + 10, y: q.top + q.height / 2 }; });
    await page.mouse.move(h.x, h.y, { steps: 8 });
    ok((await look()).hint, `${tag}: the pointer may move onto the reason and it stays`);
    await page.keyboard.press("Escape");
    ok(!(await look()).hint, `${tag}: Escape closes it`);
    await page.mouse.move(0, 0);
    await page.hover("#cc-connect-ble");
  }
  if (shots) await page.screenshot({ path: join(shots, `cc-noble-${width}-${dark ? "dark" : "light"}.png`), clip: await page.$eval("#cc-connect-ble", (b) => { const f = b.closest("fieldset").getBoundingClientRect(); return { x: 0, y: f.top + scrollY, width: innerWidth, height: Math.min(f.height, 500) }; }) });
  if (width < 500) await page.tap("h1"); else await page.mouse.move(0, 0);
  ok(!(await look()).hint, `${tag}: and it goes again`);
  await page.focus("#cc-connect-ble");
  r = await look();
  ok(r.focused && r.hint && r.below === still, `${tag}: focus shows the reason, moving nothing`);
  if (shots) await page.screenshot({ path: join(shots, `cc-noble-${width}-${dark ? "dark" : "light"}-focus.png`), clip: await page.$eval("#cc-connect-ble", (b) => { const f = b.closest("fieldset").getBoundingClientRect(); return { x: 0, y: f.top + scrollY, width: innerWidth, height: Math.min(f.height, 500) }; }) });
  await page.click("#cc-connect-ble");
  ok(!(await page.$eval("#cc-status", (e) => e.textContent)) && (await page.evaluate(() => window.__cc.probes.length)) === 0, `${tag}: a click connects nothing`);
  ok(!errors.length, `${tag}: no errors: ${errors.join(" | ")}`);
  await page.close();
}
// CFG-34: the browser says Bluetooth is unavailable (getAvailability() false) and is wrong: the warning shows, inside
// the screen, the button stays on and is described by it, and the companion connects; then the warning is gone.
async function runBleOff(path, width, dark) {
  const en = path.startsWith("/en/"), tag = `Bluetooth said off ${path} ${width}${dark ? " dark" : ""}`;
  const page = await browser.newPage();
  await page.setViewport({ width, height: 900, hasTouch: width < 500 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }]);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.evaluateOnNewDocument(() => { window.__ccBluetooth = true; window.__ccBleOff = true; });
  await page.evaluateOnNewDocument(fakeSerial);
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem("lan", "06"); } catch { /* blocked */ } });
  await page.goto(base + path, { waitUntil: "networkidle0" });
  const r = await page.evaluate(() => {
    const b = document.getElementById("cc-connect-ble"), w = document.getElementById("cc-ble-off"), q = w.getBoundingClientRect();
    return { disabled: b.disabled, aria: b.getAttribute("aria-disabled"), desc: b.getAttribute("aria-describedby"), warn: w.checkVisibility(), text: w.textContent,
      inside: q.left >= 0 && q.right <= document.documentElement.clientWidth && w.scrollWidth <= w.clientWidth, wide: document.documentElement.scrollWidth > document.documentElement.clientWidth };
  });
  ok(!r.disabled && !r.aria && r.desc === "cc-ble-off", `${tag}: the button stays on, the warning as its description: ${JSON.stringify(r)}`);
  ok(r.warn && r.inside && !r.wide && (en ? /try to connect anyway/ : /försöka ansluta ändå/).test(r.text), `${tag}: the warning shows, inside the screen`);
  if (shots) await page.screenshot({ path: join(shots, `cc-bleoff-${path.replace(/\W+/g, "-")}${width}${dark ? "-dark" : ""}.png`) });
  await page.click("#cc-connect-ble");
  await page.waitForFunction(() => document.getElementById("cc-connect-step").classList.contains("cc-connected"), { timeout: 20000 }).catch(() => {});
  const after = await page.evaluate(() => ({ ble: window.__cc.ble || 0, device: document.getElementById("cc-device").textContent, warn: document.getElementById("cc-ble-off").checkVisibility() }));
  ok(after.ble === 1 && /Companion/.test(after.device) && !after.warn, `${tag}: a click connects the companion, and the warning goes: ${JSON.stringify(after)}`);
  ok(!errors.length, `${tag}: no errors: ${errors.join(" | ")}`);
  await page.close();
}
async function runBleOffAll() {
  await runBleOff("/wizard/konfigkoll/", 1440, false);
  await runBleOff("/en/wizard/config-check/", 390, true);
  await runBleOff("/wizard/companion-snabb/", 390, false);
  await runBleOff("/en/wizard/companion-snabb/", 1440, false);
}
// CFG-46: at 390 px the pager's links stand one above the other, so no title breaks inside a word.
async function runPager(path, width) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: 900 });
  await page.goto(base + path, { waitUntil: "networkidle0" });
  const r = await page.evaluate(() => {
    const broken = [], links = [...document.querySelectorAll(".pager a")];
    for (const a of links) for (const n of a.childNodes) if (n.nodeType === 3) for (const m of n.data.matchAll(/[^\s\u00ad-]+/g)) {
      const q = document.createRange(); q.setStart(n, m.index); q.setEnd(n, m.index + m[0].length);
      if (new Set([...q.getClientRects()].map((x) => Math.round(x.top))).size > 1) broken.push(m[0]);
    }
    return { n: links.length, broken, rows: new Set(links.map((a) => Math.round(a.getBoundingClientRect().top))).size, wide: document.documentElement.scrollWidth > document.documentElement.clientWidth };
  });
  ok(r.n && !r.broken.length && !r.wide && (width < 500 ? r.rows === r.n : r.rows === 1), `pager ${path} ${width}: no word broken: ${JSON.stringify(r)}`);
  if (shots) { await page.$eval(".pager", (e) => e.scrollIntoView({ block: "center" })); await page.screenshot({ path: join(shots, `pager-${path.replace(/\W+/g, "-")}${width}.png`) }); }
  await page.close();
}
async function runPagerAll() {
  for (const p of ["/wizard/companion-snabb/", "/en/wizard/companion-snabb/"]) for (const w of [390, 1440]) await runPager(p, w);
}
// CFG-43: the companion's quick setup, over USB and over Bluetooth, on its own page (/wizard/companion-snabb/) and in
// Konfigkollen for a companion that looks new. Checks the steps (name, radio, region, then the position folded away and
// last), that no password, Observer or Wi-Fi field is offered, the frames sent (and nothing before the confirm), the
// read-back and the report after it. `where`: "wizard" or "konfigkoll"; `pos`: pick a position ("map" or "fields",
// the map library blocked); `width`/`dark` for the screenshots.
// CFG-44 `channels`: "add" ticks the region's channels box on a companion with an empty slot 1 and its own channel in
// slot 2; "off" leaves it unticked on that companion; "have" ticks it on one that already has the region's channel. CFG-45: the name field starts empty, the
// county's prefix only its placeholder, and a name without the prefix is sent as it is.
async function runCompanionQuick(road, en, where, { pos = null, width = 1440, dark = false, fresh = true, channels = null } = {}) {
  const tag = `companion quick ${where} ${road}${en ? " en" : ""}${pos ? ` pos ${pos}` : ""}${fresh ? "" : " configured"}${channels ? ` channels ${channels}` : ""} ${width}${dark ? " dark" : ""}`;
  const page = await browser.newPage();
  await page.setViewport({ width, height: 900, hasTouch: width < 500 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }]);
  const errors = [], foreign = [];
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    if (pos === "fields" && /maplibre-gl\.mjs$/.test(r.url())) { r.abort(); return; }
    if (r.url().startsWith(BEACON)) { r.respond({ status: 404, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: '{"error":{"code":"not_found"}}' }); return; }
    if (!r.url().startsWith(base) && !r.url().startsWith("data:") && !r.url().startsWith(TILES)) foreign.push(r.url());
    r.continue();
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.evaluateOnNewDocument((road, fresh, channels) => { if (road === "usb") window.__ccCompanion = true; else window.__ccBluetooth = true; window.__ccCompFresh = fresh;
    if (channels === "add" || channels === "off") window.__ccCompChannels = ["Public", "", "#mine"]; }, road, fresh, channels);
  await page.evaluateOnNewDocument(fakeSerial);
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem("lan", "06"); } catch { /* blocked */ } });
  const url = where === "wizard" ? (en ? "/en/wizard/companion-snabb/" : "/wizard/companion-snabb/") : (en ? "/en/wizard/config-check/" : "/wizard/konfigkoll/");
  await page.goto(base + url, { waitUntil: "networkidle0" });
  const shot = async (name) => {
    if (!shots) return;
    await page.evaluate(() => new Promise((done) => {
      const m = document.getElementById("cc-cquick-map")?.mapInstance;
      if (!m || !document.getElementById("cc-cquick-posbox").open) { done(); return; }
      setTimeout(() => { setTimeout(done, 15000); m.once("idle", done); m.triggerRepaint(); }, 400);
    }));
    await page.screenshot({ path: join(shots, `cquick-${where}-${road}${en ? "-en" : ""}-${width}${dark ? "-dark" : ""}-${name}.png`), fullPage: true });
  };
  await page.click(road === "usb" ? "#cc-connect" : "#cc-connect-ble");
  if (where === "konfigkoll") {
    await page.waitForFunction(() => !document.getElementById("cc-choice-step").hidden, { timeout: 30000 });
    await page.click("#cc-pick-comp");
  }
  await page.waitForFunction(() => document.getElementById("cc-companion-step") && !document.getElementById("cc-status").textContent.match(/^(Läser|Reading)/) && window.__cc.probes.some((x) => /^(ble )?40$/.test(x)), { timeout: 30000 });
  await page.waitForFunction(() => document.getElementById("cc-cquick-step").checkVisibility() || document.getElementById("cc-companion-step").checkVisibility(), { timeout: 10000 });
  const v = await page.evaluate(() => {
    const step = document.getElementById("cc-cquick-step"), seen = (id) => document.getElementById(id).checkVisibility();
    const parts = [...step.querySelectorAll("#cc-cquick-name, #cc-cquick-radio, #cc-cquick-scope, #cc-cquick-ch, #cc-cquick-posbox, #cc-cquick-go")].map((e) => e.id);
    const text = step.textContent.replace(/\u00ad/g, "");
    return { quick: seen("cc-cquick-step"), report: seen("cc-companion-step"), mend: seen("cc-comp-mend"), choice: seen("cc-choice-step"), parts,
      legend: step.querySelector("legend").textContent.replace(/\u00ad/g, "").trim(), name: document.getElementById("cc-cquick-name").value, placeholder: document.getElementById("cc-cquick-name").placeholder, go: document.getElementById("cc-cquick-go").disabled,
      box: document.getElementById("cc-cquick-ch").checked, chlist: [...document.querySelectorAll("#cc-cquick-chlist li")].map((l) => `${l.dataset.state}:${l.textContent}`),
      open: document.getElementById("cc-cquick-posbox").open, summary: document.querySelector("#cc-cquick-posbox > summary").textContent,
      last: document.getElementById("cc-cquick-posbox").compareDocumentPosition(document.getElementById("cc-cquick-scope")) & Node.DOCUMENT_POSITION_PRECEDING,
      inputs: [...step.querySelectorAll("input")].map((i) => `${i.type}#${i.id}`), banned: /lösenord|password|observer|mqtt|wi-?fi|iata/i.test(text.replace(/Lösenord och nycklar rörs inte|Passwords and keys are not touched/, "")),
      lines: Object.fromEntries([...step.querySelectorAll(".cc-cquick-list li[data-key]")].map((l) => [l.dataset.key, l.dataset.state])),
      why: document.getElementById("cc-cquick-why").textContent, offer: seen("cc-cquick-offer"), sent: window.__cc.comp.written.length };
  });
  if (!fresh) {
    // Configured: Konfigkollen shows the report, with the quick setup one button away; nothing put away.
    ok(!v.quick && v.report && v.offer, `${tag}: a configured companion gets the report, quick setup offered from it: ${JSON.stringify([v.quick, v.report, v.offer])}`);
    await page.click("#cc-cquick-open");
    const o = await page.evaluate(() => ({ quick: document.getElementById("cc-cquick-step").checkVisibility(), report: document.getElementById("cc-companion-step").checkVisibility(), name: document.getElementById("cc-cquick-name").value }));
    ok(o.quick && o.report && o.name === "SE-JKP-Kompis", `${tag}: the button opens it, the name its own: ${JSON.stringify(o)}`);
    // CFG-45: the report says nothing about the name: shown, not judged, no Mend row for it.
    const nm = await page.evaluate(() => ({ verdict: document.querySelector('#cc-companion-rows .cc-row[data-key="name"]')?.dataset.verdict,
      mend: !!document.querySelector('#cc-companion-rows .cc-row[data-key="name"] input[type="checkbox"]') }));
    ok(nm.verdict === "info" && !nm.mend, `${tag}: the report shows the name, never advises on it: ${JSON.stringify(nm)}`);
    ok(!errors.length, `${tag}: no errors: ${errors.join(" | ")}`);
    await page.close();
    return;
  }
  const num = where === "wizard" ? "2" : "3";
  ok(v.quick && !v.report && !v.mend && (where === "wizard" ? !v.choice : true), `${tag}: the quick setup alone; the report waits: ${JSON.stringify([v.quick, v.report, v.mend, v.choice])}`);
  ok(v.legend === `${num} ${en ? "Quick setup" : "Snabbkonfiguration"}`, `${tag}: step ${num}: ${v.legend}`);
  ok(JSON.stringify(v.parts) === '["cc-cquick-name","cc-cquick-radio","cc-cquick-scope","cc-cquick-ch","cc-cquick-posbox","cc-cquick-go"]' && v.last,
    `${tag}: name, radio, region, the channels box, then the position last: ${JSON.stringify(v.parts)}`);
  ok(!v.open && v.summary === (en ? "Position – optional" : "Position – valfritt"), `${tag}: the position folded away: ${v.summary}`);
  ok(!v.banned && !v.inputs.some((x) => /^password/.test(x)) && JSON.stringify(v.inputs) === '["text#cc-cquick-name","checkbox#cc-cquick-ch","text#cc-cquick-lat","text#cc-cquick-lon"]',
    `${tag}: no password, Observer or Wi-Fi field: ${JSON.stringify(v.inputs)}`);
  ok(JSON.stringify(v.lines) === '{"radio":"set","pathHash":"set","tx":"ok","scope":"set"}', `${tag}: radio, path hash and region to be set, power kept: ${JSON.stringify(v.lines)}`);
  ok(/01020304/.test(v.why) && v.why.split(",").length === 3, `${tag}: the three signs: ${v.why}`);
  ok(v.name === "" && v.placeholder === "SE-JKP-…" && v.go && v.sent === 0, `${tag}: the name empty, the county's prefix its placeholder; nothing to send, nothing sent: ${JSON.stringify([v.name, v.placeholder])}`);
  // CFG-44: the box off by default, and it already says which channel would go where.
  const slots = channels === "add" || channels === "off" ? ["Public", "", "#mine", ""] : ["Public", "#test-se-jkp", "", "#wardriving"];
  const chans = OFFERED.map((name) => { const there = slots.includes(name), at = there ? -1 : slots.indexOf(""); if (at >= 0) slots[at] = name; return { name, there, at }; });
  const adds = chans.filter((c) => !c.there), ticked = channels === "add" || channels === "have" ? adds : [];
  const chWant = chans.map((c) => (c.there ? `ok:${c.name} ${en ? "is already there" : "finns redan"}` : `off:${c.name} ${en ? "in slot" : "på plats"} ${c.at + 1}`));
  ok(!v.box && JSON.stringify(v.chlist) === JSON.stringify(chWant), `${tag}: the channels box off; what it would add shown: ${JSON.stringify(v.chlist)}`);
  if (channels === "add" || channels === "have") {
    await page.click("#cc-cquick-ch");
    const shown = await page.$$eval("#cc-cquick-chlist li", (l) => l.map((x) => x.dataset.state));
    ok(JSON.stringify(shown) === JSON.stringify(chans.map((c) => (c.there ? "ok" : "set"))), `${tag}: ticked: ${JSON.stringify(shown)}`);
  }
  await shot("1-form");
  await page.focus("#cc-cquick-name");
  await page.keyboard.type("Kalle");
  let want = null;
  if (pos) {
    await page.click("#cc-cquick-posbox > summary");
    if (pos === "fields") {
      await page.waitForFunction(() => !document.getElementById("cc-cquick-fields").hidden, { timeout: 10000 });
      await page.type("#cc-cquick-lat", "57,78264");
      await page.type("#cc-cquick-lon", "14.16179");
      want = { lat: 57.783, lon: 14.162 };
    } else {
      await page.waitForSelector('#cc-cquick-map[data-ready="true"]', { timeout: 20000 });
      await page.$eval("#cc-cquick-map", (e) => e.scrollIntoView({ block: "center" }));
      const at = await page.$eval("#cc-cquick-map canvas", (c) => { const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await page.mouse.click(at.x, at.y);
      await page.waitForFunction(() => document.querySelector("#cc-cquick-where dl"), { timeout: 5000 });
      const shown = (await page.$eval("#cc-cquick-where", (e) => e.textContent)).match(/(\d+[,.]\d+)/g).map((x) => Number(x.replace(",", ".")));
      want = { lat: shown[0], lon: shown[1] };
      ok(Math.abs(want.lat - 57.6) < 0.6 && Math.abs(want.lon - 14.5) < 1.2 && String(want.lat).split(".")[1].length <= 3, `${tag}: a click on the map, in the county, rounded to 3 decimals: ${JSON.stringify(want)}`);
    }
    await shot("2-position");
  }
  ok(!(await page.$eval("#cc-cquick-go", (b) => b.disabled)), `${tag}: a name: the button is on`);
  await page.click("#cc-cquick-go");
  const plan = await page.$$eval("#cc-cquick-plan li", (l) => l.map((x) => x.dataset.key || "note"));
  const planWant = ["name", "radio", "pathHash", "scope", ...(pos ? ["position"] : []), ...ticked.map(() => "channel"), ...(pos ? ["note"] : [])];
  ok(JSON.stringify(plan) === JSON.stringify(planWant), `${tag}: the confirm lists what is set: ${JSON.stringify(plan)}`);
  ok((await page.evaluate(() => window.__cc.comp.written.length)) === 0, `${tag}: nothing written before the confirm`);
  await shot("3-confirm");
  await page.click("#cc-cquick-yes");
  await page.waitForFunction(() => document.getElementById("cc-companion-step").checkVisibility() && document.getElementById("cc-cquick-log").children.length, { timeout: 30000 });
  const after = await page.evaluate(() => ({ written: window.__cc.comp.written.slice(), comp: { ...window.__cc.comp, written: undefined },
    log: [...document.querySelectorAll("#cc-cquick-log li")].map((l) => l.className), status: document.getElementById("cc-cquick-status").textContent,
    rows: Object.fromEntries([...document.querySelectorAll("#cc-companion-rows .cc-row")].map((x) => [x.dataset.key, x.dataset.verdict])),
    name: document.querySelector('#cc-companion-rows .cc-row[data-key="name"] .cc-found')?.textContent || "",
    slots: [0, 1, 2, 3].map((i) => (window.__ccCompChannelsNow ? window.__ccCompChannelsNow()[i] : null)), reread: window.__cc.probes.filter((x) => /^(ble )?0103/.test(x)).length, legend: document.querySelector("#cc-companion-step > legend").textContent.trim() }));
  const codes = after.written.map((h) => h.slice(0, 2));
  const wantCodes = ["08", "3d", "3f", ...(pos ? ["0e", "26"] : []), ...ticked.map(() => "20"), "0b"];
  ok(JSON.stringify(codes) === JSON.stringify(wantCodes), `${tag}: the frames sent, the radio last: ${JSON.stringify(codes)}`);
  const hexName = [...new TextEncoder().encode("Kalle")].map((b) => b.toString(16).padStart(2, "0")).join("");
  ok(after.written[0] === `08${hexName}` && after.written[1] === "3d0002" && after.written.at(-1).startsWith("0bf2440d0024f400000808"), `${tag}: name, path hash and radio byte for byte: ${after.written.join(" ")}`);
  if (pos) {
    const i32 = (n) => { const b = new DataView(new ArrayBuffer(4)); b.setInt32(0, Math.round(n * 1e6), true); return [0, 1, 2, 3].map((i) => b.getUint8(i).toString(16).padStart(2, "0")).join(""); };
    ok(after.written[3] === `0e${i32(want.lat)}${i32(want.lon)}` && after.written[4] === "2601150101", `${tag}: the rounded position, and sharing it with the other bytes kept: ${after.written[3]} ${after.written[4]}`);
  }
  if (channels === "add") {
    const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
    const frames = await Promise.all(adds.map(async (c) => { const n = new TextEncoder().encode(c.name);
      return `20${hex([c.at])}${hex(n).padEnd(64, "0")}${hex(new Uint8Array(await crypto.subtle.digest("SHA-256", n)).slice(0, 16))}`; }));
    const f = after.written.filter((h) => h.startsWith("20"));
    ok(JSON.stringify(f) === JSON.stringify(frames) && JSON.stringify(after.slots.map((s) => s || "")) === JSON.stringify(slots),
      `${tag}: the channels into empty slots only, their hashtag keys; the owner's own channel kept: ${f.join(" ")} ${JSON.stringify(after.slots)}`);
  }
  if (channels === "off") ok(!after.written.some((h) => h.startsWith("20")) && JSON.stringify(after.slots.slice(0, 3)) === '["Public","","#mine"]',
    `${tag}: the box off: no channel frame, the empty slot left empty: ${JSON.stringify(after.slots)}`);
  ok(after.comp.name === "Kalle" && after.comp.scope === "se-jkp" && after.comp.freq === 869618 && after.comp.sf === 8 && after.comp.pathHash === 2, `${tag}: the companion has them: ${JSON.stringify(after.comp)}`);
  ok(after.log.length === codes.length - (pos ? 1 : 0) && after.log.every((c) => c === "ok") && /(Klart|Done)/.test(after.status), `${tag}: read back, each item ok: ${JSON.stringify(after.log)} ${after.status}`);
  ok(after.reread >= 2 && after.name.endsWith("Kalle") && after.rows.radio === "ok" && after.rows.scope === "ok" && after.legend.startsWith(String(Number(num) + 1)),
    `${tag}: the report after the read-back, step ${Number(num) + 1}: ${JSON.stringify([after.rows, after.name, after.legend])}`);
  await shot("4-done");
  ok(!foreign.length, `${tag}: no other origin asked: ${foreign.join(" ")}`);
  ok(!errors.length, `${tag}: no errors: ${errors.join(" | ")}`);
  await page.close();
}
// CFG-43: a repeater on the companion's quick setup page is pointed to the repeater's, and nothing is read.
async function runCompanionQuickRepeater() {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.evaluateOnNewDocument(fakeSerial);
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem("lan", "06"); } catch { /* blocked */ } });
  await page.goto(base + "/wizard/companion-snabb/", { waitUntil: "networkidle0" });
  await page.click("#cc-connect");
  await page.waitForFunction(() => !document.getElementById("cc-cquick-repeater").hidden, { timeout: 40000 });
  const r = await page.evaluate(() => ({ link: document.querySelector("#cc-cquick-repeater a")?.getAttribute("href"), log: window.__cc.log.slice(),
    steps: ["cc-report-step", "cc-cquick-step", "cc-companion-step"].filter((id) => !document.getElementById(id).hidden) }));
  ok(/repeater-snabb\/$/.test(r.link) && !r.log.some((c) => c !== "ver" && !c.startsWith("get ")) && !r.steps.length, `companion quick wizard: a repeater is pointed to the repeater's quick setup, nothing written: ${JSON.stringify(r)}`);
  ok(!errors.length, `companion quick wizard repeater: no errors: ${errors.join(" | ")}`);
  await page.close();
}
const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";

try {
  // CFG-43: CC_ONLY=cquick runs only the companion quick setup's cases (for a mutation check).
  if (process.env.CC_ONLY === "cquick") {
    await runCompanionQuick("usb", false, "wizard", { pos: "fields" });
    await runCompanionQuick("bluetooth", false, "konfigkoll");
    await runCompanionQuick("usb", false, "wizard", { channels: "add" });
    await runCompanionQuick("bluetooth", false, "wizard", { channels: "off" });
    await runCompanionQuick("bluetooth", true, "konfigkoll", { channels: "have" });
    await runCompanionQuick("bluetooth", false, "konfigkoll", { fresh: false });
    await runCompanionQuickRepeater();
    throw "only";
  }
  // CFG-34, CFG-46: CC_ONLY=bleoff runs only the Bluetooth warning and the pager.
  if (process.env.CC_ONLY === "bleoff") { await runBleOffAll(); await runPagerAll(); throw "only"; }
  // CFG-32e: CC_ONLY=config runs only the cases of `get config`.
  if (process.env.CC_ONLY === "config") { await runConfigAll(); throw "only"; }
  await runBleOffAll();
  await runPagerAll();
  await runConfigAll();
  await runNoBle(FIREFOX, false, 1440, false, "Firefox kan inte ansluta med Bluetooth. Använd Chrome eller Edge på en dator eller Android.");
  await runNoBle(FIREFOX, true, 1440, true, "Firefox cannot connect with Bluetooth. Use Chrome or Edge on a computer or Android.");
  await runNoBle(IPHONE, false, 390, false, "Ingen webbläsare på iPhone eller iPad kan ansluta med Bluetooth. Använd Chrome eller Edge på en dator eller Android.");
  await runNoBle(IPHONE, true, 390, true, "No browser on iPhone or iPad can connect with Bluetooth. Use Chrome or Edge on a computer or Android.");
  await runName();
  await runCompanion("usb", false);
  await runCompanion("bluetooth", true);
  await runCompanion("usb", true, "stock");
  await runCompanion("bluetooth", false, "drop");
  await runCompanion("bluetooth", false, "fail");
  await runCompanion("bluetooth", true, "fail");
  await runCompanion("usb", false, "boot");
  await runCompanion("usb", false, "mend");
  await runCompanionQuick("usb", false, "wizard", { pos: "fields" });
  await runCompanionQuick("bluetooth", true, "wizard", { pos: "map" });
  await runCompanionQuick("bluetooth", false, "konfigkoll");
  await runCompanionQuick("usb", true, "konfigkoll", { pos: "map", width: 390, dark: true });
  await runCompanionQuick("usb", false, "wizard", { channels: "add" });
  await runCompanionQuick("bluetooth", false, "wizard", { channels: "off" });
  await runCompanionQuick("bluetooth", true, "konfigkoll", { channels: "have" });
  await runCompanionQuick("usb", false, "konfigkoll", { channels: "add", pos: "fields", width: 390 });
  await runCompanionQuick("bluetooth", false, "konfigkoll", { fresh: false });
  await runCompanionQuickRepeater();
  await run("/wizard/konfigkoll/", 1440, true, false, "se", { lat: "57.78260", lon: "14.16180" });
  await run("/en/wizard/config-check/", 390, true, true, "14");
  await run("/wizard/konfigkoll/", 1440, false, false, "se", { lat: "57.78260", lon: "14.16180" }, true);
  await runFresh(1440, true, false);
  await runFresh(390, false, true);
  await runFresh(390, true, false, true);
  await runFresh(1440, false, true, true, true);
} catch (e) {
  if (e !== "only") throw e;
} finally {
  await browser.close();
  server.close();
}
process.exit(fail);
