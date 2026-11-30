import type {
  AgentTeamBookBindingInput,
  AgentTeamMemberModelInput,
  AgentTeamProfileView,
  LinkedSkillIdsByKind,
  MaomaoxiezuoApi,
  ThinkingLevel
} from "@maomaoxiezuo/contracts/renderer";
import { agentTeamMemberParentId } from "@maomaoxiezuo/contracts/renderer";
import type {
  DualModelStageCategory,
  DualModelWorkflowPreferences
} from "../utils/dualModelWorkflowPreferences";
import {
  webnovelNarrativeModeBody,
  type WebnovelTrackPresetId
} from "../utils/webnovelOnboardingPrompts";
import {
  upsertNarrativeModeInAgentsMd,
  upsertTrackPresetInAgentsMd,
  type WebnovelNarrativeMode
} from "@maomaoxiezuo/contracts/renderer";
import { mergeBookAgentsMd } from "../utils/bookAgentsMd";
import { webnovelTrackPresetBody } from "../utils/webnovelOnboardingPrompts";
import { updateDualModelWorkflowPreferences } from "../utils/dualModelWorkflowPreferences";
import { saveBookAgentTeamBinding } from "./useBookAgentTeamBinding";
import { uiMessage } from "../ui-feedback";

export type OnboardingWorkspaceType = "short" | "script" | "long";
export type OnboardingBookPlan =
  | {
      mode: "existing";
      bookId: string;
      workspaceType: OnboardingWorkspaceType;
      trackPresetId: WebnovelTrackPresetId;
      narrativeMode?: WebnovelNarrativeMode;
    }
  | { mode: "none" };

export interface WebnovelOnboardingExecutionInput {
  bookPlan: OnboardingBookPlan;
  linkedSkillIdsByKind: LinkedSkillIdsByKind;
  skillsLoaded: boolean;
  selectedTeamId: string | null;
  selectedTeam: AgentTeamProfileView | null;
  syncTeam: boolean;
  teamBindings: AgentTeamMemberModelInput[];
  preferences: DualModelWorkflowPreferences;
  locale: "zh-CN" | "en-US";
  initialPrompt: string;
  sendImmediately: boolean;
  afterSave?: "close" | "hub" | "create-book";
  onComplete?: (ok: boolean) => void;
}

export interface WebnovelOnboardingExecutionPorts {
  api(): MaomaoxiezuoApi | undefined;
  isSettingsOpen(): boolean;
  closeSettings(): void;
  showConversation(): void;
  activeBookId(workspaceType: OnboardingWorkspaceType): string | null;
  openBook(
    bookId: string,
    workspaceType: OnboardingWorkspaceType
  ): Promise<void>;
  refreshCatalog(): Promise<unknown>;
  refreshLongBooks(options?: { force?: boolean }): Promise<void>;
  saveBookTeamBinding(input: AgentTeamBookBindingInput): Promise<void>;
  setAgentTeamMemberModels(inputs: AgentTeamMemberModelInput[]): Promise<void>;
  savePreferences(preferences: DualModelWorkflowPreferences): boolean;
  currentCategory(): DualModelStageCategory | null;
  selectModel(modelId: string): void;
  selectThinking(level: ThinkingLevel): void;
  selectTemperature(value: number): void;
  selectAgentTeamMode(mode: "team" | "normal"): void;
  nextTick(): Promise<void>;
  drainConversationRegistry(): Promise<void>;
  updateDraft(draft: string): void;
  sendMessage(): Promise<void>;
  focusComposer(): void;
  closeDialog(): void;
  onSaved?(mode: "close" | "hub" | "create-book"): void;
  success(message: string): void;
  warning(message: string): void;
  error(message: string): void;
}

