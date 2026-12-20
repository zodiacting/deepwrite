import { computed, onBeforeUnmount, shallowRef, ref, type Ref } from "vue";
import { estimateConversationPromptTokens } from "@maomaoxiezuo/contracts/renderer";
import { uiMessage } from "../ui-feedback";
import { sourceT } from "../i18n/fusionSources";
import { developPrompt, routePrompt } from "../utils/fusionContestPrompt";
import {
  readDecision,
  readDevelopment,
  readRoutes,
  shuffled,
  type Decision,
  type Path,
  type Route
} from "../utils/fusionContest";
import {
  serialIssue,
  type Highlight,
  type StoryPitch,
  type blendPrompt,
  type readPitch
} from "../utils/smartFusion";
import type { useIncubatorChat } from "./useIncubatorChat";

type Plan = NonNullable<ReturnType<typeof blendPrompt>>;
type Saved = { story: StoryPitch; revised: boolean };
export type ContestAction = Path | "judge";
export type ContestBoard = {
  routes: Route[];
  judging: boolean;
  decision: Decision | undefined;
  active: Path | undefined;
  revised: boolean;
  saved: Path[];
  cost: Record<ContestAction, number>;
};
const estimate = (message: string) =>
  estimateConversationPromptTokens({ message });

export function useFusionContest(ctx: {
  runtime: ReturnType<typeof useIncubatorChat>;
  plan: Readonly<Ref<Plan | undefined>>;
  selected: Readonly<Ref<Highlight[]>>;
  en: Readonly<Ref<boolean>>;
  pitch: Ref<ReturnType<typeof readPitch>>;
  problem: Ref<string>;
  askAuthor: (question: string, raw: string, action?: ContestAction) => void;
  sendChecked: (
    message: string,
    points: Highlight[],
    valid: () => boolean
  ) => Promise<boolean | undefined>;
}) {
  const { runtime, plan, en, pitch, problem } = ctx;
  const { chat, reply, waitForReply } = runtime;
  const phase = ref<"drafting" | "judging" | "developing" | "">("");
  const routes = shallowRef<Route[]>([]);
  const decision = shallowRef<Decision>();
  const active = ref<Path>();
  const saved = shallowRef<Partial<Record<Path, Saved>>>({});
  const prompt = computed(() =>
    plan.value ? routePrompt(plan.value, en.value) : ""
  );
  const firstCost = computed(() => (prompt.value ? estimate(prompt.value) : 0));
  const stageCost = ref(0);
  const board = computed<ContestBoard | undefined>(() => {
    const p = plan.value;
    if (!p || !routes.value.length) return;
    const cost = (list: Route[]) => estimate(developPrompt(p, list, en.value));
    return {
      routes: routes.value,
      judging: phase.value === "judging",
      decision: decision.value,
      active: active.value,
      revised: !!(active.value && saved.value[active.value]?.revised),
      saved: Object.keys(saved.value) as Path[],
      cost: {
        judge: cost(routes.value),
        ...Object.fromEntries(routes.value.map((r) => [r.path, cost([r])]))
      } as ContestBoard["cost"]
    };
  });
  let epoch = 0;
  function reset() {
    epoch++;
    routes.value = [];
    decision.value = undefined;
    active.value = undefined;
    saved.value = {};
  }
  function remember(story: StoryPitch, revised = true) {
    pitch.value = story;
    if (active.value)
      saved.value = { ...saved.value, [active.value]: { story, revised } };
  }
  function abortCurrent() {
    if (chat.canStop.value)
      void chat
        .stopGeneration()
        .catch(() => uiMessage.warning(sourceT("abortFailed")));
  }
  function stop() {
    epoch++;
    abortCurrent();
  }
  onBeforeUnmount(() => {
    epoch++;
  });
  async function start(
    action?: ContestAction,
    clarification = "",
    answering = false
  ) {
    const p = plan.value;
    if (!p || phase.value || runtime.busy.value) return;
    const chosen = routes.value.find((r) => r.path === action);
    if (
      action &&
      !chosen &&
      (action !== "judge" || !routes.value.length || decision.value)
    )
      return;
    problem.value = "";
    if (chosen && saved.value[chosen.path]) {
      active.value = chosen.path;
      pitch.value = saved.value[chosen.path]!.story;
      return;
    }
    const token = ++epoch,
      model = chat.selectedModelId.value,
      points = ctx.selected.value;
    const valid = () =>
      token === epoch &&
      chat.selectedModelId.value === model &&
      plan.value?.message === p.message;
    async function ask(message: string) {
      stageCost.value = estimate(clarification + message);
      if (
        !valid() ||
        !(await ctx.sendChecked(clarification + message, points, valid))
      )
        return;
      // A stop can arrive before the transport has a run id. Abort on acceptance too.
      if (!valid()) {
        abortCurrent();
        return;
      }
      await waitForReply();
      if (
        valid() &&
        reply.value?.status === "completed" &&
        !chat.conversationError.value
      )
        return reply.value.content;
    }
    try {
      if (!action) {
        phase.value = "drafting";
        const raw = await ask(
          answering ? routePrompt(p, en.value, false) : prompt.value
        );
        if (!valid()) return;
        const result = raw ? readRoutes(raw, points) : undefined;
        if (!result || result.issue) {
          if (!problem.value && !chat.conversationError.value)
            uiMessage.warning(
              sourceT(result?.issue ?? "routeInvalid", {
                path: result?.path ? sourceT(result.path) : "",
                n: result?.item ?? 0
              }),
              { duration: 6000 }
            );
          return;
        }
        if (result.question) {
          if (pitch.value && typeof pitch.value !== "string") {
            problem.value = result.question;
            return;
          }
          reset();
          ctx.askAuthor(result.question, raw!);
          return;
        }
        if (!result.routes) return;
        pitch.value = undefined;
        active.value = undefined;
        saved.value = {};
        decision.value = undefined;
        routes.value = result.routes;
        // A shortlist is a result, not permission to pay for another turn.
        return;
      }
      if (!valid()) return;
      phase.value = chosen ? "developing" : "judging";
      const order = chosen ? [chosen] : shuffled(routes.value);
      const raw = await ask(developPrompt(p, order, en.value));
      if (!valid()) return;
      const clarificationQuestion = raw && readRoutes(raw, points)?.question;
      if (clarificationQuestion) {
        // The previously developed route remains available in saved.
        active.value = undefined;
        ctx.askAuthor(clarificationQuestion, raw!, action);
        return;
      }
      const ranked =
        !chosen && raw ? readDecision(raw, order, points) : undefined;
      const route =
        chosen ?? order.find((r) => r.path === ranked?.decision.winner);
      if (!route) {
        if (!problem.value && !chat.conversationError.value)
          uiMessage.warning(sourceT("badDecision"));
        return;
      }
      const story = readDevelopment(
        ranked?.story ?? raw ?? "",
        route,
        points,
        p.data.genre
      );
      if (
        !story ||
        (pitch.value &&
          typeof pitch.value !== "string" &&
          serialIssue(story, p.data.genre))
      ) {
        if (!problem.value && !chat.conversationError.value)
          uiMessage.warning(sourceT("badDevelopment"));
        return;
      }
      if (ranked) decision.value = ranked.decision;
      active.value = route.path;
      remember(story, false);
    } catch {
      if (valid() && !problem.value)
        uiMessage.warning(sourceT("contestStopped"));
    } finally {
      phase.value = "";
    }
  }
  return { phase, stageCost, firstCost, board, reset, stop, start, remember };
}
