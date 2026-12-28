// The node layer: Beacon nodes as a GeoJSON source (no clustering) with one circle
// per node, coloured by type, ringed when the node is an observer, and
// labelled from zoom 12. Pure parts are exported for tests.
import { distanceKm } from "../wizard/neighbours.js";
import { effectiveTheme } from "../theme.js";
import { palette } from "./palette.js";

export const NODE_TYPES = { 1: "companion", 2: "repeater", 3: "room", 4: "sensor" };

// A live nodeUpdate (Beacon WebSocket) merged into the node list. Per the API
// contract: lat/lng omitted = keep the old position, null = cleared; iatas
// holds only the IATA that heard this advert, so it is merged, not replaced.
// A seeded node came from another Beacon, under that one's id: the same key is the same node, which is ours from now on.
export function mergeNodeUpdate(nodes, u) {
  const list = nodes.slice();
  const byId = list.findIndex((n) => n.id === u.nodeId);
  const i = byId >= 0 || !u.publicKey ? byId : list.findIndex((n) => n.seeded && n.publicKey === u.publicKey);
  const old = i >= 0 ? list[i] : { id: u.nodeId, iatas: [] };
  const next = { ...old, id: u.nodeId, seeded: false, publicKey: u.publicKey ?? old.publicKey, name: u.name ?? old.name,
    nodeType: u.nodeType ?? old.nodeType, isObserver: u.isObserver ?? old.isObserver,
    radio: u.radio ?? old.radio, stale: false, lastSeen: Date.now() };
  if ("possiblyForeign" in u) next.possiblyForeign = u.possiblyForeign;
  if ("lat" in u) next.lat = u.lat;
  if ("lng" in u) next.lng = u.lng;
  const iatas = (old.iatas || []).filter((x) => !(u.iatas || []).some((y) => y.iata === x.iata));
  next.iatas = [...iatas, ...(u.iatas || [])];
  if (i >= 0) list[i] = next; else list.push(next);
  return list;
}

// Beacon uses 0/0 for "no position"; anything non-finite or out of range is junk too.
export function validPosition(n) {
  const lat = n?.lat, lng = n?.lng;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat === 0 && lng === 0) return false;
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

