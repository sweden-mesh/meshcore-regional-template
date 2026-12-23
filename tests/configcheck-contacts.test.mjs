// CFG-31c: the repeater to check over the mesh, picked from the companion's contacts. A fake companion answers
// CMD_GET_CONTACTS with frames laid out as examples/companion_radio/MyMesh.cpp writes them; no radio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CompanionLink } from "../assets/js/configcheck/transport.js";
import { readContacts, repeaterList, pathText, searchRepeaters } from "../assets/js/configcheck/companion/contacts.js";
import { toHex } from "../assets/js/configcheck/companion/frames.js";

const enc = new TextEncoder();
const strings = (f) => {
  const s = readFileSync(new URL(`../i18n/${f}`, import.meta.url), "utf8");
  return Object.fromEntries([...s.matchAll(/^\[([a-z0-9_]+)\]\nother = "((?:[^"\\]|\\.)*)"$/gm)].map((m) => [m[1], m[2]]));
};
const pad = (text, n) => { const b = [...enc.encode(text)].slice(0, n); return [...b, ...new Array(n - b.length).fill(0)]; };
// 03, key 32, type, flags, out_path_len, path 64, name 32, last advert, lat, lon, last modified (MyMesh.cpp:77-79).
export function contactFrame(first, type, plen, name) {
  const key = Array.from({ length: 32 }, (_, i) => (i === 0 ? first : (first + i) & 0xff));
  return Uint8Array.from([3, ...key, type, 0, plen, ...new Array(64).fill(0), ...pad(name, 32), ...new Array(16).fill(0)]);
}
// Three repeaters (one with no path), one room server and one chat contact: the browser check's set too.
export const CONTACTS = [
  contactFrame(0x7d, 2, 2, "SE-JKG-Lekeryd-7D75"),
  contactFrame(0xaa, 1, 0, "SE-JKG-LouHome-AA04"),
  contactFrame(0xf4, 2, 0xff, "SE-JKG-LOUTEST"),
  contactFrame(0x30, 3, 1, "Rabbitwalker BBS"),
  contactFrame(0x01, 2, 1, "se-jkg-gräshagen"),
];

// A companion behind a pipe: 04 answered by 02 n, the contacts, 04 (or by `answer`); pushes mixed in.
function companion(frames, { answer = null } = {}) {
  const written = [];
  let onFrame = null;
  const pipe = { road: "usb", async open(f) { onFrame = f; }, async close() {},
    write(p) {
      written.push(toHex(p));
      const out = answer ?? (p[0] === 4 ? [Uint8Array.of(2, frames.length, 0, 0, 0), Uint8Array.of(0x80, 1), ...frames, Uint8Array.of(4, 0, 0, 0, 0)] : [Uint8Array.of(1, 1)]);
      for (const a of out) setTimeout(() => onFrame(a), 1);
    } };
  const link = new CompanionLink(pipe, { timeoutMs: 300 });
  return { link, written };
}

test("CFG-31c: the contacts are read with 04 alone, every contact kept", async () => {
  const { link, written } = companion(CONTACTS);
  await link.open();
  const r = await readContacts(link);
  assert.equal(r.state, "ok");
  assert.deepEqual(written, ["04"], "nothing but CMD_GET_CONTACTS");
  assert.deepEqual(r.value.map((c) => [c.name, c.type]), [["SE-JKG-Lekeryd-7D75", 2], ["SE-JKG-LouHome-AA04", 1], ["SE-JKG-LOUTEST", 2], ["Rabbitwalker BBS", 3], ["se-jkg-gräshagen", 2]]);
});

test("CFG-31c: an error or no end is unreadable, not an empty list", async () => {
  const err = companion([], { answer: [Uint8Array.of(1, 1)] });
  await err.link.open();
  assert.deepEqual(await readContacts(err.link), { state: "unreadable" });
  const cut = companion([], { answer: [Uint8Array.of(2, 1, 0, 0, 0), CONTACTS[0]] });
  await cut.link.open();
  assert.deepEqual(await readContacts(cut.link, { timeoutMs: 50 }), { state: "unreadable" });
  const none = companion([]);
  await none.link.open();
  assert.deepEqual(await readContacts(none.link), { state: "ok", value: [] });
});

