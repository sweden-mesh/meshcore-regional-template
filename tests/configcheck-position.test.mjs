// The config check's position (CFG-23): the reading, the verdict against the header's county, the map.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COMMANDS, reading, commandsFor, parseVer } from "../assets/js/configcheck/reader.js";
import { positionOf, positionVerdict, positionMap, countyNear } from "../assets/js/configcheck/position.js";
import { buildRows, mendPlan, whyKeys } from "../assets/js/configcheck/report.js";
import { parseRules } from "../assets/js/configcheck/judge.js";

const geo = JSON.parse(readFileSync(new URL("../assets/se-lan.geojson", import.meta.url), "utf8"));
const V = JSON.parse(readFileSync(new URL("./data/node-rules-vectors.json", import.meta.url), "utf8"));
const C = JSON.parse(readFileSync(new URL("./data/configcheck-consoles.json", import.meta.url), "utf8"));
const rules = parseRules(V.rules);
const c = (key) => COMMANDS.find((x) => x.key === key);
const readings = (lat, lon) => ({ lat: reading(c("lat"), lat), lon: reading(c("lon"), lon) });
const JKPG = { lat: 57.7826, lon: 14.1618 };

test("CFG-23: get lat and get lon are read after the name, on every build", () => {
  const keys = commandsFor(parseVer("v1.19.0 (Build: 1 Dec 2026)")).map((x) => x.key);
  assert.deepEqual(keys.slice(keys.indexOf("name"), keys.indexOf("name") + 3), ["name", "lat", "lon"]);
  assert.deepEqual(reading(c("lat"), "> 57.78260"), { state: "ok", reply: "> 57.78260", value: 57.7826 });
  assert.equal(reading(c("lon"), "> -0.5").value, -0.5);
  assert.equal(reading(c("lat"), "> 0").value, 0);
  assert.equal(reading(c("lat"), "> north").state, "unreadable");
  assert.equal(reading(c("lat"), null).state, "unreadable");
});

test("CFG-23: unset is both 0, or no answer", () => {
  assert.equal(positionOf(readings("> 0.0", "> 0.0")), null);
  assert.equal(positionOf(readings("> 0", "> 0.000000")), null);
  assert.equal(positionOf(readings(null, "> 14.1")), null, "no answer to get lat");
  assert.equal(positionOf(readings("??: lat", "??: lon")), null);
  assert.equal(positionOf({}), null);
  assert.deepEqual(positionOf(readings("> 57.7826", "> 0.0")), { lat: 57.7826, lon: 0 }, "one 0 is a position");
  assert.deepEqual(positionVerdict(null, geo, "06"), { verdict: "advice", reason: "unset", county: null });
  assert.deepEqual(positionVerdict(null, geo, "se"), { verdict: "advice", reason: "unset", county: null });
});

test("CFG-23: inside the header's county is right, another county is advice naming it", () => {
  assert.deepEqual(positionVerdict(JKPG, geo, "06"), { verdict: "ok", reason: "inside", county: "06" });
  assert.deepEqual(positionVerdict(JKPG, geo, "14"), { verdict: "advice", reason: "outside", county: "06" });
  assert.deepEqual(positionVerdict({ lat: 57.7089, lon: 11.9746 }, geo, "06"), { verdict: "advice", reason: "outside", county: "14" }, "Göteborg");
});

test("CFG-23: whole Sweden, or no county chosen: anywhere in Sweden is right, abroad is advice", () => {
  for (const lan of ["se", "", null]) {
    assert.deepEqual(positionVerdict(JKPG, geo, lan), { verdict: "ok", reason: "inside", county: "06" }, String(lan));
    assert.deepEqual(positionVerdict({ lat: 59.91, lon: 10.75 }, geo, lan), { verdict: "advice", reason: "abroad", county: null }, `Oslo, ${lan}`);
  }
  assert.equal(positionVerdict({ lat: 14.1618, lon: 57.7826 }, geo, "se").reason, "abroad", "lat and lon swapped");
  assert.equal(positionVerdict({ lat: 59.91, lon: 10.75 }, geo, "17").reason, "abroad", "Oslo, header on Värmland");
});

test("CFG-23: the coast's coarse shapes: an island in the sea between them still counts", () => {
  assert.equal(countyNear(geo, 17.87, 58.74), "01", "Landsort, 13 km out of the shape");
  assert.equal(countyNear(geo, 22.154, 65.584), "25", "Luleå");
  assert.equal(countyNear(geo, 11.218, 58.354), "14", "Smögen");
  assert.equal(countyNear(geo, 12.57, 55.68), null, "Copenhagen is not Skåne");
  assert.equal(positionVerdict({ lat: 58.74, lon: 17.87 }, geo, "01").verdict, "ok");
});

test("CFG-23: without the shapes the position is shown, not judged", () => {
  assert.deepEqual(positionVerdict(JKPG, null, "06"), { verdict: "info", reason: "noshapes", county: null });
  assert.deepEqual(whyKeys({ key: "position", verdict: "info" }), [], "no tip saying no guide has a value");
  assert.deepEqual(whyKeys({ key: "position", verdict: "advice" }), ["position"]);
});

test("CFG-23: the report's position row: own group, last, never mended", () => {
  const read = (answers) => {
    const ver = parseVer(answers.ver);
    const r = {};
    for (const x of commandsFor(ver)) r[x.key] = reading(x, Object.hasOwn(answers, x.cmd) ? answers[x.cmd] : `??: ${x.cmd}`);
    return { ver, readings: r, settings: {} };
  };
  const rows = buildRows(rules, read(C.loutest), null, { geo, lan: "14" });
  const pos = rows.at(-1);
  assert.equal(pos.key, "position"); assert.equal(pos.group, "position");
  assert.deepEqual(pos.found, JKPG);
  assert.equal(pos.verdict, "advice"); assert.equal(pos.place.county, "06");
  assert.equal(buildRows(rules, read(C.loutest), null, { geo, lan: "06" }).at(-1).verdict, "ok");
  const stock = buildRows(rules, read(C.stock), null, { geo, lan: "06" }).at(-1);
  assert.equal(stock.verdict, "advice"); assert.equal(stock.place.reason, "unset");
  assert.deepEqual(mendPlan(rows, { position: { ticked: true } }).commands.filter((l) => /lat|lon/.test(l)), [], "ticking it sends nothing");
});

test("CFG-23: the map shows the header's county, or Sweden, with the point inside the view", () => {
  const inView = (m) => { const [, , w, h] = m.viewBox.split(" ").map(Number); return m.point.x > 0 && m.point.x < w && m.point.y > 0 && m.point.y < h; };
  const county = positionMap(geo, "06", JKPG);
  assert.equal(county.paths.length, 21);
  assert.deepEqual(county.paths.filter((p) => p.own).map((p) => p.scb), ["06"]);
  assert.ok(inView(county));
  const sweden = positionMap(geo, "se", JKPG);
  assert.equal(sweden.paths.filter((p) => p.own).length, 0);
  assert.ok(inView(sweden));
  const [, , , hc] = county.viewBox.split(" ").map(Number), [, , , hs] = sweden.viewBox.split(" ").map(Number);
  assert.ok(hs > hc * 1.5, `Sweden is a taller view than one county: ${hs} vs ${hc}`);
  assert.ok(inView(positionMap(geo, "25", JKPG)), "a point far outside the county widens the view to hold it");
  assert.ok(county.point.r > 0 && sweden.point.r > county.point.r, "the point is sized to the view");
});
