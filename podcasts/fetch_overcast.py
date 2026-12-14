#!/usr/bin/env python3
"""Download the Overcast extended OPML export. Stdlib only.

Credentials come from OVERCAST_EMAIL / OVERCAST_PASSWORD environment
variables (GitHub repo secrets in CI). Usage: fetch_overcast.py out.opml
Exits nonzero with a ::error:: annotation on any failure so the workflow
run shows the reason (bad credentials, captcha, rate limit, ...).
"""
import http.cookiejar
import os
import sys
import urllib.parse
import urllib.request

LOGIN = "https://overcast.fm/login"
EXPORT = "https://overcast.fm/account/export_opml/extended"
UA = "Mozilla/5.0 (podcast-recap; cameronkozlin.com)"


def fail(msg):
    print(f"::error::{msg}")
    sys.exit(1)


def main():
    email = os.environ.get("OVERCAST_EMAIL")
    password = os.environ.get("OVERCAST_PASSWORD")
    if not email or not password:
        fail("OVERCAST_EMAIL/OVERCAST_PASSWORD secrets are not set. "
             "Add them in repo Settings > Secrets and variables > Actions.")
    out = sys.argv[1] if len(sys.argv) > 1 else "overcast.opml"

    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(
        urllib.request.HTTPCookieProcessor(jar))

    def request(url, data=None):
        req = urllib.request.Request(
            url, data=data, headers={"User-Agent": UA})
        return opener.open(req, timeout=120)

    body = urllib.parse.urlencode(
        {"email": email, "password": password, "then": "account"}).encode()
    try:
        with request(LOGIN, body) as r:
            page = r.read().decode("utf-8", "replace")
            final = r.geturl()
    except Exception as e:  # noqa: BLE001
        fail(f"Overcast login request failed: {e}")
    low = page.lower()
    if any(m in low for m in ("g-recaptcha", "h-captcha", "cf-turnstile",
                              "data-sitekey")):
        fail("Overcast login presents a captcha; scripted login blocked.")
    if "log out" not in low and "/account" not in final:
        fail("Overcast login did not establish a session "
             "(check OVERCAST_EMAIL/OVERCAST_PASSWORD).")

    try:
        with request(EXPORT) as r:
            data = r.read()
    except Exception as e:  # noqa: BLE001
        fail(f"Overcast OPML export download failed: {e}")
    if b"<opml" not in data[:2000].lower() or b"userUpdatedDate" not in data:
        fail("Overcast export did not return extended OPML "
             f"({len(data)} bytes; login may have expired or export "
             "rate limit hit).")
    with open(out, "wb") as f:
        f.write(data)
    print(f"Downloaded extended OPML: {len(data)} bytes -> {out}")


if __name__ == "__main__":
    main()
