import { longRecoveryAlternatives } from "./longRecoveryAlternatives";
import { createScopedTranslator } from "../i18n";
import { onBeforeUnmount, onMounted, type ComputedRef, type Ref } from "vue";
import type {
  LongFileId,
  LongWorkspaceFileReference
} from "@maomaoxiezuo/contracts";
import { uiMessage } from "../ui-feedback";
import { isEditableLongFile } from "../types/longWorkspace";

const t = createScopedTranslator("workspace.longEditorRecovery");

export const RECOVERY_STORAGE_PREFIX = "deepwrite:long-editor-recovery:v1:";
export const RECOVERY_WRITE_DEBOUNCE_MS = 300;
export const RECOVERY_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
export const RECOVERY_MAX_RECORD_CHARACTERS = 4 * 1024 * 1024;
export const RECOVERY_CLOCK_SKEW_MS = 5 * 60 * 1000;

export interface LongEditorRecoveryRecord {
  schemaVersion: 2;
  bookId: string;
  fileId: LongFileId;
  filePath: string;
  content: string;
  savedContent: string;
  timestamp: number;
}

export interface LongEditorRecoverableDocumentState {
  bookId: string;
  file: LongWorkspaceFileReference;
  content: string;
  savedContent: string;
  loaded: boolean;
}

