import { z } from "zod";
import {
  TeamOutputSettingsSchema,
  createDefaultTeamOutputSettings
} from "./team-output";
import {
  BodyTextFormatsSchema,
  createDefaultBodyTextFormats
} from "./body-text-format";
import { EnvelopeBaseSchema } from "./envelope";
import { ContextCompactionSettingsSchema } from "./session/context-compaction-state";
import { createDefaultContextCompactionSettings } from "./session/context-compaction-defaults";
import { conversationPromptTokenLimit } from "./session/prompt-budget";
import {
  createDefaultMoreFeaturesSettings,
  MoreFeaturesSettingsSchema
} from "./more-features-settings";
import {
  PROMPT_TEXT_ATTACHMENT_DEFAULT_CONTENT_LENGTH,
  PROMPT_TEXT_ATTACHMENT_MAX_CONTENT_LENGTH,
  PROMPT_TEXT_ATTACHMENTS_MAX_CONTENT_LENGTH
} from "./session/attachments";

/** Chinese prose is estimated at roughly one token per character. */
export function maxTextAttachmentCharactersForBudget(
  budgetTokens: number
): number {
  return Math.min(
    PROMPT_TEXT_ATTACHMENTS_MAX_CONTENT_LENGTH,
    conversationPromptTokenLimit(budgetTokens)
  );
}

export const GeneralPermissionModeSchema = z.enum([
  "request-approval",
  "auto-approve"
]);
export type GeneralPermissionMode = z.infer<typeof GeneralPermissionModeSchema>;

export const AppLanguageSchema = z.enum(["auto", "zh-CN", "en-US"]);
export type AppLanguage = z.infer<typeof AppLanguageSchema>;

export const WorkspacePaneLayoutSchema = z.enum([
  "agent-editor",
  "editor-agent"
]);
export type WorkspacePaneLayout = z.infer<typeof WorkspacePaneLayoutSchema>;

export const TextViewModeSchema = z.enum(["edit", "preview"]);
export type TextViewMode = z.infer<typeof TextViewModeSchema>;

export const GeneralSettingsSchema = z
  .object({
    permissionMode: GeneralPermissionModeSchema,
    autoSave: z.boolean(),
    /** Empty selects the automatic DeepSeek → writing-model policy. */
    stateExtractionModelId: z.string().trim().max(120).default(""),
    versionHistoryEnabled: z.boolean().default(false),
    language: AppLanguageSchema,
    showInMenuBar: z.boolean(),
    /** Show a system notification when an agent run or a task settles. */
    taskNotification: z.boolean().default(false),
    externalControlEnabled: z.boolean().default(false),
    showContextUsage: z.boolean().default(true),
    textAttachmentMaxCharacters: z
      .number()
      .int()
      .min(1_000)
      .max(PROMPT_TEXT_ATTACHMENT_MAX_CONTENT_LENGTH)
      .default(PROMPT_TEXT_ATTACHMENT_DEFAULT_CONTENT_LENGTH),
    teamOutput: TeamOutputSettingsSchema.default(
      createDefaultTeamOutputSettings
    ),
    contextCompaction: ContextCompactionSettingsSchema.default(
      createDefaultContextCompactionSettings
    ),
    useNetworkProxy: z.boolean().default(false),
    workspacePaneLayout: WorkspacePaneLayoutSchema.default("agent-editor"),
    defaultTextViewMode: TextViewModeSchema.default("edit"),
    bodyTextFormats: BodyTextFormatsSchema.default(
      createDefaultBodyTextFormats
    ),
    moreFeatures: MoreFeaturesSettingsSchema.default(
      createDefaultMoreFeaturesSettings
    )
  })
  .transform((settings) => ({
    ...settings,
    textAttachmentMaxCharacters: Math.min(
      settings.textAttachmentMaxCharacters,
      maxTextAttachmentCharactersForBudget(
        settings.contextCompaction.budgetTokens
      )
    )
  }));
export type GeneralSettings = z.infer<typeof GeneralSettingsSchema>;

export const GeneralSettingsSnapshotSchema = z.object({
  persisted: z.boolean(),
  settings: GeneralSettingsSchema
});
export type GeneralSettingsSnapshot = z.infer<
  typeof GeneralSettingsSnapshotSchema
>;

export function createDefaultGeneralSettings(): GeneralSettings {
  return {
    permissionMode: "auto-approve",
    autoSave: true,
    stateExtractionModelId: "",
    versionHistoryEnabled: false,
    language: "zh-CN",
    showInMenuBar: true,
    taskNotification: false,
    externalControlEnabled: false,
    showContextUsage: true,
    textAttachmentMaxCharacters: PROMPT_TEXT_ATTACHMENT_DEFAULT_CONTENT_LENGTH,
    contextCompaction: createDefaultContextCompactionSettings(),
    teamOutput: createDefaultTeamOutputSettings(),
    useNetworkProxy: false,
    workspacePaneLayout: "agent-editor",
    defaultTextViewMode: "edit",
    bodyTextFormats: createDefaultBodyTextFormats(),
    moreFeatures: createDefaultMoreFeaturesSettings()
  };
}

export const GeneralSettingsListCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("generalSettings.list"),
    payload: z.object({})
  });

export const GeneralSettingsSaveCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("generalSettings.save"),
    payload: GeneralSettingsSchema
  });

export const OpenNotificationSettingsResultSchema = z
  .object({ opened: z.literal(true) })
  .strict();

/** Main alone decides the destination, so no URL crosses this boundary. */
export const GeneralSettingsOpenNotificationSettingsCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("generalSettings.openNotificationSettings"),
    payload: z.object({}).strict()
  });
