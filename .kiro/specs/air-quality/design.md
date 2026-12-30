# Design: Air quality

## 1. Overview

```
iszz.azo.hr ──(every ≥25 min: 1 list call + ~70 station calls, 250 ms apart)──▶ pipeline
   eaqi/indeks?h=0   station list (id, name, lat/lon, kind, area, network)
   eaqi/7?p={id}     7 days of hourly O₃, PM2.5, NO₂, SO₂, PM10 per station
                                   │
                    .cache/bodies/air.xml.gz  (last good bundle, merged per station)
                                   │
        parse → reading per station (latest values, US AQI) → candidates per location
                                   │
                 data/loc/{slug}.json  "air": [primary, ...others]   (no new file)
                                   │
         app: AirCard below the stats card → tap → AirDrawer (lazy sheets chunk)
```

The pipeline does all the work: fetching, AQI, station choice. The app only renders the `air` list of the location file it already loads.

## 2. Portal API (facts checked on 29–30.12.2026)

| Endpoint                                                                                                               | Returns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /iskzl/rs/eaqi/indeks?h={hoursBack}`                                                                              | JSON array, 74 stations: `id`, `naziv` (name), `kod`, `mreza` (network), `x` = **latitude**, `y` = **longitude**, `tipPostaje` (`Pozadinska` background, `Prometna` traffic, `Industrijska` industrial, or null), `tipPodrucja` (`Gradska` urban, `Prigradska` suburban, `Ruralna` rural, `Ruralno-regionalna` regional, `Ruralna u blizini grada` rural near city, or null), `aktivna`, `automatska`, `brojTvariZaIndeks`, plus the Portal's own European AQI for that hour (`indeks` 1–6, `vrijeme` epoch ms) |
| `GET /iskzl/rs/eaqi/7?p={id}&h={hoursBack}`                                                                            | `{ tvari: ["O₃","PM₂.₅","NO₂","SO₂","PM₁₀"], podaci: [{ vrijeme: epoch ms, vrijednost: [10 numbers or null] }] }`, hourly for 7 days (~180 rows, ~17 KB)                                                                                                                                                                                                                                                                                                                                                        |
| `GET /iskzl/rs/podatak/export/json?postaja={id}&polutant={pid}&tipPodatka=0&vrijemeOd=dd.mm.yyyy&vrijemeDo=dd.mm.yyyy` | Raw hourly values of one pollutant (pid 1 NO₂, 2 SO₂, 3 CO, 5 PM10, 28 PM2.5). **Not used**: rate-limited after one quick call                                                                                                                                                                                                                                                                                                                                                                                  |

- `vrijednost` holds one pair per entry of `tvari`, in the same order: `[concentration µg/m³, European AQI scale value]`. The pipeline uses only the first of each pair and maps pairs by the `tvari` names, not by position.
- PM2.5 and PM10 concentrations are **24-hour running means** (smooth, and lower than the hourly raw value of the same hour). O₃, NO₂ and SO₂ are **hourly** values (matched against the raw export).
- `h` = hours back. `h=0` includes the current hour, which is usually still empty. Data arrives late and unevenly: at 11:28 local, `h=1` (10:00) had values for 44 of 74 stations and `h=3` (08:00) for 65. So the pipeline takes each pollutant's latest non-empty value instead of a fixed hour.
- `vrijeme` labels a value one hour later than meteo.hr does for the same value (Portal 23:00 = meteo.hr 22 h), so it is most likely the end of the averaging hour (inferred). The app shows the Portal time.
- Headers: `Access-Control-Allow-Origin: *`, `Cache-Control: no-cache`, no ETag, no Last-Modified, no gzip. Eight sequential `eaqi/7` calls (~1 s each) were all answered. The export endpoint answered "Too many requests" to its second quick call and reset the connection later.
- The Portal states no terms of use (§9, open question 3). Its owner is the Ministry of Environmental Protection and Green Transition (inferred from the `MZOZT` logo on the page; IQAir still lists the former ministry name).
- **No station address.** The station list, the station page (`postaja.html?id=…`: network, city, the responsible institution's address) and `postaja/koordinate` give no street. The only text is "Opis lokacije" in the Word export of all networks (`rs/emetaw/frm` → network ids, `rs/emetaw/list/word?m={ids joined by .}`): Croatian, often `.`/`NA`/`naselje`, and once copied from another station (Sesvete has Pešćenica's text). Hence the station file of §3.6.
- Coverage: 159 of the 323 locations have a station with data within 20 km (79 within 10 km, 200 within 25 km).

## 3. Pipeline

### 3.1 Files

| File                    | What                                                                                                |
| ----------------------- | --------------------------------------------------------------------------------------------------- |
| `pipeline/air/fetch.ts` | `fetchAir(prev, deps)`: list + per-station series, pacing, retry, merge with the stored bundle      |
| `pipeline/air/parse.ts` | Station list → `AirStationMeta[]`; `eaqi/7` → hourly series per pollutant; name and network cleanup |
| `shared/aqi.ts`         | Breakpoints, truncation, unit conversion, sub-index, category level and sixths scale (names, colours, texts: `app/src/lib/air.ts`) |
| `pipeline/build/air.ts` | Reading per station; candidates and primary per location                                            |
| `pipeline/air/stations.json` | Address, district and point per station (§3.6), hand-checked; made by `tools/geocode-stations.cjs` |
| `pipeline/sources.ts`   | `AIR_BASE = 'https://iszz.azo.hr/iskzl/rs/eaqi'`, `AIR_REFRESH_S = 1500`                            |

### 3.2 Fetch and state

The air data is not a single conditional-GET file, so it does not go through `fetchSource`. It uses the same `Store`:

- Body key `air` (stored as `.cache/bodies/air.xml.gz` because `Store` names every body that way; the content is JSON). It holds the **bundle** `{ v: 1, stations: <indeks array>, series: { [id]: <eaqi/7 object> }, fetched: { [id]: epoch s } }`.
- `state.sources.air.fetchedAt` = last refresh with a usable station list.

Run logic:

1. If `now − fetchedAt < AIR_REFRESH_S` and a bundle exists, use the bundle (status `unchanged`).
2. Otherwise fetch the list. On failure, use the stored bundle (status `stale`) or none (`missing`).
3. For each station with `aktivna && automatska && brojTvariZaIndeks > 0`: wait 250 ms, fetch `eaqi/7?p={id}&h=0`. Timeout 30 s. On error, timeout, non-JSON body or "Too many requests": wait 10 s, retry once. On second failure keep that station's previous series.
4. Drop series of stations no longer in the list. Write the bundle, set `fetchedAt` (status `fresh`).

A full refresh is ~75 requests and ~90 s. The workflow timeout (15 min) is enough. In `--fixtures` mode the bundle comes from `pipeline/fixtures/air.json.gz`.

### 3.3 Reading per station

For one station series (rows sorted by time, values mapped by pollutant name):

1. Per pollutant, the latest row with a non-null concentration → `(t, value)`.
2. Station time `T` = newest of those `t`. Pollutants with `t < T − 3 h` are dropped.
3. Negative values → 0.
4. Concentrations used for the AQI:
   - PM2.5, PM10: the value as given (24 h running mean).
   - O₃: mean of the hourly values in `(T_O3 − 8 h, T_O3]`, only if ≥ 6 of the 8 are present; also the 1 h value if ≥ 125 ppb. Sub-index = max of the two.
   - NO₂, SO₂: the hourly value.
5. No PM2.5 and no PM10 → no Reading.
6. `T` older than `now − 6 h` → no Reading.

The concentration shown in the app is the value from step 1 for every pollutant, except O₃, which shows the 8 h mean when it is used.

### 3.4 Candidates and primary (per location)

```
cands   = stations with a Reading and km(location, station) ≤ 20, sorted by km
primary = first background station in cands with km ≤ 10  ??  cands[0]
air     = [primary, ...cands without primary].slice(0, 6)
```

Great-circle distance with the existing `haversineKm`.

### 3.5 Name cleanup

- Trim and collapse spaces.
- Per space- or hyphen-separated part: if it is all capital letters, at least 3 letters long and not in `KEEP = {LNG, AMP, INA, CGO, ŽCGO}`, write it in title case (`hr` locale). Parts with digits stay (`AMS1`); `ZAGREB-1` → `Zagreb-1`, `VELA STRAŽA (Dugi otok)` → `Vela Straža (Dugi otok)`, `HUM (otok Vis)` → `Hum (otok Vis)`.
- If the result is longer than 30 characters and ends in `(...)`, drop that part: `Đorđićeva ulica (Poliklinika za zaštitu djece i mladih Grada Zagreba)` → `Đorđićeva ulica`.
- Network: `Državna mreža za trajno praćenje kvalitete zraka` → `State network`; any other name is kept as published.

### 3.6 Station places
`pipeline/air/stations.json`: `{ id, name (Portal name), address, district, lat, lon, from? }` for all 74 Portal stations, sorted by id. Not shipped to the app; only `district` reaches the location files.
- `tools/geocode-stations.cjs` adds stations missing from the file and keeps existing entries. Address: OSM Nominatim reverse at zoom 18 (named building, street and number, postcode and settlement; bare-number road refs skipped). District: the Nominatim zoom 12 admin boundary when it is a city district (`Gradska četvrt …`, `Gradski kotar …`, `Mjesni odbor …`, prefix dropped), else the OSM suburb/quarter/neighbourhood, else the village. It prints the Portal's "Opis lokacije" next to each new station.
- Hand check: where the Portal's description names a street, a crossing or a part of town, the entry follows it and gets `"from": "portal"` (22 stations, e.g. Osijek-1 `Ulica kneza Trpimira / Europska avenija`, Rijeka-2 district `Sušak`, Dubrovnik `Lapad`, Strožanac `Podstrana`). The described places checked in OSM (Osijek-1, Zagreb-2, Zagreb-3, Sisak-1, Susedgrad, Velika Gorica) are 40–90 m from the Portal coordinates, so `lat`/`lon` stay the Portal coordinates; Kutina-1's `Ulica Petra Preradovića` is not in OSM.
- `readStation` takes the entry's point for the distance and its district, dropped when the cleaned name already contains it (diacritic-insensitive: `Omišalj LNG` in Omišalj, `Krasica`). A station without an entry keeps the Portal coordinates and gets no district.
- A test fails when the captured fixture has a station without an entry, so recapturing fixtures shows new stations.

## 4. AQI (`shared/aqi.ts`)

### 4.1 Formula

`I = round((I_hi − I_lo) / (C_hi − C_lo) × (C − C_lo) + I_lo)` for the band where `C_lo ≤ C ≤ C_hi`, after truncating `C`: PM2.5 to 0.1 µg/m³, PM10 to 1 µg/m³, O₃ to 0.001 ppm, NO₂ and SO₂ to 1 ppb. Above the top band → 500.

### 4.2 Breakpoints

| AQI     | PM2.5 24 h µg/m³ (2024) | PM10 24 h µg/m³ | O₃ 8 h ppm  | O₃ 1 h ppm  | NO₂ 1 h ppb | SO₂ ppb         |
| ------- | ----------------------- | --------------- | ----------- | ----------- | ----------- | --------------- |
| 0–50    | 0.0–9.0                 | 0–54            | 0.000–0.054 | –           | 0–53        | 0–35 (1 h)      |
| 51–100  | 9.1–35.4                | 55–154          | 0.055–0.070 | –           | 54–100      | 36–75 (1 h)     |
| 101–150 | 35.5–55.4               | 155–254         | 0.071–0.085 | 0.125–0.164 | 101–360     | 76–185 (1 h)    |
| 151–200 | 55.5–125.4              | 255–354         | 0.086–0.105 | 0.165–0.204 | 361–649     | 186–304 (1 h)   |
| 201–300 | 125.5–225.4             | 355–424         | 0.106–0.200 | 0.205–0.404 | 650–1249    | 305–604 (24 h)  |
| 301–500 | 225.5–325.4             | 425–604         | – (use 1 h) | 0.405–0.604 | 1250–2049   | 605–1004 (24 h) |

SO₂ above 304 ppb officially needs the 24 h mean. The pipeline applies the 24 h rows to the hourly value (simplification; never seen in Croatia).

### 4.3 Unit conversion (20 °C, 101.325 kPa, molar volume 24.055 L)

`ppb = µg/m³ × 24.055 / M`: NO₂ `M = 46.0055` (×0.5229), O₃ `47.998` (×0.5012), SO₂ `64.066` (×0.3755). O₃ ppm = ppb / 1000.

### 4.4 Categories and colours

| Category                       | AQI     | Colour    | Text on colour |
| ------------------------------ | ------- | --------- | -------------- |
| Good                           | 0–50    | `#9CD84E` | `#1B1A1F`      |
| Moderate                       | 51–100  | `#FACF39` | `#1B1A1F`      |
| Unhealthy for sensitive groups | 101–150 | `#F99049` | `#1B1A1F`      |
| Unhealthy                      | 151–200 | `#F65E5F` | `#1B1A1F`      |
| Very unhealthy                 | 201–300 | `#A070B6` | `#1B1A1F`      |
| Hazardous                      | 301–500 | `#A06A7B` | `#1B1A1F`      |

