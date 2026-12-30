# Meteo

A minimal, iPhone-first weather PWA for Croatia built on the free [DHMZ (meteo.hr)](https://meteo.hr) XML feeds.

A scheduled GitHub Actions job downloads the DHMZ feeds every 10 minutes, turns them into one small JSON file per forecast location (323 files, ~1 KB gzipped each) and deploys them with the React app to GitHub Pages. The phone only downloads the files of the locations it shows.

Spec: `.kiro/specs/meteo-pwa/` (requirements, design, tasks). Data reference: `.kiro/steering/meteo-data.md`.

## Run it locally

Requires Node 26 and pnpm 11.

```bash
pnpm install
pnpm pipeline --fixtures   # sample data from pipeline/fixtures, shifted to today (no network)
# or
pnpm pipeline              # live DHMZ data (ETags and last good copies kept in .cache/)

pnpm dev                   # http://localhost:5173/meteo/  with hot reload
```

Production build with the service worker (offline, installable):

```bash
pnpm build && pnpm preview # http://localhost:4173/meteo/
```

On the iPhone (same Wi-Fi): `pnpm dev --host` and open `http://<mac-ip>:5173/meteo/`. Everything works except "My location", because Safari only offers geolocation over HTTPS. On the desktop, `?geo=43.508,16.440` fakes a position in dev builds.

### HTTPS on the iPhone (for "My location")

iOS refuses the throwaway certificate that `pnpm dev:https` makes by default (it only covers `localhost`), so make one the iPhone trusts, once:

```bash
brew install mkcert
mkcert -install                                   # creates a local CA and trusts it on the Mac
mkdir -p .cert && mkcert -cert-file .cert/cert.pem -key-file .cert/key.pem <mac-ip> localhost 127.0.0.1
open "$(mkcert -CAROOT)"                          # AirDrop rootCA.pem to the iPhone
```

On the iPhone: Settings → General → VPN & Device Management → install the downloaded profile, then Settings → General → About → Certificate Trust Settings → turn on full trust for the mkcert root. After that `pnpm dev:https` uses `.cert/` and `https://<mac-ip>:5173/meteo/` opens without warnings. Run the `mkcert -cert-file …` line again if the Mac's IP address changes.

## Checks

```bash
pnpm test        # Vitest: shared, pipeline and app
pnpm typecheck   # TypeScript
pnpm lint        # Biome (pnpm format to fix)
pnpm build && pnpm size   # main JS bundle budget: 85 KB gzipped
```

## Layout

| Folder                         | What                                                                                                                                      |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `pipeline/`                    | Fetches the 5 DHMZ feeds (conditional GET, retries, keep-last-good) and the iszz.azo.hr air-quality data (paced, every ≥ 25 min), writes `app/public/data/` |
| `shared/`                      | Types and helpers used by both pipeline and app (symbols, Zagreb time, slugs)                                                             |
| `app/` | React PWA (Vite). `src/static/` holds the 323 locations (the hand-maintained source list) and the county outlines |
| `tools/` | `pnpm fixtures` (capture live feeds), `pnpm size` (bundle budget), `make-icons.ts` (app icons, macOS), `geocode-locations.cjs`, `geocode-stations.cjs` (air-quality station addresses) and `counties-to-svg.cjs` (rebuild the static data) |
| `.github/workflows/deploy.yml` | Every 10 min: pipeline → build → deploy to Pages (skipped when nothing changed)                                                           |

## Deploy

1. Create a public GitHub repository named `meteo` and push `main`.
2. Settings → Pages → Source: **GitHub Actions**.
3. Actions → "Update weather data and deploy" → Run workflow (the schedule takes over after that).

Scheduled workflows pause after 60 days without repository activity; GitHub emails first and one click re-enables them.

## Credits

Weather data: DHMZ / meteo.hr (Open Licence, Republic of Croatia). Air quality: [iszz.azo.hr](https://iszz.azo.hr/iskzl/) (Ministry of Environmental Protection and Green Transition). Icons: [Meteocons](https://meteocons.com) by Bas Milius (MIT). Coordinates © OpenStreetMap contributors (ODbL). See `app/public/licenses.txt`.
