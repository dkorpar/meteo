# Design: Meteo PWA

## 1. Overview

```
            every 10 min (cron 3-59/10), on push, on demand
┌──────────────────────────── GitHub Actions job ────────────────────────────┐
│ restore .cache ──► pipeline ──► data/ changed? ──► vite build ──► deploy   │
│ (ETags, gz bodies)  fetch 5 XML    │ no: skip         app + data   Pages   │
│                     parse, split   └──────────────────────────────────────►│
│ save .cache ◄──────────────────────────────────────────────────────────────┘
└────────────────────────────────────────────────────────────────────────────┘
                                        │
          https://<user>.github.io/meteo/          (same origin, no CORS)
          ├── index.html, assets/*.js|css          app shell (precached by the SW)
          ├── assets/locations-*.js, counties-*.js static data as lazy chunks (precached)
          ├── icons/fill*/…svg                     Meteocons subset (precached)
          └── data/loc/{slug}.json  ×323           ~3 KB each, ~1 KB gzipped
              data/warnings.json, status.json
                                        │
                 iPhone PWA (React) ── fetches only its own locations' files
                                     └─ radar <img> straight from vrijeme.hr
```

The phone never touches DHMZ XML. One scheduled job does all parsing, and GitHub Pages serves the result as static files from the app's own origin.

### Facts checked on 29.12.2026

| Fact                 | Value                                                                                              | Consequence                                                              |
| -------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| DHMZ CORS            | No `Access-Control-Allow-Origin` (vrijeme.hr, meteo.hr CAP)                                        | Browser can't read the XML; the pipeline is required                     |
| 7d feed              | 6,644,085 bytes raw, 292,583 gzipped, 323 locations, ~102 steps each (77 × 1 h, 18 × 3 h, 6 × 6 h) | One request per run covers every location                                |
| Parse cost           | 51 ms to split all 323 locations (regex prototype on the Mac)                                      | Pipeline CPU is negligible                                               |
| Per-location output  | 2.5 KB JSON, 0.73 KB gzipped on average (steps only)                                               | Requirement 2.9 budget of 6 KB is safe                                   |
| DHMZ availability    | `7d_graf_i_simboli.xml` returned 404 for several minutes around 19:35 UTC, then 200 again          | Retries and keep-last-good are needed (Req 1.4–1.6)                      |
| GitHub Pages headers | `cache-control: max-age=600`, `etag`, `access-control-allow-origin: *`                             | App revalidates with `cache: 'no-cache'` to avoid 10 min extra staleness |
| Radar GIF            | 260 KB, updated every few minutes                                                                  | Loaded directly with `<img>` (no CORS needed)                            |

DHMZ also publishes per-location 7d files (`https://meteo.hr/sedmodnevne/{XYZ}_7d_graf_i_simboli.xml`, ~1.7 KB gzipped, used by the meteo.hr page). They are not used: the 3-letter codes (`ZGG`, `SPL`, `DJA` …) appear in no feed and would have to be scraped from 323 HTML pages, and 323 requests per run are less polite than one.

## 2. Stack

| Area            | Choice                                                                                            | Why                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Runtime         | Node 26 (`.nvmrc`)                                                                                | Already installed. Runs `.ts` files natively (type stripping), so the pipeline needs no build step or `tsx` |
| Package manager | pnpm 11                                                                                           | Installed, fast, strict lockfile; `pnpm/action-setup` in CI                                                 |
| Language        | TypeScript 7 (`erasableSyntaxOnly`)                                                               | Shared types between pipeline and app. Erasable syntax keeps the pipeline runnable by Node directly         |
| UI              | React 19 + `react-dom/client`                                                                     | Your preference. No router (four overlays, not pages), no state library                                     |
| Build           | Vite 8 + `@vitejs/plugin-react`                                                                   | Fast dev server, small production bundles, lazy chunks                                                      |
| PWA             | `vite-plugin-pwa` 2 (Workbox, `generateSW`)                                                       | Manifest + precache + update handling with little code                                                      |
| Styling         | Plain CSS ported from the mockup: one `global.css` with CSS variables + CSS Modules per component | The mockup CSS moves over almost verbatim. No runtime CSS-in-JS, no Tailwind                                |
| XML             | `saxes` (streaming SAX parser, no dependencies)                                                   | Handles the 6.6 MB 7d file without building a DOM, also handles the CAP namespace                           |
| Tests           | Vitest 5 + `@testing-library/react` + `happy-dom`                                                 | Same config as Vite; pipeline and app in one runner                                                         |
| Lint/format     | Biome                                                                                             | One fast tool for lint + format, has React hooks rules, no TS-version coupling                              |
| CI/CD           | GitHub Actions + GitHub Pages                                                                     | Free and unlimited for a public repo                                                                        |

