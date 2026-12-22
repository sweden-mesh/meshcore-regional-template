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
  const device = {
    name: "MeshCore-Kompis",
    gatt: {
      connected: false,
      async connect() { log.connects++; this.connected = true; return { getPrimaryService: async (uuid) => { assert.equal(uuid, NUS.service); return { getCharacteristic: async (c) => (c === NUS.rx ? rx : c === NUS.tx ? tx : assert.fail(c)) }; } }; },
      disconnect() { log.disconnects++; this.connected = false; },
    },
  };
  return { bluetooth: { requestDevice: async (opts) => { log.asked = opts; return device; } }, log };
}

export const fast = { quietMs: 60, timeoutMs: 600, sleep: (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 5))) };

