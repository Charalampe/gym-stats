# Gym Stats — Claude Code Instructions

## Project Overview

Static + live dashboard for French gymnastics competition results (GAF, Département 92, Rueil-Malmaison). Data is scraped from the FFGym live API via Playwright.

## Key Architecture Decisions

- **FFGym API requires browser session auth** — direct HTTP calls return 401. All data fetching must go through Playwright by navigating to `live.ffgym.fr` pages and intercepting API responses.
- **API endpoint pattern**: `https://server.ffgym.fr/api/live/results/{category_code}` — returns JSON with teams, entities (gymnasts), apparatus marks.
- **Event IDs**: `20042` (Rueil-Malmaison Dept 92), `19347` (Regional). Category codes are like `D0920002.55932.D1` or `R0110106.56009.R1`.
- **GitHub Pages = static snapshot**. The GitHub Action regenerates `index.html` periodically. For real-time (<30s), use the local server.

## Data Flow

1. `fetch_data.js` — Playwright navigates to each category page on `live.ffgym.fr`, captures `/api/live/results/` responses → writes `all_results.json`
2. `build_page.js` — reads `all_results.json`, processes teams/gymnasts/scores, generates `gym_rueil_all.html`
3. `index.html` — copy of `gym_rueil_all.html`, served by GitHub Pages

## How to Add a New Competition

1. Find the event ID on `live.ffgym.fr` (it's in the URL: `/result/{EVENT_ID}/...`)
2. Add the event ID to the `EVENTS` array in `fetch_data.js` and `gym_server.js`
3. Run `node fetch_data.js && node build_page.js`
4. Copy `gym_rueil_all.html` to `index.html`

## Conventions

- All HTML pages are self-contained (no external JS libs, everything inline)
- Club colors are assigned from a fixed palette based on alphabetical order
- Team totals come from the official API (`team.mark.value`), not recalculated
- Apparatus names come from the API: Saut, Barres asymétriques, Poutre, Sol
