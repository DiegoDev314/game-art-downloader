import {useEffect, useMemo, useState} from 'react';
import {useServices} from '../../app/useServices.ts';
import type {ImageAsset} from '../../core/domain/ImageAsset.ts';
import type {ImageInspection} from '../../core/domain/ImageInspection.ts';
import type {DeduplicationResult} from '../../core/services/ImageAnalysisService.ts';

/** What {@link useImageAnalysis} exposes. */
export interface ImageAnalysis {
	/** Inspections received so far, keyed by asset id. They arrive one by one. */
	readonly inspections: ReadonlyMap<string, ImageInspection>;
	/** Number of images inspected so far (successfully or not). */
	readonly inspectedCount: number;
	/** `true` while images are still being inspected. */
	readonly isRunning: boolean;
	/** Images without copies, available once every image has been inspected. */
	readonly deduplication: DeduplicationResult | null;
}

/**
 * Runs the analysis use case in the background for the images of a result: the gallery is
 * usable at once, resolutions appear as they are read, and duplicates are hidden at the end
 * (hiding them one by one would move the grid under the pointer).
 * @param assets - Images of the result. Pass a stable array: a new array starts a new analysis.
 * @param pageLocale - Store of the page, which gives the language of its own images when the
 *   copies are found (see `ImageAnalysisService.deduplicate`).
 */
export function useImageAnalysis(assets: readonly ImageAsset[], pageLocale: string | null = null): ImageAnalysis {
	const {analysis} = useServices();
	const [state, setState] = useState<AnalysisState>(() => initialState(assets));

	useEffect(() => {
		const controller = new AbortController();
		// State left by a previous list of assets is discarded on the first update.
		const base = (current: AnalysisState): AnalysisState => (current.assets === assets ? current : initialState(assets));
		analysis
			.analyze(assets, {
				signal: controller.signal,
				onInspected: (id, inspection) =>
					setState((current) => {
						const previous = base(current);
						return {
							...previous,
							inspections: new Map(previous.inspections).set(id, inspection),
							inspectedCount: previous.inspectedCount + 1,
						};
					}),
			})
			.catch(() => undefined)
			.finally(() => {
				if (!controller.signal.aborted) setState((current) => ({
					...base(current),
					inspectedCount: assets.length,
					isRunning: false
				}));
			});
		return () => controller.abort();
	}, [analysis, assets]);

	const isCurrent = state.assets === assets;
	const isRunning = !isCurrent || state.isRunning;
	const finished = useMemo(
		() => (isRunning ? null : analysis.deduplicate(assets, state.inspections, {pageLocale})),
		[analysis, assets, isRunning, state.inspections, pageLocale],
	);
	const inspections = isCurrent ? state.inspections : NO_INSPECTIONS;

	// When images are added (the add-ons, the art of other languages), the copies and sizes
	// found so far stay in use until the new analysis ends: dropping them for a few seconds
	// would show the copies again and move the whole grid twice.
	const [lastFinished, setLastFinished] = useState<FinishedAnalysis | null>(null);
	if (finished && finished !== lastFinished?.deduplication) setLastFinished({deduplication: finished, inspections});
	const previous = finished ? null : lastFinished;
	const knownInspections = useMemo(
		() => (previous ? new Map([...previous.inspections, ...inspections]) : inspections),
		[inspections, previous],
	);

	return {
		inspections: knownInspections,
		inspectedCount: isCurrent ? state.inspectedCount : 0,
		isRunning,
		deduplication: finished ?? previous?.deduplication ?? null,
	};
}

const NO_INSPECTIONS: ReadonlyMap<string, ImageInspection> = new Map();

/** Outcome of the last analysis that ended, kept while the next one runs. */
interface FinishedAnalysis {
	readonly deduplication: DeduplicationResult;
	readonly inspections: ReadonlyMap<string, ImageInspection>;
}

interface AnalysisState {
	/** Assets the state belongs to; a different array means the state is out of date. */
	readonly assets: readonly ImageAsset[];
	readonly inspections: ReadonlyMap<string, ImageInspection>;
	readonly inspectedCount: number;
	readonly isRunning: boolean;
}

function initialState(assets: readonly ImageAsset[]): AnalysisState {
	return {assets, inspections: new Map(), inspectedCount: 0, isRunning: true};
}
