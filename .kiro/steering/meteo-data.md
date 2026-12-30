---
inclusion: auto
name: meteo-data
description: DHMZ (meteo.hr) XML feed reference (Meteo.md) - URLs, schemas, station/location joins, code tables, freshness. Use when the request mentions Meteo, meteo data, DHMZ or meteo.hr feeds, or touches the pipeline's parsing or data.
---

# DHMZ (meteo.hr) open XML data: structure, relations, freshness

Reference for building an Apple-Weather-style app on the free XML feeds of DHMZ (Državni hidrometeorološki zavod, the Croatian Meteorological and Hydrological Service).
Source index: https://meteo.hr/proizvodi.php?section=podaci&param=xml_korisnici

Everything below was checked by downloading every file on 26.12.2026 around 22:30 UTC and reading the matching meteo.hr HTML pages. Items marked **(inferred)** are deduced, not documented by DHMZ.

## 1. Licence and hard constraints

- Licence: "Otvorena dozvola / Open Licence - The Republic of Croatia". The only condition is that **DHMZ must be credited as the data source** in the app (e.g. "Izvor podataka: DHMZ / meteo.hr").
- **There are no CORS headers** (`Access-Control-Allow-Origin` is missing on every host). A browser or PWA cannot fetch these files directly. Use a native app or your own backend/proxy that fetches, caches and re-serves the data.
- Use HTTPS only. `http://` gives a `301` redirect to HTTPS.
- Five hosts: `vrijeme.hr`, `prognoza.hr`, `klima.hr`, `hidro.hr`, `meteo.hr`. All are nginx serving static files.
- The index page has a typo. `https://meteo.hr/upozorenja/cap_hr_tmorrow.xml` returns **404**. The working URL is **`https://meteo.hr/upozorenja/cap_hr_tomorrow.xml`**.
- The XML has no namespaces, except CAP (`urn:oasis:names:tc:emergency:cap:1.2`). There are no XSDs. Element names are Croatian, and casing differs between files (`Grad`/`grad`, `Datum`/`datum`).
- No file carries a station ID except `indeks.xml` (WMO codes) and `temp_vode.xml` (hydro IDs). **Every other join is by station name, and the names are not consistent** (see §4).

## 2. File map (quick reference)

Sizes are uncompressed. "In-file timestamp" is the XML field that tells you which data you have.

### 2.1 Observations ("Podaci")

| Key           | URL                                | Content                                                                                                                                                                     | Locations                         | In-file timestamp                                        | Observed rewrite cadence                                                                      |
| ------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `hrvatska_n`  | https://vrijeme.hr/hrvatska_n.xml  | **Current weather in Croatia**: temp, humidity, pressure, pressure trend, wind, weather text + symbol. Has **lat/lon**. Alphabetical. 19 KB                                 | 61 stations                       | `DatumTermin/Datum` (dd.mm.yyyy) + `Termin` (local hour) | Data hourly, ~25 min after the hour. The file is rewritten every ~10 min with identical bytes |
| `hrvatska1_n` | https://vrijeme.hr/hrvatska1_n.xml | **Same 61 stations and same data** as `hrvatska_n`, ordered geographically (Zagreb, north, east, Karlovac/Lika, then the coast). No region element. Use only one of the two | 61                                | same                                                     | same                                                                                          |
| `europa_n`    | https://vrijeme.hr/europa_n.xml    | Current weather in European cities. Same schema but **no lat/lon** and no `autom` attribute. 15 KB                                                                          | 57 cities                         | `Datum` + `Termin` (lags ~2 h)                           | hourly                                                                                        |
| `tx`          | https://vrijeme.hr/tx.xml          | Daily **maximum air temperature**                                                                                                                                           | ~40                               | `datum` + `termin` (19 = measured up to 19 h local)      | once a day, evening                                                                           |
| `tn`          | https://vrijeme.hr/tn.xml          | Daily **minimum air temperature** (night to 7 h)                                                                                                                            | ~56                               | `datum` + `termin` 7                                     | once a day, morning                                                                           |
| `t5`          | https://vrijeme.hr/t5.xml          | Minimum temperature **5 cm above ground** (ground frost)                                                                                                                    | ~39                               | `datum` + `termin` 7                                     | once a day                                                                                    |
| `more_n`      | https://vrijeme.hr/more_n.xml      | **Adriatic sea temperature**, a station × measurement-hour table                                                                                                            | 17 coastal                        | `Datum`                                                  | several times a day                                                                           |
| `oborina`     | https://vrijeme.hr/oborina.xml     | **24 h precipitation** to 7 h (mm). Only stations with rain are listed                                                                                                      | variable (31)                     | `datum` ("26.12.2026." with a trailing dot) + `termin` 7 | once a day                                                                                    |
| `snijeg_n`    | https://vrijeme.hr/snijeg_n.xml    | **Snow depth** at 7 h. Only stations with snow are listed, so the file is often near-empty                                                                                  | variable (1)                      | date inside `naslov` text only                           | once a day                                                                                    |
| `uvi`         | https://vrijeme.hr/uvi.xml         | Hourly **UV index** 05 to 20 h with a colour per cell                                                                                                                       | 3 (Opatija, Malinska, Crikvenica) | `Datum`                                                  | hourly                                                                                        |
| `agro_bilten` | https://klima.hr/agro_bilten.xml   | **Weekly agro bulletin** (text): past-week analysis, a regional forecast and an outlook. Also listed under forecasts, it is the **same URL**                                | 5 agro regions                    | `datum_upisa`, `interval_*`                              | weekly (Mondays)                                                                              |
| `agro_temp`   | https://vrijeme.hr/agro_temp.xml   | **Soil temperature** at 5/10/20 cm (7 h, 14 h, 21 h, daily mean) + state of ground                                                                                          | 28                                | `datum` (yesterday)                                      | once a day                                                                                    |
| `agro7`       | https://klima.hr/agro7.xml         | **Last-7-days summary**: Tmax, Tmin, Tmin5, rain sum, snow, RH max/min, sunshine hours, soil 5/20 cm max/min                                                                | 29                                | date range in `Naslov` text                              | once a day                                                                                    |
| `indeks`      | https://vrijeme.hr/indeks.xml      | **Forest fire danger** (Canadian FWI system) + inputs. **Has WMO station codes**                                                                                            | 34                                | `datum`                                                  | once a day (afternoon)                                                                        |
| `temp_vode`   | https://vrijeme.hr/temp_vode.xml   | **River/lake water temperature**, hourly series for the last 24 h, KiTS export format. **No station names**, only IDs (mapping in §5.15)                                    | 17 series                         | root `@date` ISO + per-row ISO timestamps                | hourly                                                                                        |

### 2.2 Warnings ("Upozorenja")

| Key             | URL                                                       | Content                                                                                                             |
| --------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `cap_today`     | https://meteo.hr/upozorenja/cap_hr_today.xml              | **CAP 1.2** (MeteoAlarm-style) warnings for today                                                                   |
| `cap_tomorrow`  | https://meteo.hr/upozorenja/cap_hr_tomorrow.xml           | same, tomorrow (**not** the `tmorrow` URL from the index page)                                                      |
| `cap_day_after` | https://meteo.hr/upozorenja/cap_hr_day_after_tomorrow.xml | same, day after tomorrow                                                                                            |
| `shp_counties`  | https://meteo.hr/upozorenja/CroatiaRegionsCounties.tar.xz | Shapefile with 21 county polygons (4.6 MB xz). Projection HTRS96/TM (EPSG:3765), so it must be reprojected to WGS84 |
| `shp_sea`       | https://meteo.hr/upozorenja/Croatia_Sea_Regions.tar       | Shapefile with 6 coastal sea regions + land + islands (1.1 MB), WGS84 (EPSG:4326)                                   |
| `regions_pdf`   | https://meteo.hr/upozorenja/Croatia_MA_regions.pdf        | Table of area name → EMMA_ID → NUTS3 (reproduced in §4.3)                                                           |

The CAP files are rewritten when a forecaster issues or updates a warning (ad hoc, several times a day). The shapefiles are static (2019 and 2026 Last-Modified dates).

### 2.3 Forecasts ("Prognoze")