Rejected: Next.js (needs a server or static export; nothing here needs SSR), TanStack Query / Redux / Zustand (one data shape, three small stores), a CSS framework (the design is already written as CSS), Preact (smaller, but you asked for React; it stays the fallback if the bundle budget is ever missed).

## 3. Repository layout

```
meteo/
├── package.json              single package, scripts below
├── pnpm-lock.yaml  .nvmrc  biome.json  tsconfig.json  vite.config.ts  vitest.config.ts
├── .github/workflows/deploy.yml
├── shared/                   imported by both app and pipeline
│   ├── types.ts              output JSON types (§4.6)
│   ├── symbols.ts            DHMZ symbol → weather group, severity
│   ├── zagreb-time.ts        local date/hour ⇄ UTC
│   └── slug.ts               code → slug
├── pipeline/
│   ├── main.ts               CLI entry: --fixtures, --out <dir>
│   ├── sources.ts            the 5 URLs and their keys
│   ├── fetch.ts              conditional GET, retries, keep-last-good
│   ├── state.ts              .cache/state.json + .cache/bodies/*.xml.gz
│   ├── parse/                forecast7d.ts, cap.ts, observations.ts, xml.ts (saxes helpers)
│   ├── build/                steps.ts, days.ts, current.ts, warnings.ts, write.ts
│   ├── fixtures/             *.xml.gz sample feeds (full 7d is ~290 KB gzipped)
│   └── **/*.test.ts
├── app/
│   ├── index.html
│   ├── public/
│   │   ├── icons/fill/, icons/fill-static/   only the Meteocons slugs in use
│   │   ├── favicon.svg
│   │   ├── pwa-*.png, apple-touch-icon.png, licenses.txt
│   │   └── data/             pipeline output (gitignored)
│   └── src/
│       ├── main.tsx, App.tsx, global.css
│       ├── state/            settings.ts, places.ts, weather.ts
│       ├── lib/              format.ts, theme.ts, forecast.ts, geo.ts, search.ts, drag.ts
│       └── components/       see §5.3
└── tools/                    capture-fixtures.ts, check-size.ts, make-icons.ts, geocode-locations.cjs, counties-to-svg.cjs
```

`pipeline/` and `shared/` use relative `.ts` imports so Node runs them directly (`rewriteRelativeImportExtensions`).

## 4. Pipeline

### 4.1 Sources

| Key    | URL                                                       | Used for              |
| ------ | --------------------------------------------------------- | --------------------- |
| `7d`   | https://meteo.hr/7d_graf_i_simboli.xml                    | steps, days           |
| `cap0` | https://meteo.hr/upozorenja/cap_hr_today.xml              | warnings              |
| `cap1` | https://meteo.hr/upozorenja/cap_hr_tomorrow.xml           | warnings              |
| `cap2` | https://meteo.hr/upozorenja/cap_hr_day_after_tomorrow.xml | warnings              |
| `obs`  | https://vrijeme.hr/hrvatska_n.xml                         | current wind/humidity |

All five are fetched on every run with a conditional GET. The §7.4 per-file intervals are not needed: a 304 costs 0 bytes, and five requests every 10 minutes is light. This removes a scheduler from the code.

### 4.2 Fetch and state

```
state.json: { [key]: { etag?, lastModified?, fetchedAt, version, stale } }
bodies/{key}.xml.gz
```

Per source:

1. Request with `Accept-Encoding: gzip`, `User-Agent: meteo-pwa (+https://github.com/<user>/meteo)`, `If-None-Match` / `If-Modified-Since` from state, 30 s timeout (`AbortSignal.timeout`).
2. `200`: store the body gzipped and the new validators. `304`: read the stored body.
3. Other status or network error: retry after 5 s, then 15 s. Then fall back to the stored body with `stale: true`. For `7d` with no stored body, exit 1 (no deploy). For CAP/obs, continue without that source.

