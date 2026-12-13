# Cameron Kozlin Homepage

Static 90s-web portfolio at [cameronkozlin.com](https://cameronkozlin.com). No build step: open `index.html` or serve the folder. Hosted on GitHub Pages (`.nojekyll` — plain static files). HTTPS live on apex + www.

## Pages

- `index.html` — homepage. Fun badges (Bev Rankings, Podcast Stats, Movies, Crossword Stats, plus Pinball and Transit under a MORE badge) lead at the top; the resume nav (Experience/Education/Skills/Updates) sits below them.
- `podcasts/index.html` — Podcast Recap (Overcast data, 2021–2026, `?year=` links; updated from monthly Overcast export)
- `bevrankings/index.html` — Bev Rankings mirror (fetches live data from Cameron's Supabase profile, `data.json` fallback)
- `movies/index.html` — Movies (Letterboxd diary, reads `movies/data.json`)
- `transit/index.html` — Denver Transit live map (RTD rail lines + live train positions, polling a Cloudflare Worker proxy every 20s; geometry in `transit/network.json`, direction/stop lookups in `transit/trips.json`, regenerate both with `transit/update_transit.py` when RTD changes schedules). In the badge navs (under MORE).
- `pinball/index.html` — Playable Space Cadet-style pinball (3 pop bumpers, slingshots, small corner ramps, standup targets, rollover lanes, plunger, 3 balls, extra ball at 10,000). In the badge navs (under MORE).
- `crossword/index.html` — Crossword Stats (NYT crossword solve history from XW Stats, reads `crossword/data.json`; Overview tiles + per-year panels with `?year=` links). In the badge navs (visible row, teal).

Fun-page nav: every fun page carries the same badge row as the homepage (HOME, Bev Rankings, Podcast Stats, Movies, Crossword Stats, MORE; Pinball and Transit under MORE, current page pressed, pages under MORE start expanded). Adding a page means adding its badge to the homepage and every fun page, visible row or under MORE.

## Assets

- `assets/styles.css` — styling
- `assets/vinyls.js` — Greatest Hits records
- `assets/counter.js` — Abacus visitor counter
- `assets/games.js` — window-control easter eggs (Snake, Minesweeper, tic-tac-toe) — wired into every fun page's titlebar (Podcasts, Bev mirror, Movies, Pinball, Transit, Crossword Stats) with the homepage's overlay markup copied verbatim; `games.js` itself is shared and untouched.
- `assets/favicon-*.png`, `assets/apple-touch-icon.png` — navy/gray/cream CK favicon (starfield corners, beveled window)

## Automation

- `.github/workflows/update-movies.yml` — every 6 hours, runs `movies/update_movies.py` to regenerate `movies/data.json` from the Letterboxd RSS feed (letterboxd.com/ckozlin/rss/) and commits if changed.
- `.github/workflows/update-crossword.yml` — daily, runs `crossword/update_crossword.py` to log into XW Stats (Auth0; repo secrets `XWSTATS_EMAIL` and `XWSTATS_PASSWORD`), download the solve-history CSV, regenerate `crossword/data.json`, and commit if changed. The script also takes a local CSV path argument to regenerate without login: `python3 crossword/update_crossword.py path/to/xwstats.csv`.
