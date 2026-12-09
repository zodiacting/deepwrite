import { scopedWritingTools } from "./writing-context-tools";
import {
  WRITING_CONTEXT_POLICIES,
  type WritingContextRole
} from "./writing-context-policy";
import { createRuntimeLocalPolishRunner } from "./prose-local-polish-runner";
import { traceSubagentStream } from "./subagent-call-trace";
import { randomBytes } from "node:crypto";
import { createModels, fauxProvider } from "@earendil-works/pi-ai";
import {
  Agent,
  type AgentMessage,
  type AgentTool,
  type AgentToolResult,
  type StreamFn
} from "@earendil-works/pi-agent-core";
import type { AgentRuntimeRef, SubagentDrawRef } from "@maomaoxiezuo/contracts";
import {
  createTeamResultCapture,
  type TeamResultCapture
} from "./team-result-capture";
import { resolveTeamResultProseGeometryReceipt } from "./team-result-store";
import { resolveFastReviewThinkingLevel } from "./kernel/tool-thinking-gear";
import { classifyChildSkillRole } from "./workspace-selected-skills";
import {
  teamOutputInstruction,
  teamSubmitMaxCharacters
} from "./team-output-policy";
import { runSubagentLifecycle } from "./subagent-lifecycle";
import { waitForSubagentPreparation } from "./subagent-preparation";
import { snapshotSubagentHistory } from "./subagent-history";
import {
  applySubagentAgentMode,
  subagentAgentMode,
  subagentContextPolicyForMode,
  subagentModeNote,
  subagentModeSystemRequirements
} from "./subagent-mode";
import {
  buildSubagentSystemPrompt,
  namespaceChildToolCallId,
  textResult,
  SUBAGENT_SUMMARY_MAX_LENGTH
} from "./subagent-helpers";
import {
  landingSubagentRuntime,
  resolveLandingSubagentModel,
  resolveSubagentModel,
  subagentModelRuntime,
  withoutProviderRetries
} from "./subagent-model";
import type { SubagentHandoff } from "./subagent-scheduler";
import type {
  BuildSpawnSubagentToolInput,
  SubagentBatchTaskRef,
  SubagentProgressBase,
  SubagentTaskOutcome,
  SubagentTaskRequest,
  SubagentToolDetails,
  SubagentToolProgress
} from "./subagent-types";
import {
  applySubagentWriteLock,
  subagentParallelNote,
  type SubagentWriteLock
} from "./subagent-write-lock";

const HANDOFF_SUMMARY_MAX_LENGTH = 12_000;
const REVIEWER_INLINE_RESULT_MAX_LENGTH = 10_000;
const REVIEWER_MATERIAL_CATALOG_MAX_LENGTH = 2_000;
const TASK_REFERENCED_RESULTS_MAX_CHARS = 16_000;
const SUBRUN_ID_PATTERN = /\bsubrun_[a-f0-9]{8}\b/gu;
const REVISION_TASK_PATTERN =
  /返修|微修|(?<!需)精修|润色|微调|修改单|审稿单|按审稿|依审稿|\brev(?:ise|ision)\b|\bpolish\b/iu;
const WRITER_RESULT_NAME_PATTERN = /主笔|writer|prose/iu;
const REVIEWER_RESULT_NAME_PATTERN = /审稿|审校|毒点|完读率|review|critic/iu;

function isRevisionSubagentTask(
  request: Pick<SubagentTaskRequest, "key" | "task">
): boolean {
  return REVISION_TASK_PATTERN.test(`${request.key} ${request.task}`);
}

