// CFG-31c: pick the repeater to check over the mesh from the companion's contacts. A read only: CMD_GET_CONTACTS
// asks the companion for the list it holds, nothing goes on the air and nothing is added to the companion.
//
//   04   CMD_GET_CONTACTS  -> 02 CONTACTS_START count(4), 03 CONTACT x n, 04 END_OF_CONTACTS
//                            (lou fork of MeshCore at 92adc027, examples/companion_radio/MyMesh.cpp:77-79, 1402)
//
// A repeater the companion has no contact for cannot be logged in to (01 02, MyMesh.cpp:1771): the page says to
// wait for its advert or to add it in the app, and adds nothing itself (plan, open question 4).
// Room servers (type 3) come later; chat contacts (type 1) are never listed.
import { getContacts, parseFrame, ADV_TYPE_REPEATER } from "./frames.js";

export const CONTACTS_TIMEOUT_MS = 30000;   // the whole list, which may be a few hundred frames over Bluetooth

// Every contact on `link` (transport.js CompanionLink): { state: "ok", value: [contact] } or { state: "unreadable" }.
// A lost link (Bluetooth gone) is thrown.
export async function readContacts(link, { timeoutMs = CONTACTS_TIMEOUT_MS } = {}) {
  const contacts = [];
  const accept = (frame) => {
    const f = parseFrame(frame);
    if (f.kind === "contact") { contacts.push(f); return false; }
    return f.kind === "contactsEnd" || f.kind === "error";
  };
  let end;
  try { end = parseFrame(await link.send(getContacts(), { accept, timeoutMs })); } catch (e) {
    if (e?.message === "disconnected") throw e;
    return { state: "unreadable" };
  }
  return end.kind === "contactsEnd" ? { state: "ok", value: contacts } : { state: "unreadable" };
}

// The repeaters among `contacts`, by name (then key), each { key, name, short (first 8 hex), hops (-1: no path) }.
export function repeaterList(contacts) {
  return contacts.filter((c) => c.type === ADV_TYPE_REPEATER)
    .map((c) => ({ key: c.publicKey, name: c.name, short: c.publicKey.slice(0, 8), hops: c.hops }))
    .sort((a, b) => a.name.localeCompare(b.name, "sv", { sensitivity: "base" }) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

// The path as the page says it: `t.pathNone` with no path (the login floods), else `t.pathOne` or `t.pathMany`
// with {n} the hops.
export function pathText(hops, t) {
  if (hops == null || hops < 0) return t.pathNone;
  return (hops === 1 ? t.pathOne : t.pathMany).replace("{n}", String(hops));
}

// The repeaters whose name or key holds `query` (case and spaces in a key ignored); all of them for an empty query.
export function searchRepeaters(list, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return list;
  const hex = q.replace(/\s+/g, "");
  return list.filter((r) => r.name.toLowerCase().includes(q) || (/^[0-9a-f]+$/.test(hex) && r.key.toLowerCase().includes(hex)));
}
