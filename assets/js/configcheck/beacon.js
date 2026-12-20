// The config check's "how the repeater is heard" (CFG-9), from the site's Beacon (/api/v1, public, CORS *).
// Only the node's public key is sent: /nodes?pubkey= finds Beacon's id for it, then /nodes/{id}/neighbors
// and /nodes/{id}/observations, and /packets/{hash} for the newest advert's hearings. Pure parsers plus one
// small orchestrator over rest.js's client, so the tests run on captured responses.

export const isKey = (k) => /^[0-9a-f]{64}$/i.test(String(k ?? ""));

// /nodes?pubkey=<key>: the item with exactly this key, or null (Beacon has not heard it).
export function nodeFor(body, key) {
  const k = String(key).toLowerCase();
  return (body?.items || []).find((n) => String(n.publicKey).toLowerCase() === k) || null;
}

const short = (key) => String(key || "").slice(0, 8).toUpperCase();

// /nodes/{id}/neighbors: the newest first. snr is null where Beacon has none.
export function neighbours(list) {
  return (Array.isArray(list) ? list : [])
    .map((n) => ({ name: n.name || short(n.publicKey), snr: typeof n.snr === "number" ? n.snr : null, count: n.observationCount ?? 0, lastSeen: n.lastSeen ?? 0 }))
    .sort((a, b) => b.lastSeen - a.lastSeen);
}

// /nodes/{id}/observations: the newest advert's hash and when it was first heard, or null.
export function latestAdvert(body) {
  const adverts = (body?.items || []).filter((o) => o.payloadType === 4 && o.packetHash);
  if (!adverts.length) return null;
  const newest = adverts.reduce((a, b) => (b.heardAt > a.heardAt ? b : a));
  const same = adverts.filter((o) => o.packetHash === newest.packetHash);
  return { hash: newest.packetHash, heardAt: Math.min(...same.map((o) => o.heardAt)) };
}

// /packets/{hash}: one hearing per observer (the strongest), the node's own observer left out (it hears its
// own transmission, with no signal to report). hops 0 is heard directly; above 0 the SNR is the last hop's.
export function hearings(packet, ownObserverId = null) {
  const best = new Map();
  for (const o of packet?.observations || []) {
    if (!o.observerId || o.observerId === ownObserverId) continue;
    const h = { observer: o.observerName || short(o.observerId), snr: typeof o.snr === "number" ? o.snr : null,
      hops: o.pathLength?.hopCount ?? 0, heardAt: o.heardAt ?? 0 };
    const was = best.get(o.observerId);
    if (!was || h.hops < was.hops || (h.hops === was.hops && (h.snr ?? -999) > (was.snr ?? -999))) best.set(o.observerId, h);
  }
  return [...best.values()].sort((a, b) => a.hops - b.hops || (b.snr ?? -999) - (a.snr ?? -999));
}

// Ask Beacon. client: rest.js's createClient(). Returns { found: false } when Beacon has not heard the node,
// else { found, neighbours, advert: { heardAt, hearings } | null }.
export async function howHeard(client, key) {
  if (!isKey(key)) throw new Error("no public key");
  const node = nodeFor(await client.get("/nodes", { pubkey: key.toLowerCase() }), key);
  if (!node) return { found: false, neighbours: [], advert: null };
  const id = encodeURIComponent(node.id);
  const [nb, obs] = [await client.get(`/nodes/${id}/neighbors`), await client.get(`/nodes/${id}/observations`, { limit: 200 })];
  const latest = latestAdvert(obs);
  let advert = null;
  if (latest) {
    const packet = await client.get(`/packets/${encodeURIComponent(latest.hash)}`);
    advert = { heardAt: latest.heardAt, hearings: hearings(packet, node.observerId || null) };
  }
  return { found: true, neighbours: neighbours(nb), advert };
}