| Key                | URL                                      | Content                                                                                                                                                                                                               | Granularity               | In-file timestamp                                                                  |
| ------------------ | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------- |
| `prognoza_danas`   | https://prognoza.hr/prognoza_danas.xml   | **Today**: 7 regions + Zagreb: weather code, Tmin, Tmax, wind code + national text + Zagreb text. "VW" format                                                                                                         | 8 points with lat/lon     | `metadata/datatime` (yymmdd), `section/param[@name=datum]` (yymmdd, the valid day) |
| `prognoza_sutra`   | https://prognoza.hr/prognoza_sutra.xml   | **Tomorrow**, same schema                                                                                                                                                                                             | same                      | same (`datum` = tomorrow)                                                          |
| `prognoza_izgledi` | https://prognoza.hr/prognoza_izgledi.xml | **Outlook days +2 to +4**: "Kopno" (inland) and "More" (sea), one entry per day + text                                                                                                                                | 2 areas × 3 days          | per-station `datum`                                                                |
| `regije_danas`     | https://prognoza.hr/regije_danas.xml     | **Text-only** regional forecast for today (6 regions)                                                                                                                                                                 | text                      | `datum`                                                                            |
| `jadran_h`         | https://prognoza.hr/jadran_h.xml         | **Nautical Adriatic forecast** (text): warning, synoptic situation, 12 h + next 12 h                                                                                                                                  | text                      | issue time in `Naslov`                                                             |
| `pomorci`          | https://prognoza.hr/pomorci.xml          | **Mariners (NAVTEX)**: warning, situation, 24 h forecast for N/Middle/S Adriatic + coastal station table                                                                                                              | text + table              | `Naslov`, `Prognoza_zaglavlje`                                                     |
| `hidro_bilten`     | https://hidro.hr/hidro_bilten.xml        | **Hydrological forecast** (text) per river basin: Sava, Kupa, Dunav, Mura, Drava                                                                                                                                      | text                      | `datum_upisa`, `vrijeme_upisa`, `period_prognoze`                                  |
| `bio_novo`         | https://prognoza.hr/bio_novo.xml         | **Biometeorological forecast** (how weather affects health), 4 days, text + a 1 to 3 score per region                                                                                                                 | 5 regions × 4 days        | `Prognozirano`                                                                     |
| `toplinskival_5`   | https://prognoza.hr/toplinskival_5.xml   | **Heat wave warning**, 8 cities. **Seasonal**: outside summer it is an empty `<section>` (last written Sept)                                                                                                          | 8 cities × days           | `metadata/datatime`, `creationtime`                                                |
| `hladnival`        | https://prognoza.hr/hladnival.xml        | **Cold wave warning**, 8 cities with lat/lon, 4 days                                                                                                                                                                  | 8 × 4                     | `metadata/datatime` (yymmddHH), `creationtime`                                     |
| `7d`               | https://meteo.hr/7d_graf_i_simboli.xml   | **THE main forecast: 7-day point forecast (meteogram)** for 323 locations. Hourly to ~+84 h, then 3-hourly, then 6-hourly. Temp, symbol, wind, precipitation, precipitation probability. **7 MB raw, 280 KB gzipped** | 323 locations × 107 steps | `izmjena@run` (model run, UTC hour) + text "Zadnja izmjena dd.mm.yyyy. u HH:MM."   |

### 2.4 Climate ("Klima")

| Key  | URL                                             | Content                                                                                                                                                                                                                                                                                                                                                                                   |
| ---- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `k1` | `https://klima.hr/k1/tablice/{postaja}.xml`     | **Long-term monthly climate normals/extremes** for one station (20 rows × 12 months). `{postaja}` ∈ `bjelovar, dubrovnik, gospic, hvar, karlovac, knin, krizevci, mali_losinj, ogulin, osijek, parg, pazin, rijeka, senj, sisak, slavonski_brod, split_marjan, sibenik, varazdin, zadar, zagreb_gric, zagreb_maksimir, zavizan` (all 23 return 200). Updated yearly (Last-Modified 1 Dec) |
| `k2` | `https://klima.hr/k2/{yyyy}/oborina_{yyyy}.xml` | **Monthly precipitation totals for a year**, ~128 stations. **Only 2015 to the current year exist**; 2014 and earlier return 404 although the index page says "2014.". The current year is updated monthly, and months not yet finished hold `**`                                                                                                                                         |

## 3. Data model: how the files relate

There are five independent location sets that share no common ID:

```
A. Observation stations (synoptic/climate network)
   hrvatska_n / hrvatska1_n  (61, lat/lon, the "current conditions" set)
   tx, tn, t5, oborina, snijeg_n   (subsets/supersets of A, name-only)
   agro_temp, agro7               (~28 agro stations, name-only)
   indeks                         (34, WMO code)
   more_n, uvi                    (coastal, name-only)
   k1 (23 stations, slug in URL), k2 (~128 names)

B. Forecast locations (towns/villages)
   7d_graf_i_simboli (323, code == UPPERCASE name, NO coordinates)
   -> grouped by county only in the meteo.hr HTML dropdown (copied in §4.4)

C. Forecast regions (coarse)
   prognoza_danas/sutra: sredisnja, istocna, gorska, unutrasnjost Dalmacije,
                         sjeverni Jadran, srednji Jadran, juzni Jadran, Zagreb  (lat/lon)
   prognoza_izgledi:     Kopno (land), More (sea)
   regije_danas:         istocna, sredisnja, sjjadran, gorska, dalmacija, istra
   bio_novo:             istocna, sredisnja, gorska, sjevernijadran, juznijadran
   agro_bilten:          ih, ssz, lg, ip, da (inferred, §5.9)
   pomorci/jadran_h:     Sjeverni / Srednji / Južni Jadran (text)
   hladnival/toplinskival: 8 cities with lat/lon (Osijek, Zagreb, Karlovac, Gospic, Knin, Rijeka, Split, Dubrovnik)

D. Warning areas (CAP)
   21 counties  (EMMA_ID HR011..HR031, NUTS3 HR021..HR065)
   6 sea areas  (EMMA_ID HR801..HR806, no NUTS3)
   -> polygons in shapefiles; county shapefile key ZU_RB, sea shapefile key NAME (§4.3)

E. Hydro stations (temp_vode, numeric IDs)
```

### Joins an app needs

| Need                                             | How                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| User location → nearest **current conditions**   | Nearest station by lat/lon in `hrvatska_n` (61 points). Prefer `autom="0"` (staffed, it has a weather description/symbol) when it is close enough. Automatic stations (`autom="1"`) usually have `VrijemeZnak` = `-`                                                                                                                                           |
| User location → **7-day forecast**               | `7d` has **no coordinates**. You need your own gazetteer: geocode the 323 names once (e.g. OSM Nominatim with "name, county, Croatia" from §4.4) and ship it as a static JSON. Then pick the nearest location. Names such as `ZRAČNA LUKA ZAGREB` (airport), `MOST KRK` (bridge), `NP …` (national park) and `PP UČKA` are not towns, so geocode them manually |
| Location → **warnings**                          | Point-in-polygon against the county shapefile (reprojected to WGS84) → `ZU_RB` → EMMA_ID → CAP `<area><geocode EMMA_ID>`. For sea/coast also test the sea-region shapefile → HR801..HR806. A coastal town can have both a county warning and a sea-area warning                                                                                                |
| 7d location → county → warnings without geometry | Use the county grouping in §4.4 → EMMA_ID in §4.3                                                                                                                                                                                                                                                                                                              |
| Location → **region text forecast**              | Map the county to a forecast region (table §4.2), then read `prognoza_danas/sutra` (`station@name`), `regije_danas`, `bio_novo`                                                                                                                                                                                                                                |
| Current station → today's **Tmax/Tmin/rain**     | Name match with normalisation (§4.1) against `tx`, `tn`, `oborina`                                                                                                                                                                                                                                                                                             |
| Location → **sea temperature**                   | Nearest `more_n` station. It has no coordinates, so add them to your gazetteer (17 stations)                                                                                                                                                                                                                                                                   |
| Location → **UV**                                | Only 3 stations (Kvarner area). Treat it as regional, or label it unavailable away from Kvarner                                                                                                                                                                                                                                                                |
| Climate "averages for this month"                | Nearest of the 23 `k1` stations (add coordinates to the gazetteer)                                                                                                                                                                                                                                                                                             |

## 4. Identity and name normalisation

### 4.1 The same station appears under different names

Examples seen across files:

| hrvatska_n                   | tx/tn/t5                        | agro_temp / agro7                 | indeks            | k1 slug           | 7d code                                                  |
| ---------------------------- | ------------------------------- | --------------------------------- | ----------------- | ----------------- | -------------------------------------------------------- |
| `RC Bilogora`                | `Bilogora`                      | `Bilogora`                        | `Bilogora`        | –                 | `BILOGORA`                                               |
| `Gorice (kod Nove Gradiške)` | `RC Gorice (kod Nove Gradiške)` | `Gorice`                          | `Gorice`          | –                 | – (nearest: `NOVA GRADIŠKA-CERNIK`)                      |
| `RC Gradište (kod Županje)`  | –                               | `Gradište`                        | `Gradište`        | –                 | `GRADIŠTE`                                               |
| `RC Osijek-Čepin`            | `Osijek`, `Osijek-aerodrom`     | `Osijek`                          | `Osijek`          | `osijek`          | `OSIJEK`, `ZRAČNA LUKA OSIJEK`                           |
| `Split-Marjan-Marjan` (sic)  | `Split`                         | `Split - Marjan` / `Split-Marjan` | `Split Marjan`    | `split_marjan`    | `SPLIT`                                                  |
| `Zagreb-Maksimir`            | –                               | `Zagreb - Maksimir`               | `Zagreb Maksimir` | `zagreb_maksimir` | `ZAGREB-MAKSIMIR`                                        |
| –                            | `Zagreb-Grič`                   | –                                 | `Zagreb Grič`     | `zagreb_gric`     | `ZAGREB-GRIČ`                                            |
| `Zagreb-aerodrom`            | –                               | –                                 | –                 | –                 | `ZRAČNA LUKA ZAGREB`                                     |
| `Parg-Čabar`                 | –                               | `Parg`                            | `Parg`            | `parg`            | `ČABAR`                                                  |
| `Mali Lošinj`                | –                               | `Mali Lošinj`                     | –                 | `mali_losinj`     | `MALI LOŠINJ`; `more_n` has `Mali Losinj` (no diacritic) |

