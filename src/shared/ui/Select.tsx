import type { ComponentPropsWithRef } from 'react';
import { classNames } from './classNames.ts';
import { IconChevronDown } from './icons.tsx';
import styles from './Select.module.css';

/** Props of {@link Select}. */
export interface SelectProps extends Omit<ComponentPropsWithRef<'select'>, 'size'> {
  /** `md` matches the medium buttons, `sm` the small ones. */
  readonly size?: 'md' | 'sm';
}

/**
 * Drop-down list with the look of the app's buttons. It stays a native `<select>`, so it keeps
 * the keyboard support, the screen-reader behaviour and the option list of each platform; only
 * the closed control is styled (border, background, chevron, hover and focus).
 */
export function Select({ size = 'sm', className, children, ...rest }: SelectProps) {
  return (
    <span className={classNames(styles.wrapper, styles[size], className)}>
      <select className={styles.select} {...rest}>
        {children}
      </select>
      <IconChevronDown className={styles.chevron} width={16} height={16} aria-hidden="true" />
    </span>
  );
}
