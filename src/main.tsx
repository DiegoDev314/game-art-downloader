import '@fontsource-variable/unbounded';
import './styles/global.css';

import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {App} from './app/App.tsx';
import {FatalErrorBoundary} from './app/FatalErrorBoundary.tsx';
import {createAppServices} from './app/compositionRoot.ts';
import {ServicesContext} from './app/servicesContext.ts';
import {NotificationsProvider} from './features/notifications/NotificationsProvider.tsx';
import {PreferencesProvider} from './features/preferences/PreferencesProvider.tsx';
import {I18nProvider} from './i18n/I18nProvider.tsx';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element');

const services = createAppServices();

createRoot(container).render(
	<StrictMode>
		<FatalErrorBoundary>
			<ServicesContext value={services}>
				<I18nProvider>
					<PreferencesProvider>
						<NotificationsProvider>
							<App/>
						</NotificationsProvider>
					</PreferencesProvider>
				</I18nProvider>
			</ServicesContext>
		</FatalErrorBoundary>
	</StrictMode>,
);
