#!/usr/bin/env python3
"""Regenerate podcasts/data.json from an Overcast "All Data" OPML export.

Usage: update_podcasts.py overcast.opml [data.json] [--cache-dir DIR]
Hours come from episode durations in the show feeds (fetched fresh unless a
cache dir with prior downloads is given). Match order: enclosure URL (exact,
then normalized) -> title+pubdate -> title. Unmatched episodes get the show's
average matched duration. % listened = played hours of episodes released that
calendar year / hours the feed released that year; only shown where the feed
reaches back to Jan 1 of the year (otherwise the figure is unreliable).
Stdlib only. Run monthly by .github/workflows/update-podcasts.yml.
"""
import xml.etree.ElementTree as ET
import collections, hashlib, json, re, sys, urllib.request, urllib.parse
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
CACHE = Path("/tmp/podcast-feed-cache")
ITUNES = "{http://www.itunes.com/dtds/podcast-1.0.dtd}"


def norm_title(t):
    return re.sub(r"[^a-z0-9]+", " ", (t or "").lower()).strip()


def norm_url(u):
    """Strip tracking wrappers/queries so OPML and feed enclosures compare."""
    u = urllib.parse.unquote(u or "")
    # unwrap redirectors: keep from last embedded http(s):// or known audio host path
    parts = re.split(r"https?://", u)
    if len(parts) > 2:
        u = "https://" + parts[-1]
    p = urllib.parse.urlparse(u)
    path = re.sub(r"^(/(rss/p|e|dts\.podtrac\.com/redirect\.mp3|redirect\.mp3))+", "", p.path)
    return (p.netloc.lower().removeprefix("www.") + path).rstrip("/").lower()


def parse_duration(s):
    if not s:
        return None
    s = s.strip()
    try:
        if ":" in s:
            secs = 0
            for part in s.split(":"):
                secs = secs * 60 + float(part)
            return secs
        return float(s)
    except ValueError:
        return None


def parse_opml(path):
    root = ET.parse(path).getroot()
    feeds, episodes = {}, []

    def walk(o, feed=None, xml=None):
        for c in o:
            title = c.get("title") or c.get("text")
            if c.get("xmlUrl"):
                feeds[title] = c.get("xmlUrl")
                walk(c, title, c.get("xmlUrl"))
                continue
            if c.get("played") == "1" and c.get("userUpdatedDate") and feed:
                episodes.append({
                    "feed": feed, "xml": xml, "title": c.get("title"),
                    "enclosure": c.get("enclosureUrl"), "pub": c.get("pubDate"),
                    "played_date": c.get("userUpdatedDate"),
                })
            walk(c, feed, xml)

    walk(root)
    return feeds, episodes


def fetch_feed(title, url):
    CACHE.mkdir(exist_ok=True)
    f = CACHE / (hashlib.sha256(url.encode()).hexdigest()[:16] + ".xml")
    if f.exists() and f.stat().st_size > 0:
        return f.read_bytes(), None
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (podcast-recap)"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            data = r.read()
        f.write_bytes(data)
        return data, None
    except Exception as e:  # noqa: BLE001 - report per-feed, keep going
        return None, f"{title}: {e}"


def parse_feed(data):
    """Return items: title, pub datetime, enclosure, duration secs."""
    items = []
    try:
        root = ET.fromstring(data)
    except ET.ParseError:
        return items
    for it in root.iter("item"):
        def txt(tag):
            el = it.find(tag)
            return el.text.strip() if el is not None and el.text else None
        enc = it.find("enclosure")
        dur = parse_duration(txt(f"{ITUNES}duration"))
        pub = None
        if txt("pubDate"):
            try:
                pub = parsedate_to_datetime(txt("pubDate"))
            except (ValueError, TypeError):
                pass
        items.append({"title": txt("title"), "pub": pub,
                      "enclosure": enc.get("url") if enc is not None else None,
                      "duration": dur})
    return items


RENAMES = {
    "Talkin' Baseball (MLB Podcast)": "Talkin' Baseball",
    "Talkin' Yanks (Yankees Podcast)": "Talkin' Yanks",
    "Dugout Discussions with Chris Rose": "Dugout Discussions",
}
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
          "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
MONTHS_FULL = ["January", "February", "March", "April", "May", "June",
               "July", "August", "September", "October", "November", "December"]


def display_name(title):
    return RENAMES.get(title, title)