Colours sampled by eye from the IQAir legend screenshot; check them with a colour picker before the visual review. The short name "Sensitive groups" is used where the full name does not fit (card, rings).

### 4.5 Worked examples (test cases)

| Input                         | Sub-index |
| ----------------------------- | --------- |
| PM2.5 41.257 µg/m³            | 115       |
| PM2.5 9.05 (truncated to 9.0) | 50        |
| PM2.5 400                     | 500       |
| PM10 57.642                   | 52        |
| NO₂ 57 µg/m³ (29.8 → 29 ppb)  | 27        |
| O₃ 8 h 52 µg/m³ (0.026 ppm)   | 24        |
| SO₂ 5.7 µg/m³ (2 ppb)         | 3         |

## 5. App

### 5.1 Types (`shared/types.ts`)

```ts
export type Pollutant = "pm25" | "pm10" | "o3" | "no2" | "so2";
export type StationKind = "background" | "traffic" | "industrial";
export type StationArea =
  | "urban"
  | "suburban"
  | "rural"
  | "regional"
  | "rural-near-city";

export interface AirStation {
  id: number;
  name: string;
  /** From pipeline/air/stations.json; missing for new stations or when the name says it */
  district?: string;
  kind: StationKind | null;
  area: StationArea | null;
  network: string;
  km: number;
  /** Reading time (Portal hour), utc epoch s */
  t: number;
  aqi: number;
  main: Pollutant;
  /** [µg/m³, sub-index]; missing = not measured or too old */
  p: Partial<Record<Pollutant, [conc: number, aqi: number]>>;
}

export interface LocationFile {
  // ...existing fields
  /** Primary station first; optional because files cached before this feature lack it */
  air?: AirStation[];
}
```

