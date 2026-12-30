import { useRef } from 'react';
import { useDrag } from './useDrag.ts';

const CLOSE_AT = 80;

/** Ref for a bottom sheet: dragging its grab handle or header down past 80 px calls `onClose`. */
export function useSheetDrag(onClose: () => void) {
  const ref = useRef<HTMLElement>(null);
  useDrag(ref, {
    // Only from the grab areas, so the list inside still scrolls
    start: d => !!d.target?.closest('[data-grab]'),
    move: d => {
      const el = ref.current;
      if (!el || d.axis !== 'y' || d.dy <= 0) return 'ignore';
      el.style.transition = 'none';
      el.style.transform = `translateY(${d.dy}px)`;
      return 'claim';
    },
    end: d => {
      const el = ref.current;
      if (!el) return;
      el.style.transition = '';
      el.style.transform = '';
      if (d.dy > CLOSE_AT) onClose();
    },
  });
  return ref;
}
