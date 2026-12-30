# Requirements: Day detail, measured now, sunrise and sunset

## Introduction

Three changes to the Meteo PWA, all on data the pipeline already downloads:

- The hero (and the hourly card's "Now" column) shows the measured temperature and weather of the location's **own** DHMZ station when there is one.
- The hourly card gets Apple-Weather-style sunrise and sunset columns.
- The day drawer gets that day's warnings, a sideways step strip like the hourly card, and three charts: temperature, wind and rain.

This spec extends `.kiro/specs/meteo-pwa/`; "base Req N" refers to its requirements. Decisions are in design §8.

## Glossary

- **Own station**: the `hrvatska_n.xml` station with the location's name (after the normaliser in design §2.2), or the station listed for it in the alias table. Never the nearest station by distance.
- **Staffed station**: a station with `autom="0"`; only these report the weather (`VrijemeZnak`).
- **Now values**: the temperature and weather symbol shown in the hero and the "Now" column.
- **Step**: one forecast time step of the 7d feed (hourly, 3-hourly or 6-hourly).
- **Strip**: the sideways-scrolling row of steps used by the hourly card and the day drawer.
- **Sun column**: a strip column for a sunrise or a sunset.

## Requirements

### Requirement 1: Own station in the location file

**User story:** As a user, I want the current temperature of my town's own weather station, so that the hero shows what is measured there.

#### Acceptance criteria

1. THE Pipeline SHALL read each station's weather symbol (`VrijemeZnak`) and keep it only when it is a DHMZ symbol code; automatic stations get none.
2. THE Pipeline SHALL write an `own` field (station name, observation time, temperature, symbol) into a location file only when the location has an own station in the current `hrvatska_n.xml`.
3. THE Pipeline SHALL match by name with the normaliser of design §2.2, plus the alias table of design §2.3. IT SHALL NOT match by distance.
4. Location files without `own` (no own station, or saved before this change) SHALL still load.

### Requirement 2: Now values

**User story:** As a user, I want the hero to show the measured value when my town has a station, and the forecast otherwise.

#### Acceptance criteria

1. WHEN `own` exists AND its reading is at most 2 hours old, THE App SHALL use its temperature (when present) and its symbol (when present) as the now values; any value it lacks comes from the current forecast step.
2. OTHERWISE THE App SHALL use the current forecast step, as before.
3. THE hero icon, temperature, condition text and the background colour SHALL follow the now values.
4. THE first hourly column ("Now") SHALL show the now values.
5. FOR today, the L/H line, the "Today" row of the 7-day card and the day drawer summary SHALL include the now temperature in their range.

### Requirement 3: Sunrise and sunset columns

**User story:** As a user, I want to see when the sun rises and sets between the hours, as in Apple Weather.

#### Acceptance criteria

1. THE App SHALL compute sunrise and sunset on the device from the location's coordinates (no feed).
2. THE strip SHALL insert a sun column at each sunrise and sunset that falls inside its time window and is not in the past.
3. A sun column SHALL show the exact time (24-hour or 12-hour setting), the Meteocons `sunrise` or `sunset` icon, and the word "Sunrise" or "Sunset" in place of the temperature.
4. THE hourly card and the day drawer strip SHALL both show sun columns.

### Requirement 4: Day drawer layout

**User story:** As a user, I want a day's detail to read like the hourly card, with charts below.

#### Acceptance criteria

1. THE drawer SHALL keep only the grab handle and the header (day name, Done) fixed; everything else scrolls.
2. Below the summary THE drawer SHALL show, in order: the day's warnings (Requirement 5), the strip, the temperature chart, the wind chart and the rain chart.
3. THE strip SHALL show time, icon, temperature and rain % (≥ 10 %) per step, like the hourly card.
4. ALL charts SHALL share one horizontal axis from 00:00 to 24:00 local time of that day (23 or 25 hours on DST days) and fit the drawer's width.

### Requirement 5: Warnings in the day drawer

#### Acceptance criteria

1. FOR today, tomorrow and the day after, THE drawer SHALL list every warning of the location's county that overlaps the day and has not ended, most severe first.
2. EACH warning SHALL show its level colour and icon, title, county and time window, with no "+N more" and no tap action.
3. FOR later days THE drawer SHALL show no warnings.

### Requirement 6: Charts

#### Acceptance criteria

1. **Temperature**: a line through the day's steps, the lowest and highest step marked with their value.
2. **Wind**: one bar per step, height by strength class 0–4 (calm, light to moderate, moderate to strong, strong, gale) on a fixed scale, with direction arrows showing where the wind blows to. The title SHALL name the day's strongest class and its m/s range.
3. **Rain**: one bar per step covering the hours since the previous step, height = mm of the step ÷ its hours (mm per hour). The title SHALL show the day's total in mm. A day without rain SHALL show "No rain expected" instead of the chart.
4. Charts SHALL use the theme colours, so they read on light and dark backgrounds.

### Requirement 7: Constraints

1. The main JS SHALL stay within its 85 KB gzipped budget (base Req 15.1); the charts load with the drawers.
2. No chart library and no new data source.
3. Each location file SHALL stay within the existing size check.
