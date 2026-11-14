/// <reference types="vite/client" />

import type { MaomaoxiezuoApi } from "@maomaoxiezuo/contracts";

declare global {
  interface Window {
    maomaoxiezuo?: MaomaoxiezuoApi;
  }
}

export {};