The `.cache/` folder lives in the GitHub Actions cache between runs (`actions/cache/restore` with prefix `pipeline-`, `actions/cache/save` with key `pipeline-${run_id}`; cache entries are immutable, so each run saves a new one and the old ones age out). It is ~350 KB. Locally it is a gitignored folder. If the cache is ever lost, the next run simply downloads everything once.

### 4.3 Parsing

`saxes` with small handlers per file. Every text node is trimmed (§8). Only the fields below are read.

- **7d**: `izmjena@run`, the `izmjena` text (issue time, "dd.mm.yyyy. u HH:MM." in Zagreb time), and per `grad@code` the `dan` steps (`datum`, `sat`, `leadtime`, `t_2m`, `simbol`, `vjetar`, `oborina`, `vjerojatnost`).
- **CAP**: `alert/identifier`, `sent`, and each `info` with `language = en`: `event`, `onset`, `expires`, `awareness_level` (leading integer), `awareness_type` (text after `;`), `area/geocode[EMMA_ID]`. Level 1 is dropped. Times accept `YYYY-MM-DD HH:MM:SS+01:00`.
- **obs**: `DatumTermin` and each `Grad`: name, lat, lon, `VjetarSmjer`, `VjetarBrzina`, `Vlaga`, `Temp`.

### 4.4 Transform rules

**Step times** (Req 2.4). Convert the first step's `datum` + `sat` from Zagreb time to UTC once; every other step is `t0 + (leadtime − leadtime0) × 3600`. `zagrebToUtc` tries both possible offsets (+1/+2) and keeps the one that round-trips through `Intl.DateTimeFormat('en', { timeZone: 'Europe/Zagreb' })`. Tested on 29.3.2026 and 25.10.2026 (DST days).

**Weather group** (shared, used by app and pipeline):

| Group  | DHMZ symbols (§6.1)                | Severity |
| ------ | ---------------------------------- | -------- |
| clear  | 1                                  | 0        |
| partly | 2, 3                               | 1        |
| cloudy | 4, 5, 6 (and unknown / `-`)        | 2        |
| fog    | 7, 8, 9, 10, 11                    | 3        |
| rain   | 12, 13, 14, 26, 27, 28, 39, 42     | 4        |
| sleet  | 19, 20, 21, 33, 34, 35             | 5        |
| snow   | 22, 23, 24, 36, 37, 38, 40, 41     | 6        |
| storm  | 15, 16, 17, 18, 25, 29, 30, 31, 32 | 7        |

Night = symbol ends with `n`.

**Daily summary** (Req 2.5), per local Zagreb date:

- `lo`/`hi` = min/max `t_2m`, `pop` = max `vjerojatnost`, `mm` = sum of `oborina`.
- Symbol: look at steps from 07:00 to 19:00 (all steps of the day if none fall there). If any has a wet group (rain, sleet, snow, storm) with `pop ≥ 30`, pick the most severe of those. Otherwise pick the most frequent group (ties go to the more severe). Output the first matching DHMZ symbol without the `n` suffix.
- This avoids both extremes: one rainy hour at 30 % doesn't paint the whole day as rain, and a real rainy afternoon isn't hidden by a sunny morning.

**Current conditions** (Req 2.6): nearest station by haversine distance that has wind or humidity, within 50 km (otherwise `null`). Wind `C` → direction `C`, speed 0. `Vlaga` `0` or `-` → `null`.

**Area**: each location has a fixed `area` (EMMA_ID) in `app/src/static/locations.json`, built from the meteo.hr county grouping (§4.4 of the data reference). The shared Zagreb group is split: `ZAGREB-GRIČ`, `ZAGREB-MAKSIMIR`, `ZAGREB-NOVI ZAGREB`, `PODSUSED`, `SESVETE`, `PUNTIJARKA` → HR031 (Grad Zagreb), the rest → HR011.

