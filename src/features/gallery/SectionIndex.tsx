import { useId } from 'react';
import { useTranslation } from '../../i18n/useTranslation.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { classNames } from '../../shared/ui/classNames.ts';
import { Fraction } from '../../shared/ui/Fraction.tsx';
import { IconClose, IconList } from '../../shared/ui/icons.tsx';
import styles from './SectionIndex.module.css';
import type { GallerySection } from './sections.ts';
import type { Selection } from './selection.ts';

/** Results need at least this many sections before the index is worth showing. */
export const INDEX_MIN_SECTIONS = 6;

/** Props of {@link SectionIndex}. */
export interface SectionIndexProps {
  readonly sections: readonly GallerySection[];
  readonly selected: Selection;
  /** Whether the list is shown; when folded, only a floating icon remains. */
  readonly isOpen: boolean;
  /** `floating` shows the open list over the page (narrow screens); `docked` beside the gallery. */
  readonly placement: 'docked' | 'floating';
  readonly onToggleOpen: () => void;
  /** Unfolds a section and scrolls to it. */
  readonly onJump: (sectionKey: string) => void;
}

/**
 * Table of contents of a long result: the categories of the game, then the add-ons, each one
 * with its selected and total counts. Folded, it is a small floating icon at the edge of the
 * window; open, it sits beside the gallery on wide screens and over it on narrow ones.
 */
export function SectionIndex({ sections, selected, isOpen, placement, onToggleOpen, onJump }: SectionIndexProps) {
  const { t, intl } = useTranslation();
  const listId = useId();
  const count = intl.formatNumber(sections.length);

  if (!isOpen) {
    return (
      <button
        type="button"
        className={styles.fab}
        aria-expanded={false}
        aria-controls={listId}
        aria-label={t('index.open', { count })}
        title={t('index.open', { count })}
        onClick={onToggleOpen}
      >
        <IconList width={20} height={20} />
        <span className={styles.fabCount} aria-hidden="true">
          {count}
        </span>
      </button>
    );
  }

  const gameSections = sections.filter(({ addOn }) => !addOn);
  const addOnSections = sections.filter(({ addOn }) => addOn);
  const renderGroup = (group: readonly GallerySection[], heading: string) =>
    group.length > 0 && (
      <li className={styles.group}>
        <p className={styles.groupHeading}>{heading}</p>
        <ul className={styles.list}>
          {group.map((section) => {
            const selectedCount = section.assets.filter(({ id }) => selected.has(id)).length;
            const name = section.addOn ? section.addOn.name : t(`category.${section.category ?? 'other'}`);
            return (
              <li key={section.key}>
                <button type="button" className={styles.entry} onClick={() => onJump(section.key)} title={name}>
                  <span className={styles.name}>{name}</span>
                  <Fraction
                    className={classNames(styles.count, selectedCount > 0 && styles.countActive)}
                    text={t('section.selectedFraction', { selected: selectedCount, total: section.assets.length })}
                    total={section.assets.length}
                  />
                </button>
              </li>
            );
          })}
        </ul>
      </li>
    );

  return (
    <nav className={classNames(styles.index, placement === 'floating' && styles.floating)} aria-label={t('index.label')}>
      <div className={styles.header}>
        <IconList width={18} height={18} />
        <p className={styles.title}>{t('index.title', { count })}</p>
        <Button
          variant="ghost"
          size="sm"
          icon={<IconClose width={16} height={16} />}
          aria-expanded={true}
          aria-controls={listId}
          aria-label={t('index.close')}
          title={t('index.close')}
          onClick={onToggleOpen}
        />
      </div>
      <ul id={listId} className={styles.groups}>
        {renderGroup(gameSections, t('index.game'))}
        {renderGroup(addOnSections, t('index.addOns'))}
      </ul>
    </nav>
  );
}
