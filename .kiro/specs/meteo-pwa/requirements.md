# Requirements: Meteo PWA

## Introduction

A minimal, iPhone-first weather PWA for Croatia built on the free DHMZ (meteo.hr) XML feeds. A scheduled GitHub Actions pipeline downloads the feeds, turns them into one small JSON file per DHMZ 7-day forecast location, and deploys those files together with the React app to GitHub Pages. The phone only downloads the files for the locations it shows.

The approved UI was the "Poster" mockup (`mockups/poster.html`, removed after the build; its rules are in `.kiro/steering/project.md`). The data reference is `.kiro/steering/meteo-data.md`; section numbers below (§) refer to it.

## Glossary

- **DHMZ**: Državni hidrometeorološki zavod, the Croatian meteorological service and the data source.
- **Location**: one of the 323 `<grad>` entries in `7d_graf_i_simboli.xml`, identified by its `code` (e.g. `ZAGREB-GRIČ`).
- **Slug**: URL-safe form of a location code (e.g. `zagreb-gric`), used as the file name.
- **Step**: one `<dan>` element of the 7d feed, i.e. one forecast time step (hourly, 3-hourly or 6-hourly).
- **Weather group**: one of `clear, partly, cloudy, rain, storm, snow, sleet, fog`, derived from a DHMZ symbol code (§6.1). It selects the icon and the background colour.
- **Station**: an observation station in `hrvatska_n.xml` (61, with lat/lon).
- **Warning**: one CAP `<info>` element (English) with awareness level 2 to 4 for an area.
- **Area**: a CAP warning area identified by EMMA_ID. In this version only the 21 counties (HR011 to HR031).
- **Pipeline**: the Node script that fetches the feeds and writes the JSON output.
- **App**: the React PWA.
- **Zagreb time**: the `Europe/Zagreb` time zone. All times in the feeds and in the UI use it.

## Requirements

### Requirement 1: Fetch DHMZ feeds politely

**User story:** As the app owner, I want the pipeline to fetch only what changed, so that DHMZ sees little traffic and runs stay fast.

#### Acceptance criteria

1. THE Pipeline SHALL fetch exactly these sources on every run: `https://meteo.hr/7d_graf_i_simboli.xml`, `https://meteo.hr/upozorenja/cap_hr_today.xml`, `https://meteo.hr/upozorenja/cap_hr_tomorrow.xml`, `https://meteo.hr/upozorenja/cap_hr_day_after_tomorrow.xml` and `https://vrijeme.hr/hrvatska_n.xml`.
2. THE Pipeline SHALL send `Accept-Encoding: gzip`, a `User-Agent` that names the app and its repository URL, and `If-None-Match` / `If-Modified-Since` when it holds a previous ETag / Last-Modified for the source.
3. WHEN a source answers `304 Not Modified`, THE Pipeline SHALL reuse the previously stored body of that source.
4. WHEN a source answers with a status other than 200 or 304, or the request fails or times out after 30 s, THE Pipeline SHALL retry up to 2 more times with 5 s and 15 s delays.
5. IF a source still fails after the retries AND a previously stored body exists, THEN THE Pipeline SHALL use the stored body and mark the source as stale in `status.json`.
6. IF the 7d source fails and no stored body exists, THEN THE Pipeline SHALL exit with a non-zero code and SHALL NOT deploy.
7. IF a CAP or observation source fails and no stored body exists, THEN THE Pipeline SHALL continue with no warnings or no current conditions for that source.
8. THE Pipeline SHALL persist, between runs, per source: ETag, Last-Modified, the gzipped body and the time of the last successful fetch.

### Requirement 2: One JSON file per location

**User story:** As a user, I want my phone to download only the data for my locations, so that the app is fast and light on mobile data.

#### Acceptance criteria

1. THE Pipeline SHALL write one file `data/loc/{slug}.json` for each of the 323 locations.
2. EACH location file SHALL contain: the location code, the model run and issue time, all forecast steps, a daily summary per local day, current conditions from the nearest station, and the warnings for the location's area from all three CAP files.
3. EACH forecast step SHALL carry its absolute time (UTC epoch seconds), temperature, DHMZ symbol, wind code, precipitation (mm) and precipitation probability (%).
4. THE Pipeline SHALL compute step times from the first step's `datum` + `sat` in Zagreb time plus the `leadtime` difference, so DST changes cannot shift or duplicate steps.
5. EACH daily summary SHALL carry the local date, the minimum and maximum temperature, the highest precipitation probability, the precipitation sum and one representative symbol, using the rule in the design.
6. THE current conditions SHALL come from the nearest station by great-circle distance that has a wind or humidity value, and SHALL carry station name, distance, observation time, wind direction, wind speed (m/s) and humidity (%). Humidity `0` and the value `-` SHALL be treated as missing.
7. THE Pipeline SHALL NOT write the generation time into location files, so a file only changes when its data changes.
8. THE Pipeline SHALL drop warnings whose `expires` is earlier than the run time.
9. A location file SHALL be at most 6 KB uncompressed.

