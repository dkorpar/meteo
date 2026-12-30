---
inclusion: auto
name: data-roadmap
description: What each screen of the meteo app shows today and which DHMZ data could be added (main screen, day drawer, Croatia page, new sections). Use when the request mentions Meteo, meteo data, available data, or planning new cards, screens or feeds.
---

# Meteo app: data in use and data available to add

What each screen shows today and which DHMZ data could extend it. Source details (URLs, schemas, joins, code tables) are in `meteo-data.md`; design rules are in `project.md`.
Checked against the code on 30.12.2026. **Update this file when an item is built or dropped.**

Tags:

- **[shown]**: already on screen.
- **[in JSON]**: already in the location file (`shared/types.ts` `LocationFile`), the UI ignores it. UI work only.
- **[parser]**: in a file the pipeline already downloads, but the parser drops it.
- **[static]**: needs a change to static data shipped with the app (`app/src/static/`).
- **[new feed]**: the pipeline needs a new DHMZ file (add it to `pipeline/sources.ts`).
- **[computed]**: calculated on the device, no feed.

## Current state

- Pipeline fetches 5 DHMZ files: `7d`, `cap0/1/2` (today, tomorrow, day after), `obs` (`hrvatska_n`). The radar GIF is loaded by the app directly.
- Air quality (iszz.azo.hr, not DHMZ, spec `.kiro/specs/air-quality/`): pipeline part written but uncommitted (`pipeline/air/`, `pipeline/build/air.ts`, `LocationFile.air`). Card and drawer (tasks 5–6) not built.
- Location file (`data/loc/{slug}.json`): `steps` as `[t, temp, symbol, wind, mm, pop]`, `days` (`lo, hi, pop, mm, symbol`), `now` (nearest station within 50 km: `station, km, t, temp, windDir, wind, humidity`), `warnings` (county only), `air`. About 4 KB; `pipeline/pipeline.test.ts` caps each file at 6 KB, so put shared data (region texts, station lists) in separate files, not in every location file.
- What the parsers drop: `hrvatska_n` drops `Tlak`, `TlakTend`, `Vrijeme`, `VrijemeZnak`, `autom`. CAP keeps only English infos and only `event`, level, type, onset, expires (drops `description`, `instruction`, `certainty`).

## Main screen (current location)

Hero

- [shown] Icon, temperature, condition and L/H, all from the 7d step for the current hour.
- [in JSON] Measured temperature of the nearest station (`now.temp`, `now.station`, `now.km`, `now.t`). Suggested as a small muted line under L/H ("Measured 4.3° · Zagreb-Maksimir, 2 km · 14:00"); the design rule keeps the forecast value in the hero.
- [parser] Observed condition of staffed stations (`Vrijeme`, `VrijemeZnak`, `autom="0"`), usable when such a station is within a few km.

Warning card

- [shown] Title, level colour, county, time window, "+N more"; tap opens the Croatia page.
- [parser] CAP `description` / `instruction`, so a tap could show the full text.
- [static] Sea-area warnings HR801–806 for coastal towns: the CAP parser keeps them and `warnings.json` has them, but `locations.json` has one county `area` per location. Add a sea-area field for coastal locations and merge those warnings into the location file.

Hourly card

- [shown] Time, icon, temperature, rain % (≥ 10 %).
- [in JSON] Rain mm per step (`step[4]`): small "0.4 mm" under the % or a thin bar.
- [in JSON] Wind per step (`step[3]`, e.g. `NW2`): arrow pointing where the wind blows to, weight by class (`meteo-data.md` §6.2). Strong NE on the coast = "Bura", SE = "Jugo".

Stats card

