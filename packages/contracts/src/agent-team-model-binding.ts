import { z } from "zod";
import { AgentTeamProfileIdSchema } from "./agent-team-book-binding";
import { EnvelopeBaseSchema } from "./envelope";

const IdentifierSchema = z.string().trim().min(1).max(120);
const MemberTargetSchema = z.object({
  teamId: AgentTeamProfileIdSchema,
  parentAgentId: IdentifierSchema,
  memberId: IdentifierSchema
});

/** Device-local identifiers only; prompts and provider credentials stay private. */
export const AgentTeamMemberModelBindingSchema = MemberTargetSchema.extend({
  modelId: IdentifierSchema
}).strict();
export type AgentTeamMemberModelBinding = z.infer<
  typeof AgentTeamMemberModelBindingSchema
>;

export const AgentTeamMemberModelInputSchema = MemberTargetSchema.extend({
  /** null removes the override and inherits the current main agent model. */
  modelId: IdentifierSchema.nullable()
}).strict();
export type AgentTeamMemberModelInput = z.infer<
  typeof AgentTeamMemberModelInputSchema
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
    : [...remaining, { ...input, modelId: input.modelId }];
}

export const AgentTeamsSetMemberModelCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("agentTeams.setMemberModel"),
    payload: AgentTeamMemberModelInputSchema
  });
