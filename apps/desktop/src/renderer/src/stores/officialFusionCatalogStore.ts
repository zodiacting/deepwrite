import { defineStore } from "pinia";
import { computed, ref } from "vue";
import type { OfficialFusionCatalog } from "@maomaoxiezuo/contracts/renderer";
import { fallbackOfficialFusionCatalog } from "../utils/longFusionGenes";

export const useOfficialFusionCatalogStore = defineStore(
  "officialFusionCatalog",
  () => {
    const catalog = ref<OfficialFusionCatalog>(fallbackOfficialFusionCatalog);
    const status = ref<"bundled" | "loading" | "remote" | "error">("bundled");
    const error = ref("");
    const version = computed(() => catalog.value.version);
    let request: Promise<void> | undefined;
    let initialized = false;

    function refresh(): Promise<void> {
      if (request) return request;
      status.value = "loading";
      error.value = "";
      request = (async () => {
        try {
          const api = window.maomaoxiezuo?.fusionLibrary;
          if (!api)
            throw new Error("Official idea catalog service is unavailable.");
          catalog.value = await api.getOfficialCatalog();
          status.value = "remote";
        } catch (cause) {
          status.value = "error";
          error.value = cause instanceof Error ? cause.message : String(cause);
        }
      })().finally(() => {
        request = undefined;
        initialized = true;
      });
      return request;
    }

    async function initialize(): Promise<void> {
      if (initialized) return;
      await refresh();
    }

    return { catalog, status, error, version, initialize, refresh };
  }
);