Recommended normaliser: lowercase → strip a leading `rc ` → drop any `(…)` suffix → turn `-` and spaces into `-` → collapse repeated words (`split-marjan-marjan`) → optionally strip diacritics as a fallback key. After that, keep a small hand-written alias table for the leftovers (Osijek, Gorice, Gradište, Parg, Split). **Do not join to `7d` by name expecting coverage**: about 21 of the 61 `hrvatska_n` stations have no 7d location with the same name. Use nearest-by-coordinates instead.

### 4.2 Region keys (suggested county → forecast region mapping, inferred)

| Forecast region (`prognoza_danas` station@name) | `regije_danas`       | `bio_novo`       | Counties (EMMA_ID)                                                                                                                                                                                                   |
| ----------------------------------------------- | -------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sredisnja` (central)                           | `sredisnja`          | `sredisnja`      | Grad Zagreb HR031, Zagrebačka HR011, Krapinsko-zagorska HR012, Varaždinska HR015, Međimurska HR030, Koprivničko-križevačka HR016, Bjelovarsko-bilogorska HR017, Sisačko-moslavačka HR013, Karlovačka HR014 (lowland) |
| `istocna` (east)                                | `istocna`            | `istocna`        | Virovitičko-podravska HR020, Požeško-slavonska HR021, Brodsko-posavska HR022, Osječko-baranjska HR024, Vukovarsko-srijemska HR026                                                                                    |
| `gorska` (mountains: Lika, Gorski kotar)        | `gorska`             | `gorska`         | Ličko-senjska HR019 (inland), Primorsko-goranska HR018 (Gorski kotar part), Karlovačka HR014 (Ogulin area)                                                                                                           |
| `sjeverni Jadran`                               | `sjjadran` / `istra` | `sjevernijadran` | Istarska HR028, Primorsko-goranska HR018 (coast/islands), Ličko-senjska HR019 (coast)                                                                                                                                |
| `unutrasnjost Dalmacije`                        | `dalmacija`          | `juznijadran`    | inland Zadarska/Šibensko-kninska/Splitsko-dalmatinska                                                                                                                                                                |
| `srednji Jadran`                                | `dalmacija`          | `juznijadran`    | Zadarska HR023, Šibensko-kninska HR025, Splitsko-dalmatinska HR027 (coast/islands)                                                                                                                                   |
| `juzni Jadran`                                  | `dalmacija`          | `juznijadran`    | Dubrovačko-neretvanska HR029                                                                                                                                                                                         |
| `Zagreb`                                        | –                    | –                | Grad Zagreb (it also has its own `zg_text`)                                                                                                                                                                          |

Because the regions are coarse, nearest-by-coordinates on the region `lat`/`lon` in `prognoza_danas` is an acceptable alternative.

### 4.3 CAP warning areas (from Croatia_MA_regions.pdf, verified against live CAP files and the shapefile)

| Area                                     | EMMA_ID | NUTS3 | County shapefile `ZU_RB`            |
| ---------------------------------------- | ------- | ----- | ----------------------------------- |
| Zagrebačka županija                      | HR011   | HR065 | 01                                  |
| Krapinsko-zagorska                       | HR012   | HR064 | 02                                  |
| Sisačko-moslavačka                       | HR013   | HR028 | 03                                  |
| Karlovačka                               | HR014   | HR027 | 04                                  |
| Varaždinska                              | HR015   | HR062 | 05                                  |
| Koprivničko-križevačka                   | HR016   | HR063 | 06                                  |
| Bjelovarsko-bilogorska                   | HR017   | HR021 | 07                                  |
| Primorsko-goranska                       | HR018   | HR031 | 08                                  |
| Ličko-senjska                            | HR019   | HR032 | 09                                  |
| Virovitičko-podravska                    | HR020   | HR022 | 10                                  |
| Požeško-slavonska                        | HR021   | HR023 | 11                                  |
| Brodsko-posavska                         | HR022   | HR024 | 12                                  |
| Zadarska                                 | HR023   | HR033 | 13                                  |
| Osječko-baranjska                        | HR024   | HR025 | 14                                  |
| Šibensko-kninska                         | HR025   | HR034 | 15                                  |
| Vukovarsko-srijemska                     | HR026   | HR026 | 16                                  |
| Splitsko-dalmatinska                     | HR027   | HR035 | 17                                  |
| Istarska                                 | HR028   | HR036 | 18                                  |
| Dubrovačko-neretvanska                   | HR029   | HR037 | 19                                  |
| Međimurska                               | HR030   | HR061 | 20                                  |
| Grad Zagreb                              | HR031   | HR050 | 21                                  |
| Zapadna obala Istre / West Istrian coast | HR801   | –     | sea shp `West Istrian coast region` |
| Kvarner i Kvarnerić                      | HR802   | –     | `Kvarner and Kvarneric region`      |
| Velebitski kanal / Velebit channel       | HR803   | –     | `Velebit channel region`            |
| Sjeverna Dalmacija / North Dalmatia      | HR804   | –     | `North Dalmatia region`             |
| Srednja Dalmacija / Middle Dalmatia      | HR805   | –     | `Middle Dalmatia region`            |
| Južna Dalmacija / South Dalmatia         | HR806   | –     | `South Dalmatia region`             |

Rule: `EMMA_ID = "HR0" + (10 + ZU_RB)` for counties. County shapefile attributes are `ZU_RB` (number), `ZU_IME` (name), `ZU_SJ` (county seat), `Shape_Leng`, `Shape_Area`, with UTF-8 encoding (.cpg). Sea shapefile attribute: `NAME`. Its rows `Croatia_islands` and `Croatia_land` are not warning areas.

### 4.4 7-day forecast locations by county (from the meteo.hr 7d page dropdown; not in the XML)

The XML lists the `<grad>` elements in this same order. `code` == `ime` == the value below. `GRADINA` appears in the dropdown under both Virovitičko-podravska and Šibensko-kninska, but the XML has only one `GRADINA` (323 vs 324 entries).

- **Zagrebačka ž. i Grad Zagreb** (HR011 / HR031): BISTRA, DUGO SELO, IVANIĆ GRAD, JASTREBARSKO, KRAVARSKO, PISAROVINA, PODSUSED, POKUPSKO, PUNTIJARKA, RUGVICA, SAMOBOR, SESVETE, SV. NEDELJA, SV. IVAN ZELINA, VELIKA GORICA, VRBOVEC, ZAGREB-GRIČ, ZAGREB-MAKSIMIR, ZAGREB-NOVI ZAGREB, ZRAČNA LUKA ZAGREB, ZAPREŠIĆ
- **Krapinsko-zagorska** (HR012): DONJA STUBICA, ĐURMANEC, KLANJEC, KRAPINA, MACELJ, MARIJA BISTRICA, PREGRADA, SV. KRIŽ ZAČRETJE, TUHELJ, VELIKO TRGOVIŠĆE, ZABOK, ZLATAR
- **Sisačko-moslavačka** (HR013): DVOR NA UNI, GLINA, GVOZD, HRVATSKA DUBICA, HRVATSKA KOSTAJNICA, JASENOVAC, KUTINA, LEKENIK, NOVSKA, PETRINJA, POPOVAČA, SISAK, STRUŽEC, TOPUSKO
- **Karlovačka** (HR014): BOSILJEVO, DUGA RESA, GENERALSKI STOL, JOSIPDOL, KARLOVAC, KLEK, OGULIN, OZALJ, SLUNJ, VOJNIĆ, VUKOVA GORICA
- **Varaždinska** (HR015): BEDNJA, BREZNIČKI HUM, IVANEC, LUDBREG, NOVI MAROF, TRAKOŠĆAN, VARAŽDIN, VARAŽDINSKE TOPLICE
- **Koprivničko-križevačka** (HR016): ĐURĐEVAC, KLOŠTAR PODRAVSKI, KOPRIVNICA, KRIŽEVCI, MOLVE, SV. IVAN ŽABNO, VIRJE
- **Bjelovarsko-bilogorska** (HR017): BILOGORA, BJELOVAR, ČAZMA, DARUVAR, GAREŠNICA, GRUBIŠNO POLJE
- **Primorsko-goranska** (HR018): BAKAR, BAŠKA, BEGOVO RAZDOLJE, CRES, CRIKVENICA, NP RISNJAK - CRNI LUG, ČABAR, ČAVLE, DELNICE, FUŽINE, HRELJIN, JELENJE, KASTAV, KOSTRENA, KRALJEVICA, KRIŽIŠĆE, KRK, MOST KRK, KUKULJANOVO, LOPAR, LOVRAN, LUBENICE, MALI LOŠINJ, ZRAČNA LUKA MALI LOŠINJ, MALINSKA, MATULJI, MOŠĆENIČKA DRAGA, MRKOPALJ, NEREZINE, NOVI VINODOLSKI, OPATIJA, POROZINA, POVILE, RAB, RAVNA GORA, RIJEKA, ZRAČNA LUKA RIJEKA, RUPA, SELCE, SEVERIN NA KUPI, SKRAD, UNIJE, URINJ, PP UČKA, VRBOVSKO
- **Ličko-senjska** (HR019): BAŠKE OŠTARIJE, BRINJE, DONJI LAPAC, GORNJA PLOČA, GOSPIĆ, JABLANAC, KARLOBAG, KORENICA, KRASNO POLJE, LIČKI OSIK, NOVALJA, OTOČAC, PERUŠIĆ, NP PLITVIČKA JEZERA, PRIZNA, SENJ, UDBINA, ZAVIŽAN
- **Virovitičko-podravska** (HR020): ČAČINCI, ORAHOVICA, PITOMAČA, SLATINA, SUHOPOLJE, VIROVITICA
- **Požeško-slavonska** (HR021): KUTJEVO, LIPIK, PAKRAC, PLETERNICA, POŽEGA, VELIKA
- **Brodsko-posavska** (HR022): BRODSKI STUPNIK, DAVOR, NOVA GRADIŠKA-CERNIK, NOVA KAPELA, OKUČANI, SLAVONSKI BROD, SLAVONSKI ŠAMAC, SREDANCI
- **Zadarska** (HR023): BENKOVAC, BIOGRAD NA MORU, BOŽAVA, GRAČAC, IST, MASLENICA, MOLAT, NIN, OBROVAC, OLIB, PAG, MOST PAG, PAKOŠTANE, POLAČA, POSEDARJE, POVLJANA, RAŽANAC, SALI, SILBA, NP PAKLENICA - STARIGRAD, SUKOŠAN, SVETI ROK, TKON, UGLJAN, VIR, ZADAR, ZRAČNA LUKA ZADAR, ZATON OBROVAČKI
- **Osječko-baranjska** (HR024): BELI MANASTIR, BELIŠĆE, BIZOVAC, DALJ, DARDA, DONJI MIHOLJAC, ĐAKOVO, NAŠICE, OSIJEK, ZRAČNA LUKA OSIJEK, VALPOVO, VARDARAC
- **Šibensko-kninska** (HR025): DRNIŠ, GRADINA, KNIN, NP KORNATI, NP KRKA - LOZOVAC, MURTER, PIROVAC, PRIMOŠTEN, ROGOZNICA, SKRADIN, ŠIBENIK, TISNO, TRIBUNJ, VODICE - DALMACIJA, VRPOLJE - ŠIBENIK, ZLARIN, ŽIRJE
- **Vukovarsko-srijemska** (HR026): BABINA GREDA, GRADIŠTE, GUNJA, ILOK, LIPOVAC, TOVARNIK, VINKOVCI, VUKOVAR, ŽUPANJA
- **Splitsko-dalmatinska** (HR027): BAŠKA VODA, BISKO, BIŠEVO, BOL, BRELA, CISTA PROVO, DRVENIK, DUGOPOLJE, GRADAC, HVAR, IMOTSKI, JELSA, KOMIŽA, LOVREĆ, MAKARSKA, MILNA, OMIŠ, PALAGRUŽA, ŽIVOGOŠĆE, PODSTRANA, POSTIRA, POVLJA, PRGOMET, RAVČA, SINJ, SOLIN, SPLIT, ZRAČNA LUKA SPLIT, STARIGRAD - HVAR, SUMARTIN, SUPETAR, SUTIVAN, ŠESTANOVAC, ŠOLTA, TRILJ, TROGIR, TUČEPI, VIS, VRGORAC, VRLIKA, ZAGVOZD, ŽRNOVNICA
- **Istarska** (HR028): NP BRIJUNI, BUJE, BUZET, FAŽANA, GROŽNJAN, KANFANAR, LABIN, LUPOGLAV, MEDULIN, MOTOVUN, NOVIGRAD - ISTRA, PAZIN, POREČ, PULA, ZRAČNA LUKA PULA, ROVINJ, SAVUDRIJA, UMAG, VODNJAN, VRSAR, ŽMINJ
- **Dubrovačko-neretvanska** (HR029): BLATO NA KORČULI, CAVTAT, DUBROVNIK, ZRAČNA LUKA DUBROVNIK, GOVEĐARI U MORU, GRUDA, KOLOČEP, KOMIN, KORČULA, NP MLJET - KORITA, KUNA, LASTOVO, LOPUD, LUMBARDA, METKOVIĆ, OPUZEN, OREBIĆ, PLOČE, PREVLAKA, ROGOTIN, SLANO, STON, TRSTENIK, TRSTENO, USKOPLJE, VELA LUKA
- **Međimurska** (HR030): ČAKOVEC, DONJA DUBRAVA, GORIČAN, MURSKO SREDIŠĆE, PRELOG, SV. MARTIN NA MURI

The meteo.hr page for one location is `https://meteo.hr/prognoze.php?section=prognoze_model&param=7d&Code={CODE}`, which is useful for checking values visually.