`v` stays 1: the field is additive and the app treats a missing `air` as empty.

### 5.2 Components

| Component       | Where                                                                 | What                                                                                                                                                                                                         |
| --------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `AirCard`       | `LocationView.tsx`, between `StatsCard` and `DaysCard` (main bundle)  | Button card: badge (40 px circle, category colour, AQI number), category name (16 px semibold), station line (13 px muted: `Mirogojska cesta · Gornji grad - Medveščak · 2.2 km`; the name and district are cut, the distance is not), chevron. Caption "Air quality" above, like "7 days" |
| `AirDrawer`     | new `components/AirDrawer.tsx`, rendered in `Sheets.tsx` (lazy chunk) | `Sheet` with the weather background (like `DayDrawer`), `SheetHeader` "Air quality" / Done                                                                                                                   |
| `AqiGauge`      | inside the drawer                                                     | SVG half circle, 6 equal arcs in the category colours, a white-edged marker at the AQI position, AQI number (48 px, weight 300) and category name in the middle                                              |
| `PollutantRing` | inside the drawer, grid of 3 columns                                  | SVG circle 64 px: track `--line`, progress arc in the sub-index colour, concentration in the centre (`41`, small `µg/m³` below), then `PM2.5` and the category name                                          |
| `StationRow`    | inside the drawer                                                     | Badge (28 px) · name and district (`Zagreb-1 · Trnje`) · `Traffic · urban · 1.4 km` · network (muted). Selected row gets `--card` background; the primary row shows the tag "On the card"                                                      |