/** Workspace-specific bridge assembled only after the lazy onboarding submit. */
export interface WebnovelOnboardingWorkspaceBridge {
  navigation: Pick<
    WebnovelOnboardingExecutionPorts,
    "isSettingsOpen" | "closeSettings" | "showConversation"
  >;
  books: Pick<
    WebnovelOnboardingExecutionPorts,
    | "activeBookId"
    | "openBook"
    | "refreshCatalog"
    | "refreshLongBooks"
    | "setAgentTeamMemberModels"
  > &
    Partial<
      Pick<WebnovelOnboardingExecutionPorts, "api" | "saveBookTeamBinding">
    >;
  models: Pick<WebnovelOnboardingExecutionPorts, "currentCategory"> &
    Partial<Pick<WebnovelOnboardingExecutionPorts, "savePreferences">> & {
      longWorkspaceActive(): boolean;
      selectLongModel: WebnovelletSelection;
      selectLongThinking: WebnovelletThinking;
      selectLongTemperature: WebnovelletTemperature;
      selectLongAgentTeamMode: WebnovelletTeamMode;
      selectShortModel: WebnovelletSelection;
      selectShortThinking: WebnovelletThinking;
      selectShortTemperature: WebnovelletTemperature;
      selectShortAgentTeamMode: WebnovelletTeamMode;
    };
  conversation: Pick<
    WebnovelOnboardingExecutionPorts,
    "drainConversationRegistry" | "focusComposer"
  > &
    Partial<Pick<WebnovelOnboardingExecutionPorts, "nextTick">> & {
      updateLongDraft(draft: string): void;
      updateShortDraft(draft: string): void;
      sendLongMessage(): Promise<void>;
      sendShortMessage(): Promise<void>;
    };
  ui: Pick<WebnovelOnboardingExecutionPorts, "closeDialog" | "onSaved"> &
    Partial<
      Pick<WebnovelOnboardingExecutionPorts, "success" | "warning" | "error">
    >;
}

type WebnovelletSelection = WebnovelOnboardingExecutionPorts["selectModel"];
type WebnovelletThinking = WebnovelOnboardingExecutionPorts["selectThinking"];
type WebnovelletTemperature =
  WebnovelOnboardingExecutionPorts["selectTemperature"];
type WebnovelletTeamMode =
  WebnovelOnboardingExecutionPorts["selectAgentTeamMode"];

function errorText(error: unknown): string {
  return error instanceof Error && error.message.trim()
    ? error.message
    : String(error || "Unknown error");
}

