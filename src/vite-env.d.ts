/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_DEFAULT_CAFE_SLUG?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