export function useLongEditorRecovery(options: {
  documentStates: Ref<Record<string, LongEditorRecoverableDocumentState>>;
  hasUnsavedChanges: ComputedRef<boolean>;
}): {
  alternatives: ReturnType<typeof longRecoveryAlternatives>;
  recoveryStorageKey: (bookId: string, fileId: string) => string;
  resolveRecoveryStorage: () => Storage | null;
  cancelRecoveryWrite: (key: string) => void;
  clearRecoveryRecordForKey: (
    key: string,
    bookId: string,
    fileId: string
  ) => void;
  parseStoredRecovery: (
    raw: string,
    expectedBookId: string,
    expectedFileId: LongFileId
  ) => LongEditorRecoveryRecord | null;
  readRecoveryRecord: (
    bookId: string,
    fileId: LongFileId,
    disk?: string
  ) => LongEditorRecoveryRecord | null;
  persistRecoveryForKey: (key: string) => void;
  scheduleRecoveryWrite: (key: string) => void;
  flushAllRecoveryRecords: () => void;
  handleBeforeUnload: (event: BeforeUnloadEvent) => void;
} {
  const recoveryWriteTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const recoveryWriteWarningKeys = new Set<string>();
  // Only replace a non-empty slot if this editor loaded or wrote that exact copy.
  // Background probes must not silently claim a second window's later edits.
  const observedCopies = new Map<string, string>();

  function recoveryStorageKey(bookId: string, fileId: string): string {
    return `${RECOVERY_STORAGE_PREFIX}${encodeURIComponent(bookId)}:${encodeURIComponent(fileId)}`;
  }

  function resolveRecoveryStorage(): Storage | null {
    try {
      return typeof window === "undefined" ? null : window.localStorage;
    } catch {
      return null;
    }
  }

  function cancelRecoveryWrite(key: string): void {
    const timer = recoveryWriteTimers.get(key);
    if (timer !== undefined) {
      clearTimeout(timer);
      recoveryWriteTimers.delete(key);
    }
  }

  const alternatives = longRecoveryAlternatives(
    resolveRecoveryStorage,
    parseStoredRecovery,
    (key) =>
      warnRecoveryWriteFailure(
        key,
        t("failedToSaveTheNovelRecoveryCopySaveThe")
      ),
    removeStoredRecovery
  );

  function removeStoredRecovery(slot: string): void {
    if (alternatives.protectedSlots.has(slot)) return;
    try {
      const storage = resolveRecoveryStorage();
      const observed = observedCopies.get(slot);
      if (
        storage &&
        observed !== undefined &&
        storage.getItem(slot) === observed
      ) {
        storage.removeItem(slot);
      }
      observedCopies.delete(slot);
    } catch {
      // A disabled or unavailable localStorage must never break the editor.
    }
  }

  function clearRecoveryRecordForKey(
    key: string,
    bookId: string,
    fileId: string
  ): void {
    cancelRecoveryWrite(key);
    const slot = recoveryStorageKey(bookId, fileId);
    removeStoredRecovery(slot);
    const state = options.documentStates.value[key];
    if (
      state &&
      state.content === state.savedContent &&
      alternatives.copies
        .get(slot)
        ?.some((copy) => copy.content === state.savedContent)
    ) {
      alternatives.reconcile(
        slot,
        state.bookId,
        state.file.id,
        state.savedContent,
        null
      );
    }
    recoveryWriteWarningKeys.delete(key);
  }

  function parseStoredRecovery(
    raw: string,
    expectedBookId: string,
    expectedFileId: LongFileId
  ): LongEditorRecoveryRecord | null {
    if (raw.length > RECOVERY_MAX_RECORD_CHARACTERS) return null;
    try {
      const value = JSON.parse(raw) as Partial<
        Omit<LongEditorRecoveryRecord, "schemaVersion">
      > & { schemaVersion?: number };
      const now = Date.now();
      if (
        (value.schemaVersion !== 1 && value.schemaVersion !== 2) ||
        value.bookId !== expectedBookId ||
        value.fileId !== expectedFileId ||
        typeof value.filePath !== "string" ||
        value.filePath.length > 4096 ||
        typeof value.content !== "string" ||
        typeof value.savedContent !== "string" ||
        typeof value.timestamp !== "number" ||
        !Number.isFinite(value.timestamp) ||
        value.timestamp <= 0 ||
        value.timestamp > now + RECOVERY_CLOCK_SKEW_MS ||
        now - value.timestamp > RECOVERY_MAX_AGE_MS
      ) {
        return null;
      }
      return {
        schemaVersion: 2,
        bookId: value.bookId,
        fileId: value.fileId,
        filePath: value.filePath,
        content: value.content,
        savedContent: value.savedContent,
        timestamp: value.timestamp
      };
    } catch {
      return null;
    }
  }

  function readRecoveryRecord(
    bookId: string,
    fileId: LongFileId,
    disk?: string
  ): LongEditorRecoveryRecord | null {
    const live = readLiveRecovery(bookId, fileId, disk !== undefined);
    if (disk !== undefined)
      alternatives.reconcile(
        recoveryStorageKey(bookId, fileId),
        bookId,
        fileId,
        disk,
        live
      );
    return live;
  }

  function readLiveRecovery(
    bookId: string,
    fileId: LongFileId,
    loading: boolean
  ): LongEditorRecoveryRecord | null {
    const storage = resolveRecoveryStorage();
    if (!storage) return null;
    const storageKey = recoveryStorageKey(bookId, fileId);
    try {
      if (loading) observedCopies.delete(storageKey);
      const raw = storage.getItem(storageKey);
      if (raw === null) return null;
      const record = parseStoredRecovery(raw, bookId, fileId);
      if (record) {
        if (loading) observedCopies.set(storageKey, raw);
        return record;
      }
      if (storage.getItem(storageKey) === raw) storage.removeItem(storageKey);
    } catch {
      // Corrupt or inaccessible recovery state is ignored without blocking load.
    }
    return null;
  }

  function warnRecoveryWriteFailure(key: string, message: string): void {
    if (recoveryWriteWarningKeys.has(key)) return;
    recoveryWriteWarningKeys.add(key);
    uiMessage.warning(message);
  }

  function persistRecoveryForKey(key: string): void {
    cancelRecoveryWrite(key);
    const state = options.documentStates.value[key];
    if (!state || !state.loaded || !isEditableLongFile(state.file)) return;
    if (
      alternatives.protectedSlots.has(
        recoveryStorageKey(state.bookId, state.file.id)
      )
    ) {
      warnRecoveryWriteFailure(
        key,
        t("failedToSaveTheNovelRecoveryCopySaveThe")
      );
      return;
    }
    if (state.content === state.savedContent) {
      clearRecoveryRecordForKey(key, state.bookId, state.file.id);
      return;
    }

    const record: LongEditorRecoveryRecord = {
      schemaVersion: 2,
      bookId: state.bookId,
      fileId: state.file.id,
      filePath: state.file.path,
      content: state.content,
      savedContent: state.savedContent,
      timestamp: Date.now()
    };
    if (
      state.content.length + state.savedContent.length >
      RECOVERY_MAX_RECORD_CHARACTERS - 16 * 1024
    ) {
      warnRecoveryWriteFailure(key, t("thisNovelFileIsTooLargeToSaveA"));
      return;
    }
    const serialized = JSON.stringify(record);
    if (serialized.length > RECOVERY_MAX_RECORD_CHARACTERS) {
      warnRecoveryWriteFailure(key, t("thisNovelFileIsTooLargeToSaveA"));
      return;
    }

    const storage = resolveRecoveryStorage();
    if (!storage) {
      warnRecoveryWriteFailure(
        key,
        t("localStorageIsUnavailableANovelRecoveryCopyCannot")
      );
      return;
    }
    try {
      const slot = recoveryStorageKey(state.bookId, state.file.id);
      const current = storage.getItem(slot);
      if (current !== null && current !== observedCopies.get(slot)) {
        warnRecoveryWriteFailure(key, t("otherWindowRecovery"));
        return;
      }
      storage.setItem(slot, serialized);
      observedCopies.set(slot, serialized);
      recoveryWriteWarningKeys.delete(key);
    } catch {
      // A failed setItem leaves the last successful copy intact. Keep it until
      // the author saves or reverts; a newer disk version is compared on load.
      warnRecoveryWriteFailure(
        key,
        t("failedToSaveTheNovelRecoveryCopySaveThe")
      );
    }
  }

  function scheduleRecoveryWrite(key: string): void {
    cancelRecoveryWrite(key);
    recoveryWriteTimers.set(
      key,
      setTimeout(() => {
        recoveryWriteTimers.delete(key);
        persistRecoveryForKey(key);
      }, RECOVERY_WRITE_DEBOUNCE_MS)
    );
  }

  function flushAllRecoveryRecords(): void {
    for (const key of Object.keys(options.documentStates.value)) {
      const state = options.documentStates.value[key];
      if (
        state?.loaded &&
        isEditableLongFile(state.file) &&
        state.content !== state.savedContent
      ) {
        persistRecoveryForKey(key);
      }
    }
  }

  function handleBeforeUnload(event: BeforeUnloadEvent): void {
    flushAllRecoveryRecords();
    if (!options.hasUnsavedChanges.value) return;
    event.preventDefault();
    event.returnValue = "";
  }

  onMounted(() => {
    window.addEventListener("beforeunload", handleBeforeUnload);
  });
  onBeforeUnmount(() => {
    flushAllRecoveryRecords();
    for (const key of [...recoveryWriteTimers.keys()]) {
      cancelRecoveryWrite(key);
    }
    window.removeEventListener("beforeunload", handleBeforeUnload);
  });

  return {
    alternatives,
    recoveryStorageKey,
    resolveRecoveryStorage,
    cancelRecoveryWrite,
    clearRecoveryRecordForKey,
    parseStoredRecovery,
    readRecoveryRecord,
    persistRecoveryForKey,
    scheduleRecoveryWrite,
    flushAllRecoveryRecords,
    handleBeforeUnload
  };
}