// Great-circle distance in km between two nodes.
export function kmBetween(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// A node whose nearest link is longer than this has a wrong position, not a long link: no LoRa
// ground link on record is that long. Not tuned to a mesh: on the national map of 2026-12-14 the
// two nodes past it were "Santa's village" (83.6° N, nearest link 3077 km) and a node with
// latitude and longitude swapped (6106 km); the next was a real node with one false link at 976 km.
export const MISPLACED_KM = 1000;

// Misplaced nodes lose their position, so they are drawn nowhere while still counted. A node
// with no placed neighbour is not judged.
export function clearMisplaced(nodes, maxKm = MISPLACED_KM) {
  const byId = new Map(nodes.filter(validPosition).map((n) => [n.id, n]));
  const near = new Set(), linked = new Set();
  for (const n of byId.values()) for (const id of n.neighborIds || []) {
    const o = byId.get(id);
    if (!o || o === n) continue;
    linked.add(n.id); linked.add(o.id);
    if (kmBetween(n, o) <= maxKm) { near.add(n.id); near.add(o.id); }
  }
  return nodes.map((n) => (linked.has(n.id) && !near.has(n.id) ? { ...n, lat: null, lng: null } : n));
}

// Companions (nodeType 1) are people's handsets; their advertised position can
// be a home. They are left out unless the site opts in (params.map.companions).
// Misplaced nodes lose their position (clearMisplaced).
export function publicNodes(nodes, { companions = false } = {}) {
  return clearMisplaced((nodes || []).filter((n) => companions || n.nodeType !== 1));
}

// The label every map in the MeshCore world uses: the key's first 3 bytes.
export function shortId(publicKey) {
  return String(publicKey || "").slice(0, 6).toUpperCase();
}

// `relays`: node id -> packets seen passing through it since the page loaded. A node's
// traffic is its known neighbours plus those relays: the busiest keep their pill longest
// when zooming out (operator 2026-11-13).
// The snapshot's seeded nodes (from another Beacon) that the live list does not have yet and
// that lie inside one of the region's borders: another Beacon's IATA list also holds nodes its
// observers hear from far away.
export function withSeeded(live, snapshotNodes, borders = []) {
  const keys = new Set((live || []).map((n) => n.publicKey));
  const polygons = borders.flatMap((f) =>
    f?.geometry?.type === "MultiPolygon" ? f.geometry.coordinates
      : f?.geometry?.type === "Polygon" ? [f.geometry.coordinates] : []);
  const inRegion = (n) => validPosition(n) && distanceKm(n.lat, n.lng, polygons) === 0;
  return [...(live || []),
    ...(snapshotNodes || []).filter((n) => n.seeded && !keys.has(n.publicKey) && inRegion(n))];
}

export function nodesToGeoJSON(nodes, relays = new Map()) {
  const features = [];
  for (const n of nodes || []) {
    if (!validPosition(n)) continue;
    features.push({
      type: "Feature",
      id: features.length,
      geometry: { type: "Point", coordinates: [n.lng, n.lat] },
      properties: {
        id: n.id,
        name: n.name || "",
        short: shortId(n.publicKey),
        nodeType: n.nodeType || 0,
        observer: !!n.isObserver,
        foreign: !!n.possiblyForeign,
        stale: !!n.stale,
        lastSeen: n.lastSeen || 0,
        traffic: (n.knownNeighborCount || 0) + (relays.get(n.id) || 0),
        seeded: !!n.seeded,
      },
    });
  }
  return { type: "FeatureCollection", features };
}


// A stretchable rounded pill drawn on a canvas, so the map needs no sprite sheet.
function pillImage(fill, stroke, ratio) {
  const w = 24, h = 20, r = 10, c = document.createElement("canvas");
  c.width = w * ratio; c.height = h * ratio;
  const g = c.getContext("2d");
  g.scale(ratio, ratio);
  g.beginPath(); g.roundRect(1, 1, w - 2, h - 2, r - 1);
  g.fillStyle = fill; g.fill(); g.lineWidth = 1.5; g.strokeStyle = stroke; g.stroke();
  return { width: c.width, height: c.height, data: g.getImageData(0, 0, c.width, c.height).data };
}

const pills = (p) => ({
  "pill-active": ["#ffffff", p.nodeActive],
  "pill-stale": ["#eef1f3", p.nodeStale],
  "pill-observer": ["#ffffff", p.observer],
});

function addPillImages(map) {
  const ratio = Math.max(1, Math.round(window.devicePixelRatio || 1));
  for (const [name, [fill, stroke]] of Object.entries(pills(palette()))) {
    if (map.hasImage(name)) continue;
    const img = pillImage(fill, stroke, ratio);
    map.addImage(name, img, { pixelRatio: ratio, stretchX: [[10 * ratio, 14 * ratio]], stretchY: [[9 * ratio, 11 * ratio]],
      content: [6 * ratio, 3 * ratio, 18 * ratio, 17 * ratio] });
  }
}

// Two layers per node (operator's review, 2026-11-12):
// - node-points: a circle at the node's true position, always drawn. Green =
//   heard recently, grey = stale, blue ring and a centre dot = observer. At or
//   below the zoom where the region fills the map's width ("mini mode", set by
//   setMiniZoom) the circles are all you see.
// - node-pills: the MeshMapper-style pill with the short id, from the mini zoom
//   up. Pills are nudged to a free spot around their dot (variable anchors);
//   one that cannot be placed without overlapping is left out, the dot stays.
export const NODE_LAYERS = ["node-points", "node-obs-dot", "node-pills", "node-labels"];

// The full names under the nodes (zoom 12 and in): dark ink with a white halo on the light map,
// white with a black halo on the dark one. The layers are re-added after a theme's setStyle.
export function labelPaint(dark) {
  return dark
    ? { "text-color": "#fff", "text-halo-color": "#000", "text-halo-width": 1.5 }
    : { "text-color": "#0f1d26", "text-halo-color": "#fff", "text-halo-width": 1.5 };
}

export function addNodeLayers(map, data) {
  addPillImages(map);
  if (map.getSource("nodes")) { map.getSource("nodes").setData(data); return; }
  map.addSource("nodes", { type: "geojson", data });
  const base = ["!", ["has", "point_count"]];
  const p = palette();
  map.addLayer({ id: "node-points", type: "circle", source: "nodes", filter: base,
    paint: { "circle-radius": 6, "circle-color": ["case", ["get", "stale"], p.nodeStale, p.nodeActive],
      "circle-stroke-color": ["case", ["get", "observer"], p.observer, "#ffffff"],
      "circle-stroke-width": ["case", ["get", "observer"], 2.5, 1.5],
      "circle-opacity": ["case", ["get", "foreign"], 0.4, 1], "circle-stroke-opacity": ["case", ["get", "foreign"], 0.4, 1] } });
  map.addLayer({ id: "node-obs-dot", type: "circle", source: "nodes", filter: ["all", base, ["get", "observer"]],
    paint: { "circle-radius": 2.2, "circle-color": "#ffffff", "circle-opacity": ["case", ["get", "foreign"], 0.4, 1] } });
  map.addLayer({ id: "node-pills", type: "symbol", source: "nodes", filter: base, minzoom: 9,
    layout: {
      "icon-image": ["case", ["get", "stale"], "pill-stale", ["get", "observer"], "pill-observer", "pill-active"],
      "icon-text-fit": "both", "icon-text-fit-padding": [2, 6, 2, 6],
      "text-field": ["concat", ["case", ["get", "observer"], "◉ ", ""], ["get", "short"]],
      "text-font": ["Noto Sans Bold"], "text-size": 11,
      "text-variable-anchor": ["bottom", "top", "left", "right", "bottom-left", "bottom-right", "top-left", "top-right"],
      "text-radial-offset": 1.1, "text-justify": "auto",
      "icon-allow-overlap": false, "text-allow-overlap": false,
      // Lower keys are placed first: most traffic first, stale nodes last.
      "symbol-sort-key": ["case", ["get", "stale"], 1e6, ["-", 0, ["get", "traffic"]]],
    },
    paint: { "text-color": ["case", ["get", "stale"], "#5b6a74", "#0f1d26"],
      "icon-opacity": ["case", ["get", "foreign"], 0.45, 1], "text-opacity": ["case", ["get", "foreign"], 0.45, 1] } });
  map.addLayer({ id: "node-labels", type: "symbol", source: "nodes", minzoom: 12, filter: base,
    layout: { "text-field": ["get", "name"], "text-size": 11, "text-offset": [0, 1.4], "text-anchor": "top",
      "text-font": ["Noto Sans Regular"], "text-optional": true },
    paint: labelPaint(effectiveTheme() === "dark") });
  for (const id of ["node-points", "node-pills"]) {
    map.on("mouseenter", id, () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", id, () => { map.getCanvas().style.cursor = ""; });
  }
}

// Mini mode below the zoom at which the region fills the map's width.
export function setMiniZoom(map, bounds) {
  if (!bounds || !map.getLayer("node-pills")) return null;
  const cam = map.cameraForBounds(bounds, { padding: 0 });
  if (!cam || !Number.isFinite(cam.zoom)) return null;
  const z = cam.zoom + 0.25;
  map.setLayerZoomRange("node-pills", z, 24);
  map.setPaintProperty("node-points", "circle-radius", ["step", ["zoom"], 6, z, 3.5]);
  map.setPaintProperty("node-obs-dot", "circle-radius", ["step", ["zoom"], 2.2, z, 1.2]);
  return z;
}