### Requirement 3: Warnings overview

**User story:** As a user, I want to see warnings for the whole of Croatia, so that I can check places I am travelling to.

#### Acceptance criteria

1. THE Pipeline SHALL write `data/warnings.json` with the warnings of all three CAP files merged into one list (area, level, type, title, onset, expires), de-duplicated.
2. THE App SHALL assign warnings to Today, Tomorrow and the day after by Zagreb date at render time, so the lists stay correct after midnight before DHMZ rotates its files.
3. THE Pipeline SHALL use only `<info>` elements with `language` = `en` and SHALL ignore awareness level 1 (green).
4. THE Pipeline SHALL parse the CAP time format with a space instead of `T` (§5.16).
5. WHEN a CAP file has no `<info>` elements, THE Pipeline SHALL add no warnings for that day and SHALL NOT fail.
6. THE Pipeline SHALL also write `data/status.json` with the generation time and, per source, the data version, fetch time and stale flag (for debugging; the App does not need it).

### Requirement 4: Scheduled build and deploy

**User story:** As the app owner, I want the data to refresh automatically for free, so that I never run a server.

#### Acceptance criteria

1. THE repository SHALL contain a GitHub Actions workflow that runs on the schedule `3-59/10 * * * *`, on push to `main` and on manual dispatch.
2. THE workflow SHALL restore the pipeline state from the Actions cache, run the Pipeline, build the App, and save the new state to the Actions cache even when deploy is skipped.
3. THE workflow SHALL deploy the App and the `data/` folder to GitHub Pages with `actions/upload-pages-artifact` and `actions/deploy-pages`.
4. WHEN a scheduled run produces output identical to the last deployed output and the commit is the same, THE workflow SHALL skip the deploy.
5. THE workflow SHALL use a concurrency group so that two runs never deploy at the same time.
6. THE pipeline data SHALL never be committed to git.

### Requirement 5: Installable, offline-capable app shell

**User story:** As an iPhone user, I want to add the app to my home screen and open it instantly, even with a bad connection.

#### Acceptance criteria

1. THE App SHALL provide a web app manifest (name, icons, `display: standalone`, start URL and scope set to the Pages base path) and an `apple-touch-icon`.
2. THE App SHALL register a service worker that precaches the app shell, the static data (locations, county outlines) and the weather icons.
3. WHEN the App starts and a cached copy of a location file exists, THE App SHALL render it before any network request finishes.
4. WHEN a new App version is deployed, THE App SHALL use it on the next launch without user action.
5. THE App SHALL extend under the iPhone status bar (`viewport-fit=cover`, safe-area insets) and SHALL set `theme-color` to the current background colour.

### Requirement 6: Main screen

**User story:** As a user, I want a calm, single screen with today's weather and the week ahead.

#### Acceptance criteria

1. THE main screen SHALL follow the approved Poster design: top bar, hero, optional warning card, hourly card, stats card, "7 days" card and footer, without the mockup's fake status bar.
2. THE top bar SHALL show a filled pin (or the arrow for "My location") with the location name, which opens Locations, and a settings button.
3. THE hero SHALL show the animated icon, the temperature of the current step (84 px, weight 200, only the digits centred), the weather group label and "L x° · H y°" from today's summary.
4. THE "current step" SHALL be the last step whose time is not after now; IF all steps are in the future, THEN the first step.
5. THE background colour SHALL follow the weather group and day/night of the current step, using the colours in the project steering. Night SHALL be taken from the symbol's `n` suffix.
6. WHEN a warning for the location's area is active now or later today, THE App SHALL show the warning card between the hero and the hourly card: yellow (`#FFD84A`, dark text, `code-yellow` icon) for level 2, orange (`#FF9A2E`, dark text, `code-orange` icon) for level 3 and red (`#E5483D`, white text, `code-red` icon) for level 4, with the title, the county name and the time window. WHEN more than one warning applies, it SHALL show the most severe and "+N more", and tapping it SHALL open the Croatia page filtered to that county.
7. THE hourly card SHALL show the current step labelled "Now" and the following steps up to 24 hours ahead: time, icon, temperature, and rain probability only when ≥ 10 %. The rain line SHALL be reserved only when at least one shown step has one.
8. THE stats card SHALL show wind (outline icon, direction + m/s), humidity (filled drop) and rain chance (filled umbrella). Rain chance SHALL be today's highest probability. WHEN current conditions are missing, THE value SHALL show "–".
9. THE "7 days" card SHALL list days from today: day name ("Today" for today), icon, "lo – hi" centred on the dash with lo muted, and rain probability with a filled umbrella on the right, hidden below 10 %.
10. THE footer SHALL show "Source: DHMZ / meteo.hr" where "meteo.hr" opens https://meteo.hr in a new tab and looks like plain text.
11. ALL temperature pairs SHALL read low first, then high.
12. Weekday names, "Today" and "Tomorrow" SHALL be computed in Zagreb time at render time, not in the Pipeline.

