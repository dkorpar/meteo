---
inclusion: always
---

# Meteo app: project context and decisions

A minimal, iPhone-first weather **PWA** for Croatia built on the free DHMZ (meteo.hr) XML feeds.
The data reference is `meteo-data.md` (file map, schemas, joins, code tables, freshness). Read it before touching data. `data-roadmap.md` lists what each screen shows and which data could be added.

## Status

- The approved UI was the "Poster" mockup (deleted after the build; the rules below describe it). The spec is `.kiro/specs/meteo-pwa/` (requirements, design, tasks).
- Built (tasks 1–13): pipeline (`pipeline/`), React PWA (`app/`), shared code (`shared/`), workflow (`.github/workflows/deploy.yml`). See `README.md` for commands.
- **Next step:** Damir creates the public GitHub repo `meteo` and pushes; then the first workflow run and the iPhone check (tasks 14–15).
- Hosting: GitHub Actions (cron `3-59/10 * * * *`) + GitHub Pages, no server. The pipeline state lives in the Actions cache.

## Architecture constraints (from the data)

- DHMZ hosts send **no CORS headers**, so the PWA cannot fetch them directly. The scheduled pipeline fetches them (ETag/If-None-Match, gzip) and publishes JSON on the app's own origin.
- The pipeline turns the 7 MB `7d_graf_i_simboli.xml` into one small JSON file per location (`data/loc/{slug}.json`) and matches CAP warnings to counties.
- Files the pipeline reads: `7d_graf_i_simboli.xml` (hourly + daily), `cap_hr_today/tomorrow/day_after_tomorrow.xml` (warnings), `hrvatska_n.xml` (current wind/humidity for the stats card from the nearest station; the hero's measured temperature and weather from the location's own station, `own`). The radar GIF `https://vrijeme.hr/anim_kompozit.gif` is loaded directly by the app as an `<img>` (decided; not cached).
- Air quality comes **only** from the iszz.azo.hr portal API (not DHMZ, not meteo.hr pages): station list + one paced call per station, refreshed every ≥ 25 min; the pipeline computes the US AQI and writes the nearby stations into each location file (`air`). Spec: `.kiro/specs/air-quality/`; API facts in `meteo-data.md` §11.
- Static data shipped with the app: the 323 location list, their coordinates, county outlines.
- Geolocation only works on HTTPS (iPhone Safari won't prompt on plain http).
- Credits required: "Source: DHMZ / meteo.hr" (licence condition), "Icons: Meteocons", OSM credit for the geocoded coordinates ("© OpenStreetMap contributors", ODbL), and the air-quality credit "iszz.azo.hr (Ministry of Environmental Protection and Green Transition)" in the air drawer.

## Approved design (Poster)

- One appearance only (no light/dark setting). Background colour follows the weather group and day/night:
  clear `#C2E2F8`/`#1F2B52`, partly `#BAC5CF`/`#2B3242`, cloudy `#C9CDD2`/`#2E3138`, rain `#5C7FC4`/`#1E2B4C`,
  storm `#5A4C8A`/`#2B244E`, snow `#DCE6F1`/`#334058`, sleet `#C3CFDC`/`#2C3646`, fog `#D7D0C6`/`#3A3733`. Soft white glow top-left.
- Font: iPhone system font (SF Pro via `-apple-system`). No other fonts.
- Top bar: filled location pin + location name (opens Locations), settings button right.
- Hero, all centred: large animated icon, current temperature (84 px, weight 200; the ° is positioned absolutely so only the digits are centred), condition text (e.g. "Clear"), then "L x° · H y°". No date, no summary sentence.
- Hero values: the measured temperature and weather of the location's **own** DHMZ station (same name, or the alias table in `pipeline/build/own.ts`; never the nearest station by distance) when the reading is at most 2 h old; otherwise the current forecast step. Only staffed stations report the weather, so automatic ones give the temperature only. The background, the hourly "Now" column and today's L/H (widened to include the measured temperature) follow the same values. No station name is shown. Spec: `.kiro/specs/day-detail/`.
- Warning card between the hero and the hourly card, only when a CAP warning applies: yellow card for level 2, orange card for level 3, red card for level 4, with the Meteocons `code-yellow`/`code-orange`/`code-red` icon.
- Pull to refresh: dragging down at the top of the main screen re-fetches the deployed JSON (it can't be newer than the last pipeline run).
- Cards: radius 12 px, translucent. On light backgrounds cards are a darker tint `rgba(20,32,52,.09)` and small icons get `drop-shadow(0 1px 1.2px rgba(20,32,52,.45)) saturate(1.25)` (chosen "option 3").
- Hourly card: no title, no highlight on "Now"; time, icon, temp, rain % only when ≥10%. The rain line is reserved only if some hour has one, so padding stays even. Sunrise and sunset get their own column at the exact time (time, Meteocons `sunrise`/`sunset`, the word "Sunrise"/"Sunset"), as in Apple Weather; computed on the device from the location's coordinates (`shared/sun.ts`).
- Stats card: wind (outline icon), humidity (filled drop), rain chance (filled umbrella).
- Air quality card below the stats card (hidden without a station within 20 km or with a reading over 6 h old): round US AQI badge in the IQAir category colour, category name, station · district · km (the district only, never the address; none for a station missing from `pipeline/air/stations.json`). The station is the nearest background station within 10 km, else the nearest. Tapping opens a drawer: half-circle gauge in the six category colours, health note, one ring per measured pollutant (µg/m³, coloured by its sub-index), the nearby stations (tap to switch, "On the card" tag, why traffic/industrial/background readings differ) and the credit.
- "7 days" card: day, icon, temperature range "lo – hi" centred on the dash (lo muted), rain % on the right with a filled umbrella (hidden below 10%). Tapping a day opens a bottom drawer with that day's steps: hourly for days 0–3, 3-hourly for days 4–5, 6-hourly for day 6 (matches the 7d feed resolution).
- Day drawer: only the handle and the header (day name, Done) stay fixed; below scroll the summary (icon, condition, L/H, rain %), every warning of that day (days 0–2, full cards, not tappable because sheets sit above the Croatia page), a sideways step strip like the hourly card (with sun columns), then three charts on a shared 00–24 axis that fits the width: temperature line (low and high marked), wind bars by strength class 0–4 with arrows pointing where the wind blows, rain bars with height = mm per hour and width = the step's hours (day total in the title, "No rain expected" when dry). SVG drawn by hand, no chart library.
- Footer "Source: DHMZ / meteo.hr" where meteo.hr links to https://meteo.hr in a new tab but looks like plain text.
- Swipe left/right on the main screen changes location; a page-indicator pill is pinned to the bottom of the screen (arrow for "My location", dots for the rest).
- All temperatures read low then high everywhere.

## Settings

Only two: temperature °C/°F and time format 24-hour/12-hour. Persisted in localStorage.

## Locations

- Panel named "Locations" (not "Cities"). First card is always **Croatia** (cannot be removed); it opens the Croatia page.
- With location permission: "My location" (nearest of the 323 DHMZ 7d locations by great-circle distance) is first and the default. Without permission the default is Zagreb-Grič.
- Add via search over all 323 DHMZ 7d locations (diacritic-insensitive, shows county). Remove by swiping a card left (Delete) or via Edit.
- Croatia page: animated DHMZ radar GIF, and a county warnings map (Today / Tomorrow / day after, green/yellow/orange/red, tap a county to filter the warning list). The map is drawn from DHMZ's county shapefile, not embedded from meteo.hr. Sea areas HR801–HR806 are not on the map yet (needs `Croatia_Sea_Regions.tar`).

## Icons

- **Meteocons only** (MIT, https://meteocons.com), "fill" style. CDN `latest` returns 404; the current version is the pre-release `3.0.0-next.10`, so pin a full release when one exists.
- Large hero icon animated (`icons/fill/`), small icons static (`icons/fill-static/`). Respect `prefers-reduced-motion`.
- Mapping: clear `clear-day/night`, partly `partly-cloudy-day/night`, cloudy `overcast-day/night`, rain `rain`, storm `thunderstorms-day-rain/night-rain`, snow `snow`, sleet `sleet`, fog `fog-day/night`. Group DHMZ symbol codes per `meteo-data.md` §6.1.
- SF Symbols were rejected: their licence does not allow use in a PWA.

## Files

- The `mockups/` folder (approved `poster.html` and its sample data) was deleted after the build; this file keeps the design rules.
- `app/src/static/locations.json`: the 323 DHMZ 7d locations (code, slug, display name, county, EMMA_ID, lat/lon). Maintained by hand; a test checks it. Coordinates from Nominatim (3 filled by hand).
- `app/src/static/counties.json`: 21 county SVG paths with EMMA_ID, from `CroatiaRegionsCounties.shp`.
- `pipeline/air/stations.json`: full address, district and point of every iszz.azo.hr station, from `tools/geocode-stations.cjs` (OSM Nominatim) and checked by hand; the Portal's own location description wins where it names a place. Distances are measured to this point. A test flags stations missing from it.
- `app/public/icons/`: the Meteocons in use (fill + fill-static).
- `tools/geocode-locations.cjs` (missing coordinates), `tools/counties-to-svg.cjs` (county outlines): one-off generators for the files above.

## Open questions

- Sea-area warnings (HR801–HR806) for coastal locations and on the map: deferred to a later version.
