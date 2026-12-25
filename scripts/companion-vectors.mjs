#!/usr/bin/env node
// CFG-29, CFG-31a: writes tests/data/companion-vectors.json from mccontrol-web's companion codec, the source of the
// config check's copy (assets/js/configcheck/companion/frames.js). Run it again after a change there and
// let tests/configcheck-companion.test.mjs say whether the copy still agrees:
//   node scripts/companion-vectors.mjs /code/Mesh-Health/mccontrol-web > tests/data/companion-vectors.json
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const repo = resolve(process.argv[2] || "../mccontrol-web");
const src = await import(pathToFileURL(`${repo}/web/lib/mesh/frames.js`).href);
const commit = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const hex = (b) => Buffer.from(b).toString("hex");
const bytes = (h) => Uint8Array.from(Buffer.from(h, "hex"));

// A SELF_INFO as a companion sends it: code, type, tx power, max tx power, key, the rest, the name.
const key = Array.from({ length: 32 }, (_, i) => (i * 7 + 3) & 0xff);
const selfInfo = Uint8Array.from([5, 1, 22, 22, ...key, ...new Array(22).fill(0), ...Buffer.from("Kompis"), 0]);
// CFG-31a: the frames of a remote console session, laid out as the companion firmware writes them
// (examples/companion_radio/MyMesh.cpp in the lou fork at 92adc027, the lines in the plan
// planning/meshcore-jkp.se/over-the-mesh-check-20261222.md).
const rkey = Array.from({ length: 32 }, (_, i) => (0xf4 + i * 13) & 0xff);
const rkeyHex = hex(rkey);
const u32 = (n) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];
const pad = (text, n) => { const b = [...Buffer.from(text)]; return [...b, ...new Array(n - b.length).fill(0)]; };
const contact = (type, plen, name) => hex(Uint8Array.from([3, ...rkey, type, 0, plen, ...new Array(64).fill(0x11), ...pad(name, 32), ...u32(1766400000), 0, 0, 0, 0, 0, 0, 0, 0, ...u32(1766400100)]));
const msgV3 = (type, text, extra = []) => hex(Uint8Array.from([0x10, 0x1c, 0, 0, ...rkey.slice(0, 6), 2, type, ...u32(1766400200), ...extra, ...Buffer.from(text)]));
const msgOld = (text) => hex(Uint8Array.from([7, ...rkey.slice(0, 6), 0xff, 1, ...u32(1766400200), ...Buffer.from(text)]));
const remote = [
  "020300000000",                                           // CONTACTS_START, 3 contacts
  "0203",                                                   // CONTACTS_START cut short: no count
  contact(2, 2, "SE-JKG-LOUTEST"),                          // a repeater 2 hops away
  contact(2, 0xff, "SE-JKG-Näset"),                         // a repeater with no path: the login floods
  contact(1, 0x42, "Kompis"),                               // a chat contact, hop byte with high bits set
  hex(Uint8Array.from(contact(2, 2, "x").match(/../g).slice(0, 131).map((h) => parseInt(h, 16)))), // one byte short
  "04" + hex(Uint8Array.from(u32(1766400100))),             // END_OF_CONTACTS
  "0601" + "a1b2c3d4" + hex(Uint8Array.from(u32(16800))),   // SENT, flood, 16.8 s
  "0600" + "0a0b0c0d" + hex(Uint8Array.from(u32(8600))),    // SENT, direct
  "0601a1b2c3d4",                                           // SENT cut short
  "83",                                                     // MSG_WAITING
  "8503" + rkeyHex.slice(0, 12) + "00000000",               // LOGIN_SUCCESS, admin
  "8500" + rkeyHex.slice(0, 12) + "00000000",               // LOGIN_SUCCESS, guest
  "8501" + rkeyHex.slice(0, 8),                             // LOGIN_SUCCESS cut short
  "8600" + rkeyHex.slice(0, 12),                            // LOGIN_FAIL
  "86" + rkeyHex.slice(0, 6),                               // LOGIN_FAIL cut short
  "0a",                                                     // NO_MORE_MESSAGES
  msgV3(1, "07|  -> v1.11.0-lou (Build: 22-Dec-2026)"),     // the CLI reply, tagged
  msgV3(1, "Region list: *, se, se-jkp"),                   // ... and one with UTF-8 later on
  msgV3(2, "hej", [0xde, 0xad, 0xbe, 0xef]),                // a signed message: 4 bytes of the sender first
  msgV3(0, "kommer du ikväll?"),                            // a plain chat message
  msgOld("v1.4.1"),                                         // the old form (07), no SNR, no path
  hex(Uint8Array.from([0x10, 0x1c, 0, 0, ...rkey.slice(0, 6), 2, 1, 1, 2, 3])), // v3 cut short
  hex(Uint8Array.from([0x11, 0x20, 0, 0, 3, 0xff, 0, ...u32(1766400300), ...Buffer.from("Kanal: hej")])), // a channel message, v3
  hex(Uint8Array.from([8, 3, 0xff, 0, ...u32(1766400300), ...Buffer.from("hej")])), // a channel message, old
];
const frames = [hex(selfInfo), "00", "0106", "01", "0f", "88aabb", "0c", "", "0501", ...remote];
const PICKED = ["code", "push", "kind", "error", "publicKey", "name", "count", "type", "flags", "hops", "flood", "tag", "timeoutMs",
  "admin", "prefix", "from", "ts", "text", "channel"];