Gauge and ring scale: each category takes an equal sixth (0–50 → 0–1/6, 51–100 → 1/6–2/6, …, 301–500 → 5/6–1), linear inside a category. Low values stay visible and 400 doesn't dwarf the rest.

### 5.3 State

- `Layer` gets `'air'`, which is added to `SHEETS` (one sheet at a time, Back closes it).
- `Ui` gets `airStation: number` (index into `file.air`). `AirCard` opens with `openLayer('air', { airStation: 0 })`; tapping a row calls `updateUi({ airStation: i })`.
- The drawer reads the selected location's file like `DayDrawer` (`codeOf(p, selectedPage(p))`).

### 5.4 Visibility rules (`lib/air.ts`)

- `primaryAir(file, now)` → `file.air?.[0]` when `now − t ≤ 6 h`, else `null`. The card renders only when it is not null.
- `categoryOf(aqi)` (name, short name, colour, text colour, note) is in `lib/air.ts`; `aqiLevel` and `aqiFraction` (the sixths scale) come from `shared/aqi.ts`.

### 5.5 Texts

Health notes (own wording, after EPA guidance):

| Category                       | Note                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------ |
| Good                           | Air quality is good. Enjoy being outside.                                                        |
| Moderate                       | Acceptable. Unusually sensitive people should take it easy outdoors.                             |
| Unhealthy for sensitive groups | People with heart or lung disease, children and older adults should limit long outdoor exertion. |
| Unhealthy                      | Everyone should cut down long or heavy outdoor exertion; sensitive groups should avoid it.       |
| Very unhealthy                 | Avoid long or heavy outdoor exertion. Sensitive groups should stay indoors.                      |
| Hazardous                      | Health alert: everyone should avoid outdoor activity.                                            |

