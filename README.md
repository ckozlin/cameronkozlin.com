# Cameron Kozlin Homepage

Static 90s-web portfolio at [cameronkozlin.com](https://cameronkozlin.com). No build step: open `index.html` or serve the folder. Hosted on GitHub Pages (`.nojekyll` — plain static files). HTTPS live on apex + www.

## Pages

- `index.html` — homepage. Fun badges (Bev Rankings, Podcast Stats, Movies, Crossword Stats, plus Pinball, Transit, Flights, and Daily Games under a MORE badge) lead at the top; the resume nav (Experience/Education/Skills/Updates) sits below them.
- `podcasts/index.html` — Podcast Recap (Overcast data, `?year=` links, reads `podcasts/data.json`; years appear automatically as data lands)
- `bevrankings/index.html` — Bev Rankings mirror (fetches live data from Cameron's Supabase profile, `data.json` fallback; edit the mirror export source, not this file, or regeneration wipes changes)
- `movies/index.html` — Movies (Letterboxd diary, reads `movies/data.json`)
- `transit/index.html` — Denver Transit live map (RTD rail lines + live train positions, polling a Cloudflare Worker proxy every 20s (aged-breeze-573c.camkozz37.workers.dev, source in ~/workspace/transit-mockup/worker.js; RTD feed has no CORS, hence the proxy); geometry in `transit/network.json`, direction/stop lookups in `transit/trips.json`, regenerate both with `transit/update_transit.py` when RTD changes schedules). In the badge navs (under MORE).
- `pinball/index.html` — Playable Space Cadet-style pinball (3 pop bumpers, slingshots, small corner ramps, standup targets, rollover lanes, plunger, 3 balls, extra ball at 10,000). In the badge navs (under MORE).
- `flights/index.html` — Flights (per-year flight map, 2023-2026, with animated purple dot, spectrum-colored live arc by leg distance, and retro-ticket itinerary with Code 39 barcodes encoding flight+date; reads `flights/data.json` keyed by year; add a flight by appending a leg `{date, from, to, flight}` to a trip under its year in `flights/data.json`, add a year by adding a new year key with trips, and add any new airport code with name/lat/lng to the `airports` map; year links, tiles, arcs, and charts derive from the data). In the badge navs (under MORE, sky blue).
- `daily/index.html` — Daily Games hub (links the daily games, shows today's played/in-progress status for each from localStorage). In the badge navs (under MORE, teal).
- `busride/index.html` — Daily Bus Ride (four stops: red/black, higher/lower, inside/outside/post, suit; wrong guess back to stop 1, date-seeded 52-card deck, EV decision grading in expected cards shown in end tiles, shareable result text; daily run locks, practice decks random and unlimited). Reached from the Daily Games hub.
- `crawl/index.html` — Daily Crawl (Capybara Go-style text-log dungeon crawler: starting skill pick, 10 days, fight/elite/detour choices, stacking build skills, merchant gifts, day-9 camp, day-10 boss, best-possible HP benchmark from simulated bot runs shown after playing, shareable result text; daily run locks, practice unlimited). Reached from the Daily Games hub.
- `flip7/index.html` — Daily Flip 7 (one locked hand per day vs three seeded sci-fi bots, date-seeded 94-card deck with no Freeze in the first 8 cards, tap-to-target action cards, best-possible score from a full game-tree search shown after playing, shareable result card image with hidden card values; stats/streak in localStorage, practice hands unlimited). Reached from the Daily Games hub.
- `crossword/index.html` — Crossword Stats (NYT crossword solve history from XW Stats, reads `crossword/data.json`; Overview tiles + per-year panels with `?year=` links). In the badge navs (visible row, teal).

Fun-page nav: every fun page carries the same badge row as the homepage (HOME, Bev Rankings, Podcast Stats, Movies, Crossword Stats, MORE; Pinball, Transit, Flights, and Daily Games under MORE, current page pressed, nav starts collapsed on every page). The badge list lives in one place — `assets/nav.js` renders it into each page's `data-fun-nav` placeholder. Adding a fun page = one line in the `BADGES` config in `assets/nav.js` (visible row or `extra: true` for under MORE) plus the page file with its placeholder.

## Assets

- `assets/styles.css` — homepage styling
- `assets/fun.css` — shared fun-page components: the unified window frame (starfield body, beveled window, titlebar, marquee, cream inner; scoped to `body.fun-page` so the homepage is untouched), badge nav, year links, totals tiles, page title (navy h1 + rainbow rule), window-game overlay styles. Fun pages link it before their inline `<style>`, which holds only content CSS plus small overrides (body font, `.page` max-width, `.inner` padding where needed).
- `assets/nav.js` — badge nav config + renderer, and the shared year-link selector used by Podcasts, Crossword Stats, and Flights
- `assets/vinyls.js` — Greatest Hits records
- `assets/counter.js` — Abacus visitor counter
- `assets/games.js` — window-control easter eggs (Snake, Minesweeper, tic-tac-toe), wired into every page's titlebar; the overlay markup lives in `games.js` and is injected on load, so pages only carry the titlebar buttons.
- `assets/favicon-*.png`, `assets/apple-touch-icon.png` — navy/gray/cream CK favicon (starfield corners, beveled window)

## Automation

- `.github/workflows/update-podcasts.yml` — monthly (1st, 14:17 UTC), logs into Overcast with repo secrets `OVERCAST_EMAIL`/`OVERCAST_PASSWORD`, downloads the extended OPML export (`podcasts/fetch_overcast.py`), regenerates `podcasts/data.json` (`podcasts/update_podcasts.py`, hours from feed episode durations), commits if changed.
- `.github/workflows/update-movies.yml` — every 6 hours, runs `movies/update_movies.py` to regenerate `movies/data.json` from the Letterboxd RSS feed (letterboxd.com/ckozlin/rss/) and commits if changed.
- Crossword data updates nightly outside GitHub Actions (Auth0 captcha blocks scripted login from datacenter IPs): a scheduled check downloads the XW Stats CSV, runs `crossword/update_crossword.py path/to/xwstats.csv` to regenerate `crossword/data.json`, and pushes it.
