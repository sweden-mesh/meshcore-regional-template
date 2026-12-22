#!/usr/bin/env node
// CFG-29: writes tests/data/companion-vectors.json from mccontrol-web's companion codec, the source of the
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
const frames = [hex(selfInfo), "00", "0106", "01", "0f", "88aabb", "0c", "", "0501"];
const pick = (p) => Object.fromEntries(Object.entries(p).filter(([k]) => ["code", "push", "kind", "error", "publicKey", "name"].includes(k)));
const boot = Buffer.from("ESP-ROM:esp32s3 boot\r\n> ok\r\n").toString("hex");
const chunks = [[boot + "3e" + hex(Uint8Array.of(selfInfo.length & 0xff, selfInfo.length >> 8)), hex(selfInfo.subarray(0, 10)), hex(selfInfo.subarray(10)) + "3e010000" + "3e0100003e0200" + "0106"]];

const out = {
  source: { repo: "mccontrol-web", file: "web/lib/mesh/frames.js", commit },
  appStart: ["mccontrol", "konfigkoll"].map((name) => ({ name, hex: hex(src.appStart(name)), serial: hex(src.serialFrame(src.appStart(name))) })),
  nus: src.NUS,
  serialBaud: src.SERIAL_BAUD,
  maxFrame: src.MAX_FRAME,
  parse: frames.map((h) => ({ hex: h, parsed: pick(src.parseFrame(bytes(h))) })),
  deframe: chunks.map((c) => { const d = src.serialDeframer(); return { chunks: c, frames: c.flatMap((x) => d.push(bytes(x)).map(hex)) }; }),
};
console.log(JSON.stringify(out, null, 2));
