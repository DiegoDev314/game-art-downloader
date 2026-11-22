import type { CSSProperties } from 'react';
import type { ImageCategory } from '../../core/domain/ImageAsset.ts';
import { useTranslation } from '../../i18n/useTranslation.ts';
import { classNames } from '../../shared/ui/classNames.ts';
import styles from './EmptyState.module.css';

/** Silhouettes of what a result looks like: shapes in real proportions, labelled by type. */
const GHOST_TILES: ReadonlyArray<{ readonly ratio: number; readonly category?: ImageCategory }> = [
  { ratio: 2 / 3, category: 'cover' },
  { ratio: 1 },
  { ratio: 16 / 9, category: 'screenshot' },
  { ratio: 16 / 9 },
  { ratio: 3.2, category: 'logo' },
];

/** Props of {@link EmptyState}. */
export interface EmptyStateProps {
  /** Animates the silhouettes while a search is running. */
  readonly isLoading?: boolean;
}

/** What the page shows before any result: a preview of the contact sheet to come. */
export function EmptyState({ isLoading = false }: EmptyStateProps) {
  const { t } = useTranslation();
  return (
    <section className={classNames(styles.empty, isLoading && styles.loading)} aria-busy={isLoading}>
      <ul className={styles.sheet} aria-hidden="true">
        {GHOST_TILES.map(({ ratio, category }, index) => (
          <li
            key={index}
            className={classNames(styles.ghost, category === 'logo' && styles.transparent)}
            style={{ '--ratio': ratio } as CSSProperties}
          >
            {category && <span className={styles.ghostLabel}>{t(`category.${category}`)}</span>}
          </li>
        ))}
      </ul>
      {!isLoading && (
        <div className={styles.text}>
          <h2 className={styles.title}>{t('empty.title')}</h2>
          <p className={styles.body}>{t('empty.body')}</p>
        </div>
      )}
    </section>
  );
}
