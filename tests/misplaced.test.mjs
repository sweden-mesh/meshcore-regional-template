import { test } from "node:test";
import assert from "node:assert/strict";
import { clearMisplaced, kmBetween, publicNodes } from "../assets/js/map/nodes.js";
import { allLinks } from "../assets/js/map/neighbours.js";
import { palette } from "../assets/js/map/palette.js";

// Positions from Beacon, 2026-12-14.
const santa = { id: "s", name: "Santa's village", nodeType: 2, lat: 83.61697, lng: 0.58593, neighborIds: ["a", "b"] };
const a = { id: "a", nodeType: 2, lat: 55.59, lng: 13.2, neighborIds: ["s", "b"] };
const b = { id: "b", nodeType: 2, lat: 55.95, lng: 14.29, neighborIds: ["a"] };
const lone = { id: "l", nodeType: 2, lat: 70.0, lng: 25.0, neighborIds: [] };

test("kmBetween measures a great circle", () => {
  assert.ok(Math.abs(kmBetween(a, santa) - 3137) < 5);
  assert.equal(kmBetween(a, a), 0);
});

test("a node whose nearest link is over 1000 km loses its position", () => {
  const out = clearMisplaced([santa, a, b, lone]);
  assert.equal(out[0].lat, null);
  assert.equal(out[0].lng, null);
  assert.equal(out[0].name, "Santa's village"); // still listed and counted
  assert.equal(out[1].lat, 55.59);            // one far link does not make a node misplaced
  assert.equal(out[2].lat, 55.95);
  assert.equal(out[3].lat, 70.0);             // no placed neighbour: not judged
});

test("a real edge node with one long false link keeps its position", () => {
  const latvia = { id: "v", nodeType: 2, lat: 56.9, lng: 24.1, neighborIds: ["n"] };
  const oslo = { id: "n", nodeType: 2, lat: 60.0, lng: 10.7, neighborIds: [] }; // 843 km
  assert.deepEqual(clearMisplaced([latvia, oslo]), [latvia, oslo]);
});

test("publicNodes clears misplaced nodes", () => {
  assert.equal(publicNodes([santa, a, b])[0].lat, null);
  assert.equal(publicNodes([santa, a, b])[1].lat, 55.59);
});

test("allLinks leaves out links longer than maxKm", () => {
  const far = { id: "f", lat: 59.33, lng: 18.07, neighborIds: ["a"] };
  const all = allLinks([a, b, far], new Map(), { p: palette() });
  assert.equal(all.features.length, 2);
  const capped = allLinks([a, b, far], new Map(), { p: palette(), maxKm: 150 });
  assert.equal(capped.features.length, 1);
  assert.deepEqual([capped.features[0].properties.a, capped.features[0].properties.b].sort(), ["a", "b"]);
});
