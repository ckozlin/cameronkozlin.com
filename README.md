# Cameron Kozlin Homepage

Static 90s-web portfolio at [cameronkozlin.com](https://cameronkozlin.com). No build step: open `index.html` or serve the folder. Hosted on GitHub Pages (`.nojekyll` — plain static files).

## Pages

- `index.html` — homepage / resume, with 88×31 badges to the sections below
- `podcasts/index.html` — Podcast Recap (Overcast data, 2021–2026, `?year=` links; updated from monthly Overcast export)
- `bevrankings/index.html` — Bev Rankings mirror (fetches live data from Cameron's Supabase profile, `data.json` fallback)
- `movies/index.html` — Movies (Letterboxd diary, reads `movies/data.json`)

## Assets

- `assets/styles.css` — styling
- `assets/vinyls.js` — Greatest Hits records
- `assets/counter.js` — Abacus visitor counter
- `assets/games.js` — window-control easter eggs (Snake, Minesweeper, tic-tac-toe)
- `assets/favicon-*.png`, `assets/apple-touch-icon.png` — navy/gray/cream CK favicon (starfield corners, beveled window)

## Automation

- `.github/workflows/update-movies.yml` — every 6 hours, runs `movies/update_movies.py` to regenerate `movies/data.json` from the Letterboxd RSS feed (letterboxd.com/ckozlin/rss/) and commits if changed.
