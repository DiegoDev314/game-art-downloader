import { useId, useState, type SubmitEvent } from 'react';
import { useServices } from '../../app/useServices.ts';
import { useLocale } from '../../i18n/useLocale.ts';
import { useTranslation } from '../../i18n/useTranslation.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { Spinner } from '../../shared/ui/Spinner.tsx';
import styles from './SearchPanel.module.css';

/** Props of {@link SearchPanel}. */
export interface SearchPanelProps {
  /** Called with the text of the search box when the user starts a search. */
  readonly onSearch: (input: string) => void;
  /** Called when the user cancels the running search. */
  readonly onCancel: () => void;
  /** Host being searched, or `null` when no search is running. */
  readonly searchingHost: string | null;
  /** Text of the search box when the page opens, e.g. the page of a shared link. */
  readonly initialValue?: string;
}

/**
 * Hero of the page: what the tool does and the search box, which is the main interaction.
 * The list of supported sites and the example come from the registered providers.
 */
export function SearchPanel({ onSearch, onCancel, searchingHost, initialValue = '' }: SearchPanelProps) {
  const { providers } = useServices();
  const { locale } = useLocale();
  const { t, intl } = useTranslation();
  const [value, setValue] = useState(initialValue);
  const titleId = useId();
  const inputId = useId();
  const statusId = useId();
  const isSearching = searchingHost !== null;

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (value.trim() !== '') onSearch(value);
  };

  const tryExample = () => {
    const example = providers[0]?.exampleUrl(locale);
    if (!example) return;
    setValue(example);
    onSearch(example);
  };

  const siteNames = intl.formatList(
    providers.map(({ displayName }) => displayName),
    { type: 'conjunction' },
  );

  return (
    <section className={styles.panel} aria-labelledby={titleId}>
      <h1 id={titleId} className={styles.title}>
        {t('hero.title')}
      </h1>
      <p className={styles.lead}>{t('hero.lead')}</p>

      <form className={styles.form} role="search" noValidate onSubmit={submit}>
        <label htmlFor={inputId} className={styles.label}>
          {t('search.label')}
        </label>
        <div className={styles.row}>
          <input
            id={inputId}
            className={styles.input}
            type="text"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
            placeholder={t('search.placeholder')}
            aria-describedby={statusId}
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
          <div className={styles.actions}>
            {isSearching && (
              <Button variant="secondary" onClick={onCancel}>
                {t('search.cancel')}
              </Button>
            )}
            <Button
              type="submit"
              variant="primary"
              disabled={isSearching || value.trim() === ''}
              icon={isSearching ? <Spinner /> : undefined}
            >
              {t('search.submit')}
            </Button>
          </div>
        </div>
        <p className={styles.hint}>
          {t('search.supportedSites', { sites: siteNames })}{' '}
          <button type="button" className={styles.example} onClick={tryExample} disabled={isSearching}>
            {t('search.tryExample')}
          </button>
        </p>
        <p id={statusId} className={styles.status} aria-live="polite">
          {isSearching ? t('search.searching', { host: searchingHost }) : ''}
        </p>
      </form>
    </section>
  );
}
