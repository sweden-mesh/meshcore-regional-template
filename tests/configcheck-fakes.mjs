// CFG-29: fake ports, a fake console, a fake companion on USB and on Bluetooth, for the transport and detection tests.
import assert from "node:assert/strict";
import { NUS, toHex, concat } from "../assets/js/configcheck/companion/frames.js";

const later = (fn, ms = 2) => setTimeout(fn, ms);
const KEY = Array.from({ length: 32 }, (_, i) => i + 1);
export const SELF_INFO = Uint8Array.from([5, 1, 22, 22, ...KEY, ...new Array(22).fill(0), ...Buffer.from("Kompis"), 0]);
const framed = (payload) => concat(Uint8Array.of(0x3e, payload.length & 0xff, payload.length >> 8), payload);

// A serial port. `device(bytes, emit)` is what sits on it.
export function fakePort(device) {
  const log = { opens: 0, closes: 0, written: [], baud: [] };
  const port = {
    log,
    async open({ baudRate }) {
      log.opens++; log.baud.push(baudRate);
      let ctrl;
      this.readable = new ReadableStream({ start(c) { ctrl = c; } });
      this.writable = new WritableStream({ write(chunk) { log.written.push(Uint8Array.from(chunk)); device(Uint8Array.from(chunk), (b) => later(() => { try { ctrl.enqueue(b); } catch { /* closed */ } })); } });
      this.ctrl = () => ctrl;
    },
    async close() { log.closes++; },
  };
  return port;
}

// A repeater console as the firmware's loop: printable characters echoed and kept, a line run at "\r".
export function consoleDevice(answer, lines = []) {
  let line = "";
  const enc = new TextEncoder();
  return (bytes, emit) => {
    for (const b of bytes) {
      if (b === 13) {
        lines.push(line);
        const reply = answer(line);
        emit(enc.encode("\r\n" + (reply ? `  -> ${reply}\r\n` : "")));
        line = "";
      } else if (b >= 0x20) { line += String.fromCharCode(b); emit(Uint8Array.of(b)); }
    }
  };
}

// A companion on USB: '<' len payload in, '>' len payload out; text is ignored. Boot text first, as an ESP32 prints.
export function companionDevice(frames = []) {
  let buf = [];
  return (bytes, emit) => {
    buf.push(...bytes);
    while (buf.length >= 3) {
      const s = buf.indexOf(0x3c);
      if (s < 0) { buf = []; break; }
      buf = buf.slice(s);
      const len = buf[1] | (buf[2] << 8);
      if (buf.length < 3 + len) break;
      const payload = Uint8Array.from(buf.slice(3, 3 + len));
      buf = buf.slice(3 + len);
      frames.push(toHex(payload));
      if (payload[0] === 1) { emit(new TextEncoder().encode("boot ok > \r\n")); emit(framed(Uint8Array.of(0x88, 1))); emit(framed(SELF_INFO)); }
      else emit(framed(Uint8Array.of(0)));
    }
  };
}

// A Bluetooth companion with the Nordic UART service.
export function fakeBluetooth() {
  const log = { connects: 0, disconnects: 0, written: [], asked: null };
  let notify = null;
  const tx = {
    addEventListener: (ev, fn) => { assert.equal(ev, "characteristicvaluechanged"); notify = fn; },
    removeEventListener: () => { notify = null; },
    startNotifications: async () => {},
  };
  const send = (bytes) => later(() => { const buf = new ArrayBuffer(bytes.length + 4); const v = new Uint8Array(buf, 2, bytes.length); v.set(bytes); notify?.({ target: { value: new DataView(buf, 2, bytes.length) } }); });
  const rx = { writeValueWithResponse: async (b) => { log.written.push(toHex(b)); if (b[0] === 1) { send(Uint8Array.of(0x80, 9)); send(SELF_INFO); } } };
  const listeners = [];
  const device = {
    name: "MeshCore-Kompis",
    addEventListener: (ev, fn) => { assert.equal(ev, "gattserverdisconnected"); listeners.push(fn); },
    removeEventListener: (ev, fn) => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); },
    gatt: {
      connected: false,
      async connect() { log.connects++; this.connected = true; return { getPrimaryService: async (uuid) => { assert.equal(uuid, NUS.service); return { getCharacteristic: async (c) => (c === NUS.rx ? rx : c === NUS.tx ? tx : assert.fail(c)) }; } }; },
      disconnect() { log.disconnects++; this.connected = false; for (const fn of [...listeners]) fn(); },
    },
  };
  // The device going away by itself: the browser fires gattserverdisconnected.
  const drop = () => { device.gatt.connected = false; for (const fn of [...listeners]) fn(); };
  return { bluetooth: { requestDevice: async (opts) => { log.asked = opts; return device; } }, log, rx, send, drop };
}

