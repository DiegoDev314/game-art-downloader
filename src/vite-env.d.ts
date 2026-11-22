/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** CORS proxy endpoint. Defaults to the local proxy (`/api/proxy`). */
  readonly VITE_PROXY_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
