import { nextTick } from "vue";
import type {
  MaomaoxiezuoApi,
  ModelConfig
} from "@maomaoxiezuo/contracts/renderer";
import type { CreateCreativeBookPayload } from "../components/WorkspaceDialogLayer.types";
import { getActiveLocale } from "../i18n";
import { uiMessage } from "../ui-feedback";
import {
  type DualModelStageCategory,
  type DualModelWorkflowPreferences
} from "../utils/dualModelWorkflowPreferences";
import {
  genreStyleAnchorForBook,
  webnovelGenreSuiteAnchorBody,
  webnovelNarrativeModeBody,
  webnovelTrackPresetBody
} from "../utils/webnovelOnboardingPrompts";
import {
  DEFAULT_WEBNOVEL_NARRATIVE_MODE,
  upsertGenreSuiteInAgentsMd,
  upsertNarrativeModeInAgentsMd,
  upsertStyleAnchorInAgentsMd,
  upsertTrackPresetInAgentsMd
} from "@maomaoxiezuo/contracts/renderer";
import type { WebnovelNarrativeMode } from "@maomaoxiezuo/contracts/renderer";
import { mergeBookAgentsMd } from "../utils/bookAgentsMd";

export interface CreateBookWebnovelStagePatch {
  modelId?: string;
  thinkingLevel?: NonNullable<
    DualModelWorkflowPreferences["planning"]["thinkingLevel"]
  >;
  temperature?: number;
}

export interface CreateBookWebnovelSetupContext {
  api?(): MaomaoxiezuoApi | undefined;
  /** @deprecated Legacy callers may pass model settings; creation ignores them. */
  models?: readonly ModelConfig[];
  preferences?: DualModelWorkflowPreferences;
  currentCategory?(): DualModelStageCategory | null;
  isBookActive?(bookId: string, workspaceType: "short" | "long"): boolean;
  savePreferences?(value: DualModelWorkflowPreferences): boolean;
  applyStage?(patch: CreateBookWebnovelStagePatch): void;
  openWorkflowHub(): void;
  drainConversationRegistry?(): Promise<void>;
  dispatchPrompt?(payload: {
    prompt: string;
    sendImmediately: boolean;
  }): Promise<void>;
}

function pickedSkillIds(input: CreateCreativeBookPayload): string[] {
  return Object.values(input.linkedSkillIdsByKind ?? {})
    .flatMap((values) => values ?? [])
    .filter((id) => id.startsWith("cloud:"));
}

async function bindRecommendedSkills(
  api: MaomaoxiezuoApi,
  input: CreateCreativeBookPayload,
  bookId: string,
  presetId: NonNullable<
    CreateCreativeBookPayload["webnovelSetup"]
  >["trackPresetId"]
): Promise<void> {
  if (input.workspaceType === "long" || pickedSkillIds(input).length) return;
  const cloudSkills = api.maomaoCloudSkills;
  if (!cloudSkills) return;
  const catalog = await cloudSkills.syncCatalog();
  const preferred = [
    "maomao-webnovel-exemplars",
    "maomao-webnovel-short-structure",
    "maomao-webnovel-short-prose",
    ...(presetId !== "short_twist" && presetId !== "none"
      ? ["maomao-webnovel-long-pacing"]
      : [])
  ];
  const cloudRefs = preferred
    .filter((id) => catalog.items.some((item) => item.skillId === id))
    .map((id) => `cloud:${id}`);
  if (!cloudRefs.length) return;
  const snapshot = await api.catalog.index();
  const book = snapshot.books.find((item) => item.id === bookId);
  if (!book || book.projectRevision === undefined)
    throw new Error("Created book cannot be safely updated.");
  await api.catalog.updateBook({
    bookId,
    baseProjectRevision: book.projectRevision,
    linkedMaterialIdsByKind: book.linkedMaterialIdsByKind,
    linkedSkillIdsByKind: { general: [], plot: cloudRefs, style: [], other: [] }
  });
}