export function useWebnovelOnboardingExecution(
  ports: WebnovelOnboardingExecutionPorts
) {
  async function execute(
    input: WebnovelOnboardingExecutionInput
  ): Promise<{ ok: boolean; summary: string }> {
    const { bookPlan } = input;
    let bookId = bookPlan.mode === "existing" ? bookPlan.bookId : "";
    let title = "";
    let presetWarning = false;
    let narrativeModeWarning = false;
    let styleAnchorWarning = false;
    try {
      if (bookPlan.mode === "existing") {
        if (ports.isSettingsOpen()) ports.closeSettings();
        ports.showConversation();
        if (ports.activeBookId(bookPlan.workspaceType) !== bookId)
          await ports.openBook(bookId, bookPlan.workspaceType);
        await ports.nextTick();
        await ports.drainConversationRegistry();
        if (ports.activeBookId(bookPlan.workspaceType) !== bookId)
          throw new Error("所选作品没有成功打开，配置已中止。");
        const api = ports.api();
        if (!api) throw new Error("当前环境无法访问作品存储。");
        if (input.skillsLoaded) {
          if (bookPlan.workspaceType === "long") {
            const summary = (await api.long.list()).books.find(
              (book) => book.id === bookId
            );
            if (!summary) throw new Error("找不到所选长篇作品的最新绑定信息。");
            await api.long.updateBindings({
              bookId,
              linkedMaterialIdsByKind: summary.linkedMaterialIdsByKind,
              linkedSkillIdsByKind: input.linkedSkillIdsByKind,
              ...(summary.linkedResourceStageScopes
                ? {
                    linkedResourceStageScopes: summary.linkedResourceStageScopes
                  }
                : {})
            });
            await ports.refreshLongBooks({ force: true });
            title = summary.title;
          } else {
            const snapshot = await api.catalog.index();
            const book = snapshot.books.find(
              (candidate) => candidate.id === bookId
            );
            if (!book) throw new Error("找不到所选作品的最新绑定信息。");
            if (book.projectRevision === undefined)
              throw new Error("作品缺少版本号，无法安全更新云端技能绑定。");
            await api.catalog.updateBook({
              bookId,
              baseProjectRevision: book.projectRevision,
              linkedMaterialIdsByKind: book.linkedMaterialIdsByKind,
              linkedSkillIdsByKind: input.linkedSkillIdsByKind
            });
            await ports.refreshCatalog();
            title = book.title;
          }
        } else {
          title =
            bookPlan.workspaceType === "long"
              ? ((await api.long.list()).books.find(
                  (book) => book.id === bookId
                )?.title ?? "")
              : ((await api.catalog.index()).books.find(
                  (book) => book.id === bookId
                )?.title ?? "");
        }
        await ports.saveBookTeamBinding({
          bookId,
          workspaceType: bookPlan.workspaceType,
          teamIds: input.selectedTeamId ? [input.selectedTeamId] : []
        });
      }

      if (bookPlan.mode === "existing") {
        const api = ports.api();
        if (!api) throw new Error("当前环境无法访问作品规则文件。");
        const body = webnovelTrackPresetBody(
          input.locale,
          bookPlan.trackPresetId
        );
        if (
          bookPlan.trackPresetId !== "none" ||
          bookPlan.narrativeMode !== undefined
        ) try {
          const merged = await mergeBookAgentsMd(
            api,
            { id: bookId, title, workspaceType: bookPlan.workspaceType },
            (content) => {
              const withTrack =
                bookPlan.trackPresetId === "none"
                  ? { ok: true as const, content }
                  : upsertTrackPresetInAgentsMd(content, body);
              if (!withTrack.ok) return withTrack;
              return bookPlan.narrativeMode === undefined
                ? withTrack
                : upsertNarrativeModeInAgentsMd(
                    withTrack.content,
                    webnovelNarrativeModeBody(
                      input.locale,
                      bookPlan.narrativeMode
                    )
                  );
            }
          );
          if (!merged.ok) {
            narrativeModeWarning = true;
            presetWarning = bookPlan.trackPresetId !== "none";
            ports.warning("创作轨道或赛道预设未写入：作品 AGENTS.md 已达到长度限制。");
          }
        } catch (error) {
          narrativeModeWarning = true;
          presetWarning = bookPlan.trackPresetId !== "none";
          ports.warning(`创作轨道或赛道预设未写入：${errorText(error)}`);
        }
      }

      if (
        bookPlan.mode === "existing" &&
        input.selectedTeamId &&
        input.selectedTeam &&
        input.syncTeam
      ) {
        const parentAgentId =
          bookPlan.workspaceType === "long"
            ? "long"
            : bookPlan.workspaceType === "script"
              ? "script"
              : "short";
        const resolvedParentId = agentTeamMemberParentId(
          input.selectedTeam,
          parentAgentId
        );
        const bindings = input.teamBindings.filter(
          (binding) =>
            binding.teamId === input.selectedTeamId &&
            binding.parentAgentId === resolvedParentId
        );
        if (bindings.length) await ports.setAgentTeamMemberModels(bindings);
      }

      const preferences = {
        ...input.preferences,
        onboardingDismissed: true
      };
      if (!ports.savePreferences(preferences))
        throw new Error("双模型偏好没有成功保存。");
      const category = ports.currentCategory() ?? "planning";
      const slot = preferences[category];
      if (slot.modelId) {
        ports.selectModel(slot.modelId);
        const validThinking = slot.thinkingLevel ?? "off";
        ports.selectThinking(validThinking);
        if (validThinking === "off" && slot.temperature !== undefined)
          ports.selectTemperature(slot.temperature);
      }
      if (bookPlan.mode === "existing")
        ports.selectAgentTeamMode(input.selectedTeamId ? "team" : "normal");

      if (bookPlan.mode === "existing") {
        await ports.nextTick();
        await ports.drainConversationRegistry();
        const prompt = input.initialPrompt.trim();
        if (prompt) {
          ports.updateDraft(prompt);
          if (input.sendImmediately) await ports.sendMessage();
          else ports.focusComposer();
        } else {
          ports.focusComposer();
        }
      }

      const modelName = (id: string | null) => id || "未选择";
      const summary =
        bookPlan.mode === "none"
          ? `双模型默认配置已保存 · 规划用 ${modelName(preferences.planning.modelId)} / 写作用 ${modelName(preferences.drafting.modelId)}`
          : `已就绪：《${title || bookId}》· 规划用 ${modelName(preferences.planning.modelId)} / 写作用 ${modelName(preferences.drafting.modelId)} · ${input.selectedTeam ? `团队 ${input.selectedTeam.name}` : "单主创模式"}${input.skillsLoaded ? " · 云端技能绑定已保存" : ""}${presetWarning ? " · 赛道预设未写入" : ""}${narrativeModeWarning ? " · 创作轨道未写入" : ""}${styleAnchorWarning ? " · 初始文风锚点未写入" : ""}`;
      ports.success(summary);
      const afterSave = input.afterSave ?? "close";
      if (ports.onSaved) ports.onSaved(afterSave);
      else ports.closeDialog();
      input.onComplete?.(true);
      return { ok: true, summary };
    } catch (error) {
      const summary = `配置未完成：${errorText(error)}`;
      ports.error(summary);
      input.onComplete?.(false);
      return { ok: false, summary };
    }
  }

  return { execute };
}