async function inlineReferencedTeamResults(
  request: Pick<SubagentTaskRequest, "key" | "task">,
  isWriter: boolean,
  handoffs: readonly SubagentHandoff[],
  resultStore: BuildSpawnSubagentToolInput["resultStore"],
  signal: AbortSignal | undefined,
  english: boolean
): Promise<AgentMessage | undefined> {
  if (!resultStore) return undefined;
  const handoffIds = new Set(
    handoffs
      .map((item) => item.resultId)
      .filter((id): id is string => Boolean(id))
  );
  const referencedIds = [
    ...new Set(
      [...request.task.matchAll(SUBRUN_ID_PATTERN)]
        .map((match) => match[0])
        .filter((id) => !handoffIds.has(id))
    )
  ].slice(0, 3);
  if (
    !referencedIds.length &&
    isWriter &&
    isRevisionSubagentTask(request) &&
    typeof resultStore.recent === "function"
  ) {
    const recent = resultStore.recent(6);
    const latestDraft = recent.find(
      (item) =>
        !handoffIds.has(item.id) &&
        !item.metadata.continuedFrom &&
        (item.includeProseGeometry ||
          WRITER_RESULT_NAME_PATTERN.test(item.name))
    );
    const latestReview = recent.find(
      (item) =>
        !handoffIds.has(item.id) &&
        item.id !== latestDraft?.id &&
        !item.metadata.continuedFrom &&
        REVIEWER_RESULT_NAME_PATTERN.test(item.name)
    );
    if (latestDraft) referencedIds.push(latestDraft.id);
    if (latestReview) referencedIds.push(latestReview.id);
  }
  if (!referencedIds.length) return undefined;
  let remaining = TASK_REFERENCED_RESULTS_MAX_CHARS;
  const blocks: string[] = [];
  for (const id of referencedIds) {
    if (remaining < 400) break;
    const stored =
      resultStore.get(id) ??
      (await resultStore
        .read(id, 0, remaining, signal)
        .then((page) =>
          page
            ? {
                id: page.resultId,
                name: page.resultId,
                text: page.content,
                totalCharacters: page.totalCharacters,
                truncated: page.nextOffset !== null
              }
            : undefined
        )
        .catch(() => undefined));
    if (!stored || !stored.text.trim()) continue;
    const totalCharacters =
      "totalCharacters" in stored ? stored.totalCharacters : stored.text.length;
    const slice = stored.text.slice(0, remaining);
    const complete =
      slice.length === stored.text.length &&
      !("truncated" in stored && stored.truncated);
    remaining -= slice.length;
    blocks.push(
      [
        english
          ? `### Referenced result ${id} (${stored.name}, ${totalCharacters} chars${complete ? ", full text inlined — no need to call read_team_result" : ", head inlined — read remainder via offset if needed"})`
          : `### 任务引用的前置成果 ${id}（${stored.name}｜共 ${totalCharacters} 字${complete ? "｜完整全文已直传，无需再调用 read_team_result" : "｜前段已直传，如需后段再按 offset 补读"}）`,
        slice
      ].join("\n")
    );
  }
  if (!blocks.length) return undefined;
  return {
    role: "user",
    content: [
      english
        ? "[Inlined referenced team results] These prior results were referenced in your task and are provided directly:"
        : "【已直传的任务引用成果】以下为你任务中提到的历史成果原文，请直接使用，勿重复调用 read_team_result：",
      ...blocks
    ].join("\n\n"),
    timestamp: Date.now()
  };
}

export interface SubagentTaskContext {
  parentToolCallId: string;
  request: SubagentTaskRequest;
  /** Present when the call submitted more than one task. */
  batchTask?: SubagentBatchTaskRef;
  /** Present on the candidates and the evaluator of a draw-mode task. */
  draw?: SubagentDrawRef;
  /** Preassigned so a draw can name the candidate that was selected. */
  subagentRunId?: string;
  signal?: AbortSignal;
  writeLock: SubagentWriteLock;
  onUpdate?: (partialResult: AgentToolResult<SubagentToolDetails>) => void;
}

export function childRuntime(
  input: BuildSpawnSubagentToolInput,
  request: SubagentTaskRequest
): AgentRuntimeRef {
  return classifyChildSkillRole(request.definition, request) === "landing"
    ? landingSubagentRuntime(input, request.definition)
    : subagentModelRuntime(input, request.definition);
}

export function createSubagentRunId(
  input: BuildSpawnSubagentToolInput
): string {
  return input.createRunId?.() ?? `subrun_${randomBytes(4).toString("hex")}`;
}

