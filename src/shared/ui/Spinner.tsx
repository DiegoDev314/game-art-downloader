import spinner from './icons/spinner.svg?raw';
import styles from './Spinner.module.css';
import {createSvgIcon} from './svgAsset.tsx';

const SpinnerIcon = createSvgIcon(spinner);

/** Small indeterminate activity indicator. Decorative: pair it with visible or live text. */
export function Spinner({size = 18}: { readonly size?: number }) {
	return <SpinnerIcon className={styles.spinner} width={size} height={size}/>;
}
