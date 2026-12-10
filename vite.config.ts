import react from '@vitejs/plugin-react';
import {defineConfig, loadEnv} from 'vite';
import {corsProxyPlugin} from './proxy/adapters/vitePlugin.ts';
import {LOCAL_PROXY_PATH} from './src/config/proxyPath.ts';
import {collectProxyHosts, imageProviders} from './src/providers/index.ts';

// https://vite.dev/config/
export default defineConfig(({mode}) => {
	const env = loadEnv(mode, process.cwd(), '');

	return {
		// GitHub Pages serves project sites from `/<repository>/`; set BASE_PATH for that.
		base: env.BASE_PATH || '/',
		plugins: [
			react(),
			// Local CORS proxy, restricted to the hosts declared by the registered providers.
			corsProxyPlugin({path: LOCAL_PROXY_PATH, allowedHosts: collectProxyHosts(imageProviders)}),
		],
	};
});
