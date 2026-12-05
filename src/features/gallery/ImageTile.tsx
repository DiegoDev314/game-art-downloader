import {type CSSProperties, useRef, useState} from 'react';
import type {ImageAsset} from '../../core/domain/ImageAsset.ts';
import type {ImageDimensions} from '../../core/domain/ImageInspection.ts';
import {useTranslation} from '../../i18n/useTranslation.ts';
import {classNames} from '../../shared/ui/classNames.ts';
import {IconCheck, IconDownload, IconEnlarge, IconGlobe, IconHistory, IconLink} from '../../shared/ui/icons.tsx';
import {Spinner} from '../../shared/ui/Spinner.tsx';
import {clampAspectRatio, estimateAspectRatio} from './aspectRatio.ts';
import {DuplicateIcon} from './DuplicateIcon.tsx';
import styles from './ImageTile.module.css';
import {badgeLocalesOf, localeBadgeText, useLocaleNames} from './localeLabels.ts';
import type {ImageRelation} from './relations.ts';
import {useVersionTexts} from './versionLabels.ts';

/** Props of {@link ImageTile}. */
export interface ImageTileProps {
	readonly asset: ImageAsset;
	/** Readable name, e.g. "Screenshot 3". */
	readonly label: string;
	/** Real size of the original file, once it is known. */
	readonly dimensions?: ImageDimensions;
	/** Set for a copy of another image (shown only when the user shows duplicates). */
	readonly relation?: ImageRelation;
	readonly isSelected: boolean;
	readonly isDownloading: boolean;
	/**
	 * Toggles the image. `extendRange` is `true` for Shift + click: the images between the last
	 * one toggled and this one take its new state.
	 */
	readonly onToggle: (asset: ImageAsset, extendRange: boolean) => void;
	readonly onPreview: (asset: ImageAsset) => void;
	readonly onDownload: (asset: ImageAsset) => void;
	/**
	 * Store of the link, shown on the images of the page itself once images of other stores are
	 * shown too (see `pageStoreOf`); `null` otherwise.
	 */
	readonly pageStore?: string | null;
}

/** Width hint for `srcset`: tiles are rarely wider than this. */
const TILE_SIZES = '(max-width: 40rem) 50vw, 360px';

/**
 * One image of the contact sheet, shown in its real proportions.
 *
 * Clicking the picture toggles whether it goes into the ZIP; excluded images fade back.
 * Shift + click toggles every image from the last one clicked. The tile grows in proportion
 * to its aspect ratio, which justifies each row of the grid.
 */
