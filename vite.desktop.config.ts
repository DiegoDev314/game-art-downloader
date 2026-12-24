import {defineConfig} from 'vite';

/**
 * Bundles the main process of the desktop application (`desktop/main.ts`) into `dist-desktop/`.
 * The interface is the normal build of `vite.config.ts`, in `dist/`.
 */
export default defineConfig({
	publicDir: false,
	build: {
		ssr: 'desktop/main.ts',
		outDir: 'dist-desktop',
		target: 'node24',
		rolldownOptions: {external: ['electron'], output: {entryFileNames: 'main.js'}},
	},
});
