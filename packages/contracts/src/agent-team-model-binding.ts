import { z } from "zod";
import { AgentTeamProfileIdSchema } from "./agent-team-book-binding";
import { EnvelopeBaseSchema } from "./envelope";
import { TemperatureSchema, ThinkingLevelSchema } from "./model-configuration";

const IdentifierSchema = z.string().trim().min(1).max(120);
const MemberTargetSchema = z.object({
  teamId: AgentTeamProfileIdSchema,
  parentAgentId: IdentifierSchema,
  memberId: IdentifierSchema
});

/** Device-local identifiers only; prompts and provider credentials stay private. */
export const AgentTeamMemberModelBindingSchema = MemberTargetSchema.extend({
  modelId: IdentifierSchema,
  thinkingLevel: ThinkingLevelSchema.optional(),
  temperature: TemperatureSchema.optional()
}).strict();
export type AgentTeamMemberModelBinding = z.infer<
  typeof AgentTeamMemberModelBindingSchema
>;

export const AgentTeamMemberModelInputSchema = MemberTargetSchema.extend({
  /** null removes the override and inherits the current main agent model. */
  modelId: IdentifierSchema.nullable(),
  thinkingLevel: ThinkingLevelSchema.optional(),
  temperature: TemperatureSchema.optional()
}).strict();
export type AgentTeamMemberModelInput = z.infer<
  typeof AgentTeamMemberModelInputSchema
>;

export const AgentTeamMemberModelsBatchInputSchema = z
  .object({
    bindings: z.array(AgentTeamMemberModelInputSchema).min(1).max(200)
  })
  .strict();
export type AgentTeamMemberModelsBatchInput = z.infer<
  typeof AgentTeamMemberModelsBatchInputSchema
>;

export function agentTeamMemberModelKey(
  target: Pick<
    AgentTeamMemberModelInput,
    "teamId" | "parentAgentId" | "memberId"
  >
): string {
  return JSON.stringify([target.teamId, target.parentAgentId, target.memberId]);
}

export const AgentTeamMemberModelBindingsSchema = z
  .array(AgentTeamMemberModelBindingSchema)
  .max(10_000)
  .refine(
    (bindings) =>
      new Set(bindings.map(agentTeamMemberModelKey)).size === bindings.length,
    "团队成员的模型绑定不能重复。"
  );
export type AgentTeamMemberModelBindings = z.infer<
  typeof AgentTeamMemberModelBindingsSchema
>;

export const AgentTeamMemberModelDiskSchema = z
  .object({
    version: z.literal(1),
    bindings: AgentTeamMemberModelBindingsSchema
  })
  .strict();

export function withAgentTeamMemberModel(
  bindings: AgentTeamMemberModelBindings | undefined,
  input: AgentTeamMemberModelInput
): AgentTeamMemberModelBindings {
  const key = agentTeamMemberModelKey(input);
  const remaining = (bindings ?? []).filter(
    (binding) => agentTeamMemberModelKey(binding) !== key
  );
  return input.modelId === null
    ? remaining
    : [
        ...remaining,
        {
          teamId: input.teamId,
          parentAgentId: input.parentAgentId,
          memberId: input.memberId,
          modelId: input.modelId,
          ...(input.thinkingLevel !== undefined
            ? { thinkingLevel: input.thinkingLevel }
            : {}),
          ...(input.temperature !== undefined
            ? { temperature: input.temperature }
            : {})
        }
      ];
}

export function withAgentTeamMemberModels(
  bindings: AgentTeamMemberModelBindings | undefined,
  inputs: readonly AgentTeamMemberModelInput[]
): AgentTeamMemberModelBindings {
  return inputs.reduce(
    (current, input) => withAgentTeamMemberModel(current, input),
    bindings ?? []
  );
}

const DRAFTING_ROLE_TERMS = [
  "chapter_writer",
  "prose_writer",
  "正文",
  "主笔",
  "润色",
  "改写",
  "写手",
  "对白",
  "剧本执笔",
  "分集剧本",
  "screenplay_writer",
  "drama_dialogue",
  "drama_script"
];
const PLANNING_ROLE_TERMS = [
  "审稿",
  "审校",
  "督导",
  "监督",
  "毒点",
  "连续性",
  "策划",
  "架构",
  "大纲",
  "节拍",
  "选题",
  "主编",
  "规划",
  "review",
  "critic",
  "editor",
  "planner",
  "architect",
  "continuity",
  "market"
];

export function classifyAgentTeamMemberRole(member: {
  id: string;
  name: string;
  description?: string;
}): "planning" | "drafting" {
  const title = `${member.id} ${member.name}`.toLowerCase();
  const description = (member.description ?? "").toLowerCase();
  const hasPlanningSignal = (text: string) =>
    PLANNING_ROLE_TERMS.some((term) => text.includes(term.toLowerCase()));
  const hasDraftingSignal = (text: string) =>
    DRAFTING_ROLE_TERMS.some((term) => text.includes(term.toLowerCase()));
  if (hasPlanningSignal(title)) return "planning";
  if (hasDraftingSignal(title)) return "drafting";
  if (hasPlanningSignal(description)) return "planning";
  return hasDraftingSignal(description) ? "drafting" : "planning";
}

export const AgentTeamsSetMemberModelCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("agentTeams.setMemberModel"),
    payload: AgentTeamMemberModelInputSchema
  });

export const AgentTeamsSetMemberModelsCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("agentTeams.setMemberModels"),
    payload: AgentTeamMemberModelsBatchInputSchema
  });
