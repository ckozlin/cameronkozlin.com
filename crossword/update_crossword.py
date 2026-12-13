#!/usr/bin/env python3
"""Regenerate crossword/data.json from XW Stats solve history.

Usage:
  update_crossword.py [csv_path]
With a CSV path, computes from that file. Without, logs into xwstats.com
(Auth0) using XWSTATS_EMAIL / XWSTATS_PASSWORD env vars and downloads the CSV.
Stdlib only.
"""
import csv
import io
import json
import os
import re
import statistics
import sys
import urllib.parse
import urllib.request
import http.cookiejar
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

OUT = Path(__file__).resolve().parent / "data.json"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"


def fetch_csv(email, password):
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

    def get(url):
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with opener.open(req, timeout=30) as r:
            return r.geturl(), r.read().decode("utf-8", "replace")

    # xwstats.com/login/auth0 -> Auth0 Universal Login (/u/login?state=...)
    url, html = get("https://xwstats.com/login/auth0?next=/data")
    if "auth0.com" not in url:
        raise RuntimeError(f"expected Auth0 redirect, landed on {url}")
    if re.search(r'class="[^"]*(g-recaptcha|h-captcha|cf-turnstile)|data-sitekey', html, re.I):
        raise RuntimeError("Auth0 login page presents a captcha widget; scripted login blocked")
    # Collect hidden form fields (state, csrf, etc.)
    fields = {}
    for m in re.finditer(r'<input[^>]+type="hidden"[^>]*>', html):
        name = re.search(r'name="([^"]+)"', m.group(0))
        value = re.search(r'value="([^"]*)"', m.group(0))
        if name:
            fields[name.group(1)] = value.group(1) if value else ""
    fields["username"] = email
    fields["password"] = password
    fields.setdefault("action", "default")
    data = urllib.parse.urlencode(fields).encode()
    req = urllib.request.Request(url, data=data, headers={
        "User-Agent": UA,
        "Content-Type": "application/x-www-form-urlencoded",
        "Referer": url,
    })
    with opener.open(req, timeout=30) as r:
        final_url, body = r.geturl(), r.read().decode("utf-8", "replace")
    if "auth0.com" in final_url:
        title = re.search(r"<title>([^<]*)</title>", body)
        raise RuntimeError(
            "Auth0 login did not complete (bad credentials or bot check); "
            f"landed on {urllib.parse.urlparse(final_url).path}, "
            f"title={title.group(1) if title else '?'!r}, "
            f"captcha_widget={bool(re.search(r'g-recaptcha|h-captcha|cf-turnstile|data-sitekey', body, re.I))}")
    # Find the CSV download on the data page
    _, data_html = get("https://xwstats.com/data")
    m = re.search(r'href="([^"]*(?:csv|download|export)[^"]*)"', data_html, re.I)
    candidates = []
    if m:
        candidates.append(urllib.parse.urljoin("https://xwstats.com/data", m.group(1)))
    candidates += [
        "https://xwstats.com/data?format=csv",
        "https://xwstats.com/data/download",
        "https://xwstats.com/data.csv",
    ]
    for cand in candidates:
        req = urllib.request.Request(cand, headers={"User-Agent": UA})
        with opener.open(req, timeout=30) as r:
            text = r.read().decode("utf-8", "replace")
        if text.startswith("Solved,Puzzle Date"):
            return text
    raise RuntimeError("logged in but could not find CSV download on /data page")


def compute(rows):
    daily = [r for r in rows if r["Puzzle Type"] == "daily"]
    solved = [r for r in daily if r["Solved"] == "True"]
    solved_dates = sorted(date.fromisoformat(r["Puzzle Date"]) for r in solved)
    latest = solved_dates[-1]
    streak = 1
    for a, b in zip(reversed(solved_dates[:-1]), reversed(solved_dates[1:])):
        if b - a == timedelta(days=1):
            streak += 1
        else:
            break
    last90 = [int(r["Time Taken"]) / 60 for r in solved
              if date.fromisoformat(r["Puzzle Date"]) > latest - timedelta(days=90)]
    overview = {
        "streak": streak,
        "streakThrough": latest.isoformat(),
        "totalSolves": len(solved),
        "avgLast90": round(statistics.mean(last90), 1) if last90 else None,
        "totalHours": round(sum(int(r["Time Taken"]) for r in solved) / 3600, 1),
    }
    years = {}
    for y in sorted({r["Puzzle Date"][:4] for r in daily}):
        yr = [r for r in daily if r["Puzzle Date"].startswith(y)]
        sol = [r for r in yr if r["Solved"] == "True"]
        if not sol or len(yr) < 30:
            continue
        times = [int(r["Time Taken"]) / 60 for r in sol]
        by_day = defaultdict(list)
        for r in sol:
            by_day[r["Day of Week"]].append(int(r["Time Taken"]) / 60)
        by_month = defaultdict(list)
        for r in sol:
            by_month[int(r["Puzzle Date"][5:7])].append(int(r["Time Taken"]) / 60)
        by_ctor = defaultdict(list)
        for r in sol:
            if r["Average Time"]:
                by_ctor[r["Constructor"]].append(
                    int(r["Time Taken"]) / float(r["Average Time"]) * 100)
        ranked = sorted(
            ({"name": c, "solves": len(v), "pct": round(statistics.mean(v))}
             for c, v in by_ctor.items() if len(v) >= 3),
            key=lambda d: d["pct"])
        srt = sorted(sol, key=lambda r: int(r["Time Taken"]))
        def rec(r):
            return {"date": r["Puzzle Date"], "day": r["Day of Week"],
                    "minutes": round(int(r["Time Taken"]) / 60, 1)}
        years[y] = {
            "solves": len(sol),
            "attempted": len(yr),
            "completionPct": round(100 * len(sol) / len(yr), 1),
            "avg": round(statistics.mean(times), 1),
            "median": round(statistics.median(times), 1),
            "hours": round(sum(times) / 60, 1),
            "weekdayAvg": {d: (round(statistics.mean(by_day[d]), 1) if by_day[d] else None)
                           for d in ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]},
            "monthlyAvg": {str(m): (round(statistics.mean(by_month[m]), 1) if by_month[m] else None)
                           for m in range(1, 13)},
            "fastest": rec(srt[0]),
            "slowest": rec(srt[-1]),
            "constructorsFastest": ranked[:3],
            "constructorsSlowest": list(reversed(ranked[-3:])) if len(ranked) > 3 else [],
        }
    return {"updated": latest.isoformat(), "overview": overview, "years": years}


def main():
    if len(sys.argv) > 1:
        text = Path(sys.argv[1]).read_text()
    else:
        email = os.environ.get("XWSTATS_EMAIL")
        password = os.environ.get("XWSTATS_PASSWORD")
        if not email or not password:
            sys.exit("XWSTATS_EMAIL and XWSTATS_PASSWORD env vars required (or pass a CSV path)")
        text = fetch_csv(email, password)
    rows = list(csv.DictReader(io.StringIO(text)))
    data = compute(rows)
    OUT.write_text(json.dumps(data, indent=1) + "\n")
    print(f"wrote {OUT}: streak {data['overview']['streak']}, "
          f"{data['overview']['totalSolves']} solves, updated {data['updated']}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"::error::update_crossword failed: {type(e).__name__}: {e}")
        raise