function progressBase(
  input: BuildSpawnSubagentToolInput,
  context: SubagentTaskContext
): SubagentProgressBase {
  return {
    parentToolCallId: context.parentToolCallId,
    subagentRunId: context.subagentRunId ?? createSubagentRunId(input),
    subagentId: context.request.definition.id,
    name: context.request.definition.name,
    runtime: childRuntime(input, context.request),
    ...(context.batchTask ? { batchTask: context.batchTask } : {}),
    ...(context.draw ? { draw: context.draw } : {})
  };
}

export function emitter(context: Pick<SubagentTaskContext, "onUpdate">) {
  return (progress: SubagentToolProgress, text: string): void => {
    context.onUpdate?.(
      textResult(text, { kind: "subagent-progress", progress })
    );
  };
}

/** Terminal event for a task the scheduler never started. */
export function reportUnstartedSubagentTask(
  input: BuildSpawnSubagentToolInput,
  context: SubagentTaskContext,
  outcome: SubagentTaskOutcome
): void {
  emitter(context)(
    {
      ...progressBase(input, context),
      type: "completed",
      status: outcome.status,
      summary: outcome.summary,
      errorMessage: outcome.summary.slice(0, 4_000)
    },
    outcome.summary
  );
}

async function handoffMessage(
  handoffs: readonly SubagentHandoff[],
  resultStore: BuildSpawnSubagentToolInput["resultStore"],
  inlineFullForReview: boolean,
  english = false
): Promise<AgentMessage> {
  return {
    role: "user",
    content: [
      english
        ? "[Prior task handoff] Dependent upstream tasks finished. Review the handoffs below:"
        : "【前置任务交接】本任务依赖的前置子任务已经完成，以下是它们的交接内容，按需参考：",
      ...(await Promise.all(
        handoffs.map(async (handoff) => {
          const stored =
            inlineFullForReview && handoff.resultId
              ? resultStore?.get(handoff.resultId)
              : undefined;
          if (
            stored &&
            !stored.metadata.continuedFrom &&
            stored.text.length <= REVIEWER_INLINE_RESULT_MAX_LENGTH
          ) {
            const geometry = await resolveTeamResultProseGeometryReceipt(
              stored,
              resultStore,
              english
            );
            return [
              `### ${handoff.key}（${handoff.name}）｜成果 ID：${handoff.resultId}（${stored.text.length} 字｜完整全文已直传，无需再调用 read_team_result）`,
              ...(geometry ? [geometry] : []),
              stored.text
            ].join("\n");
          }
          const summary = handoff.summary.slice(0, HANDOFF_SUMMARY_MAX_LENGTH);
          const geometry = stored
            ? await resolveTeamResultProseGeometryReceipt(
                stored,
                resultStore,
                english
              )
            : null;
          return [
            `### ${handoff.key}（${handoff.name}）${handoff.resultId ? `｜完整成果 ID：${handoff.resultId}，请用 read_team_result 读全文` : ""}`,
            ...(geometry && !summary.includes(geometry) ? [geometry] : []),
            summary
          ].join("\n");
        })
      ))
    ].join("\n\n"),
    timestamp: Date.now()
  };
}

