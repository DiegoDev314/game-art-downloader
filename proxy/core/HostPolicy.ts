/**
 * Decides which remote URLs the proxy may fetch.
 *
 * Only HTTPS URLs on an explicit list of hosts are accepted, so the proxy cannot be abused
 * to reach other sites or the local network (SSRF protection).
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
    const isAllowed =
      url.protocol === 'https:' &&
      url.username === '' &&
      url.password === '' &&
      (url.port === '' || url.port === '443') &&
      this.#hosts.has(url.hostname.toLowerCase());
    return isAllowed ? url : null;
  }
}
