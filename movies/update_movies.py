#!/usr/bin/env python3
"""Regenerate movies/data.json from Letterboxd RSS."""
import json, re, urllib.request
import xml.etree.ElementTree as ET

NS = {"letterboxd": "https://letterboxd.com"}
req = urllib.request.Request(
    "https://letterboxd.com/ckozlin/rss/", headers={"User-Agent": "Mozilla/5.0"}
)
root = ET.fromstring(urllib.request.urlopen(req, timeout=30).read())
out = []
for it in root.iter("item"):
    guid = it.findtext("guid") or ""
    if not guid.startswith(("letterboxd-watch-", "letterboxd-review-")):
        continue
    desc = it.findtext("description") or ""
    img = re.search(r'<img src="([^"]+)"', desc)
    out.append({
        "title": it.findtext("letterboxd:filmTitle", namespaces=NS),
        "year": it.findtext("letterboxd:filmYear", namespaces=NS),
        "rating": it.findtext("letterboxd:memberRating", namespaces=NS),
        "watched": it.findtext("letterboxd:watchedDate", namespaces=NS),
        "rewatch": it.findtext("letterboxd:rewatch", namespaces=NS),
        "link": it.findtext("link"),
        "poster": img.group(1) if img else None,
    })
with open("movies/data.json", "w") as f:
    json.dump(out, f, indent=1)
print(f"{len(out)} entries")
