import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react';
import { attachDrag } from '../lib/drag.ts';

interface Props {
  id: string;
  label: string;
  open: boolean;
  onClose: () => void;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

const CLOSE_AT = 80;

/** Bottom sheet; drag the header area down to close. */
export function Sheet({ id, label, open, onClose, className, style, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return attachDrag(el, {
      // Only from the grab handle and header, so the list inside still scrolls
      start: d => !!d.target?.closest('.grab, .panel-head, .dsum, .dnote'),
      move: d => {
        if (d.axis !== 'y' || d.dy <= 0) return 'ignore';
        el.style.transition = 'none';
        el.style.transform = `translateY(${d.dy}px)`;
        return 'claim';
      },
      end: d => {
        el.style.transition = '';
        el.style.transform = '';
        if (d.dy > CLOSE_AT) close.current();
      },
    });
  }, []);

  return (
    <div
      ref={ref}
      id={id}
      className={`sheet${open ? ' open' : ''} ${className ?? ''}`}
      style={style}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      aria-hidden={!open}
      inert={!open}
    >
      <div className="grab" />
      {children}
    </div>
  );
}