test("CFG-31c: the list holds repeaters only, by name whatever the case, with the key's first 8 hex and the hops", async () => {
  const { link } = companion(CONTACTS);
  await link.open();
  const list = repeaterList((await readContacts(link)).value);
  assert.deepEqual(list.map((r) => [r.name, r.short, r.hops]), [
    ["se-jkg-gräshagen", "01020304", 1],
    ["SE-JKG-Lekeryd-7D75", "7D7E7F80", 2],
    ["SE-JKG-LOUTEST", "F4F5F6F7", -1],
  ]);
  assert.equal(list[0].key.length, 64);
  // The same name twice, whatever the case: by key.
  const twins = repeaterList([{ publicKey: "BB".repeat(32), type: 2, name: "x", hops: 0 }, { publicKey: "AA".repeat(32), type: 2, name: "X", hops: 0 }]);
  assert.deepEqual(twins.map((r) => r.short), ["AAAAAAAA", "BBBBBBBB"]);
});

test("CFG-31c: the path in words, sv and en", () => {
  for (const lang of ["sv", "en"]) {
    const s = strings(`${lang}.toml`);
    const t = { pathNone: s.cc_remotepathnone, pathOne: s.cc_remotepathone, pathMany: s.cc_remotepathmany };
    assert.equal(pathText(-1, t), t.pathNone);
    assert.match(t.pathNone, lang === "sv" ? /^ingen väg: inloggningen floodas$/ : /no path: the login floods/);
    assert.equal(pathText(1, t), lang === "sv" ? "direkt, 1 hopp" : "direct, 1 hop");
    assert.equal(pathText(2, t), lang === "sv" ? "direkt, 2 hopp" : "direct, 2 hops");
    assert.equal(pathText(0, t), lang === "sv" ? "direkt, 0 hopp" : "direct, 0 hops");
    for (const k of ["cc_remoteopen", "cc_remotesearch", "cc_remotemissing", "cc_remotenomatch", "cc_remotenone", "cc_remotepicked", "cc_remoteunreadable", "cc_remotereading", "cc_remote_title"]) {
      assert.ok(s[k]?.length > 3, `${lang} ${k}`);
      assert.doesNotMatch(s[k], /—/, `${lang} ${k}: no em dash`);
    }
  }
});

test("CFG-31c: search by name or by key", () => {
  const list = repeaterList([{ publicKey: "7D75335D" + "00".repeat(28), type: 2, name: "SE-JKG-Lekeryd-7D75", hops: 2 },
    { publicKey: "F415473D" + "11".repeat(28), type: 2, name: "SE-JKG-LOUTEST", hops: -1 }]);
  assert.deepEqual(searchRepeaters(list, "").map((r) => r.name), ["SE-JKG-Lekeryd-7D75", "SE-JKG-LOUTEST"]);
  assert.deepEqual(searchRepeaters(list, "  lekeryd ").map((r) => r.name), ["SE-JKG-Lekeryd-7D75"]);
  assert.deepEqual(searchRepeaters(list, "f415 47").map((r) => r.name), ["SE-JKG-LOUTEST"], "a key with a space");
  assert.deepEqual(searchRepeaters(list, "473d").map((r) => r.name), ["SE-JKG-LOUTEST"]);
  assert.deepEqual(searchRepeaters(list, "zz"), []);
});

test("CFG-31c: the page passes the texts it uses", () => {
  const shortcode = readFileSync(new URL("../layouts/_shortcodes/config-check.html", import.meta.url), "utf8");
  for (const k of ["remoteOpen", "remoteSearch", "remoteNoMatch", "remoteNone", "remotePicked", "remoteUnreadable", "remoteReading", "remotePathNone", "remotePathOne", "remotePathMany"]) {
    assert.ok(shortcode.includes(`"${k}"`), k);
  }
});

