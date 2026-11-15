import { z } from "zod";
import {
  AgentTeamProfileSchema,
  AgentTeamWorkspaceTypeSchema,
  EnabledAgentTeamIdsSchema
} from "./agent-team-catalog";
import { AgentTeamBookBindingsSchema } from "./agent-team-book-binding";
import { BuiltinSubagentSettingsSchema } from "./builtin-subagents";
import { AgentTeamMemberModelBindingsSchema } from "./agent-team-model-binding";

export const CLOUD_WRITING_DEFAULTS_ID = "maomao-writing-defaults";
export const CLOUD_AGENT_TEAM_TAG = "maomao-agent-team-v1";

export const CloudWritingDefaultsSchema = z
  .object({
    format: z.literal("maomao-writing-defaults"),
    version: z.literal(1),
    enabledTeamIds: EnabledAgentTeamIdsSchema,
    builtinSubagents: BuiltinSubagentSettingsSchema,
    teams: z
      .array(
        z
          .object({
            skillId: z.string().min(1).max(120),
            teamId: z.string().min(1).max(120)
          })
          .strict()
      )
      .max(100)
  })
  .strict()
  .refine(
    (value) =>
      new Set(value.teams.map((team) => team.skillId)).size ===
        value.teams.length &&
      new Set(value.teams.map((team) => team.teamId)).size ===
        value.teams.length,
    "Duplicate cloud team identity"
  );

export const CloudAgentTeamPackageSchema = z
  .object({
    format: z.literal("maomao-cloud-agent-team"),
    version: z.literal(1),
    profile: AgentTeamProfileSchema
  })
  .strict();

/** Public discovery has no prompt field; it cannot be installed as a team. */
export const AgentTeamMemberViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  enabled: z.boolean()
});
export type AgentTeamMemberView = z.infer<typeof AgentTeamMemberViewSchema>;

export const AgentTeamProfileViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  workspaceType: AgentTeamWorkspaceTypeSchema,
  settings: z.object({
    parallelSubagents: z.boolean(),
    teams: z.array(
      z.object({
        parentAgentId: z.string(),
        subagents: z.array(AgentTeamMemberViewSchema)
      })
    )
  })
});
export type AgentTeamProfileView = z.infer<typeof AgentTeamProfileViewSchema>;

export const AgentTeamCatalogViewSchema = z.object({
  enabledTeamIds: EnabledAgentTeamIdsSchema,
  builtinSubagents: BuiltinSubagentSettingsSchema,
  teams: z.array(AgentTeamProfileViewSchema),
  memberModelBindings: AgentTeamMemberModelBindingsSchema.optional(),
  bookBindings: AgentTeamBookBindingsSchema.optional()
});
export type AgentTeamCatalogView = z.infer<typeof AgentTeamCatalogViewSchema>;

export const CloudAgentTeamReferencesSchema = z
  .object({
    version: z.literal(6),
    storage: z.literal("cloud"),
    enabledTeamIds: EnabledAgentTeamIdsSchema
  })
  .strict();