export function runWebnovelOnboardingExecution(
  input: WebnovelOnboardingExecutionInput,
  bridge: WebnovelOnboardingWorkspaceBridge
): Promise<{ ok: boolean; summary: string }> {
  const { models, conversation } = bridge;
  return useWebnovelOnboardingExecution({
    ...bridge.navigation,
    ...bridge.books,
    api: bridge.books.api ?? (() => window.maomaoxiezuo),
    saveBookTeamBinding:
      bridge.books.saveBookTeamBinding ?? saveBookAgentTeamBinding,
    ...models,
    savePreferences:
      models.savePreferences ?? updateDualModelWorkflowPreferences,
    selectModel: (id) =>
      models.longWorkspaceActive()
        ? models.selectLongModel(id)
        : models.selectShortModel(id),
    selectThinking: (level) =>
      models.longWorkspaceActive()
        ? models.selectLongThinking(level)
        : models.selectShortThinking(level),
    selectTemperature: (value) =>
      models.longWorkspaceActive()
        ? models.selectLongTemperature(value)
        : models.selectShortTemperature(value),
    selectAgentTeamMode: (mode) =>
      models.longWorkspaceActive()
        ? models.selectLongAgentTeamMode(mode)
        : models.selectShortAgentTeamMode(mode),
    ...conversation,
    nextTick: conversation.nextTick ?? (() => nextTick()),
    updateDraft: (draft) =>
      models.longWorkspaceActive()
        ? conversation.updateLongDraft(draft)
        : conversation.updateShortDraft(draft),
    sendMessage: () =>
      models.longWorkspaceActive()
        ? conversation.sendLongMessage()
        : conversation.sendShortMessage(),
    ...bridge.ui,
    success: bridge.ui.success ?? uiMessage.success,
    warning: bridge.ui.warning ?? uiMessage.warning,
    error: bridge.ui.error ?? uiMessage.error
  }).execute(input);
}
import { nextTick } from "vue";
