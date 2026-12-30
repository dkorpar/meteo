---
inclusion: fileMatch
fileMatchPattern: ["app/src/**/*.ts", "app/src/**/*.tsx"]
---

# Meteo app: how to write the React code

Rules for code in `app/src/` (React 19, Vite 8, TypeScript strict, Tailwind 4, Biome, Vitest). Design rules are in `project.md`; data rules in `meteo-data.md`. The app follows these rules (refactor of 30.12.2026); keep it that way in new and changed code.

The performance rules are adapted from Vercel's React best practices (https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices). Its server, SSR, hydration and Next.js rules don't apply: the app is a client-only static PWA.

## Layers

Dependencies point down only. A layer never imports from a layer above it.

| Folder        | Holds                                                               | May import                                                                    |
| ------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `components/` | Presentation: props in, JSX out                                     | `components/`, `lib/` (formatters, lookups, types), `hooks/` (connected only) |
| `hooks/`      | Business logic as custom hooks (`useXxx.ts`)                        | `hooks/`, `state/`, `lib/`, `shared/`                                         |
| `state/`      | Stores (`createStore`), their actions, fetch, storage, browser APIs | `state/`, `lib/`, `shared/`                                                   |
| `lib/`        | Pure functions: no React, no DOM, no I/O                            | `lib/`, `shared/`                                                             |
| `shared/`     | Types and code shared with the pipeline                             | `shared/`                                                                     |

Where things live:

- `state/app.ts` `startApp()`: the app lifecycle (geolocation, clock, 10-minute refresh, loading files of newly shown places). `main.tsx` calls it once.
- `state/locations.ts`: the static data store (location list and indexes, county outlines), loaded as lazy chunks; hooks read it through `hooks/useLocations.ts`.
- `state/media.ts`, `state/platform.ts`: browser facts (reduced motion, Konsta theme); hooks expose them (`useReducedMotion`, `usePlatform`).
- `lib/views.ts`, `lib/day.ts`, `lib/charts.ts`, `lib/gauge.ts`: the pure view data of each screen. Code used only by a lazy chunk (drawers) goes in its own module, so it doesn't end up in the main bundle with a module the main screen imports.
- `components/lazy.ts` `lazyChunk`: lazy components, defined at module scope of the component that renders them.

No barrel files (`index.ts` re-exports). Import from the file that defines the thing, so tree-shaking and lazy chunks keep working.

## Presentation (components)

- **Presentational components** take everything through props. They import no store, nothing from `state/` or `hooks/`, call no `fetch`, and don't touch `localStorage`, `document` or `window`.
  - Allowed React hooks: UI-local state nothing else needs (`useState` for a toggle or an input value), `useRef`, `useId`.
  - Allowed helpers: `cx`, formatters (`lib/format.ts`), lookups and constants that turn one value into text, colour or style (`LABEL`, `LEVEL`, `themeVars`, `categoryOf`, `stationTitle`, `CHART`), glyphs and icons. No work over lists.
  - Types of view data come from `lib/` (`LocationForecast`, `DayChartsModel`) or `shared/types.ts`, never from `hooks/`.
- **Connected components** (screens, drawers, sheets, list items with their own gestures such as `LocationCard`, `App`) call **one** feature hook and render presentational components with its result. No other logic: no calculations, no effects, no event wiring beyond passing the hook's callbacks (an inline `() => onSelect(i)` to bind a list index is fine).
- Presentational parts used by one connected component can stay private in its file; make them their own file when another component needs them (`TopBar`, `Credit`) or when they are large (`Forecast`).
- JSX only maps and branches over values it was given. A `.filter`, a date calculation or a unit conversion belongs in a hook or in `lib/`.
- One exported component per file, named like the file (`AlertCard.tsx` exports `AlertCard`). Named exports only; `lazyChunk` maps a named export to the `default` that `React.lazy` needs. `glyphs.tsx` is the one file of small SVG icons.
- Never define a component inside another component: it remounts on every render. Small private components go at module scope in the same file.
- Hoist constants to module scope: class maps, option lists, static JSX.
- Props: `interface Props` above the component, destructured in the signature. Callbacks are named `onXxx` (`onSelect`, `onClose`). Pass data, not stores.
- `ref` is a normal prop in React 19: no `forwardRef`. Gesture and measuring hooks create the ref and the view passes it on (`Sheet ref={sheetRef}`, `DayCharts ref={chartsRef}`).
- Keys are stable ids (slug, code, timestamp), never the array index of a list that can change.
- Conditionals on a number use a ternary or an explicit comparison, never `&&`: `{pop >= 10 ? <Rain pop={pop} /> : null}`. A temperature of `0` or a rain chance of `0` would otherwise render "0".
- Accessibility: a real `<button type="button">` for anything tappable, `aria-label` on icon-only buttons, `alt=""` / `aria-hidden` on decorative icons.

## Business logic (custom hooks)