### Requirement 7: Day drawer

**User story:** As a user, I want to tap a day to see how it develops through the day.

#### Acceptance criteria

1. WHEN the user taps a day row, THE App SHALL open a bottom drawer with that day's name, date (except for today), icon, group label, L/H and rain probability.
2. THE drawer SHALL list every step of that local day (for today, from the current step): time, icon, temperature and rain probability (≥ 10 %).
3. THE drawer SHALL label the resolution from the step intervals ("Hourly", "Every 3 hours", "Every 6 hours", or "Hourly, then every 3 hours" on the day the feed changes resolution), never from a fixed day number.
4. THE drawer background SHALL use that day's weather group (day variant).
5. THE drawer SHALL close with "Done", a tap on the backdrop, or a downward swipe.

### Requirement 8: Switch between locations

**User story:** As a user with several locations, I want to swipe between them like in Apple Weather.

#### Acceptance criteria

1. WHEN the user swipes horizontally more than 60 px on the main screen outside the hourly row, THE App SHALL switch to the previous or next location.
2. A horizontal swipe on the hourly row SHALL scroll the hours and SHALL NOT switch location.
3. WHEN there is more than one location, THE App SHALL show the page-indicator pill pinned to the bottom of the screen: an arrow for "My location", dots for the others, the current one highlighted.
4. THE App SHALL remember the selected location across launches.

### Requirement 9: Locations panel

**User story:** As a user, I want to manage my list of places.

#### Acceptance criteria

1. THE panel SHALL be titled "Locations" and SHALL open from the top-bar location name.
2. THE first card SHALL always be "Croatia" (not removable), showing the number of areas with warnings today and a mini warnings map. Tapping it SHALL open the Croatia page.
3. THE next cards SHALL be "My location" (when available) and the saved locations, each with its background colour, name, county, condition, current temperature, icon and L/H.
4. WHEN the user taps a location card, THE App SHALL select it and close the panel.
5. WHEN the user swipes a saved location card left, THE App SHALL reveal a Delete button. "Edit" SHALL show remove buttons on all saved locations.
6. IF the user removes the last saved location and "My location" is not available, THEN THE App SHALL add Zagreb-Grič back.
7. THE list SHALL persist in localStorage.

### Requirement 10: Add a location

**User story:** As a user, I want to find any DHMZ forecast location quickly, even without typing diacritics.

#### Acceptance criteria

1. THE search sheet SHALL search all 323 locations by name and county, ignoring case and diacritics (č→c, ć→c, đ→d, š→s, ž→z).
2. Names starting with the query SHALL be listed before other matches, then alphabetically (Croatian collation).
3. EACH result SHALL show the display name and county, and "Added" for saved locations.
4. WHEN the user taps a result, THE App SHALL add it (if new), select it and return to the main screen.

### Requirement 11: My location

**User story:** As a user, I want the app to open on the weather where I am.

#### Acceptance criteria

1. WHEN the App runs in a secure context and geolocation is available, THE App SHALL request the position on launch (maximum age 15 min, timeout 10 s).
2. WHEN a position is known, THE App SHALL show "My location" as the first page, using the nearest of the 323 locations by great-circle distance.
3. WHEN "My location" first becomes available and no other location was explicitly selected, THE App SHALL select it.
4. IF permission is denied or no position is available, THEN THE App SHALL use the saved locations, defaulting to Zagreb-Grič.
5. THE App SHALL remember the last nearest location code so the first render after launch does not wait for geolocation.

### Requirement 12: Croatia page

**User story:** As a user, I want a national overview with radar and warnings.

#### Acceptance criteria

1. THE Croatia page SHALL show the animated radar image `https://vrijeme.hr/anim_kompozit.gif`, loaded directly as an image. IF it fails to load, THEN it SHALL show "Radar is unavailable right now."
2. THE page SHALL show the county warnings map drawn from the bundled county outlines, coloured by the highest level per county (green, yellow, orange, red), with a Today / Tomorrow / day-after tab and a legend.
3. WHEN the user taps a county, THE App SHALL highlight it and filter the warning list to it; tapping it again or "Show all" SHALL clear the filter.
4. THE warning list SHALL be sorted by level (highest first) and show level, type, county and time window.
5. THE page SHALL load its code and the county outlines only when first opened (or when the Locations panel needs the mini map).

