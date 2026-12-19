import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch
} from "vue";
import {
  estimateConversationPromptTokens,
  FUSION_IDEA_LIMITS,
  type MaomaoxiezuoApi,
  type ModelSettings
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator, locale } from "../i18n";
import { uiMessage } from "../ui-feedback";
import { useFusionLineup } from "./useFusionLineup";
import { useFusionContest, type ContestAction } from "./useFusionContest";
import { useIncubatorChat } from "./useIncubatorChat";
import { verifyClips, type Clip } from "../utils/fusionEvidence";
import {
  allEvidence,
  blendPrompt,
  extractHighlight,
  extractionPrompt,
  readPitch,
  readCuts,
  type StoryPitch,
  serialIssue,
  type Highlight
} from "../utils/smartFusion";

import {
  cutPrompt,
  revisionPlan,
  sameConsequences,
  type Cut
} from "../utils/fusionChain";
import { suggestedGenre, stepLabels } from "../utils/fusionSerial";
import { specificFusionGenre } from "../utils/longFusionTrial";
import { sourceT } from "../i18n/fusionSources";
const t = createScopedTranslator("components.longWorkspaceModule");
export function useSmartFusion(
  props: { settings: ModelSettings | null },
  api: MaomaoxiezuoApi
) {
  const clip = shallowRef<Clip | null>(null);
  const consent = ref(false);
  const genre = ref(""),
    direction = ref("");
  const rows = ref<Highlight[]>([]);
  const selected = computed(() => rows.value.filter((r) => r.selected));
  const main = ref("");
  const drive = ref("");
  watch(
    selected,
    (items) => {
      if (!items.some((r) => r.clip.page.book.key === main.value))
        main.value = "";
    },
    { flush: "sync" }
  );
  const inferred = computed(() => suggestedGenre(selected.value, main.value));
  const target = computed(
    () => specificFusionGenre(genre.value.trim() || inferred.value) ?? ""
  );
  const blend = ref(false);
  const en = computed(() => locale.value === "en-US");
  const closeRead = ref(false);
  watch(
    [blend, () => selected.value.map((r) => r.clip.page.chapterId)],
    () => {
      closeRead.value = false;
    },
    { flush: "sync" }
  );
  const plan = computed(() =>
    blendPrompt(
      rows.value,
      target.value,
      direction.value,
      en.value,
      closeRead.value,
      main.value,
      drive.value
    )
  );
  const pitch = ref<ReturnType<typeof readPitch>>();
  const cuts = ref<Cut[]>([]);
  watch(
    pitch,
    () => {
      cuts.value = [];
    },
    { flush: "sync" }
  );
  const drift = computed(() => {
    const issue = serialIssue(pitch.value, target.value);
    return issue ? sourceT(issue, { genre: target.value }) : "";
  });
  // A half-written note cannot follow the next chapter or selection by accident.
  const notes = ref(new Map<string, string>());
  const noteKey = computed(() => {
    const c = clip.value;
    return c
      ? JSON.stringify([
          c.page.book.key,
          c.page.chapterId,
          c.start,
          c.text.length
        ])
      : "";
  });
  const manual = computed({
    get: () => notes.value.get(noteKey.value) ?? "",
    set: (value: string) => {
      if (value) notes.value.set(noteKey.value, value);
      else notes.value.delete(noteKey.value);
    }
  });
  const problem = ref("");
  const message = computed(() =>
    blend.value
      ? plan.value?.message
      : clip.value?.text
        ? extractionPrompt(clip.value.text, en.value)
        : undefined
  );
  const tokens = computed(() =>
    message.value
      ? estimateConversationPromptTokens({ message: message.value })
      : 0
  );
  const ready = ref(false);
  let shelfKey = "";
  let disposed = false;
  onBeforeUnmount(() => {
    disposed = true;
  });
  onMounted(async () => {
    try {
      shelfKey = (await api.fusionLibrary!.listIdeas()).shelfKey;
      ready.value = !!shelfKey;
    } catch {
      uiMessage.warning(t("geneLoadError"));
    }
  });
  watch(
    clip,
    () => {
      consent.value = false;
      problem.value = "";
    },
    { flush: "sync" }
  );
  watch(
    () =>
      JSON.stringify([
        plan.value?.message,
        selected.value.map((r) => [
          r.clip.page.book.key,
          r.clip.page.chapterId,
          r.clip.start
        ])
      ]),
    () => {
      contest.reset();
      pitch.value = undefined;
      problem.value = "";
    },
    { flush: "sync" }
  );
  function removeBook(key: string) {
    rows.value = rows.value.filter((r) => r.clip.page.book.key !== key);
    for (const id of notes.value.keys())
      if (id.startsWith(`[${JSON.stringify(key)},`)) notes.value.delete(id);
  }
  function add(row: Highlight) {
    rows.value.unshift(row);
    blend.value = true;
    problem.value = "";
  }
  function note() {
    if (
      !clip.value ||
      [...clip.value.text].length < 8 ||
      !manual.value.trim() ||
      busy.value
    )
      return;
    add({
      clip: clip.value,
      focus: manual.value.trim(),
      event: "",
      appeal: "",
      selected: false,
      locked: false
    });
    manual.value = "";
  }
  type Request =
    | { kind: "checked"; points: Highlight[]; valid: () => boolean }
    | { kind: "extract"; source: Clip }
    | { kind: "blend"; message: string; points: Highlight[] }
    | {
        kind: "review" | "repair";
        message: string;
        points: Highlight[];
        story: StoryPitch;
      };
  let pending: Request | undefined;
  async function verify(clips: Clip[]) {
    try {
      if (
        shelfKey &&
        (await verifyClips(api, clips)) &&
        (await api.fusionLibrary!.listIdeas()).shelfKey === shelfKey &&
        !disposed
      )
        return true;
    } catch {
      /* missing/deleted sources and account changes fail closed */
    }
    if (!disposed) problem.value = t("sfStale");
    return false;
  }
  const runtime = useIncubatorChat(
    {
      get settings() {
        return props.settings;
      },
      async verify() {
        const item = pending;
        if (!item) return false;
        const ok = await verify(
          item.kind === "extract"
            ? [item.source]
            : allEvidence(item.points).map((r) => r.clip)
        );
        return (
          ok &&
          item === pending &&
          (item.kind === "checked"
            ? item.valid()
            : item.kind === "extract"
              ? item.source === clip.value && consent.value
              : plan.value?.message === item.message &&
                (item.kind === "blend" || pitch.value === item.story))
        );
      }
    },
    () => {}
  );
  const { chat, models, reply, send } = runtime;
  async function sendChecked(
    message: string,
    points: Highlight[],
    valid: () => boolean
  ) {
    const request: Request = { kind: "checked", points, valid };
    pending = request;
    try {
      return await send(message);
    } finally {
      if (pending === request) pending = undefined;
    }
  }
  const shared = { runtime, selected, en, problem, sendChecked };
  const lineup = useFusionLineup({ ...shared, verify });
  const contest = useFusionContest({ ...shared, plan, pitch });
  const busy = computed(
    () => runtime.busy.value || !!contest.phase.value || lineup.working
  );
  function compete(action?: ContestAction) {
    if (blend.value && canRun.value) void contest.start(action);
  }
  watch(
    chat.selectedModelId,
    () => {
      contest.reset();
      closeRead.value = false;
      consent.value = false;
    },
    { flush: "sync" }
  );
  const canRun = computed(
    () =>
      ready.value &&
      !busy.value &&
      !!message.value &&
      models.value.some((m) => m.value === chat.selectedModelId.value) &&
      (blend.value
        ? !!target.value
        : consent.value && [...(clip.value?.text ?? "")].length >= 8)
  );
  const followUps = computed(() => {
    const story = pitch.value;
    if (!story || typeof story === "string" || !blend.value || !plan.value)
      return;
    const review = drift.value
      ? ""
      : cutPrompt(story, selected.value, en.value);
    const revision = revisionPlan(story, !!drift.value, cuts.value);
    const repair = revision
      ? (blendPrompt(
          rows.value,
          target.value,
          direction.value,
          en.value,
          false,
          main.value,
          drive.value,
          revision
        )?.message ?? "")
      : "";
    return { story, review, repair };
  });
  const extra = computed(() => {
    const actions = followUps.value;
    const estimate = (value?: string) =>
      value ? estimateConversationPromptTokens({ message: value }) : 0;
    return {
      review: estimate(actions?.review),
      repair: estimate(actions?.repair),
      cuts: cuts.value,
      disabled: !canRun.value
    };
  });
  async function follow(kind: "review" | "repair") {
    const actions = followUps.value;
    if (!canRun.value || !actions?.[kind] || !plan.value) return;
    problem.value = "";
    const request: Request = {
      kind,
      points: selected.value,
      story: actions.story,
      message: plan.value.message
    };
    pending = request;
    if (!(await send(actions[kind])) && pending === request)
      pending = undefined;
  }
  async function run() {
    if (!canRun.value || !message.value) return;
    problem.value = "";
    contest.reset();
    pitch.value = undefined;
    const request: Request = blend.value
      ? { kind: "blend", message: message.value, points: selected.value }
      : { kind: "extract", source: clip.value! };
    pending = request;
    if (!(await send(message.value)) && pending === request)
      pending = undefined;
    if (request.kind === "extract") consent.value = false;
  }
  watch(
    () => (reply.value?.status === "completed" ? reply.value.id : null),
    (id) => {
      if (
        !id ||
        !pending ||
        pending.kind === "checked" ||
        !reply.value ||
        chat.conversationError.value
      )
        return;
      const item = pending;
      pending = undefined;
      const raw = reply.value.content;
      if (item.kind === "extract") {
        const result = extractHighlight(raw, item.source);
        if (!result) problem.value = t("sfInvalidQuote");
        else add(result);
      } else if (plan.value?.message === item.message) {
        if (item.kind !== "blend" && pitch.value !== item.story) return;
        if (item.kind === "review") {
          const result = readCuts(raw, item.story, item.points);
          if (!result) problem.value = sourceT("badReview");
          else cuts.value = result;
          return;
        }
        const result = readPitch(raw, item.points);
        if (
          item.kind === "repair" &&
          (!result ||
            typeof result === "string" ||
            serialIssue(result, target.value))
        )
          problem.value = sourceT("badRepair");
        else if (
          item.kind === "repair" &&
          result &&
          typeof result !== "string" &&
          sameConsequences(result, item.story)
        )
          problem.value = sourceT("unchanged");
        else if (!result) problem.value = t("sfInvalidPitch");
        else if (item.kind === "repair" && typeof result !== "string")
          contest.remember(result);
        else pitch.value = result;
      }
    }
  );
  async function seed() {
    const result = pitch.value;
    const current = plan.value;
    if (
      busy.value ||
      drift.value ||
      !current ||
      !result ||
      typeof result === "string"
    )
      return;
    if (
      !(await verify(allEvidence(selected.value).map((r) => r.clip))) ||
      current !== plan.value ||
      result !== pitch.value
    )
      return;
    const {
      title,
      genre,
      synopsis,
      hook,
      relationships,
      conflict,
      blend: why
    } = result;
    const combined = current.elements + "\n" + why;
    const moveExplanation = combined.length > FUSION_IDEA_LIMITS.elements;
    const arc = [
      current.drive && `${sourceT("drive")} · ${current.drive}`,
      ...(
        [
          "promise",
          "anchor",
          "first",
          "gain",
          "next",
          "change",
          "later"
        ] as const
      ).map(
        (k) =>
          `${sourceT(k === "first" || k === "next" || k === "later" ? stepLabels[k] : k)} · ${result[k]}`
      ),
      ...result.uses.map(
        (u) =>
          `#${u.item} (${sourceT(stepLabels[u.stage])}) → #${u.affects} · ${u.turn}\n${sourceT("cutNote", { n: u.item })} · ${u.effect}`
      ),
      moveExplanation && `${t("sfWhy")} · ${why}`
    ]
      .filter(Boolean)
      .join("\n");
    return {
      title,
      genre,
      synopsis,
      hook,
      relationships,
      conflict: [direction.value.trim(), conflict].filter(Boolean).join("\n"),
      arc,
      elements: moveExplanation ? current.elements : combined
    };
  }
  return {
    clip,
    closeRead,
    consent,
    genre,
    main,
    drive,
    inferred,
    target,
    direction,
    rows,
    selected,
    blend,
    plan,
    pitch,
    drift,
    manual,
    problem,
    tokens,
    ready,
    getShelfKey: () => shelfKey,
    removeBook,
    add,
    note,
    chat,
    busy,
    models,
    canRun,
    extra,
    follow,
    compete,
    lineup,
    board: contest.board,
    phase: contest.phase,
    stageCost: contest.stageCost,
    firstCost: contest.firstCost,
    stop: contest.stop,
    run,
    seed
  };
}