def build(opml):
    feeds, episodes = parse_opml(opml)
    played_feeds = {e["feed"] for e in episodes}

    feed_items, errors = {}, []
    for title in sorted(played_feeds):
        url = feeds.get(title)
        if not url:
            errors.append(f"{title}: no xmlUrl")
            feed_items[title] = []
            continue
        data, err = fetch_feed(title, url)
        if err:
            errors.append(err)
        feed_items[title] = parse_feed(data) if data else []

    idx = {}
    for title, items in feed_items.items():
        by_enc, by_enc_norm, by_title_date, by_title = {}, {}, {}, {}
        for it in items:
            if it["duration"] is None:
                continue
            if it["enclosure"]:
                by_enc.setdefault(it["enclosure"], it["duration"])
                by_enc_norm.setdefault(norm_url(it["enclosure"]), it["duration"])
            nt = norm_title(it["title"])
            if nt:
                by_title.setdefault(nt, []).append(it["duration"])
                if it["pub"]:
                    by_title_date.setdefault((nt, it["pub"].date().isoformat()), it["duration"])
        idx[title] = (by_enc, by_enc_norm, by_title_date, by_title)

    def match(ep):
        by_enc, by_enc_norm, by_td, by_t = idx[ep["feed"]]
        if ep["enclosure"] in by_enc:
            return by_enc[ep["enclosure"]]
        n = norm_url(ep["enclosure"])
        if n in by_enc_norm:
            return by_enc_norm[n]
        nt = norm_title(ep["title"])
        if ep["pub"] and (nt, ep["pub"][:10]) in by_td:
            return by_td[(nt, ep["pub"][:10])]
        if nt in by_t and len(by_t[nt]) == 1:
            return by_t[nt][0]
        return None

    for ep in episodes:
        ep["duration"] = match(ep)
    avg = {}
    for title in played_feeds:
        ds = [e["duration"] for e in episodes if e["feed"] == title and e["duration"]]
        if not ds:
            ds = [i["duration"] for i in feed_items[title] if i["duration"]]
        avg[title] = sum(ds) / len(ds) if ds else 0
    for ep in episodes:
        if ep["duration"] is None:
            ep["duration"] = avg[ep["feed"]]

    cutoff = max(e["played_date"][:10] for e in episodes)
    cutoff_dt = datetime.strptime(cutoff, "%Y-%m-%d")
    played_keys = {}
    for ep in episodes:
        k = played_keys.setdefault(ep["feed"], (set(), set()))
        k[0].add(norm_url(ep["enclosure"]))
        if ep["pub"]:
            k[1].add((norm_title(ep["title"]), ep["pub"][:10]))

    years = {}
    for ep in episodes:
        y = ep["played_date"][:4]
        m = int(ep["played_date"][5:7]) - 1
        Y = years.setdefault(y, {"hours": 0.0, "episodes": 0,
                                 "months_hours": [0.0] * 12,
                                 "months_eps": [0] * 12, "shows": {}})
        h = ep["duration"] / 3600
        Y["hours"] += h; Y["episodes"] += 1
        Y["months_hours"][m] += h; Y["months_eps"][m] += 1
        S = Y["shows"].setdefault(ep["feed"], {"hours": 0.0, "episodes": 0})
        S["hours"] += h; S["episodes"] += 1

    out_years = []
    sorted_years = sorted(years)
    for y in sorted_years:
        Y = years[y]
        completion = []
        for title, S in Y["shows"].items():
            items = feed_items[title]
            encs, tds = played_keys.get(title, (set(), set()))
            released = heard = 0.0
            for i in items:
                if not (i["duration"] and i["pub"] and i["pub"].year == int(y)
                        and i["pub"].date().isoformat() <= cutoff):
                    continue
                released += i["duration"]
                if norm_url(i["enclosure"]) in encs or \
                        (norm_title(i["title"]), i["pub"].date().isoformat()) in tds:
                    heard += i["duration"]
            pubs = [i["pub"] for i in items if i["pub"]]
            earliest = min(pubs) if pubs else None
            reliable = bool(earliest and earliest.replace(
                tzinfo=earliest.tzinfo or timezone.utc)
                <= datetime(int(y), 1, 1, tzinfo=timezone.utc))
            if reliable and released:
                completion.append({"name": display_name(title),
                                   "pct": round(100 * heard / released, 1)})
        completion.sort(key=lambda c: (-c["pct"], c["name"]))

        top = sorted(Y["shows"].items(), key=lambda kv: (-kv[1]["hours"], kv[0]))
        months = []
        first = next(i for i in range(12) if Y["months_eps"][i])
        for m in range(first, 12):
            entry = {"month": MONTHS[m],
                     "hours": round(Y["months_hours"][m], 1),
                     "episodes": Y["months_eps"][m]}
            if int(y) == cutoff_dt.year and m == cutoff_dt.month - 1 \
                    and cutoff_dt.day < 28:
                entry["partial"] = True
            months.append(entry)

        if int(y) == cutoff_dt.year:
            subtitle = f"{y}, so far"
        elif first:
            subtitle = f"{MONTHS_FULL[first]}–December {y}"
        else:
            subtitle = f"{y}, in full"

        year_obj = {
            "year": int(y),
            "subtitle": subtitle,
            "totals": {"hours": round(Y["hours"], 1),
                       "days": round(Y["hours"] / 24, 1),
                       "episodes": Y["episodes"],
                       "shows": len(Y["shows"])},
            "topShows": [{"name": display_name(n),
                          "hours": round(s["hours"], 1),
                          "episodes": s["episodes"]} for n, s in top],
            "months": months,
            "completion": completion,
        }
        if y == sorted_years[-1]:
            longest = max((e for e in episodes
                           if e["played_date"][:4] == y),
                          key=lambda e: e["duration"])
            year_obj["longest"] = {
                "show": display_name(longest["feed"]),
                "title": longest["title"],
                "mins": round(longest["duration"] / 60),
            }
        out_years.append(year_obj)

    data = {
        "lastUpdated": cutoff_dt.strftime("%b %-d, %Y"),
        "allTimePlayed": sum(Y["episodes"] for Y in years.values()),
        "years": out_years,
    }
    return data, errors


def main():
    global CACHE
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if "--cache-dir" in sys.argv:
        CACHE = Path(sys.argv[sys.argv.index("--cache-dir") + 1])
    opml = args[0]
    out = args[1] if len(args) > 1 else str(HERE / "data.json")
    data, errors = build(opml)
    Path(out).write_text(json.dumps(data, indent=2) + "\n")
    for y in data["years"]:
        print(y["year"], y["totals"]["hours"], "h",
              y["totals"]["episodes"], "eps")
    print("lastUpdated", data["lastUpdated"],
          "allTimePlayed", data["allTimePlayed"])
    if errors:
        print("feed errors:", *errors, sep="\n  ")


if __name__ == "__main__":
    main()
