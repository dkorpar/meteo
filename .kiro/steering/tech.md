---
inclusion: always
---

# Tech stack

- **Runtime:** Node 26 (`.nvmrc`), pnpm 11, ES modules. The pipeline and tools run as TypeScript directly with `node file.ts` (Node type stripping, no build step), so they must use erasable syntax only.
- **App:** React 19, Vite 8 (root `app/`, base `/meteo/`, output `dist/`), Tailwind CSS 4 (`@tailwindcss/vite`), Konsta UI 5 for iOS/Android sheets, `vite-plugin-pwa` (Workbox service worker, auto update).
- **Pipeline:** Node built-ins (`fetch`, `node:fs`, `node:zlib`, `node:util` `parseArgs`) and `saxes` for streaming XML parsing. No other runtime dependencies.
- **Language:** TypeScript 7, `strict`, `noUncheckedIndexedAccess`, `erasableSyntaxOnly` (no `enum`, `namespace`, parameter properties), `verbatimModuleSyntax` (`import type`), local imports with their `.ts`/`.tsx` extension. One `tsconfig.json` covers app, shared, pipeline and tools.
- **Lint/format:** Biome 2 (recommended rules, 2 spaces, 120 columns, single quotes, arrow parens only when needed, organised imports). Biome ignores `*.md`, `.kiro`, `app/public`, `pipeline/fixtures` and `tools/*.cjs`.
- **Tests:** Vitest 5, node environment by default; hook (`renderHook`) and component tests use `happy-dom` and `@testing-library/react`.
- **CI/hosting:** GitHub Actions (`.github/workflows/deploy.yml`, cron `3-59/10 * * * *`) and GitHub Pages. Pipeline state (ETags, last good XML bodies, deployed hash) lives in `.cache/` locally and in the Actions cache in CI.

## Commands

```sh
pnpm install
pnpm pipeline --fixtures  # build data from pipeline/fixtures, shifted to today (no network)
pnpm pipeline             # live DHMZ + air-quality data into app/public/data
pnpm dev                  # http://localhost:5173/meteo/
pnpm dev:https            # HTTPS dev server (needed for geolocation on the iPhone; see README)
pnpm build && pnpm preview
pnpm fixtures             # capture live feeds as new fixtures
```

Checks to run before finishing a change (CI runs lint, typecheck and test on push):

```sh
pnpm format && pnpm lint  # Biome
pnpm typecheck            # tsc --noEmit
pnpm test                 # Vitest: shared, pipeline and app
pnpm build && pnpm size   # main JS bundle budget: 85 KB gzipped
```

## Technical rules

- Browser code fetches only the app's own origin; the build ships a CSP (`connect-src 'self'`, images also from `https://vrijeme.hr` for the radar GIF). No inline scripts, no `eval`.
- Deployed file paths use `import.meta.env.BASE_URL`, never a hard-coded `/meteo/` or leading `/`.
- No Node APIs in `app/src/`; no secrets anywhere in the app.
- JSON written by the pipeline is versioned (`v: 1`) and typed in `shared/types.ts`. Change both sides together and bump the version when a shape changes.
- The pipeline keeps the last good copy of every feed and only fails when the 7-day forecast is unavailable. External calls go through injected deps (`fetch`, `sleep`, `now`) so they can be tested.
- Heavy screens (Croatia page, sheets, charts) load lazily through `lazyChunk` (`components/lazy.ts`) to stay under the bundle budget. Code only a lazy chunk uses lives in its own module (`lib/day.ts`, `lib/gauge.ts`), so it stays out of the main bundle.
- No chart, state or date libraries: charts are hand-written SVG, state uses small stores on `useSyncExternalStore` (read with selectors), and Zagreb time is handled in `shared/zagreb-time.ts`.
- React 19 features in use: `ref` as a prop, `useEffectEvent` for gesture and key handlers, `useTransition` with an async action (pull to refresh), `useDeferredValue` (search), callback refs with cleanup (`useWidth`).
- React code rules (layers, connected vs presentational components, hooks, performance) are in `react-code.md`; DHMZ feed details are in `meteo-data.md`.
- Markdown files are reformatted by the IDE's Prettier on save. Wrap ts/tsx examples in `<!-- prettier-ignore-start -->` / `<!-- prettier-ignore-end -->` to keep Biome style.
