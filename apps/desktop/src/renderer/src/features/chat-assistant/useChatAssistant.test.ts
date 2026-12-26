import { describe, expect, it, vi } from "vitest";
import {
  CHAT_ASSISTANT_OPEN_STORAGE_KEY,
  useChatAssistant
} from "./useChatAssistant";

function storage(initial = false) {
  const values = new Map<string, string>();
  if (initial) values.set(CHAT_ASSISTANT_OPEN_STORAGE_KEY, "true");
  return {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => values.set(key, value)),
    value: () => values.get(CHAT_ASSISTANT_OPEN_STORAGE_KEY) ?? null
  };
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe("chat assistant session restore", () => {
  it("restores the chat window when it was open before exit", async () => {
    const persisted = storage(true);
    const ensureModelSettingsLoaded = vi.fn(async () => undefined);
    const assistant = useChatAssistant({
      ensureModelSettingsLoaded,
      persistenceAdapter: null,
      storage: persisted
    });

    expect(assistant.opened.value).toBe(true);
    expect(assistant.visible.value).toBe(false);

    await flushMicrotasks();

    expect(assistant.visible.value).toBe(true);
    expect(ensureModelSettingsLoaded).toHaveBeenCalledOnce();
  });

  it("persists opening and treats minimization as an intentional close", () => {
    const persisted = storage();
    const assistant = useChatAssistant({
      ensureModelSettingsLoaded: vi.fn(async () => undefined),
      persistenceAdapter: null,
      storage: persisted
    });

    assistant.open();
    expect(persisted.value()).toBe("true");

    assistant.minimize();
    expect(assistant.active.value).toBe(false);
    expect(persisted.value()).toBe("false");
  });

  it("does not auto-open a chat the user never left open", () => {
    const persisted = storage();
    const assistant = useChatAssistant({
      ensureModelSettingsLoaded: vi.fn(async () => undefined),
      persistenceAdapter: null,
      storage: persisted
    });

    expect(assistant.opened.value).toBe(false);
    expect(assistant.visible.value).toBe(false);
  });
});