**Warnings**: the three CAP files are merged into one list with absolute `onset`/`expires`, de-duplicated on (area, type, level, onset, expires), and filtered to `expires > now`. The app buckets them into Today / Tomorrow / day after by Zagreb date at render time. That stays correct after midnight, when DHMZ hasn't yet rotated the "today" file.

### 4.5 Output and change detection

- `data/loc/{slug}.json` × 323, minified, no generation time inside (Req 2.7).
- `data/warnings.json`: all warnings.
- `data/status.json`: generation time + per-source `{ version, fetchedAt, stale }`.

After writing, the pipeline prints a SHA-256 over `loc/*` and `warnings.json` (sorted, excluding `status.json`). The workflow compares it with the hash stored in `.cache/deployed.sha` together with the git commit, and skips build and deploy for scheduled runs when both match (Req 4.4). Expect a deploy roughly every hour (new observations) plus a few times a day for 7d runs and warnings, instead of 144 a day.

### 4.6 JSON types (`shared/types.ts`)

```ts
/** [utc epoch s, °C, DHMZ symbol, wind e.g. "NW2", mm, probability %] */
export type Step = [
  t: number,
  temp: number,
  symbol: string,
  wind: string,
  mm: number,
  pop: number,
];

export interface Day {
  date: string /* 2026-12-29 */;
  lo: number;
  hi: number;
  pop: number;
  mm: number;
  symbol: string;
}

export interface Current {
  station: string;
  km: number;
  t: number; // observation time, utc epoch s
  temp: number | null;
  windDir: string | null;
  wind: number | null /* m/s */;
  humidity: number | null;
}

export interface Warning {
  area: string /* EMMA_ID */;
  level: 2 | 3 | 4;
  type: string /* "Wind" */;
  title: string /* "Yellow wind warning" */;
  onset: number;
  expires: number; // utc epoch s
}

export interface LocationFile {
  v: 1;
  code: string;
  run: { hour: number /* model run, UTC */; issued: number /* utc epoch s */ };
  steps: Step[];
  days: Day[];
  now: Current | null;
  warnings: Warning[];
}

export interface WarningsFile {
  v: 1;
  warnings: Warning[];
}
```

Tuples instead of objects for steps keep files at ~2.5 KB. `v` lets a future format change be detected by an old cached app.

### 4.7 Static data (built once, committed)

Both files were built once from the mockup data and are now the maintained sources:

- `app/src/static/locations.json`: `[{ code, slug, name, county, area, lat, lon }]` (41 KB raw, 9 KB gzipped). A test checks that every slug and name follows from the code, slugs are unique, areas are county EMMA_IDs and coordinates exist. `tools/geocode-locations.cjs` fills in coordinates for newly added entries (Nominatim). The app loads it with a dynamic `import()`, so it becomes its own hashed, precached chunk.
- `app/src/static/counties.json`: the 21 SVG paths with EMMA_ID and name (64 KB raw, 24 KB gzipped), also a lazy chunk. `tools/counties-to-svg.cjs` regenerates it from DHMZ's `CroatiaRegionsCounties.shp`.

The pipeline reads the same `locations.json`, so there is one list of locations.

Slug: Croatian lowercase → strip diacritics (`đ` → `d`) → non-alphanumerics to `-` → trim and collapse dashes. `ZAGREB-GRIČ` → `zagreb-gric`, `NP KRKA - LOZOVAC` → `np-krka-lozovac`, `SV. NEDELJA` → `sv-nedelja`.

## 5. App

### 5.1 State (three small stores, `useSyncExternalStore`)

| Store      | Content                                                                              | Persisted (localStorage)                          |
| ---------- | ------------------------------------------------------------------------------------ | ------------------------------------------------- |
| `settings` | `unit: 'C'\|'F'`, `clock: '24'\|'12'`                                                | `meteo.settings`                                  |
| `places`   | `saved: string[]`, `selected: string \| '@here'`, `here: { code, lat, lon } \| null` | `meteo.saved`, `meteo.selected`, `meteo.hereCode` |
| `weather`  | `slug → { data: LocationFile, fetchedAt }`, warnings file, in-flight map             | `meteo.data.{slug}`, `meteo.warnings`             |

Storing the last JSON per location in localStorage (≤ ~3 KB each) is synchronous, so the very first render already has data, before any network or Cache API call (Req 5.3). Entries for removed locations are deleted.