Why stations differ (one line per kind present among the candidates, shown above the station list):

- **Background**: measures the general air of the area, away from any single source. The card uses one of these when it can.
- **Traffic**: next to a busy road, so it usually reads higher than the area as a whole.
- **Industrial**: near a plant, port or landfill, and shows that site's local effect.
- No kind: "Type not given by the network."

Area words: urban, suburban, rural, regional (remote, away from towns), rural near a town.

Pollutant names: PM2.5 "Fine particles", PM10 "Coarse particles", O₃ "Ozone", NO₂ "Nitrogen dioxide", SO₂ "Sulphur dioxide".

Main pollutant line: "Mostly PM2.5". Reading time: "Measured at 10:00" (or "yesterday 23:00" when it was another Zagreb day), via `timeLabel`.

Footer: "Air quality: iszz.azo.hr (Ministry of Environmental Protection and Green Transition). Raw hourly data, not yet verified." The link styling is the same as the DHMZ credit (looks like text, opens a new tab).

### 5.6 Styling

- Card and drawer use the weather theme variables (`--card`, `--muted`, `--line`). Only the badge, gauge, ring progress and row badges use category colours. Category colours are fixed (they do not change with day/night) so the scale reads the same everywhere.
- On light backgrounds the badge gets the same `drop-shadow` as small icons ("option 3") so yellow and green stay visible on `#C2E2F8`.
- `prefers-reduced-motion`: the gauge marker and rings don't animate; otherwise the rings grow from 0 once on open (CSS transition on `stroke-dashoffset`, 400 ms).

