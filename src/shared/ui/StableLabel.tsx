import styles from './StableLabel.module.css';

/** Props of {@link StableLabel}. */
export interface StableLabelProps {
  /** Text shown now. */
  readonly text: string;
  /** Every text the element can show (the current one may be included). */
  readonly variants: readonly string[];
}

/**
 * Text that takes the width of its longest variant, so a button that changes its label (for
 * example "Select all" and "Deselect all") never moves the elements next to it. The other
 * variants are laid out in the same place but hidden, also from assistive technologies.
 */
export function StableLabel({ text, variants }: StableLabelProps) {
  return (
    <span className={styles.stack}>
      <span className={styles.layer}>{text}</span>
      {variants
        .filter((variant) => variant !== text)
        .map((variant) => (
          <span key={variant} className={`${styles.layer} ${styles.ghost}`} aria-hidden="true">
            {variant}
          </span>
        ))}
    </span>
  );
}
