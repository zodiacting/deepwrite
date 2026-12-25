import {
  BookPlotFusionStateSchema,
  createEnvelope,
  type BookPlotFusionBookRef,
  type BookPlotFusionRunPayload,
  type CommandEnvelope,
  type CommandResult
} from "@maomaoxiezuo/contracts";
import { createId } from "@maomaoxiezuo/shared";
import {
  planBookPlotFusionPrefix,
  type SessionFusionPrefixState
} from "./prefix";

type WorkspaceContext = NonNullable<
  import("@maomaoxiezuo/contracts").SessionPromptCommandPayload["workspaceContext"]
>;
type PlannerInput = Parameters<typeof planBookPlotFusionPrefix>[0];
type PreviewBlock = PlannerInput["state"]["blocks"][string];
type SourcePreview = Awaited<ReturnType<PlannerInput["previewBlock"]>>;

export interface BookPlotFusionPromptPlan {
  payload: BookPlotFusionRunPayload;
  nextState: SessionFusionPrefixState;
}

export interface PrepareBookPlotFusionPromptInput {
  sessionId: string;
  replaceHistory?: boolean;
  prepareHandoff?: boolean;
  workspaceContext?: WorkspaceContext | undefined;
  budgetTokens: number;
  coreRequest(command: CommandEnvelope): Promise<CommandResult>;
  previewBlock(block: PreviewBlock): Promise<SourcePreview>;
}

const sessionPrefixStates = new Map<string, SessionFusionPrefixState>();
const MAX_SESSION_PREFIX_STATES = 500;

function rememberPrefixState(
  sessionId: string,
  state: SessionFusionPrefixState
) {
  sessionPrefixStates.delete(sessionId);
  sessionPrefixStates.set(sessionId, state);
  while (sessionPrefixStates.size > MAX_SESSION_PREFIX_STATES) {
    const oldest = sessionPrefixStates.keys().next().value;
    if (oldest === undefined) break;
    sessionPrefixStates.delete(oldest);
  }
}

function bookFromContext(
  context: WorkspaceContext | undefined
): BookPlotFusionBookRef | undefined {
  if (context?.longWorkspace)
    return { projectType: "long", projectId: context.longWorkspace.bookId };
  if (context?.scriptWorkspace)
    return { projectType: "script", projectId: context.scriptWorkspace.id };
  if (context?.shortWorkspace)
    return { projectType: "short", projectId: context.shortWorkspace.id };
  return undefined;
}

export function longFocusTargets(
  context: NonNullable<WorkspaceContext["longWorkspace"]>
): { scopeKey: string; targetIds: Set<string> } {
  const navigation = context.navigation;
  const focus = context.plotFocus;
  const chapterCardId = focus?.chapterCardId ?? context.activeChapterCardId;
  const chapter = navigation.chapterCards.find(
    (candidate) => candidate.id === chapterCardId
  );
  const arcId = focus?.arcId ?? chapter?.primaryArcId;
  const arc = navigation.arcs.find((candidate) => candidate.id === arcId);
  const volumeId = focus?.volumeId ?? arc?.volumeId ?? chapter?.volumeId;
  const targetIds = new Set<string>();
  if (volumeId) {
    targetIds.add(volumeId);
    for (const item of navigation.arcs)
      if (item.volumeId === volumeId) targetIds.add(item.id);
    for (const item of navigation.chapterCards)
      if (item.volumeId === volumeId) targetIds.add(item.id);
  }
  if (chapterCardId) targetIds.add(chapterCardId);
  if (focus?.arcId) targetIds.add(focus.arcId);
  if (context.activeRoot === "plot_design") {
    targetIds.add(context.bookId);
    // Older persisted plot-fusion states used the sentinel "outline".
    targetIds.add("outline");
  }
  if (context.activeRoot === "character_design" && context.activeFileId) {
    const character = navigation.characters.find(({ id }) =>
      context.activeFileId?.startsWith(`file_${id}:`)
    );
    if (character) targetIds.add(character.id);
  }
  return {
    scopeKey: `long:${context.bookId}:${volumeId ?? context.activeRoot}`,
    targetIds
  };
}