### Requirement 13: Settings

**User story:** As a user, I want to choose my units.

#### Acceptance criteria

1. THE settings sheet SHALL offer exactly two settings: temperature °C / °F and time format 24-hour / 12-hour.
2. THE App SHALL persist them in localStorage and apply them everywhere immediately.
3. THE sheet SHALL show the credits line (Requirement 16).

### Requirement 14: Data freshness in the app

**User story:** As a user, I want the data to stay current without thinking about it, and to know when it is not.

#### Acceptance criteria

1. THE App SHALL revalidate the data of the visible location and of the Locations list on launch, when the App becomes visible again, every 10 minutes while visible, and on pull-to-refresh (Requirement 19).
2. THE App SHALL revalidate with conditional requests (`cache: 'no-cache'`), so unchanged files cost a 304.
3. THE App SHALL hide forecast steps and days that are already in the past at render time.
4. WHEN the newest forecast issue time is more than 6 hours old, THE footer SHALL add a muted line "Forecast from {time}".
5. IF a location file cannot be loaded and no cached copy exists, THEN THE main screen SHALL show "Weather data is unavailable." with a Retry button.

### Requirement 15: Performance

**User story:** As a user, I want the app to feel instant on an iPhone.

#### Acceptance criteria

1. THE initial JavaScript of the main screen SHALL be at most 85 KB gzipped (React + ReactDOM alone are 65.6 KB).
2. A cold first visit SHALL transfer at most 200 KB, excluding the radar image.
3. A repeat launch SHALL load the app shell from the service worker cache with no network request for it.
4. Gestures (swipe between locations, swipe-to-delete, drawers) SHALL animate with CSS transforms and SHALL NOT trigger a React render per pointer move.
5. Cards SHALL NOT use `backdrop-filter`; the background is a flat colour, so a translucent fill gives the same look. Only the floating page-indicator pill MAY use it.

### Requirement 16: Credits and licences

**User story:** As the app owner, I want to meet every licence condition.

#### Acceptance criteria

1. THE main screen footer and the Croatia page SHALL credit "Source: DHMZ / meteo.hr".
2. THE settings sheet SHALL show "Source: DHMZ / meteo.hr · Icons: Meteocons · Coordinates © OpenStreetMap contributors".
3. THE repository SHALL include the Meteocons MIT licence text, and the deployed site SHALL include it in a licences file.

### Requirement 17: Local development

**User story:** As the developer, I want to run everything on my Mac with a few commands.

#### Acceptance criteria

1. `pnpm pipeline` SHALL fetch live DHMZ data and write the output into the folder the dev server serves.
2. `pnpm pipeline --fixtures` SHALL build the output from the saved sample XML files without network access.
3. `pnpm dev` SHALL start the App at `http://localhost:5173/meteo/` with hot reload.
4. `pnpm build` followed by `pnpm preview` SHALL serve the production build, including the service worker, at `http://localhost:4173/meteo/`.
5. `pnpm test`, `pnpm typecheck` and `pnpm lint` SHALL run the tests, the type check and the linter.

### Requirement 18: Accessibility and motion

**User story:** As a user, I want the app to work with VoiceOver and reduced motion.

#### Acceptance criteria

1. WHEN `prefers-reduced-motion: reduce` is set, THE App SHALL use static icons and SHALL replace slide animations with instant changes.
2. ALL icon-only buttons SHALL have an accessible label, weather icons SHALL have the group label as alt text, and the warning card SHALL use `role="alert"`.
3. Day rows, location cards and counties SHALL be operable by keyboard (Enter/Space), and left/right arrow keys SHALL switch locations on the main screen.

### Requirement 19: Pull to refresh

**User story:** As a user, I want to swipe down from the top to refresh the weather, like in other iPhone apps.

#### Acceptance criteria

1. WHEN the main screen is scrolled to the top and the user drags down, THE content SHALL follow the finger with resistance and a refresh indicator SHALL appear above it.
2. WHEN the user releases after pulling at least 64 px, THE App SHALL revalidate the visible location, the other locations and the warnings, and SHALL keep the indicator spinning until the requests finish (at least 400 ms so the feedback is visible).
3. WHEN the user releases before 64 px, or the screen is not scrolled to the top, THE App SHALL NOT refresh and the content SHALL spring back.
4. A pull SHALL NOT trigger the browser's own page reload or overscroll bounce.
5. Pull to refresh SHALL only fetch the latest deployed files; it cannot make data newer than the last pipeline run. WHEN nothing changed, THE App SHALL show no error.
6. WHEN reduced motion is set, THE indicator SHALL not rotate.