/** Builds a fresh, uncached child Agent for one task and runs it to the end. */
export async function runSubagentTask(
  input: BuildSpawnSubagentToolInput,
  context: SubagentTaskContext,
  handoffs: readonly SubagentHandoff[]
): Promise<SubagentTaskOutcome> {
  const { request, signal } = context;
  const definition = request.definition;
  const childRole = classifyChildSkillRole(definition, request);
  const mode =
    childRole === "local_polish" ? "pure-bare" : subagentAgentMode(definition);
  const workspaceType =
    input.writingWorkspaceType ??
    input.resultStore?.proseReceiptOptions?.workspaceType;
  const novel = workspaceType === "short" || workspaceType === "long";
  const contextRole: WritingContextRole =
    childRole === "planner"
      ? "planning"
      : childRole === "reviewer"
        ? "review"
        : childRole === "local_polish"
          ? "local_polish"
          : "drafting";
  const isWriter = childRole === "writer";
  const isReviewer = childRole === "reviewer";
  const isLanding = childRole === "landing";
  const english = input.promptLocale === "en-US";
  const childMessages =
    (!novel || WRITING_CONTEXT_POLICIES[contextRole].userSamples) &&
    childRole !== "local_polish" &&
    definition.contextMode === "parent-snapshot"
      ? snapshotSubagentHistory(input.getParentMessages?.() ?? [])
      : [];
  if (
    mode !== "pure-bare" &&
    (!novel || WRITING_CONTEXT_POLICIES[contextRole].userSamples) &&
    input.materialContext?.trim()
  ) {
    const trimmedMaterials = input.materialContext.trim();
    const materialBody =
      (isReviewer || isLanding) &&
      trimmedMaterials.length > REVIEWER_MATERIAL_CATALOG_MAX_LENGTH
        ? english
          ? "Linked materials are available on demand via query_linked_material_entries (omitted here to keep this step fast)."
          : "本轮关联素材可通过 query_linked_material_entries 按需查询（本步省略全量目录以提速）。"
        : trimmedMaterials;
    childMessages.push({
      role: "user",
      content: `【本轮可按需读取的素材上下文】\n${materialBody}`,
      timestamp: Date.now()
    });
  }
  const resolvedSkillContext = input.skillContextForChild
    ? input.skillContextForChild(definition, request)
    : novel && !WRITING_CONTEXT_POLICIES[contextRole].userSamples
      ? undefined
      : input.skillContext;
  if (mode !== "pure-bare" && resolvedSkillContext?.trim()) {
    childMessages.push({
      role: "user",
      content: resolvedSkillContext,
      timestamp: Date.now()
    });
  }
  if (
    mode !== "pure-bare" &&
    (isWriter || isReviewer) &&
    input.draftingContext
  ) {
    const prefetched = await input.draftingContext(
      request.task,
      novel ? contextRole : undefined
    );
    if (prefetched.trim()) {
      childMessages.push({
        role: "user",
        content: prefetched.trim(),
        timestamp: Date.now()
      });
    }
  }
  if (handoffs.length > 0)
    childMessages.push(
      await handoffMessage(handoffs, input.resultStore, isReviewer, english)
    );
  if (mode !== "pure-bare") {
    const referencedMessage = await inlineReferencedTeamResults(
      request,
      isWriter,
      handoffs,
      input.resultStore,
      signal,
      english
    );
    if (referencedMessage) childMessages.push(referencedMessage);
  }
  const base = progressBase(input, context);
  const emitProgress = emitter(context);
  emitProgress(
    { ...base, type: "started", task: request.task },
    `子智能体「${definition.name}」已开始执行。`
  );

  const compactionListeners = new Set<
    (removedToolCallIds?: readonly string[]) => void
  >();
  let childContextPolicy = subagentContextPolicyForMode(
    input.contextPolicy,
    novel && !WRITING_CONTEXT_POLICIES[contextRole].userSamples
      ? "pure-bare"
      : mode
  );
  let child: Agent;
  let resultCapture: TeamResultCapture | undefined;
  let childTask = request.task;
  let childRuntimeConfig:
    BuildSpawnSubagentToolInput["parentRuntimeConfig"] | undefined;
  try {
    const landingModel = isLanding
      ? resolveLandingSubagentModel(
          input,
          definition,
          `子智能体「${definition.name}」`
        )
      : undefined;
    const resolvedModel =
      landingModel ??
      resolveSubagentModel(input, definition, `子智能体「${definition.name}」`);
    if (landingModel) base.runtime = landingModel.runtimeRef;
    childRuntimeConfig = landingModel
      ? landingModel.runtimeConfig
      : definition.modelMode === "custom" && definition.modelId
        ? input.subagentRuntimeConfigs?.[definition.modelId]
        : input.parentRuntimeConfig;
    const fastReviewThinking =
      !landingModel && isReviewer
        ? resolveFastReviewThinkingLevel(
            childRuntimeConfig,
            resolvedModel.thinkingLevel
          )
        : undefined;
    const effectiveResolvedModel =
      fastReviewThinking &&
      fastReviewThinking !== resolvedModel.thinkingLevel &&
      definition.modelMode === "custom" &&
      childRuntimeConfig &&
      input.buildCustomModelRuntime
        ? input.buildCustomModelRuntime(childRuntimeConfig, {
            thinkingLevel: fastReviewThinking,
            ...(fastReviewThinking === "off" &&
            definition.temperature !== undefined
              ? { temperature: definition.temperature }
              : {})
          })
        : resolvedModel;
    const childModel = effectiveResolvedModel.model;
    let childStreamFn = effectiveResolvedModel.streamFn;
    const childThinkingLevel = landingModel
      ? landingModel.thinkingLevel
      : (fastReviewThinking ?? effectiveResolvedModel.thinkingLevel);
    const isRevisionWriter = isWriter && isRevisionSubagentTask(request);
    const prepared =
      input.workspaceAccess === "none"
        ? await waitForSubagentPreparation(
            input.prepareChild?.(
              definition,
              request.libraryId,
              signal,
              request
            ),
            signal
          )
        : undefined;
    signal?.throwIfAborted();
    if (input.workspaceAccess === "none" && !prepared)
      throw new Error("扩展子任务运行上下文不可用。");
    if (prepared?.contextPolicy)
      childContextPolicy = subagentContextPolicyForMode(
        prepared.contextPolicy,
        novel && !WRITING_CONTEXT_POLICIES[contextRole].userSamples
          ? "pure-bare"
          : mode
      );
    if (prepared?.task) childTask = prepared.task;
    // Only the child sees its draw's requirement; progress keeps the shared task.
    if (context.draw?.role === "candidate" && context.draw.variant) {
      childTask = `${childTask}\n\n【本份侧重】在满足上面全部要求的前提下，这一份按以下方向处理：${context.draw.variant}`;
    }
    if (prepared?.fauxResponses && input.parentRuntime?.mode === "local-faux") {
      const models = createModels();
      const faux = fauxProvider({
        api: input.model.api,
        provider: input.model.provider,
        models: [
          { id: input.model.id, name: input.model.name, reasoning: true }
        ],
        tokensPerSecond: 0
      });
      models.setProvider(faux.provider);
      faux.setResponses(prepared.fauxResponses);
      childStreamFn = models.streamSimple.bind(models) as StreamFn;
    }
    // A bare child never builds the work's tools at all.
    const builtTools =
      mode === "pure-bare"
        ? []
        : (
            prepared?.tools ??
            input.buildChildTools(
              (listener) => compactionListeners.add(listener),
              novel ? contextRole : undefined
            )
          )
            .filter(
              (tool) =>
                tool.name !== "spawn_subagent" &&
                tool.name !== "ask_user_question" &&
                // Reviewers and revision writers already receive the draft,
                // review notes, chapter card, and prefetched context inline;
                // stripping broad `search` prevents 10+ turn search spirals.
                !(
                  (isReviewer || isRevisionWriter) &&
                  input.resultStore &&
                  tool.name === "search"
                )
            )
            .map((tool): AgentTool => ({
              ...tool,
              // Match the proposal IDs emitted to the parent, including the
              // same-run mutation journal and Core provisional-ID mappings.
              execute: (id, args, callSignal, onUpdate) =>
                tool.execute(
                  namespaceChildToolCallId(base.subagentRunId, id),
                  args,
                  callSignal,
                  onUpdate
                )
            }));
    // Extras children own their tools; only the work's
    // write tools of a parallel standard child share the lock.
    const sharesWorkspace =
      input.parallel === true &&
      mode === "standard" &&
      input.workspaceAccess !== "none";
    let childTools = sharesWorkspace
      ? applySubagentWriteLock(
          applySubagentAgentMode(
            novel ? scopedWritingTools(builtTools, contextRole) : builtTools,
            mode
          ),
          context.writeLock,
          `「${definition.name}」（${request.key}）`
        )
      : applySubagentAgentMode(
          novel ? scopedWritingTools(builtTools, contextRole) : builtTools,
          mode
        );
    if (input.resultStore && input.workspaceAccess !== "none") {
      resultCapture = createTeamResultCapture(
        mode === "pure-bare"
          ? []
          : (request.sections?.map((section) => section.id) ?? []),
        teamSubmitMaxCharacters(input, request),
        (sectionId, content, result) => {
          input.resultStore!.put({
            id: base.subagentRunId,
            name: definition.name,
            text: resultCapture!.text(),
            metadata: result,
            ...(resultCapture!.hasSections()
              ? { sections: resultCapture!.sectionTexts() }
              : {})
          });
          emitProgress(
            {
              ...base,
              type: "activity",
              activity: {
                type: "result_checkpoint",
                sectionId,
                content,
                result
              }
            },
            `已保存单元 ${sectionId}。`
          );
        },
        request.resumeResultId,
        request.priorSections
      );
      if (mode !== "pure-bare")
        childTools = [...childTools, resultCapture.tool];
      childTask += `\n\n${teamOutputInstruction(input, request, mode !== "pure-bare")}`;
    }
    const childDefinition = prepared
      ? { ...definition, systemPrompt: prepared.systemPrompt }
      : definition;
    child = new Agent({
      initialState: {
        systemPrompt: buildSubagentSystemPrompt(
          childDefinition,
          childTools,
          prepared
            ? undefined
            : await waitForSubagentPreparation(
                subagentModeSystemRequirements(
                  input,
                  mode,
                  childTools.map((tool) => tool.name),
                  novel ? contextRole : undefined
                ),
                signal
              ),
          // A pure child states its mode; a parallel standard child states
          // that others may be changing the work at the same time.
          subagentModeNote(mode, input.promptLocale === "en-US") ??
            (sharesWorkspace
              ? input.promptLocale === "en-US"
                ? "Other agents can edit this work concurrently. Check current targets and avoid overwriting their changes."
                : subagentParallelNote()
              : undefined),
          input.promptLocale
        ),
        model: childModel,
        thinkingLevel: childThinkingLevel,
        messages: childMessages,
        // buildChildTools() creates fresh read evidence while closing over the
        // same parent-run mutation/revision overlay.
        tools: childTools
      },
      streamFn: traceSubagentStream(
        withoutProviderRetries(childStreamFn),
        (activity) =>
          emitProgress({ ...base, type: "activity", activity }, "模型调用记录")
      ),
      sessionId: `${input.parentSessionId}:${base.subagentRunId}`,
      toolExecution: "parallel",
      ...input.toolExecutionHooks
    });
  } catch (error: unknown) {
    const errorMessage =
      error instanceof Error ? error.message : "子智能体初始化失败。";
    const status = signal?.aborted ? "aborted" : "error";
    const summary =
      `${signal?.aborted ? "子智能体执行已中止" : "子智能体执行失败"}：${errorMessage}`.slice(
        0,
        SUBAGENT_SUMMARY_MAX_LENGTH
      );
    emitProgress(
      {
        ...base,
        type: "completed",
        status,
        summary,
        errorMessage: errorMessage.slice(0, 4_000)
      },
      summary
    );
    return { status, summary };
  }

  return runSubagentLifecycle(
    child,
    {
      ...input,
      ...(input.resultStore?.proseReceiptOptions?.mode === "fix" && isWriter
        ? {
            localPolishRunner:
              input.localPolishRunner ?? createRuntimeLocalPolishRunner(input)
          }
        : {}),
      ...(childContextPolicy ? { contextPolicy: childContextPolicy } : {})
    },
    base,
    childTask,
    base.runtime!,
    emitProgress,
    signal,
    (ids) => {
      const removed = ids?.map((id) =>
        namespaceChildToolCallId(base.subagentRunId, id)
      );
      for (const listener of compactionListeners) listener(removed);
    },
    undefined,
    resultCapture,
    isWriter,
    childRuntimeConfig,
    isWriter || isReviewer
  );
}
