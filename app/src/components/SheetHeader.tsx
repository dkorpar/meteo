import { Link } from 'konsta/react';

interface Props {
  title: string;
  action: string;
  onAction: () => void;
  /** Use the text colour instead of the platform accent (sheets on a weather background) */
  plain?: boolean;
}

const PLAIN = { textIos: 'text-current', textMaterial: 'text-current' };

/** Sheet title with a Done/Cancel action; also a grab area */
export function SheetHeader({ title, action, onAction, plain = false }: Props) {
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