## 5. Per-file schemas

Notation: `elem` = element, `@attr` = attribute, `[]` = repeated. All numbers are text and many are **padded with spaces** (`<Temp>  4.3</Temp>`, `<Lon>17.200 </Lon>`), so always `trim()` before parsing.

### 5.1 `hrvatska_n.xml` / `hrvatska1_n.xml` / `europa_n.xml` (current weather)

```xml
<Hrvatska>                       <!-- <Europa> for europa_n -->
  <DatumTermin><Datum>26.12.2026</Datum><Termin>23</Termin></DatumTermin>
  <Grad autom="1">               <!-- [] ; @autom: 1 automatic station, 0 staffed (Europa: no attr) -->
    <GradIme>Bjelovar</GradIme>
    <Lat>45.910</Lat><Lon>16.869 </Lon>   <!-- Hrvatska only -->
    <Podatci>
      <Temp>  4.3</Temp>          <!-- °C -->
      <Vlaga>95</Vlaga>           <!-- RH %, "0" seen where the website shows "-" so treat 0 as missing -->
      <Tlak>1027.5</Tlak>         <!-- hPa (sea-level) -->
      <TlakTend>-2.1</TlakTend>   <!-- hPa/3h; Europa uses "+0.2" -->
      <VjetarSmjer>C</VjetarSmjer><!-- N NE E SE S SW W NW, C=calm, "-" = n/a -->
      <VjetarBrzina> 0.0</VjetarBrzina> <!-- m/s (Europa may be "02") -->
      <Vrijeme>-</Vrijeme>        <!-- Croatian text, e.g. "vedro", "slaba kiša, vjetrovito", "-" -->
      <VrijemeZnak>-</VrijemeZnak><!-- symbol code (§6.1) e.g. "1n","4n","6","27","41"; "-" = none -->
    </Podatci>
  </Grad>
</Hrvatska>
```

- Observation time = `Datum` + `Termin`:00 in **local time** (Europe/Zagreb).
- Automatic stations normally have `VrijemeZnak` = `-` and a wind-only `Vrijeme` (e.g. "lahor", "povjetarac", "umjeren vjetar"). For an icon you need a staffed station or the 7d forecast symbol for the current hour.
- Station to 7d location by name (used for the hero, `pipeline/build/own.ts`, 29.12.2026 fixture): the §4.1 normaliser matches 43 of 323 locations (29 staffed); an alias table adds 10 (Split-Marjan, the six `-aerodrom` stations for `ZRAČNA LUKA …`, Parg-Čabar, Vukovar-Grabovo, Mali Lošinj - Ćunski). 39 of 63 stations are staffed and report `VrijemeZnak`.
- Europa `Termin` lags (21 when Croatia showed 23).

### 5.2 `tx.xml`, `tn.xml`, `t5.xml`

```xml
<maksimalnatemperatura>   <!-- tn: <minimalnatemperatura>, t5: <tempzraka5cm> -->
  <datumtermin><datum>26.12.2026</datum><termin>19</termin></datumtermin>
  <grad><ime>Bilogora</ime><tempmax>5.7</tempmax></grad>  <!-- tn: <tempmin>, t5: <temp5> (integer) -->
</maksimalnatemperatura>
```

### 5.3 `more_n.xml` (sea temperature) and `uvi.xml` (UV index), header-row tables

```xml
<Temperature_mora>
  <Copyright>DHMZ - meteo.hr</Copyright><Datum>26.12.2026</Datum>
  <Podatci>  <!-- FIRST <Podatci> IS THE HEADER ROW: column hours -->
    <Postaja autom="0">Postaja \ Termin mjerenja</Postaja>
    <Termin>06</Termin><Termin>07</Termin><Termin>10</Termin>...
  </Podatci>
  <Podatci>  <!-- [] data rows; <Termin/> empty = no reading at that hour -->
    <Postaja autom="1">Zadar</Postaja><Termin>13.7</Termin>...
  </Podatci>
</Temperature_mora>
```

- Zip the data `Termin[i]` with header `Termin[i]` to get (hour → °C). The header hours change from day to day.
- Station names may carry `*` (e.g. `Crikvenica*`) and `Mali Losinj` has no diacritic.
- `uvi.xml` uses the same layout (root `<UV_indeks>`). The header covers hours 05 to 20, and data rows have `Postaja@autom` and `@ndm` (sensor height, e.g. "5 m"). Each cell has `@boja` (hex colour of the UV category, e.g. `#00FF00` low, `#DBECFD` no data/night) and a value or `-`. The last data cell may be an empty `<Termin/>`.

### 5.4 `oborina.xml`

