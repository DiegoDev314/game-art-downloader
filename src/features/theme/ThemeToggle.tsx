import {useTranslation} from '../../i18n/useTranslation.ts';
import {Button} from '../../shared/ui/Button.tsx';
import {IconMoon, IconSun} from '../../shared/ui/icons.tsx';
import {useTheme} from './useTheme.ts';

/**
 * Switches between the light and the dark theme. The icon shows the theme that the button
 * switches to (a moon in the light theme, a sun in the dark one).
 */
export function ThemeToggle() {
	const {theme, toggle} = useTheme();
	const {t} = useTranslation();
	const label = theme === 'dark' ? t('theme.useLight') : t('theme.useDark');
	return <Button variant="ghost" icon={theme === 'dark' ? <IconSun/> : <IconMoon/>} aria-label={label} title={label} onClick={toggle}/>;
}
