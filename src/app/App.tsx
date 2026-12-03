import {useEffect, useState} from 'react';
import {describeError} from '../i18n/describeError.ts';
import {useTranslation} from '../i18n/useTranslation.ts';
import {Alert} from '../shared/ui/Alert.tsx';
import {EmptyState} from '../features/gallery/EmptyState.tsx';
import {ResultsView} from '../features/gallery/ResultsView.tsx';
import {AppFooter} from '../features/layout/AppFooter.tsx';
import {AppHeader} from '../features/layout/AppHeader.tsx';
import {Toaster} from '../features/notifications/Toaster.tsx';
import {SearchPanel} from '../features/search/SearchPanel.tsx';
import {readSharedPageUrl} from '../features/search/shareLink.ts';
import {useImageSearch} from '../features/search/useImageSearch.ts';
import styles from './App.module.css';

/**
 * Page layout: header, search, the current result (or an empty state) and footer.
 * A shared link (`?url=…`) starts its search as soon as the page opens.
 */
export function App() {
	const {state, search, cancel, searchLanguages, stopLanguages, setLanguagesVisible, searchOlderArt, stopOlderArt} = useImageSearch();
	const {t, translate} = useTranslation();
	const [sharedPageUrl] = useState(() => readSharedPageUrl());

	useEffect(() => {
		if (sharedPageUrl) search(sharedPageUrl);
	}, [sharedPageUrl, search]);

	return (
		<div className={styles.app}>
			<AppHeader/>
			<main className={styles.main}>
				<SearchPanel
					onSearch={search}
					onCancel={cancel}
					searchingHost={state.status === 'loading' ? state.host : null}
					initialValue={sharedPageUrl ?? ''}
				/>

				{state.status === 'error' &&
					<Alert title={t('error.title')}>{translate(describeError(state.error))}</Alert>
				}

				{state.status === 'success' ? (
					<ResultsView
						key={state.result.sourceUrl}
						result={state.result}
						related={state.related}
						onStopRelated={cancel}
						languages={state.languages}
						onSearchLanguages={searchLanguages}
						onStopLanguages={stopLanguages}
						onSetLanguagesVisible={setLanguagesVisible}
						older={state.older}
						onSearchOlderArt={searchOlderArt}
						onStopOlderArt={stopOlderArt}
					/>
				) : (
					<EmptyState isLoading={state.status === 'loading'}/>
				)}
			</main>
			<AppFooter/>
			<Toaster/>
		</div>
	);
}
