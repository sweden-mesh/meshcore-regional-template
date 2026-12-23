// The MeshCore companion protocol, the frames the config check needs (CFG-29, CFG-31a): a pure codec, no I/O.
// Copied from mccontrol-web's web/lib/mesh/frames.js at mccontrol-web commit 04039ea9 (the file last
// changed in 97165949), with the few helpers of its web/lib/bytes.js inlined. Only what the config check
// uses is copied; what is copied is unchanged. tests/data/companion-vectors.json pins the copy to the
// source: written from mccontrol-web, checked here (tests/configcheck-companion.test.mjs).
//
//   app -> companion   01 03 "      " <name>                CMD_APP_START (reply 05 SELF_INFO)
//                      04                                  CMD_GET_CONTACTS (02 n, 03 ... , 04)
//                      1A <key 32> <password>              CMD_SEND_LOGIN (06 SENT | 01 ERR 2: not a contact)
//                      02 01 00 ts(4) <prefix 6> <text>    CMD_SEND_TXT_MSG, text type 1: a console command (06 SENT)
//                      0A                                  CMD_SYNC_NEXT_MESSAGE (10 v3 message | 11 v3 channel | 0A none)
//   companion -> app   06 flood(1) tag(4) timeout_ms(4 LE)                SENT
//                      83                                                 MSG_WAITING
//                      85 perms(1) prefix(6) ...                          LOGIN_SUCCESS (perms bit 0: admin)
//                      86 00 prefix(6)                                    LOGIN_FAIL
//                      10 snr res res prefix(6) plen type ts(4) text      CONTACT_MSG_RECV_V3
//                      11 snr res res channel plen type ts(4) text        CHANNEL_MSG_RECV_V3
//
// Not in the source, so not pinned by its vectors: logout and the companion's clock, read from the lou fork
// of MeshCore (MeshCore-observer at 92adc027), examples/companion_radio/MyMesh.cpp, and tested against the
// firmware's layout in tests/configcheck-companion.test.mjs:
//   1D <key 32>   CMD_LOGOUT (29)            -> 00 OK                 (MyMesh.cpp:37, 1922-1925)
//   05            CMD_GET_DEVICE_TIME (5)    -> 09 CURR_TIME secs(4)  (MyMesh.cpp:13, 84, 1445-1450)
//
// Codes below 0x80 answer the command just sent; 0x80 and up are pushes that may come at any time
// (adverts, log lines, a waiting message) and are never taken as an answer.
//
// Over BLE (the Nordic UART service) one write or notification is one frame. Over USB serial a frame is
// framed: '<' len(2 LE) payload to the companion, '>' len(2 LE) payload from it.

const encoder = new TextEncoder();
const utf8 = (text) => encoder.encode(text);

export function fromHex(hex) {
  if (typeof hex !== "string" || hex.length % 2 || /[^0-9a-fA-F]/.test(hex)) {
    throw new TypeError("not hexadecimal");
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(2 * i, 2 * i + 2), 16);
  return out;
}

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

export const CMD = Object.freeze({ APP_START: 1, SEND_TXT_MSG: 2, GET_CONTACTS: 4, SYNC_NEXT_MESSAGE: 10, SEND_LOGIN: 26 });
export const RESP = Object.freeze({
  OK: 0, ERR: 1, CONTACTS_START: 2, CONTACT: 3, END_OF_CONTACTS: 4, SELF_INFO: 5, SENT: 6, CONTACT_MSG: 7, CHANNEL_MSG: 8,
  NO_MORE_MESSAGES: 10, DISABLED: 15, CONTACT_MSG_V3: 16, CHANNEL_MSG_V3: 17,
});
export const PUSH = Object.freeze({ MSG_WAITING: 0x83, LOGIN_SUCCESS: 0x85, LOGIN_FAIL: 0x86 });
export const TXT_TYPE_CLI = 1;       // TXT_TYPE_CLI_DATA: a console command to a repeater, and its answer
export const MAX_PASSWORD = 15;      // the companion and the repeater cut a password to 15 bytes

export const MAX_FRAME = 176;        // MAX_FRAME_SIZE in the companion
export const PATH_SIZE = 64;         // MAX_PATH_SIZE
export const NAME_SIZE = 32;
export const OUT_PATH_UNKNOWN = 0xff; // a contact with no path: requests flood
export const ADV_TYPE_REPEATER = 2;
export const SERIAL_BAUD = 115200;
const TO_COMPANION = 0x3c;           // '<'
const FROM_COMPANION = 0x3e;         // '>'

const key32 = (keyHex) => {
  const key = fromHex(String(keyHex || ""));
  if (key.length !== 32) throw new Error("a companion frame needs the node's whole 32-byte key");
  return key;
};

const u32 = (n) => {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, n >>> 0, true);
  return out;
};

export const appStart = (name = "mccontrol") => concat(Uint8Array.of(CMD.APP_START, 3), utf8("      "), utf8(name));
export const getContacts = () => Uint8Array.of(CMD.GET_CONTACTS);

// An admin login. The password is never cut here: one longer than 15 bytes would log in as
// something else, so it is refused (the page says so before it gets here).
export function sendLogin(keyHex, password) {
  const pw = utf8(String(password ?? ""));
  if (!pw.length) throw new Error("an admin login needs a password");
  if (pw.length > MAX_PASSWORD) throw new Error(`a password is at most ${MAX_PASSWORD} bytes`);
  return concat(Uint8Array.of(CMD.SEND_LOGIN), key32(keyHex), pw);
}

