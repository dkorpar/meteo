# Implementation plan: Meteo PWA

## Execution plan

The work is ordered so that something runnable exists after each milestone. Each milestone ends with a check you can do yourself on localhost.

| Milestone                  | Tasks | What you can run at the end                                                                                                                                 |
| -------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1 Foundation              | 1–2   | `pnpm dev` shows an empty app shell at http://localhost:5173/meteo/; `pnpm test` passes                                                                     |
| M2 Data pipeline           | 3–5   | `pnpm pipeline` (live) or `pnpm pipeline --fixtures` writes 323 files to `app/public/data/loc/`; open http://localhost:5173/meteo/data/loc/zagreb-gric.json |
| M3 Main screen             | 6–9   | Real weather for Zagreb-Grič, day drawer, settings, swiping between saved locations                                                                         |
| M4 Locations, Croatia, PWA | 10–13 | Locations panel, search, My location, Croatia page; `pnpm build && pnpm preview` installs as a PWA and works offline                                        |
| M5 Go live                 | 14–15 | GitHub Actions deploys every 10 min to `https://<user>.github.io/meteo/`; Add to Home Screen on the iPhone                                                  |

You make the git commits (the agent shell can't run `git commit`). A natural point to commit is the end of each milestone.

Decisions are in design §10. You create the GitHub repository and push yourself; the first commit is an empty "Initial commit".

## Tasks

- [x] 1. Set up the project
  - `git init`, `.gitignore` (`node_modules`, `dist`, `.cache`, `app/public/data`, `*.local`), `.nvmrc` = 26.
  - Root `package.json` (single package, `"type": "module"`, `packageManager` pnpm 11) with scripts: `dev`, `dev:https`, `build`, `preview`, `pipeline`, `test`, `typecheck`, `lint`, `format`, `size`.
  - Dependencies: `react`, `react-dom`. Dev: `vite`, `@vitejs/plugin-react`, `vite-plugin-pwa`, `@vitejs/plugin-basic-ssl`, `typescript`, `@types/react`, `@types/react-dom`, `vitest`, `@testing-library/react`, `happy-dom`, `@biomejs/biome`, `saxes`.
  - `tsconfig.json` (strict, `erasableSyntaxOnly`, `rewriteRelativeImportExtensions`, `noUncheckedIndexedAccess`), `biome.json`, `vite.config.ts` (root `app/`, `base` from `BASE_PATH` default `/meteo/`, output `dist/`), `vitest.config.ts`.
  - Minimal `app/index.html` + `main.tsx` + `App.tsx` rendering a placeholder; CSP meta tag; `viewport-fit=cover`.
  - _Requirements: 17.3, 17.5, 5.5_

- [x] 2. Build the static data and shared code
  - [x] 2.1 `shared/slug.ts`, `shared/symbols.ts` (group + severity table, night flag), `shared/zagreb-time.ts`, `shared/types.ts` as in design §4.4 and §4.6.
    - Tests: all 42 symbols + `n` variants + `-`; DST days 29.3.2026 and 25.10.2026; slugs for `ZAGREB-GRIČ`, `NP KRKA - LOZOVAC`, `SV. NEDELJA`, `ĐAKOVO`.
    - _Requirements: 2.4, 6.5_
  - [x] 2.2 Build `app/src/static/locations.json` (code, slug, name, county, area, lat, lon) and `counties.json` from the mockup files (one-off; the mockups were removed afterwards and `locations.json` is now the maintained source list). The Grad Zagreb split is applied; a test checks slugs, names, areas and coordinates.
    - Test: 323 locations, 323 unique slugs, every `area` is one of the 21 county EMMA_IDs.
    - _Requirements: 2.1, 10.1, 12.2_
  - [x] 2.3 Copy the Meteocons subset into `app/public/icons/fill` and `fill-static` (group slugs + `code-yellow/orange/red`), add `licenses.txt` (Meteocons MIT, DHMZ open licence note, OSM ODbL note).
    - _Requirements: 16.3_

- [x] 3. Pipeline: fetching and state
  - [x] 3.1 `pipeline/state.ts`: read/write `.cache/state.json` and gzipped bodies.
  - [x] 3.2 `pipeline/fetch.ts`: conditional GET with gzip, User-Agent, 30 s timeout, retries after 5 s and 15 s, keep-last-good with `stale`.
    - Tests (mocked fetch, fake timers): 200 stores body + validators; 304 reuses the body; 404 → 200 on retry; all retries fail with a stored body → stale; 7d fails without a stored body → error.
    - _Requirements: 1.1–1.8_
  - [x] 3.3 `tools/capture-fixtures.ts`: save the five live feeds to `pipeline/fixtures/*.xml.gz`. Run it once and commit the fixtures.
    - _Requirements: 17.2_

- [x] 4. Pipeline: parsing and transforms
  - [x] 4.1 `parse/xml.ts` (saxes helpers, trimming) and `parse/forecast7d.ts`, `parse/cap.ts`, `parse/observations.ts`.
    - Tests on fixtures: 323 locations; issue time from the `izmjena` text; CAP space time format, `en` only, level 1 dropped, alert without `info`; obs padding, `-`, humidity 0 → null.
    - _Requirements: 3.3, 3.4, 3.5, 2.6_
  - [x] 4.2 `build/steps.ts` and `build/days.ts`: step times from leadtime, daily summary with the symbol rule from design §4.4.
    - Tests: a forecast crossing a DST change has no duplicate or missing hour; a day with one wet hour at 30 % vs a rainy afternoon; ties go to the more severe group.
    - _Requirements: 2.3, 2.4, 2.5_
  - [x] 4.3 `build/current.ts` (nearest station within 50 km with wind or humidity) and `build/warnings.ts` (merge three CAP files, de-duplicate, drop expired, filter by area).
    - _Requirements: 2.6, 2.8, 3.1_

- [x] 5. Pipeline: output and CLI
  - `build/write.ts`: `data/loc/{slug}.json`, `data/warnings.json`, `data/status.json`; print the output hash.
  - `pipeline/main.ts`: `--out <dir>` (default `app/public/data`), `--fixtures` (read fixtures, shift times so the first step is the current hour), clear console summary (sources, 200/304/stale, file count, largest file).
  - Tests: full run on fixtures produces 323 files, each ≤ 6 KB, no generation time inside, identical hash on a second run.
  - Check: `pnpm pipeline` and `pnpm pipeline --fixtures` both work; compare one file with the meteo.hr meteogram page for that location.
  - _Requirements: 2.1, 2.7, 2.9, 3.6, 17.1, 17.2_

- [x] 6. App: stores, data loading and formatting
  - [x] 6.1 `state/settings.ts`, `state/places.ts` (saved, selected, here; default Zagreb-Grič; removing the last saved location restores Zagreb-Grič), `state/weather.ts` (localStorage first paint, de-duplicated `no-cache` fetches, revalidate on launch, on `visibilitychange` and every 10 min, cleanup of removed locations).
    - _Requirements: 5.3, 8.4, 9.6, 9.7, 13.2, 14.1, 14.2, 14.5_
  - [x] 6.2 `lib/forecast.ts` (current step, next 24 h, visible days, day steps + interval label, warnings bucketed by Zagreb date), `lib/format.ts` (°C/°F, 24/12 h, weekday names in Zagreb time), `lib/theme.ts` (ported from the mockup).
    - Tests for each function, including °F rounding and 12 h labels.
    - _Requirements: 6.4, 6.11, 6.12, 7.3, 14.3, 3.2_

- [x] 7. App: main screen
  - Port the mockup CSS to `global.css` (cards without `backdrop-filter`) and build `MainScreen`, `TopBar`, `Hero`, `WarningCard`, `HourlyCard`, `StatsCard`, `DaysCard`, `Footer`, inline UI glyph components.
  - Theme variables on the root and `theme-color` meta follow the current step's group and day/night.
  - Empty/error states: "Weather data is unavailable." + Retry; "Forecast from …" when the issue time is older than 6 h.
  - Component tests: rain line reserved only when needed; warning card colour and "+N more"; L before H; rain % hidden below 10 %.
  - Check: compare side by side with the Poster mockup on an iPhone-sized viewport.
  - _Requirements: 6.1–6.12, 14.4, 15.5, 16.1_

- [x] 8. App: sheets and day drawer
  - Generic `Sheet` (backdrop, grab handle, swipe down to close, `history.pushState` for back), `DayDrawer`, `SettingsSheet` (two segmented controls + credits line).
  - _Requirements: 7.1–7.5, 13.1–13.3, 16.2_

- [x] 9. App: swiping between locations and pull to refresh
  - `lib/drag.ts` gesture helper (touch events + mouse pointer events, axis lock at 8 px, transform via ref, callback on release), main-screen swipe with the slide animation from the mockup, hourly row excluded, pager pill, arrow keys.
  - Pull to refresh at the top of the main screen: resistance, spinner, 64 px threshold, `refreshAll()`, no Safari reload/bounce.
  - Check: no React render per pointer move (React DevTools profiler).
  - _Requirements: 8.1–8.3, 15.4, 18.3, 19.1–19.6_

- [x] 10. App: Locations panel and search
  - `LocationsPanel` with `CroatiaCard` (lazy mini map, warning count), `LocationCard` (theme colours, swipe-to-delete, Edit mode), `SearchSheet` (diacritic-insensitive search, starts-with first, Croatian collation, "Added").
  - Tests: search for "zracna", "dakovo", "split"; ordering.
  - _Requirements: 9.1–9.7, 10.1–10.4_

- [x] 11. App: My location
  - Geolocation on launch in a secure context (max age 15 min, timeout 10 s), nearest location by haversine over `locations.json`, remembered `hereCode` for the first render, selection rule from Requirement 11.3, dev-only `?geo=lat,lon` override.
  - _Requirements: 11.1–11.5_

- [x] 12. App: Croatia page
  - Lazy `CroatiaPage`: radar `<img>` with error fallback, `WarningsMap` from lazy `counties.json`, Today / Tomorrow / day-after tabs, county filter, sorted `WarningList`, credit line.
  - The warning card's tap opens this page filtered to the location's county.
  - _Requirements: 12.1–12.5, 6.6, 16.1_

- [x] 13. App: PWA, accessibility and performance
  - `vite-plugin-pwa` config (manifest, precache list, `autoUpdate`, reload once on a failed lazy chunk), app icons, `apple-touch-icon`.
  - Reduced motion (static icons, no slide transitions), labels and alt texts, `role="alert"`, keyboard support.
  - `tools/check-size.ts` + `pnpm size`: main JS ≤ 85 KB gzipped; report the cold-load transfer.
  - Check on localhost: `pnpm build && pnpm preview`, open http://localhost:4173/meteo/, reload with the network offline in DevTools, run Lighthouse (PWA installable, performance).
  - _Requirements: 5.1–5.5, 15.1–15.3, 18.1–18.3_

- [ ] 14. GitHub Actions and Pages
  - `.github/workflows/deploy.yml` as in design §6: cache restore/save, pipeline, change detection, build, size check, deploy, concurrency group, minimal permissions.
  - You create the public repo `meteo`, set Pages source to "GitHub Actions" and push. Then run the workflow manually once and watch two scheduled runs (one deploy, one skipped when nothing changed).
  - _Requirements: 4.1–4.6_

- [ ] 15. Verify on the iPhone
  - Open the Pages URL in Safari, Add to Home Screen, check: geolocation prompt and My location, swipe between locations, day drawer, Locations swipe-to-delete, Croatia radar and map, °F and 12 h, offline launch (airplane mode), VoiceOver on the main screen, reduced motion.
  - Update `.kiro/steering/project.md` (status, hosting decision) and remove the obsolete mockup files listed there if you agree.
  - _Requirements: 5.1, 5.3, 11.1, 18.1, 18.2_
