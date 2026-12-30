# Design: Day detail, measured now, sunrise and sunset

## 1. Overview

| Part | Where | Data |
| --- | --- | --- |
| Own station | `pipeline/parse/observations.ts`, `pipeline/build/own.ts`, `shared/types.ts` | `hrvatska_n.xml` (already fetched) |
| Now values | `app/src/lib/forecast.ts`, `LocationView.tsx`, `MainScreen.tsx` | `own` + 7d steps |
| Sun columns | `shared/sun.ts`, `app/src/lib/strip.ts`, `components/Strip.tsx` | location lat/lon (`locations.json`) |
| Day drawer | `components/DayDrawer.tsx`, `components/DayCharts.tsx`, `app/src/lib/charts.ts` | 7d steps, `warnings` |

## 2. Own station (pipeline)

### 2.1 Parser

`Station` gets `symbol: string | null`: the trimmed `VrijemeZnak` when it matches `/^\d{1,2}n?$/` (same codes as the 7d feed, meteo-data.md §6.1), else `null`. Only staffed stations (`autom="0"`, 39 of 63 in the fixture) fill it.

### 2.2 Name key

`stationKey(name)`: fold (lowercase, strip diacritics) → strip a leading `rc ` → drop `(…)` → split on spaces and hyphens → drop a word that repeats the one before (`Split-Marjan-Marjan`) → join with `-`. A location matches when `stationKey(station.name) === stationKey(location.code)`. In the fixture this matches 43 of 323 locations (29 staffed), e.g. `ZAGREB-MAKSIMIR` = `Zagreb-Maksimir`, `BILOGORA` = `RC Bilogora`, `GRADIŠTE` = `RC Gradište (kod Županje)`.

### 2.3 Aliases (same place, other name)

| 7d code | Station |
| --- | --- |
| `SPLIT` | `Split-Marjan` |
| `ZRAČNA LUKA ZAGREB` / `SPLIT` / `ZADAR` / `RIJEKA` / `PULA` / `DUBROVNIK` | `Zagreb-aerodrom` / `Split-aerodrom` / `Zadar-aerodrom` / `Rijeka-aerodrom` / `Pula-aerodrom` / `Dubrovnik-aerodrom` |
| `ČABAR` | `Parg-Čabar` |
| `VUKOVAR` | `Vukovar-Grabovo` |
| `ZRAČNA LUKA MALI LOŠINJ` | `Mali Lošinj - Ćunski` |

Total 53 locations (37 with a weather symbol). `OSIJEK` is not aliased: `RC Osijek-Čepin` is in Čepin, 12 km away.

### 2.4 Output

```ts
/** The location's own station in hrvatska_n (same name or alias), not the nearest one */
export interface Own {
  station: string;
  /** Observation time, utc epoch s */
  t: number;
  temp: number | null;
  /** DHMZ symbol (staffed stations only) */
  symbol: string | null;
}
// LocationFile
own?: Own;
```

Written only when matched and the station has a temperature or a symbol. About 70 bytes; the 7 KB file check stays. `shiftInputs` already shifts `obs.t`.

## 3. Now values (app)

```ts
export const OWN_MAX_AGE = 2 * 3600;
export interface NowValues { temp: number; symbol: string; measured: boolean }
export function nowValues(file: LocationFile, now: number): NowValues | null;
/** Today's lo/hi widened to include the now temperature */
export function withNow(day: Day, temp: number | undefined): Day;
```

- `step = steps[currentIndex]`; `own` counts when `now - own.t <= OWN_MAX_AGE`.
- `temp = own.temp ?? step[1]`, `symbol = own.symbol ?? step[2]`.
- `MainScreen` uses `nowValues(...).symbol` for the background; `LocationView` for the hero, the first strip column and today's L/H (`withNow`). The 7-day card's first row and the day drawer summary for today also use `withNow`.

## 4. Sun times and the strip

### 4.1 `shared/sun.ts`

`sunTimes(date, lat, lon): { rise: number | null; set: number | null }` (UTC epoch s) for the Zagreb local `date`, using the NOAA solar calculator formulas (equation of time, declination, hour angle at 90.833°). `null` when the sun does not rise or set (not reached in Croatia). Within about 10 s of the references; tests allow 1 minute against sunrise-sunset.org for Zagreb (45.8144, 15.9780):

| Date | Sunrise | Sunset (UTC) |
| --- | --- | --- |
| 2026-06-21 | 03:06:00 | 18:49:48 |
| 2026-12-30 | 06:37:02 | 15:20:05 |
| 2026-03-29 (DST day) | 04:41:36 | 17:20:05 |

### 4.2 `app/src/lib/strip.ts`

```ts
export type StripItem =
  | { kind: 'step'; t: number; temp: number; symbol: string; pop: number; now: boolean }
  | { kind: 'sun'; t: number; rise: boolean };
export function stripItems(steps: Step[], now: number, until: number, place: { lat: number; lon: number } | undefined, current?: NowValues | null): StripItem[];
```

- Step items: the given steps; the first one is `now: true` when it has started, and then takes `current`'s temp and symbol.
- Sun events of every local date from the first step to `until`; an event is kept when `max(first step, now) <= t <= until`, and placed after the steps with `t <= event`.
- Hourly card: `until` = last of the 25 steps. Day drawer: `until` = end of the day (so a sunset after the last 6-hourly step still shows).