// One console command to a repeater the companion is logged in to. The companion puts its own
// clock in the message (MyMesh.cpp: CLI data uses the radio's RTC), so `ts` only fills the field.
export function sendCli(keyHex, text, ts = Math.floor(Date.now() / 1000)) {
  const body = utf8(String(text || ""));
  if (!body.length) throw new Error("an empty console command");
  const frame = concat(Uint8Array.of(CMD.SEND_TXT_MSG, TXT_TYPE_CLI, 0), u32(ts), key32(keyHex).subarray(0, 6), body);
  if (frame.length > MAX_FRAME) throw new Error(`a console command is at most ${MAX_FRAME - 13} bytes`);
  return frame;
}

export const syncNext = () => Uint8Array.of(CMD.SYNC_NEXT_MESSAGE);

const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const cString = (bytes) => {
  const end = bytes.indexOf(0);
  return new TextDecoder("utf-8").decode(end < 0 ? bytes : bytes.subarray(0, end));
};

// One frame from the companion, as { code, push, kind, ... }: the kinds the config check reads.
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
  if (code === RESP.CONTACTS_START) return { code, push, kind: "contactsStart", count: f.length >= 5 ? view(f).getUint32(1, true) : null };
  if (code === RESP.END_OF_CONTACTS) return { code, push, kind: "contactsEnd" };
  if (code === RESP.CONTACT && f.length >= 1 + 32 + 3 + PATH_SIZE + NAME_SIZE) {
    const plen = f[35];
    return {
      code, push, kind: "contact", publicKey: toHex(f.subarray(1, 33), true), type: f[33], flags: f[34],
      // 0xFF: no path, a request floods; else the low six bits are the hops
      hops: plen === OUT_PATH_UNKNOWN ? -1 : plen & 0x3f,
      name: cString(f.subarray(36 + PATH_SIZE, 36 + PATH_SIZE + NAME_SIZE)),
      // CFG-31j: the time in its last advert (the repeater's own clock, epoch seconds; 0: none), after the name
      lastAdvert: f.length >= 36 + PATH_SIZE + NAME_SIZE + 4 ? view(f).getUint32(36 + PATH_SIZE + NAME_SIZE, true) : 0,
      // CFG-32a: the position its last advert gave, gps_lat and gps_lon as int32 x 10^-6 degrees at bytes 136-143
      // (MyMesh.cpp writeContactRespFrame, ContactInfo.h); 0, 0: none given, or none stored
      ...(f.length >= 144 ? { lat: view(f).getInt32(136, true) / 1e6, lon: view(f).getInt32(140, true) / 1e6 } : { lat: 0, lon: 0 }),
    };
  }
  if (code === RESP.SENT && f.length >= 10) {
    return { code, push, kind: "sent", flood: f[1] === 1, tag: toHex(f.subarray(2, 6), true), timeoutMs: view(f).getUint32(6, true) };
  }
  if (code === PUSH.MSG_WAITING) return { code, push, kind: "msgWaiting" };
  if (code === PUSH.LOGIN_SUCCESS && f.length >= 8) {
    return { code, push, kind: "loginSuccess", admin: (f[1] & 1) === 1, prefix: toHex(f.subarray(2, 8), true) };
  }
  if (code === PUSH.LOGIN_FAIL && f.length >= 8) return { code, push, kind: "loginFail", prefix: toHex(f.subarray(2, 8), true) };
  if (code === RESP.NO_MORE_MESSAGES) return { code, push, kind: "noMoreMessages" };
  // A message from the companion's queue (v3 with SNR first, as app start asks for, or the old form).
  if ((code === RESP.CONTACT_MSG_V3 && f.length >= 16) || (code === RESP.CONTACT_MSG && f.length >= 13)) {
    const i = code === RESP.CONTACT_MSG_V3 ? 4 : 1;
    const type = f[i + 7];
    const text = f.subarray(i + 12 + (type === 2 ? 4 : 0));   // a signed message has the sender's 4 bytes first
    return { code, push, kind: "message", from: toHex(f.subarray(i, i + 6), true), hops: f[i + 6] === OUT_PATH_UNKNOWN ? -1 : f[i + 6],
      type, ts: view(f).getUint32(i + 8, true), text: new TextDecoder("utf-8").decode(text) };
  }
  if ((code === RESP.CHANNEL_MSG_V3 && f.length >= 11) || (code === RESP.CHANNEL_MSG && f.length >= 8)) {
    const i = code === RESP.CHANNEL_MSG_V3 ? 4 : 1;
    return { code, push, kind: "channelMessage", channel: f[i], ts: view(f).getUint32(i + 3, true),
      text: new TextDecoder("utf-8").decode(f.subarray(i + 7)) };
  }
  return { code, push, kind: push ? "push" : "other" };
}

// -- Not in the source (see the header): logout and the companion's clock -------------------------

export const CMD_LOGOUT = 29;
export const CMD_GET_DEVICE_TIME = 5;
export const RESP_CURR_TIME = 9;

export const logout = (keyHex) => concat(Uint8Array.of(CMD_LOGOUT), key32(keyHex));
export const getDeviceTime = () => Uint8Array.of(CMD_GET_DEVICE_TIME);

// The companion's clock in seconds from a 09 CURR_TIME frame, or null for any other frame.
export function currTime(frame) {
  const f = frame instanceof Uint8Array ? frame : new Uint8Array(frame);
  return f.length >= 5 && f[0] === RESP_CURR_TIME ? view(f).getUint32(1, true) : null;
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
