import styles from './ProgressBar.module.css';

/** Props of {@link ProgressBar}. */
export interface ProgressBarProps {
  /** Accessible name of the progress bar. */
  readonly label: string;
  /** Completed amount; omit it for an indeterminate bar. */
  readonly value?: number;
  /** Total amount. */
  readonly max: number;
}

/** Accessible progress bar (`role="progressbar"`), determinate or indeterminate. */
export function ProgressBar({ label, value, max }: ProgressBarProps) {
  const isDeterminate = value !== undefined && max > 0;
  const percentage = isDeterminate ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      className={styles.track}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={isDeterminate ? max : undefined}
      aria-valuenow={isDeterminate ? value : undefined}
    >
      <div
        className={isDeterminate ? styles.fill : styles.indeterminate}
        style={isDeterminate ? { inlineSize: `${percentage}%` } : undefined}
      />
    </div>
  );
}