### 5.2 Data flow

```
launch ─► read localStorage (sync) ─► first paint with cached data
       └► fetch(locations.json)  [preloaded, precached by SW]
       └► revalidate(selected + saved + here + warnings)
             fetch(`data/loc/${slug}.json`, { cache: 'no-cache' })   → usually 304, body from HTTP cache
             on success: update store + localStorage
             on failure: keep cached copy; show error only if none (Req 14.5)
revalidate again on visibilitychange→visible and every 10 min while visible
```

Requests are de-duplicated per URL. Data files are not handled by the service worker (network only), so there is one source of truth for "last good data": localStorage.

Render-time derivations live in `lib/forecast.ts` and are memoised per file: current step (last step ≤ now), next 24 h of steps, visible days (date ≥ today in Zagreb), today's warnings, steps of a given day and their interval.

### 5.3 Components

```
App
├── MainScreen                 swipe container, theme variables, pager pill
│   └── LocationView           one location
│       ├── TopBar             pin/arrow + name → Locations; settings button
│       ├── Hero               animated icon, temp (° absolutely positioned), label, L/H
│       ├── WarningCard        most severe warning today, "+N more"
│       ├── HourlyCard         horizontal scroll, rain line reserved only if needed
│       ├── StatsCard          wind / humidity / rain chance
│       ├── DaysCard           7 rows → DayDrawer
│       └── Footer             DHMZ credit, "Forecast from …" when stale
├── Sheet                      generic bottom sheet (backdrop, grab, swipe down)
│   ├── DayDrawer
│   ├── SettingsSheet
│   └── SearchSheet
├── LocationsPanel             CroatiaCard (lazy mini map), LocationCard ×n (swipe-to-delete, Edit)
└── CroatiaPage  (React.lazy)  RadarPanel, WarningsMap (lazy counties.json), WarningList
```

Screens are overlays toggled by state, like the mockup. The top-level `App` keeps `{ panel: 'locations' | 'croatia' | null, sheet: 'day' | 'settings' | 'search' | null }`. `history.pushState` is used when an overlay opens, so the Android back button and the iOS edge-swipe in Safari close it.

### 5.4 Styling and theme

- `global.css` holds the mockup's CSS almost verbatim (cards, hours, days, sheets, list, Croatia page) using CSS variables. CSS Modules are used for new or component-specific rules.
- `lib/theme.ts` (ported from the mockup) returns `{ bg, fg, muted, glow, line, card, pop, light }` for a group + day/night. `MainScreen` writes them as CSS variables on its root element and updates `<meta name="theme-color">`.
- Cards drop `backdrop-filter` (Req 15.5). Blurring a flat colour looks the same and avoids GPU cost on scroll.
- The small-icon edge filter applies only on light backgrounds (`.light` class), as in the mockup.

### 5.5 Gestures and animation (Req 8, 9.5, 15.4)

`lib/drag.ts` is a small gesture helper used by the main screen, the location rows and the sheets. It listens to touch events for touch input and pointer events for the mouse, locks the axis after 8 px, and only calls back into React on release (switch location / open Delete / close sheet / refresh). While dragging, it writes `transform` straight to the element. Touch events are used instead of pointer events because the browser cancels pointer events as soon as it starts its own vertical scroll, which would make pull-to-refresh impossible. `touch-action: pan-y` on the main scroller and `pan-x` on the hourly row keep native scrolling. Images get `-webkit-user-drag: none`. Reduced motion turns transitions off.

**Pull to refresh** (Requirement 19): when a vertical drag starts with the scroller at `scrollTop = 0` and moves down, the handler calls `preventDefault()` on `touchmove` (registered with `passive: false`), so Safari neither reloads nor bounces. The content moves by `min(100, dy × 0.5)` px and a small spinner fades and rotates in above it. A release beyond 64 px calls `weather.refreshAll()`. The spinner keeps turning until all requests settle, for at least 400 ms. The scroller also has `overscroll-behavior-y: contain`.

### 5.6 Formatting

