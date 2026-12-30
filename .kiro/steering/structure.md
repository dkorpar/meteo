---
inclusion: always
---

# Project structure

Single pnpm package (no workspaces) with three code areas that share `shared/`.

```
pipeline/            Scheduled data job: DHMZ + air quality -> app/public/data/
  main.ts            Entry point (CLI flags: --fixtures, --out, --cache)
  sources.ts         Feed URLs (add new DHMZ feeds here), air API base, user agent
  fetch.ts           Conditional GET (ETag), retries, keep-last-good
  state.ts           .cache/ state and stored bodies, fixture reader
  parse/             XML parsers: forecast7d, cap (warnings), observations, xml helpers
  build/             Turns parsed data into output: days, current, own station, warnings, air, write
  air/               iszz.azo.hr client and parser; stations.json (station addresses, checked by hand)
  fixtures/          Gzipped sample feeds for --fixtures and tests
shared/              Types and pure helpers used by pipeline and app
  types.ts           JSON contract (LocationFile, WarningsFile, StatusFile, Step, ...)
  symbols.ts         DHMZ symbol codes -> weather groups and Meteocons
  zagreb-time.ts     Europe/Zagreb date/time helpers
  sun.ts, aqi.ts, slug.ts, names.ts
app/                 Vite root
  index.html
  public/            Served as-is: icons/ (Meteocons fill + fill-static), PWA icons, licenses.txt,
                     data/ (pipeline output, git-ignored)
  src/
    main.tsx         One-time setup: hydrate cache, render, startApp(), preload the Croatia chunks, service worker
    App.tsx          Root (connected); lazy-loads CroatiaPage and Sheets
    components/      Presentation, one exported component per file, named like the file:
                     connected ones (MainScreen, LocationView, LocationsPanel, LocationCard, DayDrawer,
                     AirDrawer, SettingsSheet, SearchSheet, CroatiaPage, CroatiaTab, CroatiaPanels, Sheets)
                     call one hook; the rest (Forecast, TopBar, Strip, AlertCard, DayCharts, CountyMap,
                     Sheet, ...) take props only. lazy.ts: lazyChunk. card.ts: shared card classes
    hooks/           Business logic: one feature hook per connected component (useMainScreen, ...) plus
                     building blocks (useDrag, useSheetDrag, usePageGestures, useWidth, useLocations, ...)
    state/           Stores (createStore/useStore with selectors) and actions: places, weather, settings,
                     ui, clock, locations (static data), media (reduced motion), platform; app.ts startApp()
    lib/             Pure functions: format, forecast, views (main screen data), day (day drawer data),
                     charts, gauge, strip, theme, air, locations (search, nearest)
    static/          locations.json (323 DHMZ locations, hand-maintained), counties.json (SVG outlines)
    global.css       Tailwind entry and global styles
tools/               One-off and helper scripts (fixtures capture, bundle size, icons, geocoding, county SVG)
.github/workflows/   deploy.yml: pipeline -> checks -> build -> Pages deploy
.kiro/specs/         Feature specs (requirements, design, tasks)
.kiro/steering/      Project rules (project, react-code, meteo-data, data-roadmap, ...)
```

Generated and ignored: `dist/`, `.cache/`, `app/public/data/`, `.cert/`.

## Data flow

`pipeline/sources.ts` feeds -> `parse/` -> `build/output.ts` -> `app/public/data/loc/{slug}.json`, `warnings.json`, `status.json` -> fetched by `app/src/state/weather.ts` -> stores -> hooks (with `lib/` view functions) -> components.

## Conventions

- App layers depend downwards only: `components/` -> `hooks/` -> `state/` -> `lib/` -> `shared/`. Presentational components never import `state/` or `hooks/`; `lib/` and `shared/` have no React, DOM or I/O. Details in `react-code.md`.
- No barrel files; import from the defining file, with its extension.
- Named exports only. File names: `PascalCase.tsx` for components, lowercase `kebab`/single-word `.ts` for modules.
- Tests sit next to the code as `*.test.ts(x)` (grouped per area: `lib/lib.test.ts`, `lib/views.test.ts`, `hooks/hooks.test.ts`, `components/*.test.tsx`, `pipeline/pipeline.test.ts`). Tests that render start with `// @vitest-environment happy-dom`.
- Files open with a one-line comment stating their purpose when it isn't obvious. Comments are short and explain why.
- Static data (`locations.json`, `counties.json`, `stations.json`) is checked by tests; regenerate it with the scripts in `tools/` rather than editing generated parts by hand.
- New DHMZ data: add the feed in `pipeline/sources.ts`, a parser in `parse/`, the shape in `shared/types.ts`, then the UI. Update `data-roadmap.md` when an item is built or dropped.
