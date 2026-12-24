import { resolveEffectivePlotNodeIds } from "./plot-fusion";
import {
  estimateTextTokens,
  CONSERVATIVE_TEXT_TOKEN_WEIGHTS
} from "../token-estimate";
import { assertRevisionAnalysisBudget } from "../revision-analysis-budget";
import { assertShortAnalysisBudget } from "../short-book-analysis-budget";
import { assertStyleComparisonBudget } from "../style-comparison";
import { LONG_MATERIAL_GUIDE_MIN_CONTEXT_WINDOW } from "../long-material-pack/constants";
import {
  longMaterialEvidenceTokens,
  longMaterialGuideEvidenceTokens
} from "../long-material-pack/guide";
import type { ExtrasAgentTask, ExtrasAgentResolvedTask } from "./tasks";

interface ModelCapacity {
  contextWindow?: number | undefined;
  maxTokens?: number | undefined;
}

/**
 * Rejects inputs that cannot fit the model without truncation. Renderer runs
 * it for early feedback; Main and the Agent Utility re-check authoritatively.
 */
export function assertExtrasAgentBudget(
  task:
    | ExtrasAgentResolvedTask
    | Extract<
        ExtrasAgentTask,
        {
          agentId:
            | "plot-fusion"
            | "plot-fusion-slice"
            | "book-title-design"
            | "book-synopsis-design"
            | "book-cover-design";
        }
      >,
  model: ModelCapacity | undefined
): void {
  switch (task.agentId) {
    case "book-title-design":
    case "book-synopsis-design":
    case "book-cover-design":
      if (!model) throw new Error("请选择可用模型。");
      return;
    case "plot-fusion":
    case "plot-fusion-slice": {
      if (!model?.contextWindow)
        throw new Error("请选择有明确上下文窗口的模型。");
      const text = (s: string) =>
        estimateTextTokens(s, CONSERVATIVE_TEXT_TOKEN_WEIGHTS);
      const input = task.input;
      let tokens = 2048 + Math.min(model.maxTokens ?? 4096, 8192);
      if ("profile" in task) tokens += text(task.profile.systemPrompt);
      if ("userWireBlocks" in input) {
        for (const message of input.wireHistory)
          tokens +=
            16 +
            text(
              message.role === "assistant"
                ? message.content
                : message.blocks.join("")
            );
        tokens += text(input.userWireBlocks.join(""));
      } else if ("chapters" in input)
        tokens += text(JSON.stringify(input.chapters));
      else if ("tree" in input) {
        const effective = resolveEffectivePlotNodeIds(input.tree);
        const ids = new Set<string>();
        for (const n of input.tree)
          if (effective.has(n.nodeId)) {
            const b = input.blocks[n.blockId];
            if (!b) continue;
            if (!ids.has(b.blockId)) tokens += text(b.summary);
            ids.add(b.blockId);
            tokens += text(n.instruction);
          }
        for (const key of ids)
          if (
            input.tree.some(
              (n) =>
                effective.has(n.nodeId) &&
                n.blockId === key &&
                (n.rawTextOverride === "force_on" ||
                  (n.rawTextOverride === "inherit" && input.includeRawText))
            )
          )
            tokens += input.blocks[key]!.estimatedTokens;
      }
      if (tokens > model.contextWindow)
        throw new Error(
          `融梗内容预计需 ${tokens} token，超过模型窗口 ${model.contextWindow}。请缩小章节范围、减少原文、重建上下文或换用更大窗口的模型。`
        );
      return;
    }
    case "revision-analysis":
      if (!model) throw new Error("请选择可用模型。");
      assertRevisionAnalysisBudget(task.input, task.profile, model);
      return;
    case "short-book-analysis":
      if (!model) throw new Error("请选择可用模型。");
      assertShortAnalysisBudget(task.input, task.profile, model);
      return;
    case "long-book-transformation":
      if (!model?.contextWindow || model.contextWindow < 16_000)
        throw new Error("请选择窗口至少为 16,000 token 的模型。");
      if (
        longMaterialEvidenceTokens(task.input.evidence) >
        longMaterialGuideEvidenceTokens(model)
      )
        throw new Error("改编证据超过模型窗口，请减小工作单元或更换模型。");
      return;
    case "long-book-decomposition":
      if (!model?.contextWindow || model.contextWindow < 16_000)
        throw new Error("请选择窗口至少为 16,000 token 的模型。");
      if (
        task.input.inputBudget >
        Math.floor(
          (model.contextWindow -
            Math.min(model.maxTokens ?? 4096, 8192) -
            3000) *
            0.6
        )
      )
        throw new Error("模型容量与已保存的切分计划不一致。");
      return;
    case "continuity-state": {
      if (!model?.contextWindow)
        throw new Error("请选择有明确上下文窗口的模型。");
      const tokens =
        2_048 +
        Math.min(model.maxTokens ?? 2_048, 4_096) +
        estimateTextTokens(JSON.stringify(task.input), CONSERVATIVE_TEXT_TOKEN_WEIGHTS) +
        estimateTextTokens(task.profile.systemPrompt, CONSERVATIVE_TEXT_TOKEN_WEIGHTS);
      if (tokens > model.contextWindow)
        throw new Error("当前章节超过记账小助手模型的上下文窗口，请缩短本章正文或更换更大窗口的模型。");
      return;
    }
    case "long-book-analysis":
      // The Renderer pipeline sizes each batch to the model before sending it.
      return;
    case "long-material-guide":
      if (
        !model?.contextWindow ||
        model.contextWindow < LONG_MATERIAL_GUIDE_MIN_CONTEXT_WINDOW
      )
        throw new Error("请选择窗口至少为 16,000 token 的模型。");
      if (
        "evidence" in task.input &&
        longMaterialEvidenceTokens(task.input.evidence) >
          longMaterialGuideEvidenceTokens(model)
      )
        throw new Error(
          "素材证据超过所选模型的可用窗口，请换用更大窗口的模型。"
        );
      return;
    case "style-comparison":
      if (model) assertStyleComparisonBudget(task.input, task.profile, model);
      return;
    case "chat-normal":
    case "chat-project":
    case "chat-roleplay":
      // Chat history is bounded by the conversation schema instead.
      return;
  }
}
