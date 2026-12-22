// The MeshCore companion protocol, the frames the config check needs (CFG-29): a pure codec, no I/O.
// Copied from mccontrol-web's web/lib/mesh/frames.js at mccontrol-web commit 04039ea9 (the file last
// changed in 97165949), with the few helpers of its web/lib/bytes.js inlined. Only what the config check
// uses is copied; what is copied is unchanged. tests/data/companion-vectors.json pins the copy to the
// source: written from mccontrol-web, checked here (tests/configcheck-companion.test.mjs).
//
//   app -> companion   01 03 "      " <name>     CMD_APP_START (reply 05 SELF_INFO)
//
// Codes below 0x80 answer the command just sent; 0x80 and up are pushes that may come at any time
// (adverts, log lines, a waiting message) and are never taken as an answer.
//
// Over BLE (the Nordic UART service) one write or notification is one frame. Over USB serial a frame is
// framed: '<' len(2 LE) payload to the companion, '>' len(2 LE) payload from it.

const encoder = new TextEncoder();
const utf8 = (text) => encoder.encode(text);

export function toHex(bytes, upper = false) {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return upper ? out.toUpperCase() : out;
}

export function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export const NUS = Object.freeze({
  service: "6e400001-b5a3-f393-e0a9-e50e24dcca9e",
  rx: "6e400002-b5a3-f393-e0a9-e50e24dcca9e",      // app -> companion (write)
  tx: "6e400003-b5a3-f393-e0a9-e50e24dcca9e",      // companion -> app (notify)
});

export const CMD = Object.freeze({ APP_START: 1 });
export const RESP = Object.freeze({ OK: 0, ERR: 1, SELF_INFO: 5, DISABLED: 15 });

export const MAX_FRAME = 176;        // MAX_FRAME_SIZE in the companion
export const SERIAL_BAUD = 115200;
const TO_COMPANION = 0x3c;           // '<'
const FROM_COMPANION = 0x3e;         // '>'

export const appStart = (name = "mccontrol") => concat(Uint8Array.of(CMD.APP_START, 3), utf8("      "), utf8(name));

const cString = (bytes) => {
  const end = bytes.indexOf(0);
  return new TextDecoder("utf-8").decode(end < 0 ? bytes : bytes.subarray(0, end));
};

// One frame from the companion, as { code, push, kind, ... }: the kinds the config check reads so far.
export function parseFrame(frame) {
  const f = frame instanceof Uint8Array ? frame : new Uint8Array(frame);
  if (!f.length) return { code: null, push: false, kind: "empty" };
  const code = f[0];
  const push = code >= 0x80;
  if (code === RESP.OK) return { code, push, kind: "ok" };
  if (code === RESP.ERR) return { code, push, kind: "error", error: f.length > 1 ? f[1] : null };
  if (code === RESP.DISABLED) return { code, push, kind: "disabled" };
  if (code === RESP.SELF_INFO && f.length >= 36) {
    return { code, push, kind: "selfInfo", publicKey: toHex(f.subarray(4, 36), true),
      name: f.length > 58 ? cString(f.subarray(58)) : "" };
  }
  return { code, push, kind: push ? "push" : "other" };
}

// -- USB serial framing -----------------------------------------------------------------------

export function serialFrame(payload) {
  if (payload.length > MAX_FRAME) throw new Error(`a companion frame is at most ${MAX_FRAME} bytes`);
  return concat(Uint8Array.of(TO_COMPANION, payload.length & 0xff, payload.length >> 8), payload);
}

// Bytes from the companion's serial port in, whole frames out. Anything before a '>' (a boot
// message, debug text) is skipped.
export function serialDeframer() {
  let buf = new Uint8Array(0);
  return {
    push(chunk) {
      buf = concat(buf, chunk);
      const frames = [];
      for (;;) {
        const start = buf.indexOf(FROM_COMPANION);
        if (start < 0) { buf = new Uint8Array(0); break; }
        if (start > 0) buf = buf.slice(start);
        if (buf.length < 3) break;
        const len = buf[1] | (buf[2] << 8);
        if (len === 0 || len > MAX_FRAME) { buf = buf.slice(1); continue; }
        if (buf.length < 3 + len) break;
        frames.push(buf.slice(3, 3 + len));
        buf = buf.slice(3 + len);
      }
      return frames;
    },
  };
}