## 6. Output size

Per station entry ~150–220 bytes (the network names are long). With 6 stations a Zagreb file grows by up to ~1.3 KB, from ~4.8 KB to ~6.1 KB. Hence the limit of 7 KB (Req 3.5). The existing size test is updated, and the largest file is logged as before.

## 7. Testing

| Layer              | What                                                                                                                                                                                                                                                                 | How                                                   |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| shared/aqi         | §4.5 examples, every band edge (e.g. PM2.5 9.0/9.1, 35.4/35.5), truncation, >top → 500, conversions, category per AQI, sixths scale                                                                                                                                  | Vitest                                                |
| pipeline/air/parse | pairs mapped by `tvari` name (a shuffled order still works), null rows, latest-value rule, 3 h staleness per pollutant, O₃ 8 h with 6/8 rule and 1 h ≥ 125 ppb, gas-only station → no Reading, negatives → 0, name/network cleanup examples from §3.5                | Vitest on `fixtures/air.json.gz` + small inline cases |
| pipeline/air/fetch | refresh skipped < 25 min, 250 ms pacing (fake timers), retry after "Too many requests", one failing station keeps its previous series, list failure → stale bundle, nothing stored → empty `air` and the run still succeeds                                          | Vitest with mocked `fetch`                            |
| pipeline/build/air | Zagreb-Grič picks a background station although a traffic station is nearer; a location with only an industrial station picks it; none within 20 km → `[]`; max 6; 6 h cut-off; all files ≤ 7 KB                                                                     | Vitest on fixtures                                    |
| app                | card hidden without `air`, with `[]` and with a 7 h old reading; badge colour and label per category; drawer starts at the primary station, tapping a row switches the rings, absent pollutants omitted, "On the card" tag, kind explanations only for kinds present | Testing Library + happy-dom                           |
| manual             | Playwright WebKit screenshots (iPhone) on a light and a dark background; VoiceOver label of the card; live `pnpm pipeline` timing and request count                                                                                                                  | checklist in tasks                                    |

## 8. Risks

| Risk                                                                                | Mitigation                                                                                                                                                                    |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The Portal rate-limits or blocks the Actions IP                                     | Sequential calls 250 ms apart, refresh only every ≥ 25 min, one retry after 10 s, keep-last-good; the card disappears after 6 h without data, and the weather is not affected |
| The undocumented API changes (fields, order, endpoint)                              | Pairs are mapped by `tvari` name; parse failures are logged and the stored bundle is kept; an unknown `tipPostaje` or `tipPodrucja` becomes `null` instead of failing         |
| PM values are 24 h means, so our AQI reacts more slowly than IQAir's hourly NowCast | Documented decision (§9); NowCast would need ~370 rate-limited calls per refresh                                                                                              |
| Raw, unverified data has spikes or zeros                                            | Shown as published, labelled "not yet verified"; negatives → 0                                                                                                                |
| Location files grow                                                                 | Limit raised to 7 KB and tested                                                                                                                                               |

## 9. Decisions and open questions

Proposed defaults (change any before the build):

1. **Index: US EPA AQI with IQAir colours** (what you asked for first). Impact: Croatian and EU sources use the European AQI, which the Portal already computes; the two can disagree (Zagreb-1 on 29.12: US "Unhealthy for sensitive groups", EU "Poor"). Alternative: show the EU index (6 bands, no number), which is less work. Pick: US AQI.
2. **Radius 20 km**: 159 of 323 locations get a card. 25 km → 200, but then the card often shows a different town. Pick: 20 km.
3. **Licence**: the Portal publishes no terms. Impact: the deployed site is public. Pick: credit the Portal clearly and ask the Ministry (or check data.gov.hr) before relying on it long term; it is not a blocker for building.
4. **24 h means instead of NowCast** for PM: forced by the API limits (§8). Pick: 24 h means, with no label in the UI beyond the reading time.