export const fast = { quietMs: 60, timeoutMs: 600, sleep: (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 5))) };


// CFG-29c: a companion's answers, byte for byte as examples/companion_radio/MyMesh.cpp builds them (the
// lines are named in assets/js/configcheck/companion/reader.js). `opts`: stock (no state byte in the scope's
// answer), old (no CMD_GET_DEFAULT_FLOOD_SCOPE: ERR unsupported), channels (a list of names, "" an empty
// slot), scope (a name, "<auto>", or null), learning, maxChannels.
const u32 = (n) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];
const padded = (text, n) => { const b = [...Buffer.from(text)].slice(0, n); return [...b, ...new Array(n - b.length).fill(0)]; };
export const SECRET = Array.from({ length: 16 }, (_, i) => 0xa0 + i);   // a channel's secret: must never show
export const PIN = 123456;                                               // the Bluetooth PIN: must never show
export const SCOPE_KEY = Array.from({ length: 16 }, (_, i) => 0xc0 + i);
export function companionFrames(opts = {}) {
  const o = { name: "SE-JKP-Kompis", tx: 22, maxTx: 30, lat: 57.7826, lon: 14.1618, freq: 869.618, bw: 62.5, sf: 8, cr: 8,
    model: "Heltec V4", version: "v1.19.0", build: "3 Dec 2026", maxChannels: 8, channels: ["Public", "#test-se-jkp"], scope: "se-jkp", learning: false, ...opts };
  const int32 = (v) => u32(Math.round(v * 1e6) >>> 0);
  return {
    // MyMesh.cpp:1242-1271
    selfInfo: () => Uint8Array.from([5, 1, o.tx, o.maxTx, ...KEY, ...int32(o.lat), ...int32(o.lon), o.multiAcks ?? 0, o.locPolicy ?? 0, o.telemetry ?? 0, o.manualAdd ?? 0,
      ...u32(Math.round(o.freq * 1000)), ...u32(Math.round(o.bw * 1000)), o.sf, o.cr, ...Buffer.from(o.name)]),
    // MyMesh.cpp:1217-1231
    deviceInfo: () => Uint8Array.from([13, 14, 175, o.maxChannels, ...u32(PIN), ...padded(o.build, 12), ...padded(o.model, 40), ...padded(o.version, 20), 0, o.pathHash ?? 0]),
    // MyMesh.cpp:1926-1939: every slot below the max, an unused one with an empty name and a zero secret
    channel: (i) => (i >= o.maxChannels ? Uint8Array.of(1, 2)
      : Uint8Array.from([18, i, ...padded(o.channels[i] ?? "", 32), ...(o.channels[i] ? SECRET : new Array(16).fill(0))])),
    // MyMesh.cpp:2189-2201 (lou: the state byte), stock: without it, old: unsupported (MyMesh.cpp:2246-2247)
    scope: () => (o.old ? Uint8Array.of(1, 1) : o.scope == null ? Uint8Array.of(28)
      : Uint8Array.from([28, ...padded(o.scope, 31), ...(o.scope === "<auto>" ? new Array(16).fill(0) : SCOPE_KEY), ...(o.stock ? [] : [o.learning ? 1 : 0])])),
  };
}
export function companionAnswer(payload, opts) {
  const f = companionFrames(opts);
  switch (payload[0]) {
    case 1: return [Uint8Array.of(0x83), f.selfInfo()];   // a push first, as a waiting message would
    case 22: return [f.deviceInfo()];
    case 31: return [f.channel(payload[1])];
    case 64: return [f.scope()];
    // CFG-29e: the writes, applied to `opts` as the firmware applies them to _prefs. opts.refuse: command
    // codes answered 01 06 (illegal argument); opts.ignore: answered OK but not kept. opts.written: the frames.
    // CFG-43: the quick setup's own writes: the position (14), sharing it (38), the path hash size (61).
    case 14: case 38: case 61: {
      (opts.written ??= []).push(Array.from(payload));
      if (opts.refuse?.includes(payload[0])) return [Uint8Array.of(1, 6)];
      if (payload[0] === 61 && payload[1] !== 0) return [Uint8Array.of(1, 1)];
      const v = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
      if (payload[0] === 14) Object.assign(opts, { lat: v.getInt32(1, true) / 1e6, lon: v.getInt32(5, true) / 1e6 });
      if (payload[0] === 38) Object.assign(opts, { manualAdd: payload[1], telemetry: payload[2], locPolicy: payload[3], multiAcks: payload[4] });
      if (payload[0] === 61) opts.pathHash = payload[2];
      return [Uint8Array.of(0)];
    }
    // CFG-44: a channel into a slot (32), MyMesh.cpp:1762-1774: 01 02 for a slot at or past the max.
    case 32: {
      (opts.written ??= []).push(Array.from(payload));
      if (payload[1] >= (opts.maxChannels ?? 8)) return [Uint8Array.of(1, 2)];
      if (opts.refuse?.includes(32)) return [Uint8Array.of(1, 6)];
      if (opts.ignore?.includes(32)) return [Uint8Array.of(0)];
      const n = payload.subarray(2, 34);
      opts.channels = [...(opts.channels ?? ["Public", "#test-se-jkp"])];
      opts.channels[payload[1]] = Buffer.from(n.subarray(0, n.indexOf(0))).toString();
      (opts.secrets ??= {})[payload[1]] = Array.from(payload.subarray(34, 50));
      return [Uint8Array.of(0)];
    }
    case 8: case 11: case 12: case 63: {
      (opts.written ??= []).push(Array.from(payload));
      if (opts.refuse?.includes(payload[0])) return [Uint8Array.of(1, 6)];
      if (opts.ignore?.includes(payload[0])) return [Uint8Array.of(0)];
      const v = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
      if (payload[0] === 8) opts.name = Buffer.from(payload.subarray(1, 32)).toString();
      if (payload[0] === 12) opts.tx = (payload[1] << 24) >> 24;
      if (payload[0] === 11) Object.assign(opts, { freq: v.getUint32(1, true) / 1000, bw: v.getUint32(5, true) / 1000, sf: payload[9], cr: payload[10] });
      if (payload[0] === 63) { const n = payload.subarray(1, 32); opts.scope = Buffer.from(n.subarray(0, n.indexOf(0))).toString(); opts.learning = false; }
      return [Uint8Array.of(0)];
    }
    default: return [Uint8Array.of(1, 1)];
  }
}

