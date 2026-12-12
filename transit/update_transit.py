#!/usr/bin/env python3
"""Regenerate network.json + trips.json from RTD's static GTFS feed.

Run when RTD changes schedules (roughly Jan/May/Aug):
    python3 transit/update_transit.py
Writes both files next to this script. Standard library only.
"""
import csv
import io
import json
import math
import os
import urllib.request
import zipfile

GTFS_URL = "https://www.rtd-denver.com/files/gtfs/google_transit.zip"
HERE = os.path.dirname(os.path.abspath(__file__))
RAIL_TYPES = {"0", "2"}  # tram/light rail, rail


def read_csv(zf, name):
    with zf.open(name) as f:
        return list(csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig")))


def thin(coords, min_m=55):
    out = [coords[0]]
    for c in coords[1:-1]:
        p = out[-1]
        dlat = (c[0] - p[0]) * 111320
        dlon = (c[1] - p[1]) * 111320 * math.cos(math.radians(c[0]))
        if math.hypot(dlat, dlon) >= min_m:
            out.append(c)
    out.append(coords[-1])
    return out


def main():
    print("downloading", GTFS_URL)
    req = urllib.request.Request(GTFS_URL, headers={"User-Agent": "Mozilla/5.0"})
    data = urllib.request.urlopen(req).read()
    zf = zipfile.ZipFile(io.BytesIO(data))

    routes = {}
    for r in read_csv(zf, "routes.txt"):
        if r["route_type"] in RAIL_TYPES:
            routes[r["route_id"]] = {
                "id": r["route_id"],
                "name": r["route_short_name"],
                "long": r["route_long_name"],
                "color": "#" + (r["route_color"] or "333333"),
            }

    trips = {}
    shape_route = {}
    for t in read_csv(zf, "trips.txt"):
        if t["route_id"] in routes:
            trips[t["trip_id"]] = {
                "route": t["route_id"],
                "headsign": t["trip_headsign"],
            }
            if t["shape_id"]:
                shape_route.setdefault(t["shape_id"], t["route_id"])

    rail_stop_ids = set()
    for st in read_csv(zf, "stop_times.txt"):
        if st["trip_id"] in trips:
            rail_stop_ids.add(st["stop_id"])

    stops = {}
    for s in read_csv(zf, "stops.txt"):
        if s["stop_id"] in rail_stop_ids:
            stops[s["stop_id"]] = {
                "id": s["stop_id"],
                "name": s["stop_name"],
                "lat": round(float(s["stop_lat"]), 5),
                "lon": round(float(s["stop_lon"]), 5),
            }

    shape_pts = {}
    for p in read_csv(zf, "shapes.txt"):
        if p["shape_id"] in shape_route:
            shape_pts.setdefault(p["shape_id"], []).append(
                (int(p["shape_pt_sequence"]),
                 round(float(p["shape_pt_lat"]), 5),
                 round(float(p["shape_pt_lon"]), 5)))

    lines = []
    for shape_id, pts in shape_pts.items():
        pts.sort()
        coords = thin([[lat, lon] for _, lat, lon in pts])
        lines.append({"route": shape_route[shape_id], "coords": coords})

    network = {
        "routes": routes,
        "stops": sorted(stops.values(), key=lambda s: s["name"]),
        "lines": lines,
    }
    with open(os.path.join(HERE, "network.json"), "w") as f:
        json.dump(network, f, separators=(",", ":"))

    heads = sorted({t["headsign"] for t in trips.values()})
    lookups = {
        "h": heads,
        "t": {tid: heads.index(t["headsign"]) for tid, t in trips.items()},
        "s": {sid: s["name"] for sid, s in stops.items()},
    }
    with open(os.path.join(HERE, "trips.json"), "w") as f:
        json.dump(lookups, f, separators=(",", ":"))

    print(f"routes={len(routes)} trips={len(trips)} stops={len(stops)} "
          f"lines={len(lines)} points={sum(len(l['coords']) for l in lines)}")


if __name__ == "__main__":
    main()