function targetsFor(context: WorkspaceContext | undefined) {
  if (!context) return undefined;
  if (context.longWorkspace) {
    const focus = longFocusTargets(context.longWorkspace);
    return {
      ...focus,
      fusionView: context.bookPlotFusionFocus?.view === "fusion",
      focusedNodeIds: context.bookPlotFusionFocus?.focusedNodeIds
    };
  }
  const workspace = context.scriptWorkspace ?? context.shortWorkspace;
  if (workspace) {
    const type = context.scriptWorkspace ? "script" : "short";
    const targetIds = new Set<string>();
    if (workspace.activeSectionId) targetIds.add(workspace.activeSectionId);
    if (context.activeResource?.domain === "creation")
      targetIds.add(context.activeResource.id);
    for (const targetId of context.bookPlotFusionFocus?.targetIds ?? [])
      targetIds.add(targetId);
    return {
      scopeKey: `${type}:${workspace.id}:${context.bookPlotFusionFocus?.view === "fusion" ? "fusion" : workspace.activeStageId}`,
      targetIds,
      fusionView: context.bookPlotFusionFocus?.view === "fusion",
      focusedNodeIds: context.bookPlotFusionFocus?.focusedNodeIds
    };
  }
  return undefined;
}

export async function prepareBookPlotFusionPrompt(
  input: PrepareBookPlotFusionPromptInput
): Promise<BookPlotFusionPromptPlan | undefined> {
  const book = bookFromContext(input.workspaceContext);
  const target = targetsFor(input.workspaceContext);
  if (!book || !target) return undefined;
  const stateResult = await input.coreRequest(
    createEnvelope(
      "bookPlotFusion.getState",
      { book },
      {
        id: createId("fusion_state"),
        context: { sessionId: input.sessionId, resourceId: book.projectId }
      }
    )
  );
  if (stateResult.status !== "accepted")
    throw new Error(stateResult.error.message);
  const state = BookPlotFusionStateSchema.parse(stateResult.payload);
  const focus = input.workspaceContext?.bookPlotFusionFocus;
  if (focus?.expectedRevision !== undefined) {
    const enabled = new Set(
      state.tree.filter((node) => node.enabled).map((node) => node.nodeId)
    );
    if (
      state.revision !== focus.expectedRevision ||
      !focus.focusedNodeIds?.length ||
      focus.focusedNodeIds.some((id) => !enabled.has(id))
    ) {
      throw new Error(
        "剧情树已变化，请回到智能融梗重新选择事件，或移除本次引用后再发送。"
      );
    }
  }
  if (!state.tree.length) {
    sessionPrefixStates.delete(input.sessionId);
    return undefined;
  }
  const planned = await planBookPlotFusionPrefix({
    book,
    state,
    scopeKey: target.scopeKey,
    targetIds: target.targetIds,
    ...(target.focusedNodeIds ? { focusedNodeIds: target.focusedNodeIds } : {}),
    fusionView: target.fusionView,
    budgetTokens: input.budgetTokens,
    prepareHandoff: input.prepareHandoff === true,
    ...(!input.replaceHistory && sessionPrefixStates.has(input.sessionId)
      ? { previous: sessionPrefixStates.get(input.sessionId)! }
      : {}),
    previewBlock: input.previewBlock
  });
  return { payload: planned.payload, nextState: planned.nextState };
}

export function commitBookPlotFusionPromptPlan(
  sessionId: string,
  plan: BookPlotFusionPromptPlan
): void {
  rememberPrefixState(sessionId, plan.nextState);
}

export function clearBookPlotFusionPromptState(sessionId: string): void {
  sessionPrefixStates.delete(sessionId);
}
