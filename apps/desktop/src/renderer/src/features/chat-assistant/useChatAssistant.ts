import { computed, ref, type Ref } from "vue";
import type { ConversationPersistenceAdapter } from "../../stores/conversationStore";
import { migrateConversationHistoryKey } from "../../utils/conversationPersistence";

export const CHAT_ASSISTANT_OPEN_STORAGE_KEY =
  "deepwrite:chat-assistant-open:v1";

type ChatAssistantUiStorage = Pick<Storage, "getItem" | "setItem">;

export interface ChatAssistantFeatureOptions {
  ensureModelSettingsLoaded(): Promise<unknown>;
  persistenceAdapter?: ConversationPersistenceAdapter | null;
  storage?: ChatAssistantUiStorage;
}

function defaultStorage(): ChatAssistantUiStorage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function readOpenPreference(
  storage: ChatAssistantUiStorage | undefined
): boolean {
  try {
    return storage?.getItem(CHAT_ASSISTANT_OPEN_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function writeOpenPreference(
  storage: ChatAssistantUiStorage | undefined,
  opened: boolean
): void {
  try {
    storage?.setItem(CHAT_ASSISTANT_OPEN_STORAGE_KEY, String(opened));
  } catch {
    // A blocked storage API should not prevent the current session from working.
  }
}

export function useChatAssistant(options: ChatAssistantFeatureOptions) {
  const storage = options.storage ?? defaultStorage();
  const shouldRestoreOpen = readOpenPreference(storage);
  const opened = ref(shouldRestoreOpen);
  const minimized = ref(false);
  const ready = ref(false);
  let migrationPromise: Promise<void> | undefined;
  const visible = computed(
    () => opened.value && !minimized.value && ready.value
  );
  const active = computed(() => opened.value && !minimized.value);

  function prepare(): Promise<void> {
    migrationPromise ??= migrateConversationHistoryKey(
      options.persistenceAdapter ?? null,
      "chat-assistant",
      "chat-assistant:normal"
    ).catch(() => undefined);
    return migrationPromise;
  }

  function beginOpening(): void {
    void prepare().finally(() => {
      ready.value = true;
    });
    void options.ensureModelSettingsLoaded().catch(() => undefined);
  }

  function open(): void {
    opened.value = true;
    minimized.value = false;
    writeOpenPreference(storage, true);
    beginOpening();
  }

  function minimize(): void {
    if (!opened.value) return;
    minimized.value = true;
    writeOpenPreference(storage, false);
  }

  if (shouldRestoreOpen) beginOpening();

  return {
    opened: opened as Readonly<Ref<boolean>>,
    minimized: minimized as Readonly<Ref<boolean>>,
    visible,
    active,
    open,
    minimize
  };
}
