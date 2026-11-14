interface ImportMetaEnv {
  readonly MAIN_VITE_CLOUD_CONFIG_BASE_URL?: string;
  readonly VITE_CLOUD_CONFIG_BASE_URL?: string;
  readonly MAIN_VITE_MAOMAOXIEZUO_APP_MODE?: string;
  readonly MAIN_VITE_MAOMAOXIEZUO_PUBLIC_DATA_API_BASE_URL?: string;
  readonly MAIN_VITE_MAOMAOXIEZUO_PUBLIC_DATA_API_KEY?: string;
  readonly MAIN_VITE_MAOMAOXIEZUO_MARKETPLACE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
