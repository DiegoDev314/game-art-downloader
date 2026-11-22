import type {ComponentPropsWithRef, ReactNode} from 'react';
import styles from './Button.module.css';
import {classNames} from './classNames.ts';

/** Props of {@link Button}. */
export interface ButtonProps extends ComponentPropsWithRef<'button'> {
	/** `primary` for the main action of a view, `secondary` for the rest, `ghost` for low emphasis. */
	readonly variant?: 'primary' | 'secondary' | 'ghost';
	readonly size?: 'md' | 'sm';
	/** Icon shown before the label. Icon-only buttons must have an `aria-label`. */
	readonly icon?: ReactNode;
}

/** Button with the app's visual variants. Defaults to `type="button"` to avoid accidental submits. */
export function Button({
	                       variant = 'secondary',
	                       size = 'md',
	                       icon,
	                       className,
	                       children,
	                       type = 'button',
	                       ...rest
                       }: ButtonProps) {
	return (
		<button
			type={type}
			className={classNames(styles.button, styles[variant], styles[size], !children && styles.iconOnly, className)}
			{...rest}
		>
			{icon}
			{children}
		</button>
	);
}
