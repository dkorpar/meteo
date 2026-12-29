// Gesture helper (design §5.5). Touch events for touch input, because the browser cancels
// pointer events once it starts its own vertical scroll; pointer events for the mouse.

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

export function attachDrag(el: HTMLElement, h: DragHandlers): () => void {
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
  el.addEventListener('touchmove', onTouchMove, { passive: false });
  el.addEventListener('touchend', finish);
  el.addEventListener('touchcancel', finish);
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
