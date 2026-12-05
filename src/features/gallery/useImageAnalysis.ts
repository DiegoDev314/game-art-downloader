import {useEffect, useMemo, useRef, useState} from 'react';
import {useServices} from '../../app/useServices.ts';
import type {ImageAsset} from '../../core/domain/ImageAsset.ts';
import type {ImageInspection} from '../../core/domain/ImageInspection.ts';
import type {DeduplicationResult} from '../../core/services/ImageAnalysisService.ts';
import type {InspectionQueue} from '../../core/services/InspectionQueue.ts';

/** What {@link useImageAnalysis} exposes. */
export interface ImageAnalysis {
	/** Inspections received so far, keyed by asset id. They arrive one by one. */
	readonly inspections: ReadonlyMap<string, ImageInspection>;
	/** Number of images of the list inspected so far (successfully or not). */
	readonly inspectedCount: number;
	/** `true` while images of the list are still being inspected. */
	readonly isRunning: boolean;
	/**
	 * Images without copies: those of the last analysis that ended. While images added later are
	 * inspected, it is still the result of the earlier list.
	 */
	readonly deduplication: DeduplicationResult | null;
	/**
	 * Images to keep out of the gallery for now: those added after an analysis ended, until the
	 * analysis that includes them ends. They could be copies of images already shown.
	 */
	readonly held: ReadonlySet<string>;
}

/**
 * Runs the analysis use case in the background for the images of a result: the gallery is
 * usable at once, resolutions appear as they are read, and duplicates are hidden at the end
 * (hiding them one by one would move the grid under the pointer).
 *
 * When images are added (the add-ons, the art of other stores, older art), only the new ones are
 * inspected, and they stay out of the gallery until the copies among them are known: otherwise
 * they would show with their copies for the time of the analysis, and the grid would move twice.
 * @param assets - Images of the result. Pass a stable array: a new array is analysed again.
 * @param pageLocale - Store of the page, which gives the language of its own images when the
 *   copies are found (see `ImageAnalysisService.deduplicate`).
 */
export function useImageAnalysis(assets: readonly ImageAsset[], pageLocale: string | null = null): ImageAnalysis {
	const {analysis} = useServices();
	const [settled, setSettled] = useState<SettledInspections>(NO_SETTLED);
	const queue = useRef<InspectionQueue | null>(null);
	const latestAssets = useRef(assets);

	useEffect(() => {
		const current = analysis.createQueue((id, inspection) =>
			setSettled((previous) => ({
				ids: new Set(previous.ids).add(id),
				inspections: inspection ? new Map(previous.inspections).set(id, inspection) : previous.inspections,
			})),
		);
		current.add(latestAssets.current);
		queue.current = current;
		return () => {
			current.dispose();
			queue.current = null;
		};
	}, [analysis]);

	// The queue inspects each image once: a list that grows only queues its new images.
	useEffect(() => {
		latestAssets.current = assets;
		queue.current?.add(assets);
	}, [assets]);

	const inspectedCount = useMemo(() => assets.filter(({id}) => settled.ids.has(id)).length, [assets, settled.ids]);
	const isRunning = inspectedCount < assets.length;

	// The copies are found once per list, when its last image is inspected. An inspection that
	// ends later (an image of a store the user hid meanwhile) does not change them.
	const [finished, setFinished] = useState<FinishedAnalysis | null>(null);
	if (!isRunning && (finished?.assets !== assets || finished.pageLocale !== pageLocale)) {
		setFinished({
			assets,
			pageLocale,
			ids: new Set(assets.map(({id}) => id)),
			deduplication: analysis.deduplicate(assets, settled.inspections, {pageLocale}),
		});
	}

	const held = useMemo(() => heldAssetIds(assets, finished?.ids ?? null), [assets, finished?.ids]);

	return {
		inspections: settled.inspections,
		inspectedCount,
		isRunning,
		deduplication: finished?.deduplication ?? null,
		held,
	};
}

/**
 * Images of a list that an earlier analysis did not see, and so may be copies that it could not
 * hide. Before the first analysis ends nothing is held: the gallery shows the images at once.
 * @param assets - Images of the list.
 * @param analysed - Ids of the images of the last analysis that ended, or `null` before the first one.
 */
export function heldAssetIds(assets: readonly ImageAsset[], analysed: ReadonlySet<string> | null): ReadonlySet<string> {
	if (!analysed) return NO_IDS;
	const held = assets.filter(({id}) => !analysed.has(id)).map(({id}) => id);
	return held.length > 0 ? new Set(held) : NO_IDS;
}

const NO_IDS: ReadonlySet<string> = new Set();

/** Images whose inspection ended, and the inspections that succeeded. */
interface SettledInspections {
	readonly ids: ReadonlySet<string>;
	readonly inspections: ReadonlyMap<string, ImageInspection>;
}

const NO_SETTLED: SettledInspections = {ids: new Set(), inspections: new Map()};

/** Outcome of the last analysis that ended, kept while the images added later are inspected. */
interface FinishedAnalysis {
	readonly assets: readonly ImageAsset[];
	readonly pageLocale: string | null;
	readonly ids: ReadonlySet<string>;
	readonly deduplication: DeduplicationResult;
}