// A companion on USB answering companionAnswer. `bootMs`: it restarted when the port opened and ignores
// everything for that long, printing its boot log (an ESP32-S3 on native USB, CFG-29c).
export function companionFirmware(opts = {}, frames = []) {
  let buf = [];
  const born = Date.now();
  return (bytes, emit) => {
    buf.push(...bytes);
    while (buf.length >= 3) {
      const s = buf.indexOf(0x3c);
      if (s < 0) { buf = []; break; }
      buf = buf.slice(s);
      const len = buf[1] | (buf[2] << 8);
      if (buf.length < 3 + len) break;
      const payload = Uint8Array.from(buf.slice(3, 3 + len));
      buf = buf.slice(3 + len);
      frames.push(toHex(payload));
      if (opts.bootMs && Date.now() - born < opts.bootMs) { emit(new TextEncoder().encode("ESP-ROM:esp32s3-20210327\r\n")); continue; }
      for (const a of companionAnswer(payload, opts)) emit(framed(a));
    }
  };
}

// A Bluetooth companion answering companionAnswer; `dropAfter`: the device drops the link after that many
// writes, and answers nothing more (switched off, out of range).
export function fakeBluetoothCompanion(opts = {}) {
  const f = fakeBluetooth();
  const written = [];
  let n = 0;
  f.rx.writeValueWithResponse = async (b) => {
    written.push(toHex(b));
    if (opts.dropAfter != null && ++n > opts.dropAfter) { f.drop(); return; }
    for (const a of companionAnswer(b, opts)) f.send(a);
  };
  return { ...f, written };
}