export function ImageTile({
	                          asset,
	                          label,
	                          dimensions,
	                          relation,
	                          isSelected,
	                          isDownloading,
	                          onToggle,
	                          onPreview,
	                          onDownload,
	                          pageStore = null,
                          }: ImageTileProps) {
	const {t} = useTranslation();
	const localeNames = useLocaleNames();
	const versionTexts = useVersionTexts();
	const version = asset.version ? {badge: versionTexts.badge(asset.version), description: versionTexts.description(asset.version)} : null;
	const badgeLocales = badgeLocalesOf(asset, pageStore);
	// The images of the page show the store of the link with a link icon, like the store picker.
	const isFromPageStore = !asset.locales?.length && badgeLocales.length > 0;
	const languages = badgeLocales.length > 0 ? t('image.otherLanguage', {languages: localeNames(badgeLocales)}) : null;
	const [ratio, setRatio] = useState(() => estimateAspectRatio(asset));
	const [hasFailed, setHasFailed] = useState(false);
	const [hasLoaded, setHasLoaded] = useState(false);
	const [firstLocale, ...otherLocales] = badgeLocales;
	// Shift state of the click that is toggling the checkbox (its change event does not carry it).
	const extendRange = useRef(false);

	return (
		<li className={classNames(styles.tile, !isSelected && styles.excluded)}
		    style={{'--ratio': ratio} as CSSProperties}>
			<div className={classNames(styles.frame, !hasLoaded && !hasFailed && styles.pending)}>
				<img
					className={styles.image}
					src={asset.previewUrl}
					srcSet={asset.previewSrcSet}
					sizes={asset.previewSrcSet ? TILE_SIZES : undefined}
					alt=""
					loading="lazy"
					decoding="async"
					referrerPolicy="no-referrer"
					onLoad={({currentTarget}) => {
						const measured = clampAspectRatio(currentTarget.naturalWidth, currentTarget.naturalHeight);
						if (measured) setRatio(measured);
						setHasLoaded(true);
					}}
					onError={() => setHasFailed(true)}
				/>
				{hasFailed && <span className={styles.unavailable}>{t('image.unavailable')}</span>}
				{(relation || version || (firstLocale && languages)) && (
					// The badges fill the bottom row and wrap upwards: a badge that does not fit beside the
					// others goes on a row above, so the date is always shown in full.
					<div className={styles.badges}>
						{relation && (
							<span className={styles.duplicateBadge} title={relation.description}>
		            <DuplicateIcon reasons={[relation.reason]} width={14} height={14}/>
								{t('image.duplicate')}
		          </span>
						)}
						{version && (
							// Seasonal or older art: which version.
							<span className={styles.versionBadge} title={version.description} aria-hidden="true">
								<IconHistory width={13} height={13}/>
								<span className={styles.versionText}>{version.badge}</span>
							</span>
						)}
						{firstLocale && languages && (
							// Several stores: "JA-JP +2" unfolds into one store per line on hover or focus.
							<span className={classNames(styles.languageBadge, otherLocales.length > 0 && styles.expandable)} title={languages} aria-hidden="true">
								<span className={styles.badgeHead}>
									{isFromPageStore ? <IconLink width={13} height={13}/> : <IconGlobe width={13} height={13}/>}
									{localeBadgeText(firstLocale)}
									{otherLocales.length > 0 && <span className={styles.badgeCount}>+{otherLocales.length}</span>}
								</span>
								{otherLocales.length > 0 && (
									<span className={styles.badgeMore}>
										<span className={styles.badgeList}>
											{otherLocales.map((locale) => (
												<span key={locale}>{localeBadgeText(locale)}</span>
											))}
										</span>
									</span>
								)}
							</span>
						)}
					</div>
				)}

				<label
					className={styles.selectArea}
					onClick={(event) => {
						// The click that the label forwards to the checkbox has no modifier keys: ignore it.
						if (!(event.target instanceof HTMLInputElement)) extendRange.current = event.shiftKey;
					}}
				>
					<input
						className="visually-hidden"
						type="checkbox"
						checked={isSelected}
						onChange={() => {
							onToggle(asset, extendRange.current);
							extendRange.current = false;
						}}
						aria-label={t('image.select', {name: label})}
					/>
					<span className={styles.checkmark} aria-hidden="true">
            <IconCheck width={16} height={16} strokeWidth={3}/>
          </span>
				</label>

				<div className={styles.actions}>
					<button
						type="button"
						className={styles.action}
						onClick={() => onPreview(asset)}
						aria-label={`${t('image.preview')}: ${label}`}
						title={t('image.preview')}
					>
						<IconEnlarge width={18} height={18}/>
					</button>
					<button
						type="button"
						className={styles.action}
						onClick={() => onDownload(asset)}
						disabled={isDownloading}
						aria-label={`${t('image.download')}: ${label}`}
						title={t('image.download')}
					>
						{isDownloading ? <Spinner size={16}/> : <IconDownload width={18} height={18}/>}
					</button>
				</div>
			</div>
			<p className={styles.caption} title={relation?.description ?? asset.altText ?? label}>
				<span className={styles.label}>{label}</span>
				{relation && <span className="visually-hidden">{relation.description}</span>}
				{languages && <span className="visually-hidden">{languages}</span>}
				{version && <span className="visually-hidden">{version.description}</span>}
				{dimensions && (
					<span className={styles.resolution}>
            {t('image.resolution', {width: String(dimensions.width), height: String(dimensions.height)})}
          </span>
				)}
			</p>
		</li>
	);
}
