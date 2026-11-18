import { computed, onScopeDispose, ref, shallowRef, watch } from "vue";
import {
  adaptationPlanEvidence,
  adaptationTrialEvidence,
  readAdaptationCheckpoint,
  sameAdaptationEvidence,
  writeAdaptationCheckpoint,
  type AdaptationCheckpoint,
  type AdaptationGuideBook,
  type MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts/renderer";
import { scriptAdaptationGuideState } from "../utils/scriptAdaptationGuide";

const PROGRESS = "adaptation_progress";
export function useScriptAdaptationGuide(ports: {
  book(): AdaptationGuideBook;
  blocked(): boolean;
  api():
    | Pick<
        MaomaoxiezuoApi["catalog"],
        "readDocument" | "saveDocument" | "index" | "prepareScriptAdaptation"
      >
    | undefined;
  refresh(): Promise<unknown>;
  error(error: unknown): void;
  success(): void;
  changed(): Error;
}) {
  const checkpoint = shallowRef<AdaptationCheckpoint>({ version: 1 });
  const loading = ref(false);
  const saving = ref(false);
  const unavailable = ref(false);
  let generation = 0;
  let disposed = false;
  let loadedBookId = "";
  const state = computed(() =>
    scriptAdaptationGuideState(ports.book(), checkpoint.value)
  );
  const identity = () => {
    const book = ports.book();
    return `${book.id}:${book.documents.find(({ id }) => id === PROGRESS)?.contentStamp ?? "unprepared"}`;
  };
  async function load() {
    const request = ++generation;
    const bookId = ports.book().id;
    const api = ports.api();
    if (loadedBookId !== bookId) checkpoint.value = { version: 1 };
    loadedBookId = bookId;
    if (!api || !state.value.prepared) {
      unavailable.value = !api;
      loading.value = false;
      return;
    }
    loading.value = true;
    try {
      const progress = await api.readDocument({
        projectId: bookId,
        target: "document",
        documentId: PROGRESS
      });
      const record = readAdaptationCheckpoint(progress.content);
      if (!disposed && request === generation) {
        checkpoint.value = record;
        unavailable.value = false;
      }
    } catch (error) {
      if (!disposed && request === generation) {
        unavailable.value = true;
        ports.error(error);
      }
    } finally {
      if (request === generation) loading.value = false;
    }
  }
  watch(identity, () => void load(), { immediate: true });
  onScopeDispose(() => {
    disposed = true;
    generation++;
  });

  async function refresh() {
    if (saving.value || loading.value) return;
    const api = ports.api();
    if (!api) return;
    saving.value = true;
    try {
      if (!state.value.prepared)
        await api.prepareScriptAdaptation({ bookId: ports.book().id });
      await ports.refresh();
      await load();
    } catch (error) {
      ports.error(error);
    } finally {
      saving.value = false;
    }
  }

  async function confirm(kind: "plan" | "readThrough") {
    const api = ports.api();
    if (
      !api ||
      saving.value ||
      loading.value ||
      unavailable.value ||
      ports.blocked() ||
      !state.value.prepared
    )
      return;
    if (
      kind === "plan"
        ? !state.value.hasPlan
        : !state.value.trialCount || state.value.missingStates > 0
    )
      return;
    const current = ports.book();
    const evidenceFor =
      kind === "plan" ? adaptationPlanEvidence : adaptationTrialEvidence;
    const expected = evidenceFor(current);
    const request = generation;
    saving.value = true;
    try {
      const snapshot = await api.index();
      const book = snapshot.books.find(({ id }) => id === current.id);
      if (
        !book ||
        book.bookType !== "script" ||
        !sameAdaptationEvidence(expected, evidenceFor(book))
      )
        throw ports.changed();
      const progress = await api.readDocument({
        projectId: current.id,
        target: "document",
        documentId: PROGRESS
      });
      if (
        progress.projectRevision !== book.projectRevision ||
        ports.blocked() ||
        disposed ||
        request !== generation ||
        ports.book().id !== current.id
      )
        throw ports.changed();
      const before = readAdaptationCheckpoint(progress.content);
      const record = {
        ...before,
        [kind]: { at: new Date().toISOString(), evidence: expected }
      };
      await api.saveDocument({
        bookId: current.id,
        documentId: PROGRESS,
        content: writeAdaptationCheckpoint(progress.content, record),
        baseRevision: progress.revision,
        baseProjectRevision: progress.projectRevision
      });
      if (!disposed && ports.book().id === current.id) {
        checkpoint.value = record;
        await ports.refresh();
        ports.success();
      }
    } catch (error) {
      ports.error(error);
    } finally {
      saving.value = false;
    }
  }
  return { state, loading, saving, unavailable, refresh, confirm };
}
