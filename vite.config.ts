import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { corsProxyPlugin } from './proxy/adapters/vitePlugin.ts';
import { LOCAL_PROXY_PATH } from './src/config/proxyPath.ts';
import { collectProxyHosts, imageProviders } from './src/providers/index.ts';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    // GitHub Pages serves project sites from `/<repository>/`; set BASE_PATH for that.
    base: env.BASE_PATH || '/',
    plugins: [
      react(),
      // Local CORS proxy, restricted to the hosts declared by the registered providers.
      corsProxyPlugin({ path: LOCAL_PROXY_PATH, allowedHosts: collectProxyHosts(imageProviders) }),
    ],
    test: {
      include: ['src/**/*.test.ts', 'proxy/**/*.test.ts'],
      environment: 'node',
    },
  };
});
