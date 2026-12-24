// The config check's Beacon section (CFG-9): the parsers on responses captured from beacon.meshcoresverige.se
// for SE-JKP-LOUTEST on 2026-12-20 (tests/data/configcheck-beacon-*.json), and the requests howHeard makes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isKey, nodeFor, neighbours, latestAdvert, hearings, howHeard } from "../assets/js/configcheck/beacon.js";

const load = (f) => JSON.parse(readFileSync(new URL(`./data/configcheck-beacon-${f}.json`, import.meta.url), "utf8"));
const KEY = "f415473dd701a5b949a039991c672fcf119c564799f0ade1e1b73150696f66a7";
const OWN = "5f500f40-7774-4ddf-b678-6464e7ed9cb5";

test("the node: exactly this key, any case, else none", () => {
  assert.equal(nodeFor(load("lookup"), KEY.toUpperCase()).name, "SE-JKP-LOUTEST");
  assert.equal(nodeFor(load("lookup"), "0".repeat(64)), null);
  assert.equal(nodeFor({ items: [] }, KEY), null);
  assert.equal(nodeFor(null, KEY), null);
  assert.ok(isKey(KEY) && !isKey(KEY.slice(1)) && !isKey(null));
});

test("neighbours: newest first, a missing SNR stays missing", () => {
  const n = neighbours(load("neighbors"));
  assert.equal(n.length, 6);
  assert.deepEqual(n[0], { name: "SE-JKP-Rosenhult-99AC", snr: 14.75, count: 4546, lastSeen: 1795851801871 });
  assert.ok(n.every((x, i) => i === 0 || n[i - 1].lastSeen >= x.lastSeen));
  assert.equal(n.find((x) => x.name === "SE-JKP-Kvarnhult-8E6D").snr, null);
  assert.deepEqual(neighbours(null), []);
  assert.equal(neighbours([{ publicKey: "abcdef0123", lastSeen: 1 }])[0].name, "ABCDEF01");
});

test("the newest advert among the observations, first heard", () => {
  assert.deepEqual(latestAdvert(load("observations")), { hash: "d5d75effb7f48fc1", heardAt: 1795852110965 });
  assert.equal(latestAdvert({ items: [{ payloadType: 7, packetHash: "x", heardAt: 9 }] }), null);
  assert.deepEqual(latestAdvert({ items: [{ payloadType: 4, packetHash: "a", heardAt: 1 }, { payloadType: 4, packetHash: "b", heardAt: 5 }, { payloadType: 4, packetHash: "b", heardAt: 3 }] }), { hash: "b", heardAt: 3 });
});

test("hearings: one per observer, the node's own left out, direct before relayed", () => {
  assert.deepEqual(hearings(load("packet"), OWN), [{ observer: "SE-JKP-LouHome-AA04 🧙‍", snr: 14.25, hops: 0, heardAt: 1795852112037 }]);
  assert.equal(hearings(load("packet"), null).length, 2);
  const p = { observations: [
    { observerId: "a", observerName: "A", snr: -3, pathLength: { hopCount: 2 }, heardAt: 3 },
    { observerId: "a", observerName: "A", snr: -9, pathLength: { hopCount: 0 }, heardAt: 1 },
    { observerId: "b", observerName: "B", snr: 4, pathLength: { hopCount: 0 }, heardAt: 2 },
    { observerId: "c", observerName: "C", pathLength: { hopCount: 1 }, heardAt: 4 }] };
  assert.deepEqual(hearings(p).map((h) => [h.observer, h.hops, h.snr]), [["B", 0, 4], ["A", 0, -9], ["C", 1, null]]);
});

function fakeClient(answers) {
  const asked = [];
  return { asked, get: async (path, params) => { asked.push([path, params]); return answers[path]; } };
}

test("howHeard: only the key goes out, four requests, the result", async () => {
  const id = "ce47fe54-bf1c-447e-ba25-1dd3e7f7a1e7";
  const c = fakeClient({ "/nodes": load("lookup"), [`/nodes/${id}/neighbors`]: load("neighbors"), [`/nodes/${id}/observations`]: load("observations"), "/packets/d5d75effb7f48fc1": load("packet") });
  const r = await howHeard(c, KEY.toUpperCase());
  assert.deepEqual(c.asked.map((a) => a[0]), ["/nodes", `/nodes/${id}/neighbors`, `/nodes/${id}/observations`, "/packets/d5d75effb7f48fc1"]);
  assert.deepEqual(c.asked[0][1], { pubkey: KEY });
  assert.equal(r.found, true);
  assert.equal(r.neighbours.length, 6);
  assert.equal(r.advert.heardAt, 1795852110965);
  assert.deepEqual(r.advert.hearings.map((h) => h.observer), ["SE-JKP-LouHome-AA04 🧙‍"], "its own observer left out");
});

test("howHeard: not heard, and no key", async () => {
  const c = fakeClient({ "/nodes": { items: [] } });
  assert.deepEqual(await howHeard(c, KEY), { found: false, neighbours: [], advert: null });
  assert.equal(c.asked.length, 1);
  await assert.rejects(howHeard(c, "f415473d"));
  const none = fakeClient({ "/nodes": load("lookup"), "/nodes/ce47fe54-bf1c-447e-ba25-1dd3e7f7a1e7/observations": { items: [] } });
  assert.equal((await howHeard(none, KEY)).advert, null);
  assert.equal(none.asked.length, 3, "no packet asked without an advert");
});
