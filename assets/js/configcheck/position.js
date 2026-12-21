// The config check's position (CFG-23): where the repeater says it stands, judged against the county the
// visitor chose in the header (html[data-lan]), and a small map drawn from the
// site's own county shapes (se-lan.geojson, [lon, lat] rings). No tiles, nothing fetched from elsewhere.
// The repeater's home region does not decide here (operator 2026-12-21).
// The page reads only with a county chosen; "se" or none (anywhere in Sweden is right) is left for a header
// switched back to Sweden after the read.
import { countyAt } from "../lan/geo.js";

// The shapes are coarse at the coast: a lighthouse or an island repeater can fall in the sea between them.
// A point in no county takes the nearest one within this distance (Landsort, the farthest Swedish case
// measured, lies 13.4 km out; Copenhagen 23 km).
export const COAST_KM = 15;

const polys = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);

// Kilometres from a point to a segment, on a plane squeezed by cos(lat).
function segKm(lon, lat, [x1, y1], [x2, y2]) {
  const k = Math.cos((lat * Math.PI) / 180);
  const ax = (x1 - lon) * k, ay = y1 - lat, dx = (x2 - x1) * k, dy = y2 - y1;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy) * 111.2;
}

// The SCB code of the county the point is in, or the nearest within COAST_KM, or null (abroad).
export function countyNear(geo, lon, lat, maxKm = COAST_KM) {
  const at = countyAt(geo, lon, lat);
  if (at) return at;
  let best = maxKm, scb = null;
  for (const f of geo.features) for (const poly of polys(f.geometry)) for (const ring of poly) {
    for (let i = 1; i < ring.length; i++) {
      const d = segKm(lon, lat, ring[i - 1], ring[i]);
      if (d <= best) { best = d; scb = f.properties.scb; }
    }
  }
  return scb;
}

// The reading of `get lat` and `get lon` as one position, or null: no answer, or both 0 (unset).
export function positionOf(readings) {
  const v = (k) => (readings[k]?.state === "ok" ? readings[k].value : null);
  const lat = v("lat"), lon = v("lon");
  if (lat == null || lon == null || (lat === 0 && lon === 0)) return null;
  return { lat, lon };
}

// The verdict. pos: positionOf()'s; geo: the county shapes (null when they could not be loaded); lan: the
// header's choice, an SCB code, "se" or "". reason: unset, inside, outside (in another county), abroad
// (in no county), noshapes.
export function positionVerdict(pos, geo, lan) {
  if (!pos) return { verdict: "advice", reason: "unset", county: null };
  if (!geo) return { verdict: "info", reason: "noshapes", county: null };
  const county = countyNear(geo, pos.lon, pos.lat);
  const site = /^\d\d$/.test(lan || "") ? lan : null;
  if (county && (!site || county === site)) return { verdict: "ok", reason: "inside", county };
  return { verdict: "advice", reason: county ? "outside" : "abroad", county };
}

// The map: every county as a path, the header's county marked, the point. The view is the header's county
// (or Sweden) and the point together, with a margin. Equirectangular, squeezed by cos(mid latitude), as the
// header's county map. Returns { viewBox, paths: [{ scb, d, own }], point: { x, y, r } }, r sized to the view
// so the point reads the same on a county and on all of Sweden.
export function positionMap(geo, lan, pos, width = 320) {
  const site = /^\d\d$/.test(lan || "") ? lan : null;
  const focus = geo.features.filter((f) => !site || f.properties.scb === site);
  let w = pos.lon, e = pos.lon, s = pos.lat, n = pos.lat;
  for (const f of focus.length ? focus : geo.features) for (const poly of polys(f.geometry)) for (const [x, y] of poly[0]) {
    if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y;
  }
  const k = Math.cos((((n + s) / 2) * Math.PI) / 180);
  const padX = Math.max((e - w) * 0.08, 0.05), padY = Math.max((n - s) * 0.08, 0.05);
  w -= padX; e += padX; s -= padY; n += padY;
  const scale = width / ((e - w) * k);
  const height = Math.round((n - s) * scale);
  const r = (v) => Math.round(v * 10) / 10;
  const xy = ([x, y]) => `${r((x - w) * k * scale)},${r((n - y) * scale)}`;
  const paths = geo.features.map((f) => ({
    scb: f.properties.scb, own: f.properties.scb === site,
    d: polys(f.geometry).map((poly) => poly.map((ring) => `M${ring.map(xy).join("L")}Z`).join("")).join(""),
  }));
  const [px, py] = xy([pos.lon, pos.lat]).split(",").map(Number);
  return { viewBox: `0 0 ${width} ${height}`, paths, point: { x: px, y: py, r: r(Math.max(width, height) / 60) } };
}