// CFG-31j: two contacts with one name (live test 2026-12-22: LOUTEST's stale F415473D beside its new 7AF720A8).
import { advertText } from "../assets/js/configcheck/companion/contacts.js";
import { parseFrame } from "../assets/js/configcheck/companion/frames.js";

test("CFG-31j: the contact's last advert is read from the frame, after the name", () => {
  const f = contactFrame(0x7a, 2, 0, "SE-JKP-LOUTEST");
  new DataView(f.buffer).setUint32(1 + 32 + 3 + 64 + 32, 1766662800, true);
  assert.equal(parseFrame(f).lastAdvert, 1766662800);
  assert.equal(parseFrame(contactFrame(0x7a, 2, 0, "x")).lastAdvert, 0, "none stored");
});

test("CFG-31j: same-name repeaters are marked and listed newest advert first; a lone name is not marked", () => {
  const now = 1766666400;
  const list = repeaterList([
    { publicKey: "F415473D" + "11".repeat(28), type: 2, name: "SE-JKP-LOUTEST", hops: 0, lastAdvert: now - 2 * 86400 },
    { publicKey: "7AF720A8" + "22".repeat(28), type: 2, name: "se-jkp-loutest", hops: -1, lastAdvert: now - 600 },
    { publicKey: "0106809E" + "33".repeat(28), type: 2, name: "SE-JKG-Gräshagen", hops: 1, lastAdvert: now },
  ]);
  assert.deepEqual(list.map((r) => [r.short, r.twin]), [["0106809E", false], ["7AF720A8", true], ["F415473D", true]]);
  // No advert stored sorts last among the twins.
  const none = repeaterList([{ publicKey: "AA".repeat(32), type: 2, name: "x", hops: 0 }, { publicKey: "BB".repeat(32), type: 2, name: "x", hops: 0, lastAdvert: 5 }]);
  assert.deepEqual(none.map((r) => r.short), ["BBBBBBBB", "AAAAAAAA"]);
});

test("CFG-31j: the advert's age in words, sv and en", () => {
  for (const lang of ["sv", "en"]) {
    const s = strings(`${lang}.toml`);
    const t = { ago: s.cc_remoteadvertago, none: s.cc_remoteadvertnone, secs: s.cc_secs, mins: s.cc_mins, hours: s.cc_hours, days: s.cc_days };
    const sv = lang === "sv";
    assert.equal(advertText(0, 1000, t), sv ? "ingen advert sparad" : "no advert stored");
    assert.equal(advertText(1000, 1030, t), sv ? "senaste advert för 30 s sedan" : "last advert 30 s ago");
    assert.equal(advertText(1000, 1000 + 600, t), sv ? "senaste advert för 10 min sedan" : "last advert 10 min ago");
    assert.equal(advertText(1000, 1000 + 5 * 3600, t), sv ? "senaste advert för 5 h sedan" : "last advert 5 h ago");
    assert.equal(advertText(1000, 1000 + 3 * 86400, t), sv ? "senaste advert för 3 dygn sedan" : "last advert 3 d ago");
    assert.equal(advertText(2000, 1000, t), sv ? "senaste advert för 0 s sedan" : "last advert 0 s ago", "a clock ahead counts as now");
    for (const k of ["cc_remoteadvertago", "cc_remoteadvertnone", "cc_days"]) assert.doesNotMatch(s[k], /—/, `${lang} ${k}`);
  }
  const shortcode = readFileSync(new URL("../layouts/_shortcodes/config-check.html", import.meta.url), "utf8");
  for (const k of ["remoteAdvertAgo", "remoteAdvertNone", "days", "secs", "mins", "hours"]) assert.ok(shortcode.includes(`"${k}"`), k);
});
