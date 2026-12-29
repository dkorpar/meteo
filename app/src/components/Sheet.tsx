import { Sheet as KonstaSheet, Link } from 'konsta/react';
import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react';
import { cx } from '../lib/cx.ts';
import { attachDrag } from '../lib/drag.ts';

interface Props {
  id: string;
  label: string;
  open: boolean;
  onClose: () => void;
  className?: string;
  style?: CSSProperties;
  /** Background classes per platform; defaults to Konsta's surface colours */
  colors?: { bgIos: string; bgMaterial: string };
  children: ReactNode;
}

const CLOSE_AT = 80;

/** Konsta bottom sheet (iOS or Material look); drag the grab handle or header down to close. */
export function Sheet({ id, label, open, onClose, className, style, colors, children }: Props) {
  const ref = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return attachDrag(el, {
      // Only from the grab areas, so the list inside still scrolls
      start: d => !!d.target?.closest('[data-grab]'),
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
    <KonstaSheet
      ref={ref}
      id={id}
      opened={open}
      onBackdropClick={onClose}
      colors={colors}
      className={cx('px-5', className)}
      style={style}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      aria-hidden={!open}
      inert={!open}
    >
      <div data-grab className="mx-auto mt-2.5 mb-3.5 h-[5px] w-[38px] rounded-full bg-current opacity-20" />
      {children}
    </KonstaSheet>
  );
}

interface HeaderProps {
  title: string;
  action: string;
  onAction: () => void;
  /** Use the text colour instead of the platform accent (sheets on a weather background) */
  plain?: boolean;
}

const PLAIN = { textIos: 'text-current', textMaterial: 'text-current' };

export function SheetHeader({ title, action, onAction, plain = false }: HeaderProps) {
  return (
    <div data-grab className="mb-4 flex items-center justify-between">
      <h2 className="font-bold text-[22px]">{title}</h2>
      <Link
        component="button"
        type="button"
        className="font-semibold"
        colors={plain ? PLAIN : undefined}
        onClick={onAction}
      >
        {action}
      </Link>
    </div>
  );
}
