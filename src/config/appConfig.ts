import { LOCAL_PROXY_PATH } from './proxyPath.ts';

/** Runtime configuration of the app. */
export interface AppConfig {
  /** Endpoint of the CORS proxy; the target URL is appended as `?url=…`. */
  readonly proxyUrl: string;
}

/**
 * Configuration read from Vite environment variables (see `.env.example`).
 * Without variables, the app uses the proxy built into `npm run dev` and `npm run preview`.
 */
export const appConfig: AppConfig = {
  proxyUrl: import.meta.env.VITE_PROXY_URL?.trim() || LOCAL_PROXY_PATH,
};
