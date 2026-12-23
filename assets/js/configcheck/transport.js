// CFG-29a: one link object for every device the config check talks to, whatever the road.
//
//   link.kind    "console" (a repeater's text console) or "companion" (the companion's binary frames)
//   link.road    "usb" (Web Serial) or "bluetooth" (Web Bluetooth, the Nordic UART service)
//   link.open()  opens the port or connects; after close() it opens the same device again, no new pick
//   link.send(x) one command and its answer: a console line and its reply text, or a companion frame and
//                the frame that answers it
//   link.close()
//   link.busy    true while a command waits for its answer
//
// Every link sends through link._send, so the idle release (idle.js, CFG-30) works the same on all of them.
// The repeater console is wizard/serial.js's SerialLink itself, unchanged. A companion over USB shares that
// SerialLink's port (its byte tap, `onBytes`), so the page can try the companion's frame on a port it opened
// for the console and go on as a console when no frame answers (detect.js, CFG-29b), without opening twice.
import { SerialLink } from "../wizard/serial.js";
import { NUS, SERIAL_BAUD, serialDeframer, serialFrame } from "./companion/frames.js";

export const serialAvailable = (nav = globalThis.navigator) => Boolean(nav?.serial?.requestPort);
export const bluetoothAvailable = (nav = globalThis.navigator) => Boolean(nav?.bluetooth?.requestDevice);

// UX-SV-26: what stands in the way of Bluetooth. "missing" (no Web Bluetooth): the button is off. CFG-34: "off"
// (getAvailability() says false: Bluetooth off, no adapter, or blocked by policy) is only a warning, as the answer is
// wrong on some machines. "" when nothing does.
export async function bluetoothBlocked(nav = globalThis.navigator) {
  if (!bluetoothAvailable(nav)) return "missing";
  try { if ((await nav.bluetooth.getAvailability?.()) === false) return "off"; } catch { /* not answered: try anyway */ }
  return "";
}
// The browser by its user agent: "ios" (every browser on iPhone and iPad; an iPad asks for the desktop
// page as a Mac with touch), "Firefox", "Safari", or "" when not known.
export function browserName(ua = "", touchPoints = 0) {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return "ios";
  if (/Firefox\//.test(ua)) return "Firefox";
  if (/Safari\//.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua)) return "Safari";
  return "";
}
// The reason in words: t holds bleMissing ({browser}), bleIos, bleOff and bleYourBrowser.
export function bluetoothWhy(t, reason, ua = globalThis.navigator?.userAgent, touchPoints = globalThis.navigator?.maxTouchPoints) {
  if (reason === "off") return t.bleOff;
  const name = browserName(ua, touchPoints);
  return name === "ios" ? t.bleIos : t.bleMissing.replace("{browser}", name || t.bleYourBrowser);
}

// CFG-31j: a Web Bluetooth failure in the page's own words, not the browser's English. `t` holds noBle, bleConnect,
// bleDenied, bleGatt, bleNoService and bleOther ({error}). The browser names the kind of failure (err.name):
//   NotFoundError       the chooser was cancelled or found nothing; on a device already picked, no MeshCore service
//   NetworkError        the connection failed or dropped ("Connection attempt failed.", out of range, GATT 133)
//   SecurityError, NotAllowedError   the browser or the phone did not allow Bluetooth
//   NotSupportedError, InvalidStateError, OperationError, UnknownError   a GATT step failed
// Another DOMException gets bleOther with the browser's text; anything else (the page's own errors) gets null.
export function bluetoothError(err, t) {
  const name = err?.name || "", msg = String(err?.message || "");
  if (name === "NotFoundError") return /service|characteristic/i.test(msg) ? t.bleNoService : t.noBle;
  if (name === "NetworkError") return t.bleConnect;
  if (name === "SecurityError" || name === "NotAllowedError") return t.bleDenied;
  if (["NotSupportedError", "InvalidStateError", "OperationError", "UnknownError"].includes(name)) return t.bleGatt;
  if (typeof DOMException !== "undefined" && err instanceof DOMException) return t.bleOther.replace("{error}", msg || name);
  return null;
}

// The repeater console over USB: a SerialLink, tagged.
export function consoleLink(port, opts) {
  return Object.assign(new SerialLink(port, opts), { kind: "console", road: "usb" });
}

export async function requestUsb(serial = globalThis.navigator?.serial) {
  if (!serial?.requestPort) throw new Error("no-web-serial");
  return consoleLink(await serial.requestPort());
}

// The browser's timers called on their own: a browser throws "Illegal invocation" for setTimeout called as a
// method of another object.
const TIMERS = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) };

// Codes below 0x80 answer the command just sent; 0x80 and up are pushes (frames.js).
export const isAnswer = (frame) => frame.length > 0 && frame[0] < 0x80;

