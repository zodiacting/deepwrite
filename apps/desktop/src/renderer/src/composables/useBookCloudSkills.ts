import { computed, onMounted, ref } from "vue";
import type { CloudSkillCatalogItem } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { formatError } from "../i18n/errors";
import { uiMessage } from "../ui-feedback";

const t = createScopedTranslator("workspace.cloudSkills");
const cachedCloudSkillCatalog = new WeakMap<object, CloudSkillCatalogItem[]>();

/** Discovery only. The existing Main service retains all instructions. */
export function useBookCloudSkills() {
  const items = ref<CloudSkillCatalogItem[]>([]);
  const loading = ref(false);
  const loaded = ref(false);
  const initialSyncPending = ref(true);
  const error = ref<unknown>(null);
  let pending: Promise<void> | undefined;
  function refresh(): Promise<void> {
    if (pending) return pending;
    const api =
      typeof window === "undefined"
        ? undefined
        : window.maomaoxiezuo?.maomaoCloudSkills;
    if (!api) return Promise.resolve();
    loading.value = true;
    pending = (async () => {
      try {
        const fetched = (await api.syncCatalog()).items;
        items.value = fetched;
        cachedCloudSkillCatalog.set(api, fetched);
        error.value = null;
        loaded.value = true;
      } catch (cause) {
        error.value = cause;
        uiMessage.warning(formatError(cause, t("syncFailed")));
      } finally {
        loading.value = false;
        pending = undefined;
      }
    })();
    return pending;
  }
  onMounted(async () => {
    const api =
      typeof window === "undefined"
        ? undefined
        : window.maomaoxiezuo?.maomaoCloudSkills;
    const cached = api ? cachedCloudSkillCatalog.get(api) : undefined;
    if (cached) {
      items.value = cached;
      loaded.value = true;
    } else {
      await refresh();
    }
    initialSyncPending.value = false;
  });
  return {
    items,
    loading,
    loaded,
    initialSyncPending,
    error,
    refresh,
    options: computed(() =>
      items.value.map((item) => ({
        value: `cloud:${item.skillId}`,
        label: item.name,
        description: item.summary || item.description || ""
      }))
    )
  };
}
