---
inclusion: always
---

# Product

Meteo is a minimal, iPhone-first weather PWA for Croatia, built on the free DHMZ (meteo.hr) open XML feeds. It is a personal project of Damir, hosted on GitHub Pages with no server.

## What it shows

- Main screen per location: measured or forecast current weather (hero), CAP warnings, hourly strip with sunrise/sunset, wind/humidity/rain stats, air quality (US AQI from iszz.azo.hr), and a 7-day list. Tapping a day opens a drawer with its steps and hand-drawn SVG charts.
- Swipe left/right (or the arrow keys) between pages: Croatia first, then My location and the saved locations. A page pill at the bottom opens Locations. Pull down at the top to refresh.
- Locations panel: "My location" (nearest of the 323 DHMZ forecast locations), saved locations, search, and a fixed "Croatia" card that opens the radar GIF and a county warnings map.
- Settings: only °C/°F and 24-hour/12-hour time.

## How it works

DHMZ sends no CORS headers, so the browser never calls it. A GitHub Actions job runs every 10 minutes, fetches the feeds, writes small JSON files (one per location plus warnings and status), and deploys them with the app. The phone downloads only the files of the locations it shows and caches them for offline use: the cached files paint first, then the app revalidates them at launch, on return to the foreground and every 10 minutes while open. Files of removed locations are dropped from the cache.

## Product rules

- The UI follows the approved "Poster" design. Its rules (colours, card tints, hero layout, icons, wording) are in `project.md`; follow them exactly and don't invent new styles.
- UI text is English. Temperatures always read low then high.
- Required credits must stay visible: "Source: DHMZ / meteo.hr", Meteocons, OpenStreetMap (ODbL), and iszz.azo.hr in the air drawer.
- Keep it minimal: no extra settings, themes or features unless asked. `data-roadmap.md` lists candidate additions.
- Feature work is planned as Kiro specs in `.kiro/specs/` (`meteo-pwa`, `day-detail`, `air-quality`).
