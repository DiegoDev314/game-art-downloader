import {archiveQueriedHost, parseArchivedUrl, WAYBACK_HOST} from '../../src/core/utils/archive.ts';

/**
 * Decides which remote URLs the proxy may fetch.
 *
 * Only HTTPS URLs on an explicit list of hosts are accepted, so the proxy cannot be abused
 * to reach other sites or the local network (SSRF protection). Wayback Machine snapshots
 * (`web.archive.org/web/<time>/<url>`) are accepted too, but only when the archived page itself
 * is on an allowed host: the proxy never becomes a gateway to the whole archive. The same holds
 * for the lists of captures of the CDX server (`web.archive.org/cdx/search/cdx?url=<url>`) and the
 * counts of captures per month (`web.archive.org/__wb/sparkline?url=<url>`), which are accepted
 * for one path of an allowed host only.
 */
export class HostPolicy {
	readonly #hosts: ReadonlySet<string>;

	/** @param hosts - Exact host names that may be contacted (no wildcards). */
	constructor(hosts: Iterable<string>) {
		this.#hosts = new Set(Array.from(hosts, (host) => host.toLowerCase()));
	}

	/**
	 * Parses and validates a target URL.
	 * @param target - Absolute URL, or a relative one when `base` is given (redirects).
	 * @param base - URL used to resolve relative targets.
	 * @returns The parsed URL, or `null` when it must not be fetched.
	 */
	parse(target: string, base?: URL): URL | null {
		let url: URL;
		try {
			url = new URL(target, base);
		} catch {
			return null;
		}
		if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || (url.port !== '' && url.port !== '443')) {
			return null;
		}
		const host = url.hostname.toLowerCase();
		if (this.#hosts.has(host)) return url;
		if (host === WAYBACK_HOST) {
			const queried = archiveQueriedHost(url);
			if (queried !== null) return this.#hosts.has(queried) ? url : null;
			const archived = parseArchivedUrl(url);
			return archived && this.#hosts.has(archived.originalUrl.hostname.toLowerCase()) ? url : null;
		}
		return null;
	}
}
