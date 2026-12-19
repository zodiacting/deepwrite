import {
  computed,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch,
  triggerRef
} from "vue";
import {
  estimateConversationPromptTokens,
  type MaomaoxiezuoApi,
  type ModelSettings
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator, locale } from "../i18n";
import { uiMessage } from "../ui-feedback";
import { openReference, verifyClips } from "../utils/fusionEvidence";
import {
  maxCalls,
  planBatch,
  previewPage,
  readingPrompt,
  parseFinding,
  reconstruct,
  segmentsOf,
  type SavedBook,
  type Track,
  type Step,
  type Discovery
} from "../utils/fusionProgress";
import { useIncubatorChat } from "./useIncubatorChat";

const t = createScopedTranslator("components.longWorkspaceModule");
export interface ReadingProps {
  api: MaomaoxiezuoApi;
  settings: ModelSettings | null;
  books: readonly SavedBook[];
  shelfKey: string;
}
export function useFusionProgress(props: ReadingProps) {
  const tracks = shallowRef<Track[]>([]),
    loading = ref(false),
    running = ref(false),
    stopping = ref(false),
    consent = ref(false);
  const budget = ref(5),
    opening = ref(true),
    status = ref(""),
    current = shallowRef<Step>();
  const en = computed(() => locale.value === "en-US");
  const { api } = props;
  let epoch = 0,
    disposed = false;
  const account = (book: SavedBook) => ({
    shelfKey: props.shelfKey,
    sourceId: book.id,
    revision: book.version,
    fingerprint: book.fingerprint
  });
  async function edition(book: SavedBook) {
    const source = await api.longBookAnalysis.sources.load(book.id);
    await openReference(api, book, source);
    return source;
  }
  async function refresh() {
    const token = ++epoch;
    consent.value = false;
    tracks.value = [];
    loading.value = false;
    if (!props.shelfKey || !props.books.length || disposed) return;
    loading.value = true;
    try {
      const loaded: Track[] = [];
      for (const book of props.books) {
        const source = await edition(book);
        if (token !== epoch) return;
        const progress = await api.fusionLibrary!.progress({
          ...account(book),
          action: "read"
        });
        if (token !== epoch) return;
        const segments = segmentsOf(source);
        if (progress.completed > segments.length) throw new Error();
        const preview = new Map<number, Step["page"]>();
        for (
          let i = progress.completed;
          i < Math.min(progress.completed + maxCalls, segments.length);
          i++
        )
          preview.set(i, previewPage(book, source, segments[i]!));
        loaded.push({ book, progress, segments, preview });
      }
      tracks.value = loaded;
    } catch {
      if (token === epoch) uiMessage.warning(t("sfStale"));
    } finally {
      if (token === epoch) loading.value = false;
    }
  }
  watch(
    [() => props.books, () => props.shelfKey],
    () => {
      status.value = "";
      void refresh();
    },
    { immediate: true, flush: "sync" }
  );
  const plan = computed(() =>
    planBatch(tracks.value, budget.value).filter(
      (s) => !opening.value || s.ordinal === 0
    )
  );
  const tokens = computed(() =>
    plan.value.reduce(
      (n, s) =>
        n +
        estimateConversationPromptTokens({
          message: readingPrompt(s.page, en.value)
        }),
      0
    )
  );
  let authorized: (() => boolean) | undefined;
  async function verify(step: Step) {
    const { track, page, ordinal } = step;
    if (
      !(await verifyClips(api, [
        { page, start: page.offset, text: page.content }
      ]))
    )
      return false;
    const state = await api.fusionLibrary!.progress({
      ...account(track.book),
      action: "read"
    });
    return state.head === track.progress.head && state.completed === ordinal;
  }
  const { chat, models, busy, reply, send, waitForReply } = useIncubatorChat(
    {
      get settings() {
        return props.settings;
      },
      async verify() {
        const item = current.value;
        return (
          !!item && !!authorized?.() && (await verify(item)) && !!authorized?.()
        );
      }
    },
    () => {}
  );
  const model = chat.selectedModelId;
  const locked = computed(() => running.value || busy.value || loading.value);
  const canRun = computed(
    () =>
      !locked.value &&
      consent.value &&
      plan.value.length > 0 &&
      models.value.some((m) => m.value === model.value)
  );
  watch(
    [model, budget, opening, en, () => props.settings],
    () => {
      consent.value = false;
      if (running.value) stopping.value = true;
    },
    { flush: "sync" }
  );
  onBeforeUnmount(() => {
    disposed = true;
    epoch++;
  });
  async function start() {
    if (!canRun.value) return;
    const batch = plan.value,
      token = epoch,
      approved = model.value;
    const valid = () =>
      token === epoch &&
      !disposed &&
      model.value === approved &&
      models.value.some((m) => m.value === approved);
    authorized = () => valid() && !stopping.value;
    running.value = true;
    stopping.value = false;
    consent.value = false;
    status.value = "";
    let completed = 0;
    try {
      for (const item of batch) {
        if (!authorized()) break;
        current.value = item;
        if (!(await send(readingPrompt(item.page, en.value))) || !valid())
          throw new Error();
        await waitForReply();
        if (
          !valid() ||
          reply.value?.status !== "completed" ||
          chat.conversationError.value
        )
          throw new Error();
        const finding = parseFinding(reply.value.content, item.page);
        if (!(await verify(item)) || !valid()) throw new Error();
        const { track, ordinal } = item;
        const progress = await api.fusionLibrary!.progress({
          ...account(track.book),
          action: "append",
          ordinal,
          expectedHead: track.progress.head,
          finding
        });
        if (!valid()) break;
        track.progress = progress;
        completed++;
        triggerRef(tracks);
      }
      if (valid())
        status.value = t(stopping.value ? "fpPaused" : "fpDone", {
          count: completed
        });
    } catch {
      if (token === epoch) {
        status.value = t("fpStopped", { count: completed });
        uiMessage.warning(t("fpFailed"));
      }
    } finally {
      running.value = false;
      stopping.value = false;
      current.value = undefined;
      authorized = undefined;
      if (token === epoch && completed) await refresh();
    }
  }
  async function evidence({ track, finding }: Discovery) {
    const token = epoch;
    const source = await edition(track.book);
    if (token !== epoch) throw new Error();
    const state = await api.fusionLibrary!.progress({
      ...account(track.book),
      action: "read"
    });
    if (
      token !== epoch ||
      !state.findings.some(
        (f) =>
          f.ordinal === finding.ordinal &&
          f.focus === finding.focus &&
          f.start === finding.start &&
          f.length === finding.length
      )
    )
      throw new Error();
    return reconstruct(
      finding,
      previewPage(track.book, source, track.segments[finding.ordinal]!)
    );
  }
  async function clear(track: Track) {
    if (
      locked.value ||
      !window.confirm(t("fpResetAsk", { book: track.book.title }))
    )
      return;
    loading.value = true;
    try {
      await api.fusionLibrary!.progress({
        ...account(track.book),
        action: "clear",
        expectedHead: track.progress.head
      });
      status.value = "";
    } catch {
      uiMessage.warning(t("sfStale"));
    } finally {
      if (!disposed) await refresh();
    }
  }
  return {
    tracks,
    loading,
    running,
    stopping,
    locked,
    canRun,
    consent,
    budget,
    opening,
    status,
    current,
    plan,
    tokens,
    chat,
    models,
    busy,
    model,
    refresh,
    start,
    evidence,
    clear
  };
}