// A companion behind a pipe: { road, open(onFrame), write(payload), close() }, one payload a frame.
export class CompanionLink {
  constructor(pipe, { timeoutMs = 5000, timers = TIMERS } = {}) {
    Object.assign(this, { pipe, timeoutMs, timers, kind: "companion", road: pipe.road, busy: false, waiting: null });
  }

  // CFG-29c: a pipe whose device goes away on its own (Bluetooth: out of range, switched off) calls `gone`: a
  // command waiting fails at once with "disconnected", and onGone tells the page. A close by the page is not that.
  async open() { this.closing = false; await this.pipe.open((frame) => this._frame(frame), () => this._gone()); }

  _gone() {
    if (this.closing) return;
    this.fail?.(new Error("disconnected"));
    this.onGone?.();
  }

  // A frame that answers nothing waiting goes to onPush (an advert, a log line, a frame late for its command).
  _frame(frame) { if (!this.waiting?.(frame)) this.onPush?.(frame); }

  // `payload` and the first frame `accept` takes (by default the first answer), or "timeout".
  async send(payload, { accept = isAnswer, timeoutMs = this.timeoutMs } = {}) { return this._send(payload, { accept, timeoutMs }); }

  async _send(payload, { accept = isAnswer, timeoutMs = this.timeoutMs } = {}) {
    if (this.busy) throw new Error("busy");
    this.busy = true;
    const started = performance.now();
    let got = null;
    try {
      got = await new Promise((resolve, reject) => {
        const timer = this.timers.set(() => { this.waiting = null; this.fail = null; reject(new Error("timeout")); }, timeoutMs);
        this.fail = (e) => { this.timers.clear(timer); this.waiting = null; this.fail = null; reject(e); };
        this.waiting = (frame) => {
          if (!accept(frame)) return false;
          this.timers.clear(timer);
          this.waiting = null;
          this.fail = null;
          resolve(frame);
          return true;
        };
        Promise.resolve().then(() => this.pipe.write(payload)).catch((e) => this.fail?.(e));
      });
      return got;
    } finally {
      this.busy = false;
      // The bytes, sent and got (null: no answer); the page's raw log blanks the secrets (companion/reader.js).
      this.onExchange?.(payload, got, started);
    }
  }

  async close() { this.closing = true; this.waiting = null; this.fail = null; await this.pipe.close(); }
}

// A companion over USB on a SerialLink's port, framed at 115200. A SerialLink already open (the detection's)
// is used as it is; one released by the idle wait is opened again.
export function serialPipe(link) {
  let opened = Boolean(link.writer);
  return {
    road: "usb",
    async open(onFrame) {
      if (!opened) { await link.open(SERIAL_BAUD); opened = true; }
      const deframer = serialDeframer();
      link.onBytes = (bytes) => { link.buf = ""; for (const f of deframer.push(bytes)) onFrame(f); };
    },
    write: (payload) => link.writer.write(serialFrame(payload)),
    async close() { opened = false; link.onBytes = null; await link.close(); },
  };
}

export const companionSerial = (link, opts) => new CompanionLink(serialPipe(link), opts);

// A companion over Bluetooth: one write or notification is one frame.
export function bluetoothPipe(device) {
  let rx = null, tx = null, listener = null, lost = null;
  const onLost = () => lost?.();
  return {
    road: "bluetooth",
    label: device.name || "",
    async open(onFrame, gone) {
      // CFG-29c: the device dropped the connection (gattserverdisconnected, also after our own disconnect).
      lost = gone;
      device.removeEventListener?.("gattserverdisconnected", onLost);
      device.addEventListener?.("gattserverdisconnected", onLost);
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(NUS.service);
      rx = await service.getCharacteristic(NUS.rx);
      tx = await service.getCharacteristic(NUS.tx);
      listener = (e) => {
        const v = e.target.value;
        onFrame(new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)));
      };
      tx.addEventListener("characteristicvaluechanged", listener);
      await tx.startNotifications();
    },
    write: (payload) => rx.writeValueWithResponse(payload),
    async close() {
      try { tx?.removeEventListener("characteristicvaluechanged", listener); } catch { /* gone */ }
      if (device.gatt.connected) device.gatt.disconnect();
    },
  };
}

// Must run in a click: the browser asks which device. A companion advertises its name ("MeshCore-...") and not
// always the service, so either.
export async function requestBluetooth(bluetooth = globalThis.navigator?.bluetooth, opts) {
  if (!bluetooth?.requestDevice) throw new Error("no-web-bluetooth");
  const device = await bluetooth.requestDevice({ filters: [{ services: [NUS.service] }, { namePrefix: "MeshCore" }], optionalServices: [NUS.service] });
  return new CompanionLink(bluetoothPipe(device), opts);
}
