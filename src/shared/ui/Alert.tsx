import type { ReactNode } from 'react';
import styles from './Alert.module.css';

/** Props of {@link Alert}. */
export interface AlertProps {
  readonly title: string;
  readonly children: ReactNode;
}

/** Inline error message, announced to assistive technologies as soon as it appears. */
export function Alert({ title, children }: AlertProps) {
  return (
    <div className={styles.alert} role="alert">
      <p className={styles.title}>{title}</p>
      <p className={styles.body}>{children}</p>
    </div>
  );
}
