import { describeError } from '../i18n/describeError.ts';
import { useTranslation } from '../i18n/useTranslation.ts';
import { Alert } from '../shared/ui/Alert.tsx';
import { EmptyState } from '../features/gallery/EmptyState.tsx';
import { ResultsView } from '../features/gallery/ResultsView.tsx';
import { AppFooter } from '../features/layout/AppFooter.tsx';
import { AppHeader } from '../features/layout/AppHeader.tsx';
import { Toaster } from '../features/notifications/Toaster.tsx';
import { SearchPanel } from '../features/search/SearchPanel.tsx';
import { useImageSearch } from '../features/search/useImageSearch.ts';
import styles from './App.module.css';

/** Page layout: header, search, the current result (or an empty state) and footer. */
export function App() {
  const { state, search, cancel } = useImageSearch();
  const { t, translate } = useTranslation();

  return (
    <div className={styles.app}>
      <AppHeader />
      <main className={styles.main}>
        <SearchPanel onSearch={search} onCancel={cancel} searchingHost={state.status === 'loading' ? state.host : null} />

        {state.status === 'error' && <Alert title={t('error.title')}>{translate(describeError(state.error))}</Alert>}

        {state.status === 'success' ? (
          <ResultsView key={state.result.sourceUrl} result={state.result} related={state.related} onStopRelated={cancel} />
        ) : (
          <EmptyState isLoading={state.status === 'loading'} />
        )}
      </main>
      <AppFooter />
      <Toaster />
    </div>
  );
}
