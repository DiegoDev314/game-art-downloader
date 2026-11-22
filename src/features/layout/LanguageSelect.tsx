import { useId } from 'react';
import { isSupportedLocale } from '../../i18n/locales.ts';
import { useLocale } from '../../i18n/useLocale.ts';
import { useTranslation } from '../../i18n/useTranslation.ts';
import { IconGlobe } from '../../shared/ui/icons.tsx';
import { Select } from '../../shared/ui/Select.tsx';
import styles from './LanguageSelect.module.css';

/**
 * Language picker. A native `<select>` keeps it accessible and familiar on every device;
 * each option is written in its own language and tagged with `lang` for correct rendering.
 */
export function LanguageSelect() {
  const { locale, locales, setLocale, isSwitching } = useLocale();
  const { t } = useTranslation();
  const id = useId();

  return (
    <div className={styles.wrapper}>
      <label htmlFor={id} className={styles.label}>
        <IconGlobe />
        <span className="visually-hidden">{t('language.label')}</span>
      </label>
      <Select
        id={id}
        className={styles.select}
        value={locale}
        aria-busy={isSwitching}
        onChange={(event) => {
          if (isSupportedLocale(event.target.value)) setLocale(event.target.value);
        }}
      >
        {locales.map(({ code, nativeName }) => (
          <option key={code} value={code} lang={code}>
            {nativeName}
          </option>
        ))}
      </Select>
    </div>
  );
}
