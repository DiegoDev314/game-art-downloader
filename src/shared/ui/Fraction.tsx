import type { CSSProperties } from 'react';
import { classNames } from './classNames.ts';
import styles from './Fraction.module.css';

/** Props of {@link Fraction}. */
export interface FractionProps {
  /** Translated text, e.g. `3/12`. */
  readonly text: string;
  /** Largest value the numerator can reach: it sets the width that is reserved. */
  readonly total: number;
  readonly className?: string;
  readonly title?: string;
}

/**
 * A count such as "3/12" that keeps the same width while the first number changes, so selecting
 * images never moves the elements next to it. The width fits "total/total".
 */
export function Fraction({ text, total, className, title }: FractionProps) {
  const digits = String(Math.max(0, Math.trunc(total))).length;
  return (
    <span className={classNames(styles.fraction, className)} style={{ '--digits': digits } as CSSProperties} title={title}>
      {text}
    </span>
  );
}
