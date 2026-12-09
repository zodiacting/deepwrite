import type { LocalPolishRunner } from "./prose-local-polish-runner";
import { Type } from "typebox";
import { localizedText, type PromptLocale } from "@maomaoxiezuo/contracts";
import type { TeamResultStore } from "./team-result-store";
import type { AgentRunInput } from "./runtime-types";
import { createTeamResultStore } from "./team-result-store";
import type { AntiAiMode } from "./anti-ai-mode";

export interface TeamDispatchToolsInput {
  localPolishRunner?: LocalPolishRunner;
  antiAiMode?: AntiAiMode | undefined;
  proseAgentsMd?: string | null | undefined;
  promptLocale?: PromptLocale | undefined;
  teamResultStore?: TeamResultStore;
  teamDispatchOnly?: boolean;
}

type TeamSourceOptions = Pick<
  TeamDispatchToolsInput,
  "promptLocale" | "teamResultStore"
>;

export function createTeamDispatchResultStore(
  input: AgentRunInput
): TeamResultStore | undefined {
  const context = input.workspaceContext;
  if (
    context?.subagentAuthoring ||
    !(
      context?.shortWorkspace ||
      context?.scriptWorkspace ||
      context?.longWorkspace
    )
  )
    return undefined;
  return createTeamResultStore(input.sessionId, input.readTeamResult, {
    mode: input.antiAiMode,
    workspaceType: context.longWorkspace
      ? "long"
      : context.shortWorkspace
        ? "short"
        : "script",
    agentsMd: (
      context.scriptWorkspace ??
      context.shortWorkspace ??
      context.longWorkspace
    )?.agentsMd
  });
}

export function parentTeamDispatchTools(
  input: AgentRunInput,
  resultStore: TeamResultStore | undefined
): TeamDispatchToolsInput {
  const context = input.workspaceContext;
  const proseOptions = {
    antiAiMode: input.antiAiMode,
    proseAgentsMd: (context?.scriptWorkspace ?? context?.shortWorkspace)
      ?.agentsMd
  };
  return resultStore && input.subagentDefinitions?.length
    ? {
        ...proseOptions,
        teamResultStore: resultStore,
        teamDispatchOnly: input.teamDispatchOnly === true
      }
    : proseOptions;
}
function resultReferenceParameters(input: TeamSourceOptions) {
  const resultId = Type.Optional(
    Type.String({
      minLength: 1,
      maxLength: 200,
      description: localizedText(
        {
          "zh-CN": "已完成的团队成果 ID。逐字写入原文，无需复制或改写。",
          "en-US":
            "Completed team result ID. Writes the original text verbatim."
        },
        input.promptLocale
      )
    })
  );
  const sectionId = Type.Optional(
    Type.String({
      minLength: 1,
      maxLength: 120,
      description: localizedText(
        {
          "zh-CN": "可选的交付单元 ID，须同时提供 source_result_id。",
          "en-US": "Optional delivery section ID. Requires source_result_id."
        },
        input.promptLocale
      )
    })
  );
  return {
    source_result_id: resultId,
    source_section_id: sectionId
  };
}

type ResultReferenceParameters = ReturnType<typeof resultReferenceParameters>;

export function sourceResultParameters(
  input: TeamSourceOptions
): ResultReferenceParameters {
  // The schema properties are optional, including when omitted from the tool.
  return input.teamResultStore
    ? resultReferenceParameters(input)
    : ({} as ResultReferenceParameters);
}

export function stateSourceResultParameters(input: TeamSourceOptions) {
  const parameters = {
    state_source_result_id: Type.Optional(
      Type.String({
        minLength: 1,
        maxLength: 200,
        description: localizedText(
          {
            "zh-CN":
              "逐字写入状态文件的已完成团队成果 ID。仅用于 draft_section。",
            "en-US":
              "Completed team result to write verbatim to the state file. For draft_section only."
          },
          input.promptLocale
        )
      })
    ),
    state_source_section_id: Type.Optional(
      Type.String({
        minLength: 1,
        maxLength: 120,
        description: localizedText(
          {
            "zh-CN":
              "可选的状态交付单元 ID，须同时提供 state_source_result_id。",
            "en-US":
              "Optional state delivery section ID. Requires state_source_result_id."
          },
          input.promptLocale
        )
      })
    )
  };
  return input.teamResultStore ? parameters : ({} as typeof parameters);
}

