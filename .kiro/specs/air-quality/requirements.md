# Requirements: Air quality

## Introduction

Adds air quality to the main screen of the Meteo PWA. A card below the wind / humidity / rain chance card says how good the air is for the current location. Tapping it opens a drawer with a gauge, one ring per pollutant and the list of nearby stations, with an explanation of why there are several and how they differ.

The only data source is the Croatian air-quality portal **iszz.azo.hr** ("Kvaliteta zraka u Republici Hrvatskoj", Ministry of Environmental Protection and Green Transition). meteo.hr air-quality pages are not used. The index shown is the **US EPA AQI** (2024 breakpoints) with IQAir-style colours, computed by the pipeline from the portal's concentrations.

This spec extends `.kiro/specs/meteo-pwa/`; "base Req N" refers to its requirements. The API facts are in design §2.

## Glossary

- **Portal**: `https://iszz.azo.hr/iskzl/`, the national air-quality portal and its JSON API (`/iskzl/rs/...`).
- **AQ station**: one entry of the Portal's station list (74 automatic stations from the state network and from city, county and company networks). Not the same as a weather station in `hrvatska_n.xml`.
- **Pollutant**: one of PM2.5, PM10, O₃, NO₂, SO₂ (the five the Portal returns per station).
- **AQI**: the US EPA Air Quality Index, 0 to 500, 2024 breakpoints (design §4).
- **Sub-index**: the AQI of a single pollutant. A station's AQI is its highest sub-index; that pollutant is the **main pollutant**.
- **Category**: Good, Moderate, Unhealthy for sensitive groups, Unhealthy, Very unhealthy, Hazardous (design §4.4).
- **Station kind**: background, traffic or industrial, from the Portal's `tipPostaje`.
- **Station area**: urban, suburban, rural, regional or rural near a city, from the Portal's `tipPodrucja`.
- **Candidate stations**: the AQ stations with a current reading within 20 km of a location.
- **Primary station**: the one candidate whose AQI the card shows (rule in Requirement 4).
- **Reading**: the latest values of one AQ station, with the hour they were measured.

## Requirements

### Requirement 1: Fetch air-quality data politely

**User story:** As the app owner, I want the pipeline to download air-quality data without overloading the Portal, so that it keeps answering.

#### Acceptance criteria

1. THE Pipeline SHALL read the station list from `https://iszz.azo.hr/iskzl/rs/eaqi/indeks?h=0` and each station's hourly values from `https://iszz.azo.hr/iskzl/rs/eaqi/7?p={id}&h=0`.
2. THE Pipeline SHALL request the values only for stations that are active, automatic and have at least one pollutant (`brojTvariZaIndeks` > 0).
3. THE Pipeline SHALL send the station requests one at a time, at least 250 ms apart, with the same `User-Agent` as the DHMZ requests (base Req 1.2).
4. WHEN a request fails, times out after 30 s, or the Portal answers "Too many requests", THE Pipeline SHALL wait 10 s and retry that request once.
5. THE Pipeline SHALL refresh the air-quality data only when the last successful refresh is at least 25 minutes old; other runs SHALL reuse the stored data.
6. THE Pipeline SHALL persist the last good station list and per-station values between runs (Actions cache, like base Req 1.8).
7. IF the station list or a station's values cannot be fetched, THEN THE Pipeline SHALL keep the previously stored data for it and SHALL NOT fail the run.
8. THE Pipeline SHALL record an `air` entry in `status.json` with the newest reading hour, the fetch time and the stale flag.

### Requirement 2: Compute the AQI

**User story:** As a user, I want one familiar number and colour, so that I can tell at a glance how healthy the air is.

#### Acceptance criteria

1. THE Pipeline SHALL compute the sub-indices with the US EPA breakpoints and formula in design §4, including the EPA truncation of concentrations before the lookup.
2. THE Pipeline SHALL use for PM2.5 and PM10 the Portal's 24-hour running mean, for O₃ the 8-hour mean of the hourly values (and the 1-hour value when it is 125 ppb or more), and for NO₂ and SO₂ the latest hourly value.
3. THE Pipeline SHALL convert gas concentrations from µg/m³ to ppb at 20 °C and 101.325 kPa (the EU reference conditions the Portal reports in).
4. FOR each pollutant, THE Pipeline SHALL use the latest non-empty value that is at most 3 hours older than the station's newest value; older values SHALL be ignored.
5. THE station AQI SHALL be the highest sub-index, and the main pollutant SHALL be the pollutant that gives it.
6. A station SHALL have a Reading only when it has a PM2.5 or PM10 value; stations that measure only gases SHALL NOT be shown.
7. Negative concentrations (raw, unchecked data) SHALL be treated as 0.

### Requirement 3: Air quality in each location file

**User story:** As a user, I want air quality to load together with the forecast, so that the app needs no extra request.

#### Acceptance criteria

