import { registerSW } from 'virtual:pwa-register';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { startApp } from './state/app.ts';
import { codeOf, pagesOf, places } from './state/places.ts';
import { hydrate } from './state/weather.ts';
import './global.css';

// Cached weather first, so the first paint has data
const p = places.get();
hydrate(pagesOf(p).map(k => codeOf(p, k)));

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

startApp();

// Konsta stays out of the main bundle; the Croatia chunks load once the launch has settled
setTimeout(() => {
  const preload = () => {
    import('./components/CroatiaTab.tsx').catch(() => {});
    import('./components/CroatiaPage.tsx').catch(() => {});
  };
  // Safari has no requestIdleCallback
  if (typeof requestIdleCallback === 'function') requestIdleCallback(preload);
  else preload();
}, 1500);

if (import.meta.env.PROD) registerSW({ immediate: true });
