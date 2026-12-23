const LATEST_RELEASE_API = 'https://api.github.com/repos/DiegoDev314/game-art-downloader/releases/latest';
const RELEASES_PAGE = 'https://github.com/DiegoDev314/game-art-downloader/releases';
const TIMEOUT_MS = 10_000;

/** A published version newer than the running one. */
export interface AvailableUpdate {
	readonly version: string;
	/** Page of the release, where the user downloads it. */
	readonly page: string;
}

/**
 * Asks GitHub for the latest published release. Any failure (no network, no release yet, a
 * limit of GitHub) means "no update": the check must never disturb the user.
 * @param current - Version of the running application.
 * @param fetchImpl - Injectable for tests.
 */
export async function findUpdate(current: string, fetchImpl: typeof fetch = globalThis.fetch): Promise<AvailableUpdate | null> {
	try {
		const response = await fetchImpl(LATEST_RELEASE_API, {
			headers: {accept: 'application/vnd.github+json', 'user-agent': 'game-art-downloader'},
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!response.ok) return null;
		const release: unknown = await response.json();
		if (typeof release !== 'object' || release === null || !('tag_name' in release) || typeof release.tag_name !== 'string') return null;
		const version = release.tag_name.replace(/^v/, '');
		if (!isNewerVersion(version, current)) return null;
		return {version, page: `${RELEASES_PAGE}/tag/${encodeURIComponent(release.tag_name)}`};
	} catch {
		return null;
	}
}

/** Compares two `major.minor.patch` versions. Anything else (a pre-release) is never newer. */
export function isNewerVersion(candidate: string, current: string): boolean {
	const a = parseVersion(candidate);
	const b = parseVersion(current);
	if (!a || !b) return false;
	for (const [index, part] of a.entries()) {
		const difference = part - (b[index] ?? 0);
		if (difference !== 0) return difference > 0;
	}
	return false;
}

function parseVersion(version: string): number[] | null {
	return /^\d+\.\d+\.\d+$/.test(version) ? version.split('.').map(Number) : null;
}
