import { Sheet as KonstaSheet } from 'konsta/react';
import type { CSSProperties, ReactNode, Ref } from 'react';
import { cx } from '../lib/cx.ts';

interface Props {
  /** From useSheetDrag: dragging the grab areas down closes the sheet */
  ref: Ref<HTMLElement>;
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

/** Konsta bottom sheet (iOS or Material look) with a grab handle */
export function Sheet({ ref, id, label, open, onClose, className, style, colors, children }: Props) {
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
