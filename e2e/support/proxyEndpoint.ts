/**
 * Proxy of the application during the end-to-end tests. The `.invalid` domain never resolves
 * (RFC 2606): a request that the fake store did not answer fails, and never reaches a store.
 */
export const FAKE_PROXY_URL = 'http://store-fake.invalid/proxy';