const pick = (p) => Object.fromEntries(Object.entries(p).filter(([k]) => PICKED.includes(k)));
// A frame the source refuses to build is a vector with `throws`; the message is not compared.
const build = (fn) => { try { return { hex: hex(fn()) }; } catch { return { throws: true }; } };
// Test passwords only, never a real one; the vectors' names say what is tested, not the password.
const logins = [
  { name: "a short password", key: rkeyHex, password: "test" },
  { name: "15 bytes, the most", key: rkeyHex, password: "abcdefghijklmno" },
  { name: "UTF-8, 15 bytes", key: rkeyHex, password: "ååååååå1" },
  { name: "16 bytes: refused", key: rkeyHex, password: "abcdefghijklmnop" },
  { name: "UTF-8, 16 bytes: refused", key: rkeyHex, password: "åååååååå" },
  { name: "empty: refused", key: rkeyHex, password: "" },
  { name: "a key prefix: refused", key: rkeyHex.slice(0, 12), password: "test" },
  { name: "not hex: refused", key: "zz" + rkeyHex.slice(2), password: "test" },
];
const clis = [
  { name: "ver, untagged", key: rkeyHex, text: "ver", ts: 1766400000 },
  { name: "a tagged read", key: rkeyHex, text: "07|get radio", ts: 1766400001 },
  { name: "163 bytes, the most", key: rkeyHex, text: "x".repeat(163), ts: 0 },
  { name: "164 bytes: refused", key: rkeyHex, text: "x".repeat(164), ts: 0 },
  { name: "empty: refused", key: rkeyHex, text: "", ts: 0 },
  { name: "a short key: refused", key: rkeyHex.slice(0, 62), text: "ver", ts: 0 },
];
const boot = Buffer.from("ESP-ROM:esp32s3 boot\r\n> ok\r\n").toString("hex");
const chunks = [[boot + "3e" + hex(Uint8Array.of(selfInfo.length & 0xff, selfInfo.length >> 8)), hex(selfInfo.subarray(0, 10)), hex(selfInfo.subarray(10)) + "3e010000" + "3e0100003e0200" + "0106"]];

const out = {
  source: { repo: "mccontrol-web", file: "web/lib/mesh/frames.js", commit },
  appStart: ["mccontrol", "konfigkoll"].map((name) => ({ name, hex: hex(src.appStart(name)), serial: hex(src.serialFrame(src.appStart(name))) })),
  nus: src.NUS,
  serialBaud: src.SERIAL_BAUD,
  maxFrame: src.MAX_FRAME,
  getContacts: hex(src.getContacts()),
  syncNext: hex(src.syncNext()),
  login: logins.map((v) => ({ ...v, ...build(() => src.sendLogin(v.key, v.password)) })),
  cli: clis.map((v) => ({ ...v, ...build(() => src.sendCli(v.key, v.text, v.ts)) })),
  parse: frames.map((h) => ({ hex: h, parsed: pick(src.parseFrame(bytes(h))) })),
  deframe: chunks.map((c) => { const d = src.serialDeframer(); return { chunks: c, frames: c.flatMap((x) => d.push(bytes(x)).map(hex)) }; }),
};
console.log(JSON.stringify(out, null, 2));
