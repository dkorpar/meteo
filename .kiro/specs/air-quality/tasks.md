# Implementation plan: Air quality

## Execution plan

| Milestone | Tasks | What you can run at the end |
|---|---|---|
| A1 Data | 1–4 | `pnpm pipeline --fixtures` (or live `pnpm pipeline`) writes `air` into the location files; open http://localhost:5173/meteo/data/loc/zagreb-gric.json |
| A2 UI | 5–6 | The air-quality card and drawer on the main screen with `pnpm dev` |
| A3 Wrap-up | 7–8 | Docs and credits updated; all checks green; screenshots reviewed |

The open questions in design §9 should be settled before task 1. You make the git commits; the end of each milestone is a natural point.

## Tasks

- [x] 1. AQI module
  - [x] 1.1 `shared/aqi.ts`: breakpoint tables (§4.2), truncation, `subIndex(pollutant, conc)`, O₃ 8 h / 1 h rule, µg/m³ → ppb (§4.3), `aqiLevel`, `aqiFraction` (sixths scale). The categories (name, short name, colour, text colour, health note) are in `app/src/lib/air.ts`.
  - [x] 1.2 Tests: the §4.5 examples, every band edge, values above the top band → 500, the conversion factors, category and fraction at 0, 50, 51, 300, 301, 500.
  - _Requirements: 2.1, 2.2, 2.3, 2.5_

- [x] 2. Fixture and parsing
  - [x] 2.1 Extend `tools/capture-fixtures.ts` to save `pipeline/fixtures/air.json.gz`: the station list plus each station's `eaqi/7` series trimmed to the last 24 rows, fetched with the pacing of task 3.
  - [x] 2.2 `pipeline/air/parse.ts`: station list → metadata (lat = `x`, lon = `y`, kind/area mapping, unknown → `null`), series → per-pollutant hourly values mapped by `tvari` name, the reading rules of §3.3, name and network cleanup (§3.5).
  - [x] 2.3 Tests: shuffled `tvari` order, null rows, 3 h staleness, O₃ 6-of-8 rule, gas-only station, negative value, the cleanup examples of §3.5.
  - _Requirements: 2.2, 2.4, 2.6, 2.7, 3.6, 3.7, 7.4_

- [x] 3. Fetching and state
  - [x] 3.1 `pipeline/air/fetch.ts` (§3.2): refresh interval, station filter, sequential requests 250 ms apart, 30 s timeout, one retry after 10 s (also on "Too many requests"), per-station keep-last-good, bundle stored under the `air` key.
  - [x] 3.2 `pipeline/main.ts`: run it after the DHMZ sources (the DHMZ fetches stay parallel), use the fixture bundle with `--fixtures`, log `air  fresh|unchanged|stale|missing  N stations`, add `air` to `status.json`.
  - [x] 3.3 Tests with a mocked `fetch` and fake timers: skip under 25 min, pacing, retry, one failing station, list failure with and without a stored bundle.
  - _Requirements: 1.1–1.8_

- [x] 4. Location files
  - [x] 4.1 `pipeline/build/air.ts`: candidates within 20 km, the primary rule (§3.4), max 6, the 6 h cut-off at run time.
  - [x] 4.2 Types in `shared/types.ts` (§5.1); `buildOutput` writes `air` into every location file; `shiftInputs` also shifts the air times (whole days, as for the other fixtures).
  - [x] 4.3 Tests: Zagreb-Grič picks a background station although a traffic station is nearer, a location with only an industrial station, a location with none (empty list), max 6, every file ≤ 7 KB (update the existing size check).
  - _Requirements: 3.1–3.5, 4.1–4.3_

- [x] 5. Air-quality card
  - [x] 5.1 `lib/air.ts` (`primaryAir`, labels) and `AirCard` in `LocationView.tsx` between `StatsCard` and `DaysCard` (§5.2, §5.6).
  - [x] 5.2 Tests: hidden without `air`, with `[]`, with a 7 h old reading; badge colour and label for each category; accessible label.
  - _Requirements: 5.1–5.6_

- [x] 6. Air-quality drawer
  - [x] 6.1 `ui.ts`: `'air'` layer in `SHEETS`, `airStation` field.
  - [x] 6.2 `components/AirDrawer.tsx` with `AqiGauge`, `PollutantRing`, `StationRow`; register it in `Sheets.tsx`; texts from §5.5; credit and "not yet verified" note; reduced-motion handling.
  - [x] 6.3 Tests: opens at the primary station, tapping a row switches gauge and rings, missing pollutants left out, "On the card" tag, kind explanations only for the kinds present, Done and Back close it.
  - _Requirements: 6.1–6.9_

- [x] 7. Docs and credits
  - Portal credit in `app/public/licenses.txt` and the README credits; README layout table and the pipeline description mention the air step.
  - `.kiro/steering/project.md`: the Portal under "Files the pipeline reads", credits, and the card and drawer in the design rules.
  - `.kiro/steering/meteo-data.md`: new section "Air quality (iszz.azo.hr, not DHMZ)" with the API facts of design §2.
  - _Requirements: 7.1, 7.2_

- [ ] 8. Checks (all done except the iPhone check below)
  - `pnpm lint && pnpm typecheck && pnpm test`, `pnpm build && pnpm size` (main JS ≤ 85 KB gzipped, drawer in the sheets chunk).
  - Live `pnpm pipeline`: record the request count and the duration of a refresh, and of a run that skips it.
  - Playwright WebKit (iPhone) screenshots of the card and the drawer on a light (clear day) and a dark (night) background, with a Good and an Unhealthy station; check the badge colours against the IQAir screenshot.
  - Still to do on the iPhone: VoiceOver reads the card label; drag-to-close and Back close the drawer.
  - _Requirements: 7.3, 5.6, 6.1_
- [x] 9. Station districts
  - `tools/geocode-stations.cjs` and the hand-checked `pipeline/air/stations.json` (all 74 stations; Portal descriptions followed where they name a place).
  - `readStation`/`readBundle` take the file: district and point; new stations without district. District on the card, the drawer header and the station rows.
  - Tests: district and point from the file, new station, name already containing the district, the file is valid and covers the fixture, card and drawer text.
  - _Requirements: 3.2, 3.8–3.10, 5.2, 6.6_