`lib/format.ts` creates `Intl.DateTimeFormat` instances once per setting combination (`en-GB`, `timeZone: 'Europe/Zagreb'`, `hourCycle: h23/h12`). Temperatures round after unit conversion. All times shown are Zagreb time, whatever the phone's time zone.

### 5.7 Icons

- Only the slugs in use live in `app/public/icons/` (Meteocons `3.0.0-next.10`): static (`fill-static/`) for the 16 group slugs + `code-yellow`, `code-orange`, `code-red`; animated (`fill/`) for the hero slugs.
- `<img>` elements with fixed `width`/`height` (no layout shift), `decoding="async"`; list icons `loading="lazy"`.
- `prefers-reduced-motion` → static hero icon.
- UI glyphs (pin, arrow, gear, wind, drop, umbrella, chevron) are inline SVG components from the mockup.

### 5.8 Service worker and manifest

`vite-plugin-pwa`:

- `registerType: 'autoUpdate'`: a new app version activates automatically. Data deploys don't change the build output (the Vite build is deterministic and the data isn't precached), so the service worker only updates when the code changes.
- Precache: `index.html`, JS/CSS (including the static-data chunks), `icons/**/*.svg`, `licenses.txt`. The PNG app icons stay out; the phone only fetches them when installing. `navigateFallback: index.html`.
- No runtime caching of `data/` (the app handles it, §5.2) or the radar (cross-origin, live).
- If a lazy chunk fails to load after an update, reload once.
- Manifest: name "Meteo", `display: standalone`, `start_url`/`scope` = base path, `theme_color` `#C2E2F8`, icons 192/512 + maskable, plus `apple-touch-icon` 180 px. The app icon is a Meteocons `clear-day` on `#C2E2F8`.

Security headers can't be set on Pages, so `index.html` gets a CSP meta tag: `default-src 'self'; img-src 'self' https://vrijeme.hr; style-src 'self' 'unsafe-inline'; connect-src 'self'`.

### 5.9 Lazy loading and bundle budget

| Chunk                                        | Loaded                                            | Expected gzipped size        |
| -------------------------------------------- | ------------------------------------------------- | ---------------------------- |
| main (React + main screen + sheets + stores) | at start                                          | ~81 KB (React/ReactDOM 65.6) |
| `locations.json`                             | at start, preloaded                               | ~7 KB                        |
| one location file                            | at start                                          | ~1 KB                        |
| Croatia page + map component                 | first open of Locations or Croatia                | ~5 KB                        |
| `counties.json`                              | same                                              | ~25 KB                       |
| icons                                        | as used, all precached by the SW after first load | ~25 KB in total              |

`tools/check-size.ts` (run in CI and `pnpm size`) fails when the main JS is over 85 KB gzipped (Req 15.1). Measured on 29.12.2026: React + ReactDOM 19.3 alone are 65.6 KB, the app adds ~15 KB.

## 6. GitHub Actions workflow (`.github/workflows/deploy.yml`)

```yaml
on:
  schedule: [{ cron: '3-59/10 * * * *' }]
  push: { branches: [main] }
  workflow_dispatch:
permissions: { contents: read, pages: write, id-token: write }
concurrency: { group: pages, cancel-in-progress: false }
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: { name: github-pages, url: ${{ steps.deployment.outputs.page_url }} }
    steps:
      - checkout; pnpm/action-setup; setup-node (node-version-file .nvmrc, cache pnpm)
      - actions/cache/restore  path .cache  key pipeline-${{ github.run_id }}  restore-keys pipeline-
      - pnpm install --frozen-lockfile
      - pnpm pipeline --out app/public/data          # exits 1 only if 7d has never been fetched
      - decide: changed = (data hash + commit) != .cache/deployed.sha || event != schedule
      - if changed: pnpm test (push only), pnpm build, pnpm size, configure-pages, upload-pages-artifact (dist), deploy-pages
      - if deployed: write .cache/deployed.sha
      - actions/cache/save (if: always())  path .cache  key pipeline-${{ github.run_id }}
```

Repository settings: public repo, Pages source "GitHub Actions". No secrets. Vite `base` comes from `BASE_PATH` (default `/meteo/`).

## 7. Local development

