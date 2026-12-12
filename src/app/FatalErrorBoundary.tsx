import {Component, type ErrorInfo, type ReactNode} from 'react';
import {fatalErrorTexts} from '../i18n/fatalErrorTexts.ts';
import {Button} from '../shared/ui/Button.tsx';
import styles from './FatalErrorBoundary.module.css';

/** Props of {@link FatalErrorBoundary}. */
export interface FatalErrorBoundaryProps {
	readonly children: ReactNode;
}

interface FatalErrorBoundaryState {
	readonly failed: boolean;
}

/**
 * Last line of defence of the interface: an error that a component throws while it renders (or
 * the failure to load the catalogue of the default language) replaces the page with a short
 * message and a button that reloads it, instead of a blank page.
 *
 * It must work without the catalogues and without the services, so its texts come from
 * {@link fatalErrorTexts}, in the language of the page or of the browser. Errors of event handlers
 * and of asynchronous work do not reach it: those are handled where they happen.
 */
export class FatalErrorBoundary extends Component<FatalErrorBoundaryProps, FatalErrorBoundaryState> {
	override state: FatalErrorBoundaryState = {failed: false};

	static getDerivedStateFromError(): FatalErrorBoundaryState {
		return {failed: true};
	}

	override componentDidCatch(error: unknown, info: ErrorInfo): void {
		console.error('The interface stopped on an unexpected error.', error, info.componentStack);
	}

	override render(): ReactNode {
		if (!this.state.failed) return this.props.children;
		return <FatalErrorPage/>;
	}
}

/** The page shown instead of the interface. */
function FatalErrorPage() {
	const {title, body, reload} = fatalErrorTexts([document.documentElement.lang, ...navigator.languages]);
	return (
		<main className={styles.page}>
			<div className={styles.panel} role="alert">
				<h1 className={styles.title}>{title}</h1>
				<p className={styles.body}>{body}</p>
				<Button variant="primary" onClick={() => globalThis.location.reload()}>{reload}</Button>
			</div>
		</main>
	);
}