export function assertDispatchWrite(
  input: TeamDispatchToolsInput,
  freehand: boolean,
  operation: "edit" | "create" = "edit"
): void {
  if (!input.teamDispatchOnly || !freehand) return;
  const guidance =
    operation === "edit"
      ? localizedText(
          {
            "zh-CN": '仅修改 meta 或用 content="" 清空正文仍可执行。',
            "en-US":
              'Metadata-only edits and clearing with content="" are allowed.'
          },
          input.promptLocale
        )
      : localizedText(
          {
            "zh-CN": "可省略正文和状态来创建空条目。",
            "en-US": "Omit body and state text to create empty objects."
          },
          input.promptLocale
        );
  throw new Error(
    localizedText(
      {
        "zh-CN":
          "团队总编不能直接撰写或改写内容。请用 spawn_subagent 委派，再用 source_result_id（状态可用 state_source_result_id）逐字写入成果。",
        "en-US":
          "The team lead cannot draft or rewrite content. Delegate via spawn_subagent, then persist the result verbatim with source_result_id (state_source_result_id for state)."
      },
      input.promptLocale
    ) +
      " " +
      guidance
  );
}

export function validateTeamSource(
  input: TeamSourceOptions,
  resultId: string | undefined,
  sectionId: string | undefined,
  conflicts: readonly string[],
  prefix = ""
): void {
  const resultField = prefix + "source_result_id";
  const sectionField = prefix + "source_section_id";
  if (sectionId !== undefined && resultId === undefined)
    throw new Error(
      localizedText(
        {
          "zh-CN": `${sectionField} 需要同时提供 ${resultField}。`,
          "en-US": `${sectionField} requires ${resultField}.`
        },
        input.promptLocale
      )
    );
  if (resultId === undefined) return;
  if (!input.teamResultStore)
    throw new Error(
      localizedText(
        {
          "zh-CN": "当前工具无法读取团队成果。",
          "en-US": "This tool cannot access team results."
        },
        input.promptLocale
      )
    );
  if (conflicts.length)
    throw new Error(
      localizedText(
        {
          "zh-CN": `${resultField} 不能与 ${conflicts.join("、")} 一起使用。`,
          "en-US": `${resultField} cannot be combined with ${conflicts.join(", ")}.`
        },
        input.promptLocale
      )
    );
}

export function resolveTeamSource(
  input: TeamSourceOptions,
  resultId: string,
  sectionId?: string,
  signal?: AbortSignal
) {
  return input.teamResultStore!.resolveFullText(resultId, {
    ...(sectionId !== undefined ? { sectionId } : {}),
    ...(signal ? { signal } : {}),
    ...(input.promptLocale ? { locale: input.promptLocale } : {})
  });
}

export function teamDispatchRule(locale: PromptLocale | undefined): string {
  return localizedText(
    {
      "zh-CN":
        "【团队总编纯调度硬约束】本轮为团队总编纯调度模式。只经 spawn_subagent 分派工作，经 edit/create 的 source_result_id（可选 source_section_id，创建状态可用 state_source_result_id）逐字写入已完成成果，执行 meta 元数据或结构调整，并简短报告进度。正文、卡片、大纲、人设、审稿等都必须由成员执笔；禁止在工具参数或聊天回复里直接起草、改写或润色。写入工具会拒绝总编直接提供的正文或改写。目录已显示对象为空（0 字/0 项）时禁止逐个 read 空文件，首轮直接 spawn_subagent；正文、审稿、归档任务均应提供 sections，并在 task 中写明目标章卡 id 与引用的 subrun_ ID（返修必须写明初稿与审稿单的 subrun_ ID）以便系统自动直传全文；按审稿单定向返修 1 轮后直接落盘，严禁再派二次终审。",
      "en-US":
        "[Strict team-lead dispatch rule] This run uses strict team-lead dispatch mode. Route work through spawn_subagent, persist completed results verbatim through edit/create with source_result_id (optionally source_section_id, or state_source_result_id for state on create), make structural or metadata changes with meta, and give concise progress updates. Delegate all drafting, rewriting and polishing of prose, cards, outlines, profiles and reviews. Never draft them in either tool arguments or direct chat replies. Write tools enforce this restriction."
    },
    locale
  );
}