- One feature hook per connected component, in `hooks/` and named after it, one hook per file: `MainScreen.tsx` uses `hooks/useMainScreen.ts`. Reusable building blocks live there too: `useDrag` (gestures), `useSheetDrag` (drag a sheet down to close), `usePageGestures` (swipe pages, pull to refresh), `useWidth`, `useReducedMotion`, `usePlatform`, `useLocations`.
- A feature hook reads stores, derives what the view needs and returns a **view model**: a plain object of ready-to-render values and `onXxx` callbacks. The presentational component declares its own `Props`; TypeScript checks the fit where the connected component passes the model (`<Forecast {...m.forecast} />`).
- Calculations go in pure `lib/` functions that the hook calls, so they're tested without React. The hook is glue: stores in, `lib/` calls, view model out.
- Split a hook that does independent jobs into smaller hooks, so each one reruns only for its own inputs.
- Writes go through the actions exported by `state/` (`select`, `addLocation`, `loadLocation`). Hooks and components never call `store.set` directly.

### Effects

- Derive during render. Don't copy props or store values into `useState`, and don't use an effect to compute state from other state.
- Effects only sync with something outside React (timers, listeners, `document`, the network). Every effect cleans up: clear timers, remove listeners, abort fetches with `AbortController`.
- A user action (tap, swipe, refresh) runs its side effect in the event handler. Don't model it as state plus an effect.
- One effect per external system; don't combine unrelated work with different dependencies in one effect.
- Dependencies are primitives (`slug`, `file.updated`), not objects or arrays created during render.
- Handlers that need the latest props inside a long-lived effect (gestures, listeners) use `useEffectEvent`, not a "latest values" ref. Never put the `useEffectEvent` function in a dependency array.
- App-wide one-time setup (hydrating the cache, starting the clock, registering the service worker) runs in `main.tsx` or a module-level function, not in a component's `useEffect(() => …, [])`: effects run twice in development and again on remount.

### Re-renders