```bash
pnpm install
pnpm pipeline --fixtures   # offline: build app/public/data from pipeline/fixtures (times shifted to "now")
pnpm pipeline              # or live DHMZ data (uses .cache/ for ETags, like CI)
pnpm dev                   # http://localhost:5173/meteo/  (hot reload)
pnpm build && pnpm preview # production build + service worker at http://localhost:4173/meteo/
pnpm test | pnpm typecheck | pnpm lint | pnpm size
```

- `--fixtures` shifts every timestamp so the first step is the current hour. Without that, a sample from last week would show no future steps at all.
- Phone on the same Wi-Fi: `pnpm dev --host`, then open `http://<mac-ip>:5173/meteo/`. Everything works except geolocation, which Safari only offers over HTTPS. For that, `pnpm dev:https` serves the `mkcert` certificate in `.cert/` (gitignored), whose root CA is installed and trusted on the iPhone (README). Without `.cert/` it falls back to `@vitejs/plugin-basic-ssl`, which only works on the Mac: its certificate covers just `localhost`, and iOS Safari refuses it on the LAN IP.
- On desktop, `?geo=43.508,16.440` (dev builds only) simulates a position, replacing the mockup's demo button.
- `tools/capture-fixtures.ts` saves the current live feeds into `pipeline/fixtures/` (gzipped) when new samples are needed, e.g. a day with snow or active warnings.

## 8. Testing

| Layer          | What                                                                                                                                                    | How                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| shared         | symbol → group for all 42 codes + `n`; slug uniqueness for all 323; Zagreb ⇄ UTC on DST days                                                            | Vitest                                       |
| pipeline/fetch | 200, 304, 404 then 200, timeout, all retries failing with and without a stored body                                                                     | Vitest with a mocked `fetch` and fake timers |
| pipeline/parse | 7d, CAP (space time format, hr/en filter, level 1 dropped, empty alert), obs (padding, `-`, humidity 0)                                                 | Vitest on fixtures                           |
| pipeline/build | step times across a DST boundary, day summary rule, nearest station, Zagreb area split, warning merge/expiry, every file ≤ 6 KB                         | Vitest on fixtures                           |
| app/lib        | current step, next 24 h, day steps + interval label, buckets by Zagreb date, °F and 12 h formatting, search folding/order                               | Vitest                                       |
| app/components | rain line reserved only when needed, warning card colour and "+N more", L–H order, 7-day rain hidden < 10 %, removing the last location restores Zagreb | Testing Library + happy-dom                  |
| manual         | Add to Home Screen on iPhone, offline launch, geolocation prompt, swipes, reduced motion, VoiceOver labels                                              | checklist in tasks                           |

## 9. Risks

| Risk                                                                 | Mitigation                                                                                                      |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| GitHub delays or drops scheduled runs                                | The next run catches up; data is typically 10–20 min old                                                        |
| Scheduled workflows are disabled after 60 days without repo activity | GitHub emails first; one click re-enables. Any commit also resets it                                            |
| DHMZ renames or removes a file (the 7d URL was briefly 404 on 29.12) | Keep-last-good + `stale` flag; the app shows "Forecast from …" after 6 h                                        |
| DHMZ changes the XML structure                                       | Parsers fail loudly on missing required fields → job fails → GitHub emails; the live site keeps the last deploy |
| iOS evicts storage of an unused PWA                                  | localStorage data and the SW cache are rebuilt on the next online launch                                        |
| Meteocons is a pre-release (`3.0.0-next.10`)                         | Files are copied into the repo, so nothing breaks; swap in a stable release later                               |

## 10. Decisions

Decided on 29.12.2026:

- **Repository name:** `meteo`, so the URL is `https://<user>.github.io/meteo/` and the base path `/meteo/`.
- **Radar source:** the app loads `https://vrijeme.hr/anim_kompozit.gif` directly. The pipeline does not copy it, so there is no radar offline.
- **Sea-area warnings (HR801–HR806):** out of this version; add them together with the sea areas on the map.
- **Lint tool:** Biome.
- **Orange warnings:** level 3 gets its own orange card (`#FF9A2E`, dark text, `code-orange` icon); red is only for level 4.
- **Repository:** you create the GitHub repository and push yourself. The workflow file is part of the code.
- **Pull to refresh:** added (Requirement 19, §5.5).