1. EACH location file SHALL contain an `air` list with up to 6 candidate stations: the primary station first, the others by distance.
2. EACH station entry SHALL carry the station id, display name, district (Req 3.8), kind, area, network name, distance (km, one decimal), reading time, AQI, main pollutant, and per pollutant the concentration (µg/m³) and the sub-index.
3. WHEN no station has a Reading within 20 km, THE `air` list SHALL be empty.
4. THE Pipeline SHALL NOT include stations whose newest value is more than 6 hours older than the run time.
5. A location file SHALL stay at most 7 KB uncompressed (replaces the 6 KB of base Req 2.9).
6. THE station display name SHALL be trimmed, all-capital words SHALL be written in title case (`ZAGREB-1` → `Zagreb-1`) except acronyms (LNG, AMP, AMS1, INA, CGO), and a trailing parenthesis SHALL be dropped when the name is longer than 30 characters.
7. THE network name of the state network (`Državna mreža za trajno praćenje kvalitete zraka`) SHALL be written as `State network`; other network names SHALL be kept as published.
8. THE Pipeline SHALL read each station's full address, district and point from the hand-checked file `pipeline/air/stations.json` (design §3.6). WHERE the Portal's location description names a street, a crossing or a part of town, the file SHALL follow it. The entry SHALL carry the district, unless the station name already contains it.
9. THE distance to a location (Req 3.1, Req 4) SHALL be measured to the station's point in that file.
10. IF a station is not in the file (a new Portal station), THEN its entry SHALL have no district and its distance SHALL be measured to the Portal coordinates.

### Requirement 4: Choose the primary station

**User story:** As a user, I want the card to show the air most people in the place breathe, not the reading next to a factory or a crossroads.

#### Acceptance criteria

1. THE primary station SHALL be the nearest background station within 10 km of the location.
2. IF there is no background station within 10 km, THEN THE primary station SHALL be the nearest candidate station of any kind.
3. THE Pipeline SHALL apply this rule, so all devices show the same station for a location.

### Requirement 5: Air quality card

**User story:** As a user, I want to see how good the air is below the wind, humidity and rain chance, so that I don't need another app.

#### Acceptance criteria

1. THE App SHALL show an "Air quality" card directly below the stats card (wind, humidity, rain chance) and above the "7 days" card.
2. THE card SHALL show the primary station's AQI in a round badge filled with the category colour (design §5.3), the category name, and the station name with its district and distance (`Zagreb-1 · Trnje · 1.4 km`); a long district is cut, the distance stays.
3. THE card SHALL use the same card style as the other cards (radius 12 px, translucent `--card`).
4. WHEN the `air` list is empty or missing (older cached files), THE App SHALL NOT show the card.
5. WHEN the primary station's reading is more than 6 hours old at render time, THE App SHALL NOT show the card.
6. Tapping the card SHALL open the air-quality drawer; the card SHALL be a button with an accessible label that says the AQI, the category and that it opens details.

### Requirement 6: Air-quality drawer

**User story:** As a user, I want details of what is in the air and how bad each part is, so that I understand the number.

#### Acceptance criteria

1. THE drawer SHALL be a bottom sheet like the day drawer (base Req 7), titled "Air quality", with a Done action, drag-to-close and Back closing it.
2. THE drawer SHALL show, for the selected station, a half-circle gauge with the six category colours, a marker at the AQI, the AQI number, the category name, the main pollutant and the reading time ("Measured at 10:00", honouring the 12/24-hour setting).
3. THE drawer SHALL show a one-sentence health note for the category (design §5.5).
4. THE drawer SHALL show one ring per pollutant the station measures (PM2.5, PM10, O₃, NO₂, SO₂, in this order). Each ring SHALL be filled in proportion to the sub-index on the category scale and coloured with the sub-index category; it SHALL show the concentration with its unit (µg/m³), the pollutant name and the category name.
5. Pollutants the station does not measure SHALL be left out.
6. THE drawer SHALL list all candidate stations with an AQI badge, name and district, kind and area in words, distance and network, and SHALL mark the primary station as "On the card".
7. Tapping a station in the list SHALL show that station in the gauge and rings; the selected station SHALL be highlighted. Opening the drawer SHALL always start with the primary station.
8. WHEN there is more than one candidate station, THE drawer SHALL explain why the readings differ: one line per kind present (design §5.5).
9. THE drawer SHALL show the credit "Air quality: iszz.azo.hr (Ministry of Environmental Protection and Green Transition)" and the note that the values are raw, unverified hourly data.

### Requirement 7: Credits, docs and budgets

**User story:** As the app owner, I want the new source credited and documented and the app to stay small.

#### Acceptance criteria

1. `app/public/licenses.txt` and the README credits SHALL name the Portal as the air-quality source.
2. `.kiro/steering/project.md` SHALL list the Portal among the pipeline's sources, and `.kiro/steering/meteo-data.md` SHALL get a section with the Portal API facts (design §2).
3. THE main JS bundle SHALL stay within the 85 KB gzipped budget (base Req 15.1); the drawer SHALL live in the lazy sheets chunk.
4. `pnpm pipeline --fixtures` SHALL include air-quality data from a stored fixture, shifted like the other fixtures.
