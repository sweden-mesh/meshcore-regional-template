#!/usr/bin/env python3
"""Correct two county borders in assets/se-lan.geojson that Natural Earth draws as they were before
the municipalities moved:

  Habo and Mullsjö: Skaraborg -> Jönköpings län (06) in 1998; Natural Earth has them in Västra Götaland (14).
  Heby:             Västmanland (19) -> Uppsala län (03) in 2007.

Method: scripts/se-lan-osm/<scb>.json holds today's outer ring of the gaining county (OpenStreetMap,
ODbL). The stretch of that ring that runs inside the losing county is the new border. It replaces the
old shared border in both counties' rings, so the two still meet along one line.

Run:  python3 scripts/se-lan.py <natural earth file> assets/se-lan.geojson   (the old borders)
      python3 scripts/se-lan-fix.py assets/se-lan.geojson                    (this correction)
Running it twice changes nothing: the second time the moved places already lie in the gaining county.
"""
import json
import os
import sys

# gaining county, losing county, places that must end up in the gaining one, places each must keep
FIXES = [
    ("06", "14", [(13.878, 57.917), (14.085, 57.909), (13.77, 57.99), (14.17, 58.08)],
     [(14.16, 57.78), (14.12, 57.86)], [(13.96, 58.18), (14.28, 58.30), (13.55, 58.17), (13.42, 57.79)]),
    ("03", "19", [(16.86, 59.94), (17.18, 60.18)],
     [(17.64, 59.86)], [(16.60, 59.92), (16.55, 59.61)]),
]


def in_ring(pt, ring):
    x, y = pt
    inside = False
    for i in range(len(ring)):
        x1, y1 = ring[i][:2]
        x2, y2 = ring[i - 1][:2]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def longest_run_inside(ring, other):
    """(start, length) of the longest stretch of consecutive points of `ring` inside `other`; the ring is a loop."""
    flags = [in_ring(p, other) for p in ring]
    if all(flags) or not any(flags):
        return 0, 0
    first_out = flags.index(False)                  # begin outside, so no run wraps around
    best, start, length = (0, 0), None, 0
    for k in range(len(ring) + 1):
        i = (first_out + k) % len(ring)
        if k < len(ring) and flags[i]:
            start, length = (i if length == 0 else start), length + 1
        else:
            best, length = ((start, length) if length > best[1] else best), 0
    return best


def widen(ring, start, length, own):
    """Stretch the run at both ends over the points that lie outside `own`, the gaining county's old ring.

    Where the moved area also borders a third county, the new border follows that stretch too."""
    n = len(ring)
    while length < n and not in_ring(ring[(start - 1) % n], own):
        start, length = (start - 1) % n, length + 1
    while length < n and not in_ring(ring[(start + length) % n], own):
        length += 1
    return start, length


def nearest_edge(ring, pt):
    """Index k of the edge ring[k] -> ring[k+1] that passes closest to pt."""
    def dist2(k):
        (x1, y1), (x2, y2) = ring[k][:2], ring[(k + 1) % len(ring)][:2]
        dx, dy = x2 - x1, y2 - y1
        t = 0 if not (dx or dy) else max(0, min(1, ((pt[0] - x1) * dx + (pt[1] - y1) * dy) / (dx * dx + dy * dy)))
        return (x1 + t * dx - pt[0]) ** 2 + (y1 + t * dy - pt[1]) ** 2
    return min(range(len(ring)), key=dist2)


def splice(ring, run, must_in, must_out):
    """Cut `ring` at the edges nearest the run's two ends and put the run in place of what lay between.

    A ring can be cut two ways between two edges; the one that satisfies the places is kept."""
    if ring[0] == ring[-1]:
        ring = ring[:-1]
    n = len(ring)
    i, j = nearest_edge(ring, run[0]), nearest_edge(ring, run[-1])
    for a, b, path in ((i, j, run), (j, i, run[::-1])):
        # keep the ring from the far end of edge b round to the near end of edge a, then walk the path back
        kept = [ring[(b + 1 + k) % n] for k in range((a - b - 1) % n + 1)]
        cand = kept + list(path)
        if all(in_ring(p, cand) for p in must_in) and not any(in_ring(p, cand) for p in must_out):
            return cand + [cand[0]]
    raise SystemExit("no way of cutting the ring satisfies the places")


def main(path):
    data = json.load(open(path))
    by_scb = {f["properties"]["scb"]: f for f in data["features"]}
    here = os.path.dirname(os.path.abspath(__file__))
    for gain, lose, moved, gain_keeps, lose_keeps in FIXES:
        new = json.load(open(os.path.join(here, "se-lan-osm", gain + ".json")))["ring"]
        g_polys, l_polys = by_scb[gain]["geometry"]["coordinates"], by_scb[lose]["geometry"]["coordinates"]
        gi = max(range(len(g_polys)), key=lambda k: len(g_polys[k][0]))   # the mainland ring of each
        li = max(range(len(l_polys)), key=lambda k: len(l_polys[k][0]))
        start, length = longest_run_inside(new, l_polys[li][0])
        if length < 3 or all(in_ring(p, g_polys[gi][0]) for p in moved):
            print(gain, "<-", lose, ": already correct, nothing to do")
            continue
        cut = lambda s, l: [[round(x, 3), round(y, 3)] for x, y in (new[(s + k) % len(new)] for k in range(l))]
        run = cut(start, length)                                         # the losing county's new edge
        wide = cut(*widen(new, start, length, g_polys[gi][0]))           # the gaining county's new edge
        g_polys[gi][0] = splice(g_polys[gi][0], wide, moved + gain_keeps, lose_keeps)
        l_polys[li][0] = splice(l_polys[li][0], run, lose_keeps, moved + gain_keeps)
        print(gain, "<-", lose, ": new border of", len(run), "points")
    json.dump(data, open(path, "w"), separators=(",", ":"))


if __name__ == "__main__":
    main(sys.argv[1])
