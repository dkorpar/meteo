import { registerSW } from 'virtual:pwa-register';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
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

if (import.meta.env.PROD) registerSW({ immediate: true });
