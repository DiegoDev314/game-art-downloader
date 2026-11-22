import { useEffect, useRef, type ReactNode } from 'react';
import { classNames } from './classNames.ts';
import { IconCheck, IconMinus } from './icons.tsx';
import styles from './SelectAllCheckbox.module.css';

/** Props of {@link SelectAllCheckbox}. */
export interface SelectAllCheckboxProps {
  /** Number of items of the group that are selected. */
  readonly selected: number;
  /** Number of items of the group. */
  readonly total: number;
  /** Accessible name, e.g. "Select all the covers". With visible `children`, it is the tooltip only. */
  readonly label: string;
  /** Visible text next to the mark, e.g. "Game 33/33"; it then names the checkbox too. */
  readonly children?: ReactNode;
  /** Selects (`true`) or deselects (`false`) every item of the group. */
  readonly onChange: (selectAll: boolean) => void;
  readonly className?: string;
}

/**
 * Checkbox that selects a whole group, drawn like the check mark of each image: checked when
 * every item is selected, empty when none is, and with a dash when only some are (the "mixed"
 * state of most applications). A click selects everything, unless everything already is.
 * It is a real checkbox, so assistive technologies announce the mixed state too.
 */
export function SelectAllCheckbox({ selected, total, label, onChange, className, children }: SelectAllCheckboxProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const isAll = total > 0 && selected >= total;
  const isMixed = selected > 0 && !isAll;

  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = isMixed;
  }, [isMixed]);

  return (
    <label className={classNames(styles.box, children !== undefined && styles.withText, className)} title={label}>
      <input
        ref={inputRef}
        className="visually-hidden"
        type="checkbox"
        checked={isAll}
        disabled={total === 0}
        aria-label={children === undefined ? label : undefined}
        onChange={() => onChange(!isAll)}
      />
      <span className={classNames(styles.mark, (isAll || isMixed) && styles.filled)} aria-hidden="true">
        {isAll && <IconCheck width={14} height={14} strokeWidth={3} />}
        {isMixed && <IconMinus width={14} height={14} strokeWidth={3} />}
      </span>
      {children}
    </label>
  );
}
