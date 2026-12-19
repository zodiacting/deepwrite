import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import type {
  DeskFinding,
  DeskQueue,
  DeskRequest,
  ModelSettings
} from "@maomaoxiezuo/contracts/renderer";
import { locale } from "../i18n";
import { deskT as t } from "../i18n/fusionDesk";
import { uiMessage } from "../ui-feedback";
import { selectableModelSettings } from "../utils/selectableModelSettings";
import {
  deskPrompt,
  deskResult,
  planDesk,
  type DeskStep
} from "../utils/fusionDesk";
import { useIncubatorChat } from "./useIncubatorChat";

export function useFusionDesk(signedIn: boolean) {
  const api = window.maomaoxiezuo!,
    library = api.fusionLibrary!,
    request = library.desk!;
  const queue = shallowRef<DeskQueue>(),
    settings = shallowRef<ModelSettings | null>(null);
  const books = computed(() => queue.value?.books ?? []);
  const selected = ref(""),
    ordinal = ref(0),
    origin = ref<DeskFinding["origin"]>("model");
  const book = computed(() => books.value.find((b) => b.id === selected.value));
  const finding = computed(() =>
    book.value?.findings.find(
      (f) => f.ordinal === ordinal.value && f.origin === origin.value
    )
  );
  const content = ref(""),
    error = ref(false),
    loading = ref(false),
    status = ref("");
  const deep = ref(false),
    single = ref(false),
    budget = ref(5),
    consent = ref(false);
  const running = ref(false),
    stopping = ref(false),
    current = shallowRef<DeskStep>(),
    done = ref(0),
    batchSize = ref(0);
  const plan = computed(() =>
    planDesk(
      books.value.filter((b) => !single.value || b.id === selected.value),
      deep.value,
      budget.value
    )
  );
  let disposed = false,
    sequence = 0,
    shelfKey = "",
    verifyStep: (() => Promise<boolean>) | undefined;
  onBeforeUnmount(() => {
    disposed = true;
    sequence++;
  });
  const { chat, models, busy, reply, send, waitForReply } = useIncubatorChat(
    {
      get settings() {
        return settings.value;
      },
      async verify() {
        return !!(await verifyStep?.());
      }
    },
    () => {}
  );
  const model = chat.selectedModelId;
  const locked = computed(() => running.value || busy.value || loading.value);
  const canRun = computed(
    () =>
      signedIn &&
      !!shelfKey &&
      consent.value &&
      !locked.value &&
      !!plan.value.length &&
      models.value.some((m) => m.value === model.value)
  );
  watch(
    [model, plan, locale, settings, single, deep, budget],
    () => {
      consent.value = false;
    },
    { flush: "sync" }
  );
  function select(id: string, index = 0, source?: DeskFinding["origin"]) {
    selected.value = id;
    ordinal.value = index;
    origin.value =
      source ??
      (book.value?.findings.some(
        (f) => f.ordinal === index && f.origin === "model"
      )
        ? "model"
        : "note");
  }
  async function page(head: string, id: string, index: number) {
    const result = await request({ action: "page", head, id, ordinal: index });
    if (result.type !== "page") throw new Error();
    return result.content;
  }
  watch([book, ordinal], async ([b, i], previous) => {
    const token = ++sequence;
    // A successful append in another title does not invalidate this edition.
    if (content.value && b?.id === previous[0]?.id && i === previous[1]) return;
    content.value = "";
    error.value = false;
    if (!b) return;
    try {
      const text = await page(queue.value!.head, b.id, i);
      if (token === sequence) content.value = text;
    } catch {
      if (token === sequence) error.value = true;
    }
  });
  async function update(input: DeskRequest) {
    const result = await request(input);
    if (result.type !== "queue" || disposed) throw new Error();
    queue.value = result.queue;
  }
  async function refresh() {
    if (locked.value) return;
    loading.value = true;
    sequence++;
    queue.value = undefined;
    consent.value = false;
    status.value = "";
    content.value = "";
    shelfKey = "";
    settings.value = null;
    try {
      await update({ action: "list" });
      select(book.value?.id ?? books.value[0]!.id);
      document.title = t("titleCount", { count: books.value.length });
      if (signedIn) {
        const shelf = await library.listIdeas();
        settings.value = selectableModelSettings(await api.models.list());
        shelfKey = shelf.shelfKey;
      }
    } catch {
      status.value = t(queue.value ? "noModel" : "stale");
    } finally {
      loading.value = false;
    }
  }
  void refresh();
  async function review(verdict?: DeskFinding["verdict"]) {
    const b = book.value,
      f = finding.value;
    if (locked.value || !b || !content.value || !queue.value) return;
    loading.value = true;
    consent.value = false;
    const key = { head: queue.value.head, id: b.id };
    try {
      if (verdict && f)
        await update({
          action: "verdict",
          ...key,
          ordinal: f.ordinal,
          origin: f.origin,
          verdict
        });
      else if (!verdict) {
        await update({ action: "deep", ...key, enabled: !b.deep });
        if (b.deep && book.value?.id === b.id && ordinal.value >= b.completed)
          select(b.id);
      }
    } catch {
      uiMessage.error(t("stale"));
    } finally {
      loading.value = false;
    }
  }
  async function exportReview() {
    if (locked.value || !queue.value || !window.confirm(t("exportAsk"))) return;
    loading.value = true;
    try {
      const result = await request({
        action: "export",
        head: queue.value.head
      });
      if (result.type !== "export") throw new Error();
      status.value = t("exported", { name: result.name, count: result.count });
    } catch {
      uiMessage.error(t("exportFailed"));
    } finally {
      loading.value = false;
    }
  }
  async function start() {
    if (!canRun.value) return;
    const batch = plan.value,
      approved = model.value,
      key = shelfKey,
      en = locale.value === "en-US";
    const valid = () =>
      !disposed &&
      approved === model.value &&
      models.value.some((m) => m.value === approved) &&
      key === shelfKey;
    const sameAccount = async () =>
      valid() && (await library.listIdeas()).shelfKey === key && valid();
    running.value = true;
    consent.value = false;
    done.value = 0;
    batchSize.value = batch.length;
    status.value = "";
    try {
      for (const item of batch) {
        if (!valid() || stopping.value) break;
        current.value = item;
        const { book: b, ordinal: index } = item,
          head = queue.value!.head;
        const text = await page(head, b.id, index);
        if (!valid() || stopping.value) break;
        verifyStep = async () =>
          !stopping.value &&
          (await page(head, b.id, index)) === text &&
          (await sameAccount()) &&
          !stopping.value;
        if (!(await send(deskPrompt(text, en))) || !valid()) throw new Error();
        await waitForReply();
        if (
          !valid() ||
          chat.conversationError.value ||
          reply.value?.status !== "completed"
        )
          throw new Error();
        const signal = deskResult(reply.value.content, item, text);
        if (!(await sameAccount())) throw new Error();
        await update({
          action: "append",
          head,
          id: b.id,
          ordinal: index,
          signal,
          shelfKey: key
        });
        done.value++;
        if (
          signal &&
          selected.value === b.id &&
          ordinal.value === index &&
          !finding.value
        )
          origin.value = "model";
      }
      status.value = t(stopping.value ? "paused" : "done", {
        count: done.value
      });
    } catch {
      status.value = t("failed", { count: done.value });
    } finally {
      running.value = false;
      stopping.value = false;
      current.value = undefined;
      verifyStep = undefined;
      consent.value = false;
    }
  }
  return {
    books,
    book,
    ordinal,
    finding,
    select,
    content,
    error,
    locked,
    refresh,
    review,
    exportReview,
    status,
    deep,
    single,
    budget,
    consent,
    plan,
    models,
    chat,
    model,
    canRun,
    running,
    stopping,
    current,
    done,
    batchSize,
    start
  };
}
