# Implementation plan: Day detail, measured now, sunrise and sunset

## Tasks

- [x] 1. Own station (pipeline)
  - [x] 1.1 `observations.ts`: `symbol` per station (design §2.1).
  - [x] 1.2 `pipeline/build/own.ts`: `stationKey`, alias table, `ownStation`; `Own` type and `LocationFile.own`; `buildOutput` writes it.
  - [x] 1.3 Tests (design §7).
  - _Requirements: 1.1–1.4_
- [x] 2. Now values
  - [x] 2.1 `nowValues`, `withNow` in `lib/forecast.ts`.
  - [x] 2.2 Hero, background, today's L/H and 7-day "Today" row use them.
  - [x] 2.3 Tests.
  - _Requirements: 2.1–2.5_
- [x] 3. Sunrise and sunset
  - [x] 3.1 `shared/sun.ts` with tests.
  - [x] 3.2 `lib/strip.ts` and `components/Strip.tsx`; the hourly card uses the strip with sun columns and the now values; sunrise/sunset icons in `app/public/icons/fill-static/`.
  - [x] 3.3 Tests.
  - _Requirements: 2.4, 3.1–3.4_
- [x] 4. Day drawer
  - [x] 4.1 `AlertCard` shared by the warning card and the drawer; the drawer's warnings for days 0–2.
  - [x] 4.2 Drawer layout: fixed header, scrolling summary, warnings, strip, charts.
  - [x] 4.3 `lib/charts.ts` and `components/DayCharts.tsx` (temperature, wind, rain).
  - [x] 4.4 Tests.
  - _Requirements: 4.1–4.4, 5.1–5.3, 6.1–6.4_
- [x] 5. Docs and checks
  - [x] 5.1 `project.md` design rules (hero, hourly card, day drawer), `data-roadmap.md` tags, `meteo-data.md` note on `VrijemeZnak`.
  - [x] 5.2 `pnpm lint && pnpm typecheck && pnpm test`, `pnpm build && pnpm size`; WebKit screenshots of the hourly card and the drawer on a light and a dark background.
  - _Requirements: 7.1–7.3_
