// Lazy components for chunks kept out of the main bundle.
import { type ComponentType, lazy } from 'react';

/** React.lazy that reloads once when a chunk fails: after a deploy the old chunks are gone. */
export const lazyChunk = (load: () => Promise<{ default: ComponentType }>) =>
  lazy<ComponentType>(() =>
    load().catch(() => {
      if (!sessionStorage.getItem('meteo.reloaded')) {
        sessionStorage.setItem('meteo.reloaded', '1');
        location.reload();
      }
      return { default: () => null };
    }),
  );