export async function applyCreateBookWebnovelSetup(
  bookId: string,
  input: CreateCreativeBookPayload,
  context: CreateBookWebnovelSetupContext
): Promise<void> {
  const setup = input.webnovelSetup;
  if (!setup) return;
  await nextTick();
  const api = context.api?.() ?? window.maomaoxiezuo;
  if (input.workspaceType === "script") return;
  const workspaceType = input.workspaceType;
  const isStillActive = () =>
    context.isBookActive?.(bookId, workspaceType) ?? true;
  const afterCreateAction =
    setup.afterCreateAction ??
    (setup.openWorkflowHubAfterCreate ? "open-hub" : "workspace");
  const finish = async () => {
    if (!isStillActive()) return;
    if (afterCreateAction === "open-hub") context.openWorkflowHub();
    else if (
      afterCreateAction === "start-chat" &&
      setup.initialPrompt?.trim() &&
      context.dispatchPrompt
    ) {
      await context.drainConversationRegistry?.();
      if (!isStillActive()) return;
      await context.dispatchPrompt({
        prompt: setup.initialPrompt.trim(),
        sendImmediately: true
      });
    }
  };
  if (!api) {
    uiMessage.warning("作品已创建，但网文预设服务暂不可用。");
    await finish();
    return;
  }
  const book = {
    id: bookId,
    title: input.title,
    workspaceType: input.workspaceType
  };
  const narrativeMode: WebnovelNarrativeMode =
    setup.narrativeMode ?? DEFAULT_WEBNOVEL_NARRATIVE_MODE;

  if (!setup.applyWebnovelPreset) {
    try {
      const saved = await mergeBookAgentsMd(api, book, (content) =>
        upsertNarrativeModeInAgentsMd(
          content,
          webnovelNarrativeModeBody(getActiveLocale(), narrativeMode)
        )
      );
      if (!saved.ok)
        uiMessage.warning("作品已创建，但创作轨道未能写入 AGENTS.md。");
    } catch {
      uiMessage.warning("作品已创建，但创作轨道未能写入 AGENTS.md。");
    }
    await finish();
    return;
  }

  try {
    const body = webnovelTrackPresetBody(
      getActiveLocale(),
      setup.trackPresetId
    );
    const anchor = genreStyleAnchorForBook(
      input.workspaceType,
      input.genre,
      input.title,
      setup.trackPresetId,
      narrativeMode,
      setup.genreSuiteId
    );
    const suiteBody = webnovelGenreSuiteAnchorBody(
      workspaceType,
      input.genre,
      setup.genreSuiteId
    );
    const merged = await mergeBookAgentsMd(api, book, (content) => {
      let nextContent = content;
      if (setup.trackPresetId !== "none") {
        const tracked = upsertTrackPresetInAgentsMd(content, body);
        if (!tracked.ok) return tracked;
        nextContent = tracked.content;
      }
      const mode = upsertNarrativeModeInAgentsMd(
        nextContent,
        webnovelNarrativeModeBody(getActiveLocale(), narrativeMode)
      );
      if (!mode.ok) return mode;
      const suite = upsertGenreSuiteInAgentsMd(mode.content, suiteBody);
      if (!suite.ok || !anchor) return suite;
      return upsertStyleAnchorInAgentsMd(
        suite.content,
        anchor,
        "initial_preset"
      );
    });
    if (!merged.ok)
      uiMessage.warning(
        merged.reason || "作品已创建，但赛道或文风锚点未能写入。"
      );
  } catch {
    uiMessage.warning("作品已创建，但赛道或文风锚点未能写入。");
  }

  try {
    await bindRecommendedSkills(api, input, bookId, setup.trackPresetId);
  } catch {
    uiMessage.warning("作品已创建，但推荐云端技能未能绑定。");
  }
  await finish();
}
