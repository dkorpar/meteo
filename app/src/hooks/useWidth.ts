import { useCallback, useState } from 'react';

/**
 * Callback ref and the width of its element, updated on resize; `fallback` until measured.
 * A callback ref measures an element that mounts after the hook's first render.
 */
export function useWidth(fallback: number) {
  const [width, setWidth] = useState(fallback);
  // Stable, so React doesn't detach and re-attach the observer on every render
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const read = () => {
      if (el.clientWidth) setWidth(el.clientWidth);
    };
    read();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}