- No `useMemo`, `useCallback` or `memo` by default. Add one for a measured slow render or when a stable identity is required (an effect dependency, a callback ref such as `useWidth`'s).
- Subscribe only to what you render: `useStore(store, select)` with a selector that returns a primitive or an existing reference (`useStore(weather, w => fileFor(w, code))`, `useStore(ui, u => isOpen(u, 'day'))`), or derive a coarser value. A selector that builds a new object or array re-renders on every store change.
- A value used only inside a callback is read on demand (`places.get()` in the handler), not subscribed to.
- Next state that depends on the previous one uses the updater form: `setOpen(o => !o)`, `store.set(s => …)`.
- Initial state that costs more than a literal is lazy: `useState(() => parse(input))`.
- Values that change on every frame (drag offset, pull distance) live in a ref and go to the DOM directly (one `style.transform` write, or a class toggle), not in state.
- Store updates are always synchronous: `useSyncExternalStore` can't defer them, so `startTransition` doesn't help a location switch (the slide animation even needs `flushSync`). Use transitions for React state, and `useTransition` with an async action for a pending hint instead of an own boolean (pull to refresh).
- The search field passes its query through `useDeferredValue`, so typing stays smooth while 323 locations filter.
- Panels that slide in with a CSS transition (Locations, the Croatia overlay, the sheets) stay mounted and are hidden with a transform plus `inert`, which keeps their state and DOM. Don't wrap them in `<Activity>`: its hidden mode is `display: none`, which breaks the slide. Use `<Activity mode={open ? 'visible' : 'hidden'}>` only for content that would otherwise unmount and is costly to rebuild.
- A component that must stay mounted after its first showing latches it during render (`if (open && !mounted) setMounted(true)`, see `useApp`), not in an effect.

## State (stores)

- Global state lives in small external stores (`state/store.ts`: `createStore` + `useStore` on `useSyncExternalStore`). No Context for global state, no state library.
- One store per concern (`places`, `weather`, `settings`, `ui`, `clock`). State is immutable: actions build new objects.
- Fetching, request de-duplication and localStorage caching stay in `state/`.
- Independent requests start together (`Promise.all`); never await one location file before requesting the next. Check cheap conditions (cache hit, request already in flight) before any `await`, and await a promise only where its value is needed.
- localStorage:
  - Access goes through `readJson` / `writeJson`, which never throw (private mode, quota, corrupt JSON).
  - Keys start with `meteo.`. Stored data carries a version (`v` field or key suffix); when its shape changes, bump the version and drop or migrate the old value.
  - Store only the fields the UI needs.
  - Read it once into the store at startup; never call `getItem` during render.
- One shared listener per global browser event (`matchMedia`, `visibilitychange`, `online`): a module-level subscription feeds a store or `useSyncExternalStore`, instead of one listener per component.

## Browser events

- Touch, wheel and scroll listeners are `{ passive: true }` unless they call `preventDefault()`. Swipe and pull-to-refresh need it; add a one-line comment saying why.
- Animate `transform` and `opacity` only. Animate a wrapper `<div>`, not the `<svg>` inside it.

## TypeScript

- `strict` and `noUncheckedIndexedAccess`: handle `undefined` from index access; don't silence it with `!`.
- `erasableSyntaxOnly`: no `enum`, `namespace` or constructor parameter properties. Use union types and `as const` objects.
- `verbatimModuleSyntax`: type-only imports use `import type` (or inline `type`).
- Import local files with their extension (`./format.ts`, `./Sheet.tsx`).
- No `any`. Parse unknown JSON at the boundary (`state/`) and check its version (`v === 1`).
- Data shapes come from `shared/types.ts`; don't redeclare them in the app.

## Plain JavaScript (mostly `lib/`)

- Repeated lookups use a `Map` or `Set` (by slug, code, EMMA_ID), not `.find` / `.includes` in a loop. Build indexes of static data (`locations.json`, `counties.json`) once at module scope.
- Arrays from stores are never mutated: `toSorted`, `toReversed`, `with`, spread.
- Min and max with one loop, not by sorting.
- On hot paths (chart points, the hourly strip, search), combine `filter` + `map` into one pass (`flatMap` or a loop).
- Return early instead of nesting.
- RegExps and `Intl` formatters are created once at module scope, not per call.
- Expensive pure results that repeat (normalised search names) are cached in a module-level `Map`.
- SVG coordinates (charts, county outlines) are rounded to 1 decimal.

## Vite

- Paths to deployed files use `import.meta.env.BASE_URL` (the site lives under `/meteo/`). Never hard-code `/meteo/` or a leading `/`.
- Files in `app/public/` (icons, data) are referenced by URL. Anything imported from `src/` is bundled with a hashed name.
- Code splitting:
  - Heavy or rarely used screens (Konsta, the Croatia page, charts) load with `import()` through `lazyChunk` and render inside `<Suspense>`.
  - The `import()` path is a string literal, so Vite can analyse and split it.
  - Preload a lazy chunk on intent (`onPointerDown` / `onFocus` of the button that opens it) or when the app is idle (`requestIdleCallback`, with a `setTimeout` fallback for Safari).
  - Keep the main bundle under the `pnpm size` budget (85 KB gzipped).
- Only `VITE_`-prefixed env vars reach the browser, and they are public. No secrets in the app.
- No Node APIs (`node:fs`, `process`) in `app/src/`.
- The build ships a CSP: no inline scripts, no `eval`, `fetch` only to the app's own origin (DHMZ has no CORS; the pipeline proxies it). External images only from `https://vrijeme.hr`.

## Styling

- Tailwind classes in JSX, joined with `cx` for conditionals. Theme colours come from the CSS variables set by `themeVars`; don't hard-code weather colours in components.
- Animations respect `prefers-reduced-motion`: hooks read `useReducedMotion` and pass it down (`WeatherIcon reduceMotion`); gesture hooks skip their transitions.
- Follow the Poster design rules in `project.md` (card radius and tints, font, icons).

## Tests

- `lib/` functions: plain Vitest tests (node environment) in `lib/*.test.ts`.
- Hooks: `renderHook` from `@testing-library/react` in `hooks/hooks.test.ts`, with the stores set to a known state before each test.
- Presentational components: render with props only, no stores.
- Connected components: `components/*.test.tsx` render them with the stores set, as integration tests of what a screen shows.
- Test files that render start with `// @vitest-environment happy-dom` and call `cleanup()` after each test.
- Assert what the user sees (text, roles, labels), not class names or internal state.

## Before finishing

Run these and fix what they report:

```sh
pnpm format && pnpm lint
pnpm typecheck
pnpm test
pnpm build && pnpm size
```

## Example

`warningsFor` is illustrative. Real pairs to copy: `LocationView.tsx` + `hooks/useLocationView.ts` + `Forecast.tsx` (connected + hook + presentational), `SettingsSheet.tsx` + `hooks/useSettingsSheet.ts` (sheet with `useSheetDrag`).

<!-- prettier-ignore-start -->
```ts
// hooks/useAlertCard.ts
import { warningsFor } from '../lib/warnings.ts';
import { useStore } from '../state/store.ts';
import { openLayer } from '../state/ui.ts';
import { weather } from '../state/weather.ts';

export function useAlertCard(county: string) {
  const { warnings } = useStore(weather);
  const top = warningsFor(warnings, county)[0];
  return top ? { level: top.level, title: top.event, onOpen: () => openLayer('croatia') } : null;
}
```

```tsx
// components/AlertCard.tsx (presentational)
import { cx } from '../lib/cx.ts';

const LEVEL_CLASS = { 2: 'bg-yellow-300', 3: 'bg-orange-400', 4: 'bg-red-500' } as const;

interface Props {
  level: 2 | 3 | 4;
  title: string;
  onOpen: () => void;
}

export function AlertCard({ level, title, onOpen }: Props) {
  return (
    <button type="button" className={cx('card', LEVEL_CLASS[level])} onClick={onOpen}>
      {title}
    </button>
  );
}
```
<!-- prettier-ignore-end -->