### 4.3 `components/Strip.tsx`

Shared by the hourly card and the drawer (main bundle). The markup of the current hourly card (58 px columns, `data-hours`, `data-testid=hour`), plus the sun column: time (`timeLabel`), 40 px static Meteocons `sunrise` / `sunset` (`app/public/icons/fill-static/`, from `@meteocons/svg-static@3.0.0-next.10`), and "Sunrise" / "Sunset" at 13 px (`data-testid=sun`). The rain line is reserved only when a step has one, as before.

## 5. Day drawer

### 5.1 Layout

```
[handle]
Tomorrow                         Done     <- data-grab, fixed
-------------------------------------------- scrolls below
(icon) Partly cloudy / L 1° · H 7° · 40% rain
[yellow] Yellow wind warning / Splitsko-dalmatinska · 00:00 Thursday to 23:59   (one per warning)
[strip card]
[Temperature card]
[Wind card]
[Rain card]
```

Warnings: `warningsOn(file.warnings, day.date, now)` for visible day index 0–2; rendered by a shared `AlertCard` (moved out of `LocationView`): a `<button>` when it has an `onClick` (main screen), a `<div>` in the drawer.

### 5.2 Chart geometry (`app/src/lib/charts.ts`, pure)

- Axis: `from = dayStart(date)`, `to = dayStart(addDays(date, 1))`; `x(t) = (t - from) / (to - from) * plotWidth`.
- Plot width = card inner width − 44 px right gutter for the value labels; all three charts share it, so times line up vertically. Width from a `ResizeObserver` (fallback 300 px).
- Ticks: 00, 06, 12, 18 local (`hourLabel`), dashed vertical lines at 06, 12, 18.
- **Temperature**: monotone cubic path (Fritsch–Carlson, no overshoot) through `(x(t), y(temp))`; y from min−1 to max+1 °C (in the display unit); faint area fill below; dots and labels at the lowest and the highest step; gutter labels max and min.
- **Wind**: `windClass("NW2") = 2`, `windBearing("NW") = 315`. Bar centred on the step, width = 60 % of the step's interval, height = class / 4 of the plot (calm: a 2 px stub). Fixed 0–4 scale, gutter labels Light (1), Moderate (2), Strong (3), Gale (4) on dashed lines. Arrows above the bars, rotated to `bearing + 180` (blowing to); on hourly days only at local hours divisible by 3. Title: "Wind · up to {class name} · {m/s range}", or "Wind · calm all day".
- **Rain**: for each step `hours = (t - previous t) / 3600` from the full step list (first step of the file: the next gap); bar from `x(t - hours)` (clipped at 00:00) to `x(t)`, height = `mm / hours` on a scale with top `niceMax(max rate)` from 0.5, 1, 2, 5, 10, 20, 50 mm/h; gutter labels top and half. Title "Rain · {sum of mm} mm"; total 0 → "No rain expected" and no chart.

### 5.3 Theme

Lines and text in `currentColor` (`--fg`), muted labels `--muted`, grid `--line`, rain bars `--pop`, wind bars `--fg` at 45 % opacity.

## 6. Bundle

`Strip.tsx`, `strip.ts` and `sun.ts` are in the main bundle (~1.5 KB gz). `DayCharts.tsx` and `charts.ts` are only imported by `DayDrawer.tsx`, so they land in the `Sheets` chunk.

## 7. Testing

- `shared/shared.test.ts`: sun times (§4.1 table), no rise/set at 80° N in winter.
- `pipeline/pipeline.test.ts`: symbol parsed for staffed stations only; `stationKey` examples; alias match; no distance match (Osijek); fixture count 53; `own` in the Zagreb-Maksimir file, absent for a location without a station.
- `app/src/lib/day.test.ts`: `nowValues` (fresh, 3 h old, temp only, missing), `withNow`, `stripItems` (sun inserted in order, past sunrise skipped, sunset after the last 6-hourly step), chart scales (DST day axis = 23 h, rain rate and clipping on a mixed hourly/3-hourly day, `niceMax`, wind class and arrow sampling).
- `app/src/components/day-detail.test.tsx`: hero and "Now" show the own temperature; stale own falls back; sun column text; day drawer warnings for tomorrow (not tappable), "No rain expected", three chart titles.

## 8. Decisions

| # | Decision |
| --- | --- |
| D1 | Charts fit the drawer width on a shared 00–24 axis (not scrolled with the strip). |
| D2 | Measured values only from the location's own station (name or alias), reading ≤ 2 h old; no station name shown. |
| D3 | Today's L/H includes the measured temperature. |
| D4 | Wind as bars by class 0–4 with direction arrows. |
| D5 | Rain bar height = mm per hour, width = the step's hours; title = day total. |
| D6 | Sun columns also in the day drawer strip. |
| D7 | Alias table of §2.3 (Osijek-Čepin excluded). |
| D8 | Drawer warnings listed in full and not tappable (sheets sit above the Croatia page). |

Known data issue (separate fix): `locations.json` coordinates of `BILOGORA` (26 km from RC Bilogora) and `HVAR` (9.7 km from the Hvar station) look wrong.
