// Gesture hook (design §5.5). Touch events for touch input, because the browser cancels
// pointer events once it starts its own vertical scroll; pointer events for the mouse.
import { type RefObject, useEffect, useEffectEvent } from 'react';

export interface Drag {
  dx: number;
  dy: number;
  /** Locked after 8 px of movement */
  axis: 'x' | 'y' | null;
  target: Element | null;
}

/** 'claim' = this gesture is ours (preventDefault), 'ignore' = let the browser have it */
export type MoveResult = 'claim' | 'ignore' | undefined;

export interface DragHandlers {
  start?: (d: Drag) => boolean | undefined;
  move: (d: Drag) => MoveResult;
  end: (d: Drag) => void;
}

const LOCK = 8;

function attachDrag(el: HTMLElement, h: DragHandlers): () => void {
  let x0 = 0;
  let y0 = 0;
  let drag: Drag | null = null;
  let claimed = false;
  let suppressClick = false;

  const begin = (x: number, y: number, target: EventTarget | null) => {
    x0 = x;
    y0 = y;
    claimed = false;
    // iOS fires no click after a moved touch, so a leftover flag must not eat the next tap
    suppressClick = false;
    drag = { dx: 0, dy: 0, axis: null, target: target instanceof Element ? target : null };
    if (h.start?.(drag) === false) drag = null;
  };
  const update = (x: number, y: number): boolean => {
    if (!drag) return false;
    drag.dx = x - x0;
    drag.dy = y - y0;
    if (!drag.axis) {
      if (Math.abs(drag.dx) < LOCK && Math.abs(drag.dy) < LOCK) return false;
      drag.axis = Math.abs(drag.dx) > Math.abs(drag.dy) ? 'x' : 'y';
    }
    const result = h.move(drag);
    if (result === 'ignore') {
      drag = null;
      return false;
    }
    if (result === 'claim') claimed = true;
    return claimed;
  };
  const finish = () => {
    if (drag?.axis) {
      suppressClick = true;
      h.end(drag);
    }
    drag = null;
  };

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    if (e.touches.length === 1 && t) begin(t.clientX, t.clientY, e.target);
    else drag = null;
  };
  const onTouchMove = (e: TouchEvent) => {
    const t = e.touches[0];
    if (t && update(t.clientX, t.clientY) && e.cancelable) e.preventDefault();
  };
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    begin(e.clientX, e.clientY, e.target);
    const move = (ev: PointerEvent) => update(ev.clientX, ev.clientY);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      finish();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  // A drag must not also count as a tap on whatever is under the finger
  const onClick = (e: MouseEvent) => {
    if (!suppressClick) return;
    suppressClick = false;
    e.stopPropagation();
    e.preventDefault();
  };
  el.addEventListener('touchstart', onTouchStart, { passive: true });
  // Not passive: a claimed drag calls preventDefault to stop the page from scrolling
  el.addEventListener('touchmove', onTouchMove, { passive: false });
  el.addEventListener('touchend', finish, { passive: true });
  el.addEventListener('touchcancel', finish, { passive: true });
  el.addEventListener('pointerdown', onPointerDown);
  el.addEventListener('click', onClick, true);
  return () => {
    el.removeEventListener('touchstart', onTouchStart);
    el.removeEventListener('touchmove', onTouchMove);
    el.removeEventListener('touchend', finish);
    el.removeEventListener('touchcancel', finish);
    el.removeEventListener('pointerdown', onPointerDown);
    el.removeEventListener('click', onClick, true);
  };
}

/** Drag handling on `ref`'s element; the handlers always see the latest render's values. */
export function useDrag(ref: RefObject<HTMLElement | null>, handlers: DragHandlers, enabled = true): void {
  const start = useEffectEvent((d: Drag) => handlers.start?.(d));
  const move = useEffectEvent((d: Drag) => handlers.move(d));
  const end = useEffectEvent((d: Drag) => handlers.end(d));
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    return attachDrag(el, { start, move, end });
  }, [ref, enabled]);
}
