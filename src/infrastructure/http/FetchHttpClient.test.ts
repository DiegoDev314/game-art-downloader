import {describe, expect, it, vi} from 'vitest';
import {createProxyUrlResolver, FetchHttpClient} from './FetchHttpClient.ts';

describe('createProxyUrlResolver', () => {
	it('appends the encoded target URL', () => {
		expect(createProxyUrlResolver('/api/proxy')('https://a.com/b?c=1&d=$x$')).toBe(
			'/api/proxy?url=https%3A%2F%2Fa.com%2Fb%3Fc%3D1%26d%3D%24x%24',
		);
		expect(createProxyUrlResolver('https://proxy.example.dev/?key=1')('https://a.com')).toBe(
			'https://proxy.example.dev/?key=1&url=https%3A%2F%2Fa.com',
		);
	});
});

describe('FetchHttpClient', () => {
	it('requests the resolved URL without credentials', async () => {
		const fetchImpl = vi.fn<typeof fetch>(async () => new Response('<html lang="en">'));
		const client = new FetchHttpClient({resolveUrl: createProxyUrlResolver('/api/proxy'), fetchImpl});

		await expect(client.getText('https://a.com/page')).resolves.toBe('<html lang="en">');
		expect(fetchImpl).toHaveBeenCalledWith('/api/proxy?url=https%3A%2F%2Fa.com%2Fpage', expect.objectContaining({credentials: 'omit'}));
	});

	it('returns binary responses as blobs', async () => {
		const fetchImpl = vi.fn<typeof fetch>(async () => new Response(new Uint8Array([1, 2, 3]), {headers: {'content-type': 'image/png'}}));
		const blob = await new FetchHttpClient({fetchImpl}).getBlob('https://a.com/x.png');
		expect(blob.type).toBe('image/png');
		expect(blob.size).toBe(3);
	});

	it('checks that a resource exists with a HEAD request', async () => {
		const fetchImpl = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(new Response(null, {status: 200}))
			.mockResolvedValueOnce(new Response(null, {status: 404}));
		const client = new FetchHttpClient({fetchImpl});

		await expect(client.exists('https://a.com/original.jpg')).resolves.toBe(true);
		await expect(client.exists('https://a.com/missing.jpg')).resolves.toBe(false);
		expect(fetchImpl).toHaveBeenCalledWith('https://a.com/original.jpg', expect.objectContaining({method: 'HEAD', credentials: 'omit'}));
	});

	it('turns HTTP errors into httpStatus errors', async () => {
		const fetchImpl = vi.fn<typeof fetch>(async () => new Response('nope', {status: 404}));
		await expect(new FetchHttpClient({fetchImpl}).getText('https://a.com/missing')).rejects.toMatchObject({
			code: 'httpStatus',
			details: {status: 404, host: 'a.com'},
		});
	});

	it('turns network failures into network errors', async () => {
		const fetchImpl = vi.fn<typeof fetch>(async () => {
			throw new TypeError('Failed to fetch');
		});
		await expect(new FetchHttpClient({fetchImpl}).getText('https://a.com/')).rejects.toMatchObject({code: 'network'});
	});

	it('turns cancellations into aborted errors', async () => {
		const fetchImpl = vi.fn<typeof fetch>(async () => {
			throw new DOMException('The operation was aborted.', 'AbortError');
		});
		await expect(new FetchHttpClient({fetchImpl}).getBlob('https://a.com/')).rejects.toMatchObject({code: 'aborted'});
	});
});
