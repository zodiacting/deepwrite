import { z } from "zod";
import {
  ATTACHED_CONTEXT_MAX_CONTENT_LENGTH,
  ATTACHED_CONTEXT_MAX_ITEMS
} from "./session/runtime";

export const CLOUD_SKILL_CLIENT = "maomaoxiezuo";
export const CloudSkillChannelSchema = z.enum(["stable", "canary"]);
export type CloudSkillChannel = z.infer<typeof CloudSkillChannelSchema>;
export const CloudSkillIdentifierSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/u);

export const CloudSkillCatalogItemSchema = z.object({
  skillId: CloudSkillIdentifierSchema,
  slug: z.string().default(""),
  name: z.string().min(1),
  summary: z.string().default(""),
  description: z.string().optional(),
  tags: z.array(z.string()).default([]),
  status: z.enum(["draft", "published", "deprecated", "disabled"]),
  enabledClients: z.array(z.string()).optional(),
  defaultChannel: CloudSkillChannelSchema.default("stable"),
  latestByChannel: z
    .object({
      stable: z.string().optional(),
      canary: z.string().optional()
    })
    .default({}),
  minAppVersion: z.string().optional(),
  supportedAgents: z.array(z.string()).optional(),
  offlineCapable: z.boolean().optional(),
  updatedAt: z.string().nullable().optional()
});
export type CloudSkillCatalogItem = z.infer<typeof CloudSkillCatalogItemSchema>;
export type CloudSkillCatalogStatus = CloudSkillCatalogItem["status"];

export const CloudSkillCatalogSchema = z.object({
  items: z.array(CloudSkillCatalogItemSchema).max(2000),
  /** Compatibility with the original 毛毛云技能 directory response. */
  skills: z.array(CloudSkillCatalogItemSchema).max(2000),
  revision: z.number().nullable().optional(),
  updatedAt: z.string().nullable().optional(),
  lastSync: z.string().optional()
});
export type CloudSkillCatalog = z.infer<typeof CloudSkillCatalogSchema>;

export const CloudSkillResolveInputSchema = z
  .object({
    skillId: CloudSkillIdentifierSchema,
    channel: CloudSkillChannelSchema.optional(),
    // The current writing engine consumes prompt skills and has no ACP backend id.
    agentType: z.string().trim().max(128).optional()
  })
  .strict();
export type CloudSkillResolveInput = z.infer<
  typeof CloudSkillResolveInputSchema
>;
export const CloudSkillInstallInputSchema = CloudSkillResolveInputSchema.extend(
  {
    force: z.boolean().optional()
  }
);
export type CloudSkillInstallInput = z.infer<
  typeof CloudSkillInstallInputSchema
>;

export const CloudSkillResolveResultSchema = z.object({
  skillId: CloudSkillIdentifierSchema,
  channel: CloudSkillChannelSchema,
  resolvedVersion: CloudSkillIdentifierSchema,
  artifactUrl: z.string().min(1),
  checksum: z
    .string()
    .regex(/^[a-f0-9]{64}$/iu)
    .transform((value) => value.toLowerCase()),
  signature: z.string().optional(),
  manifest: z.object({
    entry: z.string().min(1),
    assets: z.array(z.string()).default([]),
    remoteDependencies: z
      .array(
        z.object({
          type: z.enum(["mcp", "http", "service"]),
          serviceId: z.string(),
          displayName: z.string().default(""),
          required: z.boolean()
        })
      )
      .default([])
  }),
  catalog: CloudSkillCatalogItemSchema.optional()
});
export type CloudSkillResolveResult = z.infer<
  typeof CloudSkillResolveResultSchema
>;

/** Main appends a discovery index; role-scoped prompts rebuild it from visible resources. */
export const CLOUD_SKILL_REFERENCE_DIRECTORY =
  "\n\n【可按任务通过 load_skill 读取以下附带内容，资源名对应原技能中的文件引用】\n";

export const CloudSkillRuntimeSkillSchema = z.object({
  id: z.string().startsWith("cloud:"),
  skillId: CloudSkillIdentifierSchema,
  version: CloudSkillIdentifierSchema,
  title: z.string().min(1).max(240),
  description: z.string().max(2000),
  content: z.string().min(1).max(ATTACHED_CONTEXT_MAX_CONTENT_LENGTH),
  source: z.literal("attached-skill"),
  kind: z.literal("other")
});
export type CloudSkillRuntimeSkill = z.infer<
  typeof CloudSkillRuntimeSkillSchema
>;
export const CloudSkillPreparationSchema = z.object({
  skills: z.array(CloudSkillRuntimeSkillSchema).max(ATTACHED_CONTEXT_MAX_ITEMS),
  notices: z.array(z.string().max(500)).max(2001)
});
export type CloudSkillPreparation = z.infer<typeof CloudSkillPreparationSchema>;
// The Renderer receives discovery metadata only. Instructions stay in Main/Agent.
export const CloudSkillDiscoverySchema = z.object({
  skills: z
    .array(CloudSkillRuntimeSkillSchema.omit({ content: true }))
    .max(ATTACHED_CONTEXT_MAX_ITEMS),
  notices: z.array(z.string().max(500)).max(2001)
});
export type CloudSkillDiscovery = z.infer<typeof CloudSkillDiscoverySchema>;
export const CloudSkillSelectionSchema = z
  .object({
    skillIds: z
      .array(CloudSkillIdentifierSchema)
      .max(ATTACHED_CONTEXT_MAX_ITEMS)
  })
  .strict();
export type CloudSkillSelection = z.infer<typeof CloudSkillSelectionSchema>;
export const InitialStyleAnchorInputSchema = z.strictObject({
  workspaceType: z.enum(["long", "short"]),
  query: z.string().trim().min(1).max(2000)
});
export type InitialStyleAnchorInput = z.infer<
  typeof InitialStyleAnchorInputSchema
>;
export const InitialStyleAnchorResultSchema = z.strictObject({
  sha256: z.string().regex(/^[a-f0-9]{64}$/u)
});
export interface MaomaoCloudSkillsApi {
  listCatalog(): Promise<CloudSkillCatalog>;
  syncCatalog(): Promise<CloudSkillCatalog>;
  loadRuntimeSkills(input: CloudSkillSelection): Promise<CloudSkillDiscovery>;
  initialStyleAnchor(
    input: InitialStyleAnchorInput
  ): Promise<z.infer<typeof InitialStyleAnchorResultSchema>>;
}

export const CLOUD_SKILL_ID_PREFIX = "cloud:";
/** A book stores an unversioned package reference; authorization is checked at use. */
export function cloudSkillIdFromReference(
  reference: string
): string | undefined {
  if (!reference.startsWith(CLOUD_SKILL_ID_PREFIX)) return undefined;
  const parsed = CloudSkillIdentifierSchema.safeParse(
    reference.slice(CLOUD_SKILL_ID_PREFIX.length)
  );
  return parsed.success ? parsed.data : undefined;
}
export function isCloudSkillId(id: string): boolean {
  return id.startsWith(CLOUD_SKILL_ID_PREFIX);
}