- [shown] Wind (measured, m/s), humidity (measured), rain chance (today's max).
- [in JSON] Today's rain total (`day.mm`), e.g. "60% · 4 mm".
- [in JSON + computed] Feels-like and dew point from `now.temp`, humidity and wind.
- [parser] Pressure and 3 h trend (`Tlak`, `TlakTend`): "1027 hPa ↓".
- [computed] Sunrise / sunset from the location's lat/lon.
- Wind shows m/s only; km/h could be added or tied to the °C/°F setting.

Possible new cards (between the stats card and "7 days")

- Air quality (in progress, air-quality spec tasks 5–6).
- [new feed] Regional text forecast: `regije_danas` for the location's region, `zg_text` for Zagreb, `prognoza_danas` / `prognoza_sutra`. Croatian only. Region from the county (`meteo-data.md` §4.2). Put it in one shared regions file.
- [new feed] Yesterday measured: `tx` max, `tn` min, `t5` ground frost, `oborina` 24 h rain. One line, "Yesterday 3° – 9° · 2.4 mm". Name match through `now.station` with the normaliser (§4.1); not every location gets it.
- [new feed, coast] Sea temperature: nearest of 17 `more_n` stations, "Sea 14°". The stations need coordinates added by hand.
- [new feed, seasonal] Fire danger (`indeks`, summer badge), snow depth (`snijeg_n`, only when a nearby station reports snow), heat or cold wave (`toplinskival_5` / `hladnival`, warning-style card when active).
- [new feed] Bio forecast (`bio_novo`): favourable / neutral / unfavourable icon + one line.
- [new feed, static] Climate normal for this month (`k1`, 23 stations, need coordinates; files change yearly, so they can ship with the app): "Normal for December 0.7° · record 18.2° / −21.0°".

## "7 days" day drawer

- [shown] Header, summary (icon, condition, L/H, rain %), one row per step (time, icon, temperature, rain %). Steps are hourly for days 0–3, 3-hourly for 4–5, 6-hourly for 6.
- [in JSON] Day rain total in the summary (`day.mm`).
- [in JSON] Rain mm and wind per row.
- [in JSON] Temperature line chart with rain bars, from the day's steps (best for days 0–3).
- [in JSON] Warnings for days 0–2: `file.warnings` holds all 3 CAP days but only today's are used (`todayWarnings`).
- [computed] Sunrise, sunset, day length.
- [new feed] DHMZ forecaster's forecast: region Tmin/Tmax, icon, wind for days 0–1 (`prognoza_danas` / `sutra`), inland or coast outlook for days 2–4 (`prognoza_izgledi`). One line next to the model numbers.
- [new feed] Bio forecast and heat or cold wave level for days 0–3.
- Not available per day: humidity, pressure, cloud cover, gusts, UV.

## Croatia page

- [shown] Radar GIF; county warnings map (Today / Tomorrow / day after, tap a county to filter) and warning list.
- [parser] Warning description text in the list (same CAP change as the warning card).
- [static] Sea areas on the map: convert `Croatia_Sea_Regions.tar` to SVG paths like `tools/counties-to-svg.cjs`. Their warnings are already in `warnings.json` and the list, not on the map.
- [parser] "Now in Croatia": the obs parser keeps temp, wind and humidity for all 61 stations (with lat/lon) but only the nearest goes into each location file. A small `stations.json` enables temperature labels on the map or a warmest / coldest list.
- [new feed] National text (`rh_text`) for today and tomorrow, outlook text for days 2–4, following the day switch.
- [new feed] Regional forecast map: 7 regions with icon, Tmin/Tmax, wind, placed by their lat/lon.
- [new feed] Yesterday's extremes (`tx` / `tn`), most rain (`oborina`), snow (`snijeg_n`).
- [new feed] Coastal sea temperatures, fire danger by station (summer), 8-city heat or cold wave grid.

## Possible new sections (pages from the Croatia page)

- **Sea**: `jadran_h` nautical forecast, `pomorci` mariners' forecast for N / Middle / S Adriatic and its station table (wind in knots, Douglas sea state, visibility), sea temperatures, sea-area warnings. Most useful extra for coastal locations.
- **Rivers**: `temp_vode` water temperature at 17 points over 24 h (list with small line charts), `hidro_bilten` basin forecasts and stations on flood alert.
- **Climate**: `k1` 12-month chart (mean temperature, precipitation, frost / snow / hot day counts), `k2` this year's monthly rain against the normal.
- **Agriculture**: `agro_bilten` weekly bulletin, `agro_temp` soil temperatures and state of ground, `t5` ground frost, `agro7` last 7 days. Niche.
- **Europe**: `europa_n`, 57 cities, current weather list (lags ~2 h, no coordinates).

## Not in any feed

Gusts, cloud cover, visibility (only marine text), humidity / pressure forecasts, air quality (iszz.azo.hr instead). Feels-like, dew point, sunrise / sunset and moon phase are computed.

## Cheapest first

1. UI only (data already in the location file): rain mm and wind per step, day rain total, warnings in drawers for days 1–2, measured-temperature line, feels-like, dew point, sunrise / sunset.
2. Parser changes on fetched files: pressure and trend, observed condition, CAP description, stations file for the Croatia page.
3. Static data: sea-area mapping for coastal locations, sea areas on the map.
4. New feeds: region text forecasts first (`prognoza_danas`, `prognoza_sutra`, `prognoza_izgledi`, `regije_danas`, no station matching). Then name-matched feeds (`tx`, `tn`, `oborina`, `more_n`, `k1`), which need hand-added coordinates or an alias table.