```xml
<dnevna_oborina>
  <datumtermin><datum>26.12.2026.</datum><termin>7</termin></datumtermin>
  <grad><ime>Bednja</ime><kolicina>0.4</kolicina></grad>  <!-- mm in 24 h to 07 h -->
</dnevna_oborina>
```

Only stations with precipitation are listed. If a station is missing, rain was 0 or it did not report.

### 5.5 `snijeg_n.xml`

```xml
<visine_snijega>
  <naslov>Visine snijega u Hrvatskoj 26.12.2026 u 07 h</naslov>  <!-- parse date/hour from text -->
  <grad><ime>Zavižan</ime><snijeg>  5</snijeg><novi_snijeg>-</novi_snijeg></grad>  <!-- cm; new snow cm or "-" -->
</visine_snijega>
```

### 5.6 `agro_temp.xml` (soil temperature)

```xml
<temperature_tla>
  <datum>25.12.2026.</datum>
  <postaja>
    <ime>Osijek</ime>
    <temppet>     <tt>7h</tt><tt>14h</tt><tt>21h</tt><tt>mean</tt></temppet>   <!-- 5 cm, °C -->
    <tempdeset>   ...same 4...</tempdeset>                                     <!-- 10 cm -->
    <tempdvadeset>...same 4...</tempdvadeset>                                  <!-- 20 cm -->
    <stanjetla>   <stanje>7h</stanje><stanje>14h</stanje><stanje>21h</stanje></stanjetla> <!-- §6.7 -->
  </postaja>
</temperature_tla>
```

The column meaning is confirmed from the meteo.hr table "7 h, 14 h, 21 h, sr." (sr. = mean).

### 5.7 `agro7.xml` (last 7 days)

```xml
<AgroMeteoroloskiPodaci>
  <Naslov>Meteorološki podaci za Hrvatsku za razdoblje 19.12.2026 do 26.12.2026 u 7 h</Naslov>
  <Podaci><Grad>
    <GradIme>Osijek</GradIme>
    <Tmax>14.3</Tmax><Tmin> 0.4</Tmin><Tmin5>-3.1</Tmin5>  <!-- °C, period extremes; Tmin5 = min at 5 cm -->
    <Obor>16</Obor>                  <!-- precipitation sum, mm -->
    <Snijeg>-</Snijeg>               <!-- snow depth cm or "-" -->
    <VlagaMax>100</VlagaMax><VlagaMin>64</VlagaMin>  <!-- RH % -->
    <Sunce> 7.9</Sunce>              <!-- sunshine hours in the period -->
    <Tna5Max>10.0</Tna5Max><Tna5Min> 2.6</Tna5Min><Tna20Max> 8.0</Tna20Max><Tna20Min> 5.5</Tna20Min> <!-- soil °C -->
  </Grad></Podaci>
</AgroMeteoroloskiPodaci>
```

### 5.8 `indeks.xml` (forest fire danger)

```xml
<opasnost>
  <datum>26.12.2026.</datum>
  <vwdatum>0</vwdatum>             <!-- unknown flag -->
  <postaja>
    <code>14308</code>             <!-- WMO station index: the only standard station ID in the whole feed set -->
    <ime>Pazin</ime>
    <temperatura>12.1</temperatura><vlaga>53</vlaga><vjetar>2</vjetar><oborina>0.0</oborina> <!-- noon inputs; wind unit unspecified -->
    <ffmc>76</ffmc><dmc>2</dmc><dc>9</dc><isi>1</isi><bui>2</bui><fwi>0</fwi>  <!-- Canadian FWI components -->
    <indeks>vrlo mala</indeks>     <!-- class, §6.8 -->
  </postaja>
  <broj_postaja>34</broj_postaja>
</opasnost>
```

### 5.9 `agro_bilten.xml` (weekly agro bulletin, text)

Children: `datum_upisa`, `interval_analize`, `stanje` (past-week analysis), `interval_prognoze`, then forecast text per agro region: `p_ih`, `p_ssz`, `p_lg`, `p_ip`, `p_da`, then `interval_izgleda`, `unutrasnjost` (inland outlook), `jadran` (coast outlook).
**(inferred)** Region codes: `ih` = istočna Hrvatska (east), `ssz` = središnja i sjeverozapadna (central/NW), `lg` = Lika i Gorski kotar, `ip` = Istra i Primorje, `da` = Dalmacija.

### 5.10 `prognoza_danas.xml` / `prognoza_sutra.xml` ("VW" format)

```xml
<VW version="1.1" creator="DHMZ-SVAP">
  <metadata><datatime>261226</datatime><creationtime>Sat Dec 26 00:00:00 2026</creationtime></metadata>
  <section name="All">
    <param name="datum" value="261226"/>                 <!-- valid day, yymmdd -->
    <station name="sredisnja" lon="16.03" lat="45.82">   <!-- [] 7 regions -->
      <param name="vrijeme" value="4"/>                  <!-- day symbol §6.1 -->
      <param name="Tmn" value="-1"/><param name="Tmx" value="7"/>  <!-- °C -->
      <param name="wind" value="0"/>                     <!-- wind code §6.3 -->
    </station>
    <param name="rh_text" value="…national forecast text…"/>
    <station name="Zagreb" lon="16.03" lat="45.82">…same params…</station>
    <param name="zg_text" value="…Zagreb text…"/>
  </section>
</VW>
```

Region `station@name` values: `sredisnja`, `istocna`, `gorska`, `unutrasnjost Dalmacije`, `sjeverni Jadran`, `srednji Jadran`, `juzni Jadran`, `Zagreb`.
`creationtime` always showed 00:00:00, so it is useless for freshness. Use HTTP `Last-Modified` instead (the files are updated during the day: danas at 09:31, sutra at 10:54 UTC).

### 5.11 `prognoza_izgledi.xml` (3-day outlook)

The same VW wrapper, then `param rh_text`, then `station[]` named `hr.izgledi:Kopno2|3|4` and `hr.izgledi:More2|3|4` (2 = day after tomorrow … 4). Each station has params `datum` (yymmdd), `vrijeme`, `Tmn`, `Tmx`, `wind`, `pozor` (0 seen; **inferred** to be a hazard flag). There are no coordinates. Kopno = inland, More = sea/coast.

### 5.12 `regije_danas.xml`

`<regije_danas><datum/>` + text elements `istocna`, `sredisnja`, `sjjadran`, `gorska`, `dalmacija`, `istra`. The text has leading/trailing whitespace and newlines.

### 5.13 `jadran_h.xml` / `pomorci.xml` (marine)

- `jadran_h`: `Copyright`, `Naslov` (issue time text), `Upozorenje/{Upozorenje_naslov,Upozorenje_tekst}`, `Stanje/{Stanje_naslov,Stanje_tekst}`, then **repeated sibling pairs** `Prognoza_naslov` + `Prognoza_tekst` (first 12 h, next 12 h). Pair them by order.
- `pomorci`: `Naslov`, `Upozorenje`, `Stanje`, `Prognoza_zaglavlje` (validity), then pairs `Prognoza_naslov` (Sjeverni/Srednji/Južni Jadran) + `Prognoza_tekst`, then `Tablica/{Tablica_zaglavlje, Podaci[]{Postaja, Termin×5}}`. Station table columns, from the website: **wind (knots), sea state, visibility (km), phenomena, pressure (hPa)**. The cells are often empty `<Termin/>`. Stations: Rijeka, Senj, Mali Lošinj, Zadar, Split, Palagruža, Dubrovnik.
- Wind speeds in the text are in **knots** ("čvorova"), and sea state uses the Douglas scale numbers ("More 2-3").

### 5.14 `hidro_bilten.xml`, `bio_novo.xml`, `hladnival.xml`, `toplinskival_5.xml`

- `hidro_bilten`: `period_prognoze`, `datum_upisa`, `vrijeme_upisa`, `pripremno_stanje` (stations on flood alert, ";"-separated, may be empty), text per basin: `sava`, `kupa`, `dunav`, `mura`, `drava`.
- `bio_novo`: `Prognozirano` ("dd.mm.yyyy u HH:MM"), `Podaci[]` (4 days) each with `Datum`, `Tekst`, `station[@name]` value 1 to 3 for `istocna, sredisnja, gorska, sjevernijadran, juznijadran` (§6.5).
- `hladnival` (declared **ISO-8859-1**, names without diacritics such as `Gospic`): `TriVis/metadata/{datatime yymmddHH, creationtime RFC-2822}`, `section/station[@name,@lon,@lat]/param[@name=dan1..dan4, @value]`. dan1 = today (§6.6). The web page shows 5 days, the XML 4.
- `toplinskival_5`: same TriVis format. **Empty outside the heat season** (expect the same station/param layout as `hladnival` in summer, inferred). Handle an empty `<section>`.

### 5.15 `temp_vode.xml` (river temperature, KiTS)

```xml
<kitsxml version="1.1" creator="KiIOSys/KiTS-XML-Exporter" date="2026-12-26T22:10:05">
  <timeseries>   <!-- [] 17 -->
    <basic_data>
      <exchangeNumber>HR_DHMZ_4105_TW_HOUR</exchangeNumber>     <!-- optional, only some series -->
      <timeseriesPath>/tsm(4000/4105/WT/Cmd.O);average(1 hour)</timeseriesPath>  <!-- station ID = 4105 -->
    </basic_data>
    <layout><column name="timestamp"/><column name="value"/><column name="status"/><column name="interpolation"/></layout>
    <data><r><c>2026-12-26T00:00:00+01:00</c><c>11.7</c><c>200</c><c>103</c></r>…</data>  <!-- 25 hourly rows -->
  </timeseries>
</kitsxml>
```

- `status` 200 = valid. `-2147483393` with an empty value = no data. Timestamps are ISO with an offset.
- Station ID → name (matched by values against https://meteo.hr/podaci.php?section=podaci_hidro&param=temp_vode):

| ID          | Station                                                                               | River/lake               |
| ----------- | ------------------------------------------------------------------------------------- | ------------------------ |
| 3012        | Bregana-remont                                                                        | Bregana                  |
| 3194        | Samobor                                                                               | Gradna                   |
| 3387        | Bračak                                                                                | Krapina                  |
| 4082        | Zamost 2                                                                              | Čabranka                 |
| 4105        | Luketići                                                                              | Korana                   |
| 4109        | Kozjak most                                                                           | Kozjak jezero (Plitvice) |
| 5070        | Vukovar                                                                               | Dunav                    |
| 5150        | Donji Miholjac                                                                        | Drava                    |
| 5224        | Ilok most **(inferred, no data at check time)**                                       | Dunav                    |
| 6013 / 6026 | Portonski most (Mirna) / Izvor Rječine (Rječina): **order unknown, both had no data** |                          |
| 7012        | Dusina                                                                                | Matica Vrgorska          |
| 7052        | Metković                                                                              | Neretva                  |
| 7255        | Krupa                                                                                 | Krupa                    |
| 7266        | Prevjes                                                                               | Zrmanja                  |
| 7311        | Nacionalni park                                                                       | Krka                     |
| 7411        | Roški slap                                                                            | Krka                     |

The first digit of the ID matches a basin group (3xxx Sava tributaries, 4xxx Kupa/Korana, 5xxx Danube/Drava, 6xxx Istria/Kvarner, 7xxx Dalmatia) **(inferred)**.

### 5.16 CAP files (`cap_hr_*.xml`)

```xml
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <identifier>2.49.0.0.191.0.HR.261226054844.LDZM</identifier>  <!-- changes on every reissue -->
  <sender>https://meteo.hr</sender>
  <sent>2026-12-26T05:48:44+01:00</sent>        <!-- issue time, ISO -->
  <status>Actual</status><msgType>Alert</msgType><scope>Public</scope>
  <info>  <!-- [] ONE info PER (area × language × hazard); hr and en duplicates -->
    <language>hr</language>                     <!-- "hr" | "en" -->
    <category>Met</category>
    <event>Žuto upozorenje za maglu</event>     <!-- en: "Yellow fog warning" -->
    <responseType>None</responseType><urgency>Future</urgency>
    <severity>Moderate</severity>               <!-- Minor/Moderate/Severe/Extreme -->
    <certainty>Likely</certainty>
    <onset>2026-12-26 21:00:00+01:00</onset>    <!-- NOTE: space instead of 'T' (non-standard) -->
    <expires>2026-12-26 23:59:59+01:00</expires>
    <senderName>DHMZ Državni hidrometeorološki zavod</senderName>
    <description>…</description><instruction>…</instruction>
    <parameter><valueName>awareness_level</valueName><value>2; yellow; Moderate</value></parameter>
    <parameter><valueName>awareness_type</valueName><value>4; Fog</value></parameter>
    <area>
      <areaDesc>Bjelovarsko-bilogorska</areaDesc>   <!-- en areaDesc differs for sea areas -->
      <geocode><valueName>EMMA_ID</valueName><value>HR017</value></geocode>
      <geocode><valueName>NUTS3</valueName><value>HR021</value></geocode>  <!-- counties only -->
    </area>
  </info>
</alert>
```

- Filter `info` by `language`, then group by EMMA_ID. An area can have several infos (different hazards or time windows).
- No `<polygon>` elements, so use the shapefiles for maps.
- One file = one calendar day, and onset/expires stay within that day. A multi-day event appears in each day's file.
- An empty day: expect an `alert` with no `info` (not seen during the check; handle both no-info and 404).

### 5.17 `7d_graf_i_simboli.xml` (7-day meteogram, the main forecast)

```xml
<sedamdana>
  <izmjena run="18">Zadnja izmjena 26.12.2026. u 22:22.</izmjena>  <!-- @run = model run hour (UTC) -->
  <grad ime="BISTRA" code="BISTRA">                                  <!-- [] 323; ime == code -->
    <dan datum="26.12.2026." dtj="Subota" sat="20" leadtime="1">     <!-- [] 107 per location -->
      <t_2m>3.3</t_2m>                  <!-- air temp 2 m, °C -->
      <simbol>1n</simbol>               <!-- symbol §6.1 (n = night icon) -->
      <vjetar>C0</vjetar>               <!-- direction+class §6.2, e.g. NW1, C0 -->
      <oborina>0.0</oborina>            <!-- precipitation mm in the step (inferred: since previous step) -->
      <vjerojatnost>0</vjerojatnost>    <!-- precipitation probability %, steps of 10 -->
    </dan>
  </grad>
</sedamdana>
```

- Despite its name, `dan` is **one time step**, not a day. `datum` (with trailing dot) + `sat` = **local** valid time. `dtj` = Croatian weekday name. `leadtime` = hours after the model run (`run` 18 UTC + leadtime 1 = 19 UTC = 20 local, which checks out).
- Step pattern: **hourly** for leadtime 1 to ~84, **3-hourly** to ~132, then **6-hourly** to ~150 (7 days). Never assume a fixed step: compute the interval from consecutive `sat`/`datum`.
- The first steps can already be in the past when the file is fetched, so drop the steps before "now".
- Not in the feed: humidity, pressure, gusts, feels-like, cloud %, sunrise/sunset. Compute sunrise/sunset locally from coordinates. Daily min/max = min/max of `t_2m` over the local day.
- Parse it with a streaming parser (SAX/XMLPullParser/`XMLParser` on iOS). It is 7 MB with ~35k `dan` elements. Preprocess on the backend into per-location JSON if possible.
- The XML does not name the forecast model. Runs: `run` was 18 with the file written at 21:22 UTC, so expect ~4 runs a day (00/06/12/18 UTC), each landing ~3 h after its nominal time **(inferred)**.

### 5.18 `k1/tablice/{postaja}.xml` (climate normals)

```xml
<srednjaci>
  <postaja>Zagreb Grič</postaja><interval>1861-2025</interval>
  <podaci><el> </el><mj>siječanj</mj>…<mj>prosinac</mj></podaci>   <!-- header row: month names -->
  <podaci><el>Srednja [°C]</el><mj>  0.7</mj>…</podaci>             <!-- [] 20 rows × 12 months -->
</srednjaci>
```

Rows, in order and identified by **position** (labels repeat, and some carry HTML entities as literal text such as `&#8804;`):

1. header (months)
2. `Srednja [°C]`: mean temperature
3. `Aps. maksimum [°C]`
4. `Datum(dan/godina)` of the abs. max ("28/2025")
5. `Aps. minimum [°C]`
6. `Datum(dan/godina)` of the abs. min
7. `Suma [sati]`: sunshine hours
8. `Količina [mm]`: precipitation
9. `Maks. vis. snijega [cm]`: max snow depth
10. `Datum(dan/godina)` of the max snow
11. days `vedrih` (clear)
12. days `s maglom` (fog)
13. days `s kišom` (rain)
14. days `s mrazom` (frost)
15. days `sa snijegom` (snow)
16. days `ledenih` (Tmin ≤ −10 °C)
17. days `studenih` (Tmax < 0 °C)
18. days `hladnih` (Tmin < 0 °C)
19. days `toplih` (Tmax ≥ 25 °C)
20. days `vrućih` (Tmax ≥ 30 °C)

The period (`interval`) differs per station.

### 5.19 `k2/{yyyy}/oborina_{yyyy}.xml` (yearly precipitation)

```xml
<godisnja_oborina><godina>2025</godina>
  <postaja><ime_postaje>Bakar</ime_postaje>
    <sijecanj>203,6</sijecanj><veljaca/>…<prosinac/><ukupno/>   <!-- mm, DECIMAL COMMA; "**" = not available yet -->
  </postaja>
</godisnja_oborina>
```

Month element names have no diacritics: `sijecanj, veljaca, ozujak, travanj, svibanj, lipanj, srpanj, kolovoz, rujan, listopad, studeni, prosinac`.

## 6. Code tables

### 6.1 Weather symbols (`VrijemeZnak`, `simbol`, VW `vrijeme`)

All three use the same numbering. The `n` suffix = night variant (7d and observations only; VW forecasts use day icons). Official icons are at `https://meteo.hr/assets/images/icons/{code}.svg` (and `…/icons/simboli/{code}.svg`). Night variants exist for most codes (e.g. `26n.svg` returns 200 although the legend lists none). Codes 43 and above return 404.
Map these to SF Symbols or your own icon set. Credit DHMZ if you reuse their SVGs.

| #            | Description (HR → EN)                                            |
| ------------ | ---------------------------------------------------------------- |
| 1            | Vedro, danju sunčano: clear / sunny                              |
| 2            | Malo oblačno: mostly clear                                       |
| 3            | Umjereno oblačno: partly cloudy                                  |
| 4            | Pretežno oblačno: mostly cloudy                                  |
| 5            | Oblačno, ali svijetlo: overcast, bright                          |
| 6            | Oblačno: overcast                                                |
| 7            | Magla, umjereno do pretežno oblačno: fog, partly/mostly cloudy   |
| 8            | Magla, nebo vedro: fog, clear sky above                          |
| 9            | Magla, malo do umjereno oblačno: fog, few/partly cloudy          |
| 10           | Maglovito: hazy/misty                                            |
| 11           | Oblačno i maglovito: overcast and misty                          |
| 12 / 13 / 14 | Variable cloud with light / moderate / heavy rain                |
| 15           | Variable cloud, thunder possible                                 |
| 16 / 17 / 18 | Variable cloud, light / moderate / heavy rain + thunder possible |
| 19 / 20 / 21 | Variable cloud, light / moderate / heavy rain and snow (sleet)   |
| 22 / 23 / 24 | Variable cloud, light snow / snow / heavy snow                   |
| 25           | Variable cloud, snow + thunder possible                          |
| 26 / 27 / 28 | Overcast, light / moderate / heavy rain                          |
| 29           | Overcast, thunder possible                                       |
| 30 / 31 / 32 | Overcast, light / moderate / heavy rain + thunder possible       |
| 33 / 34 / 35 | Overcast, light / moderate / heavy rain and snow                 |
| 36 / 37 / 38 | Overcast, light / moderate / heavy snow                          |
| 39           | Fog, variable cloud, rain                                        |
| 40           | Fog, variable cloud, snow                                        |
| 41           | Overcast and misty, snow possible                                |
| 42           | Overcast and misty, rain possible                                |

`-` = no symbol (automatic stations).

### 6.2 7d wind (`vjetar`) = direction + strength class

Direction is one of `N NE E SE S SW W NW`, or `C` (calm, always `C0`). Strength classes (from the meteo.hr legend, mean wind speed):

| Class | HR                               | m/s         |
| ----- | -------------------------------- | ----------- |
| 0     | tišina (calm), only with C       | < 1.6       |
| 1     | slab do umjeren (light–moderate) | 1.6 – 5.4   |
| 2     | umjeren do jak (moderate–strong) | 5.5 – 10.7  |
| 3     | jak (strong)                     | 10.8 – 17.1 |
| 4     | olujan (gale)                    | ≥ 17.2      |

Icon: `https://meteo.hr/assets/images/icons/simboli/{DIR}{CLASS}.svg` (e.g. `NW2.svg`, `C0.svg`). The direction is where the wind blows **from** (meteorological convention).

### 6.3 VW forecast `wind` code (prognoza_danas/sutra/izgledi)

This is a single integer. It was decoded by comparing the XML with the icons on the meteo.hr forecast pages (8→NW2, 9→N3, 10→NE3, 6→SW2, 4→SE2):

```
0          -> no significant wind (no icon)
1..8       -> class 2: N, NE, E, SE, S, SW, W, NW
9..16      -> class 3: N, NE, E, SE, S, SW, W, NW
17..24     -> class 4: N .. NW   (inferred by pattern, not observed)
dir   = ["N","NE","E","SE","S","SW","W","NW"][(code-1) % 8]
class = 2 + floor((code-1) / 8)
```

In Croatia, NE strong on the coast = bura (bora) and SE = jugo (sirocco). The app can label those.

### 6.4 CAP awareness (MeteoAlarm standard)

- `awareness_level` value `"N; colour; Severity"`: 1 green/Minor, 2 yellow/Moderate, 3 orange/Severe, 4 red/Extreme.
- `awareness_type` value `"N; Name"`. Seen: `1; Wind`, `4; Fog`. MeteoAlarm list: 1 Wind, 2 Snow-ice, 3 Thunderstorm, 4 Fog, 5 High temperature, 6 Low temperature, 7 Coastal event, 8 Forest fire, 9 Avalanche, 10 Rain, 12 Flooding, 13 Rain-flood.
- Parse the leading integer and ignore the text.

### 6.5 `bio_novo` station value

`3` = favourable (site icon `emo-happy.png`), `2` = neutral (`emo-neutral.png`), `1` = unfavourable (`emo-sad.png`; the icon exists, the value 1 itself is **inferred**).

### 6.6 `hladnival` / `toplinskival` day value

The website legend says danger: `0` none, `1` moderate, `2` high, `3` very high. In the XML the value is a **letter**. `W` was shown as 0 (grey). **(inferred)** The other letters are likely MeteoAlarm-style colours (e.g. G/Y/O/R) mapping to 1 to 3. Verify when a cold or heat wave is active, and treat unknown letters as "≥1, show warning".

### 6.7 State of ground (`agro_temp` `stanje`, from the meteo.hr legend)

0 dry · 1 moist · 2 puddles of water · 3 frozen · 4 glaze/ice, no snow · 5 snow/melting snow < ½ of ground · 6 snow > ½ · 7 snow fully covering · 8 loose dry snow > ½ · 9 loose dry snow fully covering.

### 6.8 Fire danger class (`indeks/indeks`)

`vrlo mala` (very low) · `mala` (low) · `umjerena` (moderate) · `velika` (high) · `vrlo velika` (very high).

## 7. Freshness: what tells you a file must be re-downloaded

### 7.1 HTTP response headers (all hosts, nginx static files)

Example (`vrijeme.hr/hrvatska_n.xml`):

```
Content-Type: text/xml
Content-Length: 19442
Last-Modified: Sat, 26 Dec 2026 22:26:02 GMT
ETag: "6b303efa-4bf2"
Vary: Accept-Encoding
Accept-Ranges: bytes
```

- **`ETag` is nginx's `"<hex mtime>-<hex size>"`**. `0x6b303efa` = 2026-12-26 22:26:02 UTC (= Last-Modified) and `0x4bf2` = 19442 bytes. ETag and Last-Modified therefore carry the same information. They change when the file is **rewritten**, not necessarily when its **content** changes.
- **Conditional requests work on every host**. `If-None-Match: "<etag>"` or `If-Modified-Since: <Last-Modified>` returns **`304 Not Modified`** with 0 bytes (tested on vrijeme.hr, meteo.hr including CAP and the 7 MB 7d file).
- **gzip works**: send `Accept-Encoding: gzip`. The 7d file drops from 6,979,815 to **280,585 bytes**. With gzip the ETag becomes weak (`W/"6b303006-6a80e7"`), and both the weak and the strong form still give 304.
- `HEAD` works (200 with headers only), and `Range` works (206). Neither is needed when conditional GET is used.
- **No `Expires`, no `max-age`**. `meteo.hr` files (CAP, 7d) send `Cache-Control: no-store, no-cache, must-revalidate`. That tells HTTP caches (URLSession/OkHttp cache, CDNs) not to store the file, so **implement the ETag/304 logic yourself** and keep your own copy instead of relying on the platform HTTP cache.
- `Date` gives server time (UTC) and can be used to detect device clock skew.

### 7.2 Gotcha: files are rewritten with identical content

`hrvatska_n.xml` was rewritten at 22:26 and again at 22:36 UTC (new Last-Modified/ETag) with **byte-identical** content. The same happened with `uvi.xml`. So:

- `304` = definitely unchanged.
- `200` does not guarantee new data. After download, compare a content hash (or the in-file timestamp below) with the stored one, and skip re-parsing or notifying ("new data") if it is equal.

### 7.3 In-file "is this new data?" fields

| File(s)                           | Field that identifies the data version                                                                                             |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| hrvatska_n, hrvatska1_n, europa_n | `DatumTermin/Datum` + `Termin` (observation hour)                                                                                  |
| tx, tn, t5, oborina               | `datumtermin/datum` + `termin`                                                                                                     |
| more_n, uvi                       | `Datum` + set of non-empty cells (values are appended through the day)                                                             |
| snijeg_n                          | `naslov` text                                                                                                                      |
| agro_temp, indeks, regije_danas   | `datum`                                                                                                                            |
| agro7                             | `Naslov` text (period)                                                                                                             |
| agro_bilten, hidro_bilten         | `datum_upisa` (+ `vrijeme_upisa`)                                                                                                  |
| temp_vode                         | root `@date` and last `r/c[1]` timestamp                                                                                           |
| CAP                               | `alert/identifier` and `sent` (new identifier = new issue)                                                                         |
| prognoza_danas/sutra/izgledi      | `metadata/datatime` + `param datum` (`creationtime` is always 00:00, so it is useless) and HTTP Last-Modified for intraday updates |
| jadran_h, pomorci                 | `Naslov` (issue time text)                                                                                                         |
| bio_novo                          | `Prognozirano`                                                                                                                     |
| hladnival, toplinskival           | `metadata/datatime` + `creationtime`                                                                                               |
| 7d                                | `izmjena@run` + `izmjena` text (the time of the last change)                                                                       |
| k1, k2                            | HTTP Last-Modified only                                                                                                            |

### 7.4 Recommended polling strategy (backend or app)

Always send a conditional GET with gzip. Store `{url, etag, lastModified, contentHash, dataVersion, fetchedAt}` per file.

| Group                                                                                          | Suggested poll interval    | Notes                                                                    |
| ---------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------ |
| hrvatska_n (pick one of the two), uvi                                                          | 10–15 min                  | New data hourly at ~HH:25 local                                          |
| CAP ×3                                                                                         | 5–10 min                   | Time-critical. Re-derive the per-area warnings when `identifier` changes |
| 7d                                                                                             | 30–60 min                  | Only ~4 real updates/day. 304 most of the time. gzip is a must           |
| prognoza_danas/sutra/izgledi, regije_danas, bio_novo, jadran_h, pomorci, temp_vode, more_n     | 30–60 min                  | Updated a few times a day                                                |
| europa_n                                                                                       | 60 min                     |                                                                          |
| tx, tn, t5, oborina, snijeg_n, agro_temp, agro7, indeks, hladnival, toplinskival, hidro_bilten | 2–3 h                      | Daily products                                                           |
| agro_bilten                                                                                    | 6–12 h                     | Weekly                                                                   |
| k1, k2, shapefiles                                                                             | daily or ship with the app | k1 yearly, k2 monthly (current year only), shapefiles static             |

Be polite: one shared backend fetching for all users is better than every device polling DHMZ, and it also solves CORS and the 7 MB parse.

## 8. Parsing gotchas (checklist)

- Trim every text node, because numbers have leading/trailing spaces.
- Several date formats: `26.12.2026`, `26.12.2026.` (trailing dot), `yymmdd` (`261226`), `yymmddHH`, ISO with offset, CAP `YYYY-MM-DD HH:MM:SS+01:00` (space), RFC-2822, `ctime` (`Sat Dec 26 00:00:00 2026`), and dates embedded in Croatian text (`naslov`, `Naslov`, `izmjena`). Write one tolerant date helper.
- Local times (`Termin`, `sat`) are **Europe/Zagreb** (CET/CEST). Handle DST days.
- Decimal point everywhere except `k2` (decimal comma).
- Missing markers: `-`, `**`, empty element `<Termin/>`, `0` for humidity, CAP status `-2147483393`, and a station that is simply absent from the list.
- Encodings: UTF-8 everywhere except `hladnival` and `toplinskival` (declared ISO-8859-1, ASCII names). Let the XML parser honour the declaration.
- Header-row tables (`more_n`, `uvi`, `k1`): the first `Podatci`/`podaci` holds column labels.
- Repeated sibling pairs instead of wrappers (`Prognoza_naslov`/`Prognoza_tekst`): pair them by index.
- CAP files carry each warning twice (hr and en), and en `areaDesc` differs from hr for sea areas.
- `toplinskival_5` can be an empty section, and `snijeg_n`/`oborina` can have 0 to 1 entries. Empty is normal.
- `hrvatska_n` vs `hrvatska1_n`: same data, different order, so do not show both.
- `agro_bilten.xml` is listed twice on the index page (data and forecast). It is one file.

## 9. Apple-Weather feature → data source

| App feature                      | Source                                                                                                                                                                                                                 |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header: current temp + condition | Nearest `hrvatska_n` station (temp) + `VrijemeZnak` if staffed, else the 7d `simbol` for the current hour                                                                                                              |
| "H: / L:" today                  | 7d min/max of `t_2m` over today (alternative: observed `tx`/`tn`, or region `Tmn/Tmx` from `prognoza_danas`)                                                                                                           |
| Hourly strip (next 24 h)         | 7d steps (hourly up to ~84 h)                                                                                                                                                                                          |
| 10-day list                      | 7d (7 days only), aggregated per local day: min/max `t_2m`, dominant/most severe `simbol`, sum of `oborina`, max `vjerojatnost`. Days +2 to +4 can be cross-checked with `prognoza_izgledi`                            |
| Precipitation tile               | 7d `oborina` + `vjerojatnost`; past 24 h from `oborina.xml`; past 7 days from `agro7`                                                                                                                                  |
| Wind tile                        | Observation `VjetarSmjer`/`VjetarBrzina` (m/s) + 7d `vjetar` class. No gusts available                                                                                                                                 |
| Humidity, pressure tiles         | `hrvatska_n` `Vlaga`, `Tlak`, `TlakTend` (forecast has neither)                                                                                                                                                        |
| UV tile                          | `uvi.xml` (3 Kvarner stations only)                                                                                                                                                                                    |
| Sea temperature tile (coast)     | `more_n` nearest station, latest non-empty cell                                                                                                                                                                        |
| Snow                             | `snijeg_n`                                                                                                                                                                                                             |
| Severe weather banner            | CAP today/tomorrow/day-after via EMMA_ID of the user's county + sea area                                                                                                                                               |
| Forecast text ("summary")        | `prognoza_danas`/`sutra` `rh_text`/`zg_text`, `regije_danas` per region                                                                                                                                                |
| Extras                           | Fire danger (`indeks`), bio forecast (`bio_novo`), cold/heat wave (`hladnival`/`toplinskival_5`), marine (`jadran_h`, `pomorci`), rivers (`temp_vode`, `hidro_bilten`), agro (`agro_*`), climate averages (`k1`, `k2`) |
| Map                              | County/sea shapefiles + station lat/lon from `hrvatska_n` + your gazetteer for 7d locations                                                                                                                            |
| Not available, compute or omit   | Feels-like (compute from temp/RH/wind), dew point (compute), sunrise/sunset/moon (compute), visibility (only text in marine files), air quality (not in this feed; see §11), radar (not in this feed)                  |

## 10. Open items to verify when relevant

- Letter codes in `hladnival`/`toplinskival` other than `W`.
- `toplinskival_5` structure in summer.
- VW `wind` codes 17 and above, and the meaning of `pozor`.
- Whether 7d `oborina` is per step or accumulated (assumed per step, so verify against the meteo.hr meteogram for a rainy location).
- `temp_vode` IDs 6013 vs 6026 (Mirna vs Rječina) and 5224 (Ilok), all of which had no data on 26.12.2026.
- Units of `indeks/vjetar` (likely m/s or km/h at noon).
- Exact 7d model run schedule (observe `izmjena@run` over a day).

## 11. Air quality (iszz.azo.hr, not DHMZ)

DHMZ has no air-quality XML feed; meteo.hr only shows it as HTML. The app uses the national portal "Kvaliteta zraka u Republici Hrvatskoj" at `https://iszz.azo.hr/iskzl/` (Ministry of Environmental Protection and Green Transition), checked on 29–30.12.2026. The API is undocumented and publishes no terms of use.

| Endpoint                                                                                                           | Returns                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/iskzl/rs/eaqi/indeks?h={hoursBack}`                                                                              | JSON array, 74 stations: `id`, `naziv`, `mreza` (network), `x` = **latitude**, `y` = **longitude**, `tipPostaje` (`Pozadinska` background / `Prometna` traffic / `Industrijska` industrial / null), `tipPodrucja` (`Gradska`, `Prigradska`, `Ruralna`, `Ruralno-regionalna`, `Ruralna u blizini grada`, null), `aktivna`, `automatska`, `brojTvariZaIndeks`, and the portal's European AQI `indeks` (1–6) for that hour |
| `/iskzl/rs/eaqi/7?p={id}&h={hoursBack}`                                                                            | `{tvari: ["O₃","PM₂.₅","NO₂","SO₂","PM₁₀"], podaci: [{vrijeme: epoch ms, vrijednost: [...]}]}`, hourly for 7 days (~180 rows, ~17 KB). `vrijednost` = one pair per `tvari` entry: `[µg/m³, European AQI scale value]`                                                                                                                                                                                                   |
| `/iskzl/rs/podatak/export/json?postaja={id}&polutant={pid}&tipPodatka=0&vrijemeOd=dd.mm.yyyy&vrijemeDo=dd.mm.yyyy` | Raw hourly values of one pollutant (pid 1 NO₂, 2 SO₂, 3 CO mg/m³, 5 PM10, 28 PM2.5). Rate-limited ("Too many requests") after one quick call, so not used                                                                                                                                                                                                                                                               |

- PM2.5 and PM10 in `eaqi/7` are **24 h running means**; O₃, NO₂, SO₂ are hourly values.
- `h` = hours back; `h=0` includes the current, usually empty hour. Values arrive 1–3 h late and unevenly per station, so take each pollutant's latest non-empty value.
- `vrijeme` labels a value one hour later than meteo.hr (portal 23:00 = meteo.hr 22 h): probably the end of the averaging hour (inferred).
- No station address in the API. The station page `postaja.html?id={id}` has only the network, the city and the responsible institution's address; the Word export (`rs/emetaw/list/word?m={network ids joined by .}`, ids from `rs/emetaw/frm`) has a free-text "Opis lokacije" that is mostly empty (`.`, `NA`) or vague. The pipeline's addresses and districts are in `pipeline/air/stations.json` (OSM reverse lookups, Portal text where it names a place).
- About 30 stations measure only gases automatically (e.g. Ksaverska cesta, Karlovac-1, Velika Gorica): no PM in `eaqi/7`.
- Headers: `Access-Control-Allow-Origin: *`, `Cache-Control: no-cache`, no ETag/Last-Modified, no gzip. 72 sequential `eaqi/7` calls 250 ms apart took ~35 s without errors.
- The European AQI scale value: each band spans 20 units (0–20 good … 80–100 very poor, >100 extremely poor), using the pre-2024 EEA thresholds.
