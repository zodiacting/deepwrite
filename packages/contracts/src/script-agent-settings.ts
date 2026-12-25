import { BUILTIN_AGENT_METADATA } from "./builtin-agent-metadata";
import { z } from "zod";
import {
  SCRIPT_MATERIAL_KINDS,
  SCRIPT_SKILL_KINDS,
  SCRIPT_WORKSPACE_AGENT_IDS,
  ScriptMaterialKindSchema,
  ScriptSkillKindSchema,
  ScriptWorkspaceAgentIdSchema,
  type ScriptWorkspaceAgentId
} from "./script-workspace";
import { DEFAULT_SCRIPT_SYSTEM_PROMPT } from "./writing-agent-prompts";
import {
  STUDIO_SCENE_EXAMPLES,
  SCREENPLAY_DELIVERY_EXAMPLE,
  SCREENPLAY_DELIVERY_EXAMPLE_EN,
  FULL_EPISODE_SCREENPLAY_STYLE_ANCHOR,
  SCREENPLAY_STYLE_MICRO_EXAMPLES
} from "./screenplay-example";
import type { PromptLocale } from "./prompt-locale";
import {
  STUDIO_DRAMA_BODY_REQUIREMENTS,
  CLASSIC_DRAMA_BODY_REQUIREMENTS,
  AI_DRAMA_DELIVERY_SCOPE
} from "./screenplay-delivery";

export { DEFAULT_SCRIPT_SYSTEM_PROMPT } from "./writing-agent-prompts";

/** Hard constraints appended after every customizable script prompt. */
export const SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS =
  STUDIO_DRAMA_BODY_REQUIREMENTS;

const STUDIO_FORMAT_RULES_EN = `All new screenplay pages must use the Chinese studio layout below, regardless of UI language:
- Put 第1集 on its own line, then scene headings in the form 场1-1 夜 内 地点, with consecutive scene numbers.
- Put 人物：甲 乙 immediately below each scene heading, using space-separated names.
- Put visible action and reactions on their own lines beginning with △. Legacy ▲ may be read but new output must use △.
- Write complete dialogue as 角色（short cue）：台词. Keep full exchanges and the listener's reaction; never replace a scene with “they argue”.
- Use named 人物（OS）：... for inner voice and 【VO】人物：... for off-screen voice. Identify the source of phone, system and broadcast voices.
- Use subtitles, sound and flashback markers only when needed, and make flashback return locations clear.
- End on a playable action or line showing danger, reveal, unfinished choice or relationship movement. Do not add a routine end marker to studio pages.
- A complete episode means all agreed scenes, actions and dialogue, not an outline, placeholder or abbreviated sample.`;

/** English counterpart of {@link SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS}. */
export const SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS_EN = `${STUDIO_FORMAT_RULES_EN}
- The full episode reference below teaches layout and density only. Never copy its names, setting, props, events, dialogue or distinctive wording.
`;

const AI_DRAMA_DELIVERY_SCOPE_EN = `AI-drama manuscript scope: implement the screenplay-body rules from the supplied template. Each episode body contains only that episode's pages. Do not display or require title/IP details, synopsis, outline or character biographies in every episode. Missing IP identifiers or synopsis cannot block an otherwise supported episode-writing task. Assemble front matter only when the user explicitly requests a full submission attachment.
Episode writing, local dialogue edits and reviews keep their authorized scope; do not reformat unrelated existing pages. Split long work into episodes and read full results. Report unfinished or unread scope outside the pages, never substitute summaries or placeholders for a complete script. Do not wrap manuscript text in Markdown code fences or add a section-13 explanation heading. Keep reviews, source mappings, timing, revision history, office notes, comments, market analysis and production plans outside the manuscript. Check the same draft separately for format, playable action, necessary information and continuity. continuous reading and performance remain the author's judgment.`;

export function scriptScreenplayFormatRequirements(
  locale: PromptLocale | undefined,
  format: "studio" | "classic" = "studio",
  includeExamples = true
): string {
  const scope =
    locale === "en-US" ? AI_DRAMA_DELIVERY_SCOPE_EN : AI_DRAMA_DELIVERY_SCOPE;
  if (format === "studio" && !includeExamples) {
    return [
      scope,
      locale === "en-US"
        ? STUDIO_FORMAT_RULES_EN
        : STUDIO_DRAMA_BODY_REQUIREMENTS
    ].join("\n");
  }
  if (format === "studio")
    return [
      scope,
      locale === "en-US"
        ? SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS_EN
        : STUDIO_DRAMA_BODY_REQUIREMENTS,
      locale === "en-US"
        ? "Use the following full Chinese episode as a private style anchor. Learn only its structure, action-dialogue-reaction density and scene endings; never copy its names, setting, props, events, dialogue or distinctive wording."
        : "以下完整一集是私有风格锚点，只学习场景组织、动作—对白—反应密度、OS/VO、闪回进出和集末落点；不得复制姓名、设定、道具、事件、台词或独特句式。",
      FULL_EPISODE_SCREENPLAY_STYLE_ANCHOR,
      locale === "en-US"
        ? "The following positive examples are normalized craft references. Use only the indicated technique and do not import their story facts."
        : "以下是从优秀范例中摘录并按当前制式规范化的正确写法，只学习对应技巧，不带入人物、剧情和台词事实。",
      ...SCREENPLAY_STYLE_MICRO_EXAMPLES.map(
        ({ title, body, note }) => `【${title}】\n${body}\n说明：${note}`
      ),
      ...STUDIO_SCENE_EXAMPLES.map(({ body }) => `\n${body}\n`)
    ].join("\n");
  return [
    scope,
    locale === "en-US"
      ? "Legacy classic layout only. Use 第一集, 1-1 地点 日 内, 出场人物：甲，乙 and (本集完). Do not use this layout for new output unless the existing manuscript is already classic or the user explicitly requests it."
      : CLASSIC_DRAMA_BODY_REQUIREMENTS,
    ...(includeExamples
      ? [
          locale === "en-US"
            ? SCREENPLAY_DELIVERY_EXAMPLE_EN
            : SCREENPLAY_DELIVERY_EXAMPLE
        ]
      : [])
  ].join("\n");
}

export const DEFAULT_SCRIPT_WORKSPACE_AGENT_SYSTEM_PROMPTS: Record<
  ScriptWorkspaceAgentId,
  string
> = { script: DEFAULT_SCRIPT_SYSTEM_PROMPT };

function uniqueEnumValuesSchema<T extends string>(
  schema: z.ZodType<T>,
  maxLength: number,
  label: string
) {
  return z
    .array(schema)
    .max(maxLength)
    .superRefine((values, context) => {
      values.forEach((value, index) => {
        if (values.indexOf(value) !== index) {
          context.addIssue({
            code: "custom",
            path: [index],
            message: `Duplicate ${label}: ${value}`
          });
        }
      });
    });
}

const UniqueScriptMaterialKindsSchema = uniqueEnumValuesSchema(
  ScriptMaterialKindSchema,
  SCRIPT_MATERIAL_KINDS.length,
  "material kind"
);
const UniqueScriptSkillKindsSchema = uniqueEnumValuesSchema(
  ScriptSkillKindSchema,
  SCRIPT_SKILL_KINDS.length,
  "skill kind"
);

export const ScriptAgentReadAccessSchema = z
  .object({
    material: UniqueScriptMaterialKindsSchema,
    skill: UniqueScriptSkillKindsSchema
  })
  .strict();
export type ScriptAgentReadAccess = z.infer<typeof ScriptAgentReadAccessSchema>;

export const DEFAULT_SCRIPT_AGENT_READ_ACCESS: Record<
  ScriptWorkspaceAgentId,
  ScriptAgentReadAccess
> = {
  script: {
    material: ["character", "gimmick", "plot", "draft", "other"],
    skill: ["general", "plot", "style", "other"]
  }
};

export const DEFAULT_SCRIPT_WORKSPACE_AGENT_READ_ACCESS =
  DEFAULT_SCRIPT_AGENT_READ_ACCESS;

const ScriptSystemPromptSchema = z
  .string()
  .min(1)
  .max(200_000)
  .refine((value) => value.trim().length > 0, {
    message: "System prompt must contain non-whitespace text."
  });

export const SCRIPT_AGENT_WELCOME_SHORTCUT_MAX_LENGTH = 120;
export const ScriptAgentWelcomeShortcutsSchema = z.tuple([
  z.string().trim().min(1).max(SCRIPT_AGENT_WELCOME_SHORTCUT_MAX_LENGTH),
  z.string().trim().min(1).max(SCRIPT_AGENT_WELCOME_SHORTCUT_MAX_LENGTH),
  z.string().trim().min(1).max(SCRIPT_AGENT_WELCOME_SHORTCUT_MAX_LENGTH)
]);
export type ScriptAgentWelcomeShortcuts = z.infer<
  typeof ScriptAgentWelcomeShortcutsSchema
>;

export const DEFAULT_SCRIPT_AGENT_WELCOME_SHORTCUTS = {
  script: [
    "根据当前阶段继续完成剧本",
    "检查人物、剧情和前后集是否一致",
    "读取相关资料并给出可直接写回的成稿"
  ]
} as const satisfies Record<
  ScriptWorkspaceAgentId,
  ScriptAgentWelcomeShortcuts
>;

export const ScriptWorkspaceAgentProfileSchema = z.object({
  id: ScriptWorkspaceAgentIdSchema,
  label: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(1_000),
  systemPrompt: ScriptSystemPromptSchema,
  welcomeShortcuts: ScriptAgentWelcomeShortcutsSchema,
  readAccess: ScriptAgentReadAccessSchema
});
export type ScriptWorkspaceAgentProfile = z.infer<
  typeof ScriptWorkspaceAgentProfileSchema
>;

export const DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES: readonly ScriptWorkspaceAgentProfile[] =
  [
    {
      id: "script",
      ...BUILTIN_AGENT_METADATA.script,
      systemPrompt: DEFAULT_SCRIPT_SYSTEM_PROMPT,
      welcomeShortcuts: [...DEFAULT_SCRIPT_AGENT_WELCOME_SHORTCUTS.script],
      readAccess: DEFAULT_SCRIPT_AGENT_READ_ACCESS.script
    }
  ];

function validateCompleteScriptAgentSet(
  agents: readonly { id: ScriptWorkspaceAgentId }[],
  context: z.core.$RefinementCtx<unknown>
): void {
  const ids = agents.map((agent) => agent.id);
  ids.forEach((id, index) => {
    if (ids.indexOf(id) !== index) {
      context.addIssue({
        code: "custom",
        path: ["agents", index, "id"],
        message: `Duplicate script workspace agent profile: ${id}`
      });
    }
  });
}

export const ScriptWorkspaceAgentSettingsSchema = z
  .object({
    workspaceType: z.literal("script"),
    agents: z
      .array(ScriptWorkspaceAgentProfileSchema)
      .length(SCRIPT_WORKSPACE_AGENT_IDS.length)
  })
  .superRefine((value, context) =>
    validateCompleteScriptAgentSet(value.agents, context)
  );
export type ScriptWorkspaceAgentSettings = z.infer<
  typeof ScriptWorkspaceAgentSettingsSchema
>;

export const ScriptWorkspaceAgentSettingsInputAgentSchema = z.object({
  id: ScriptWorkspaceAgentIdSchema,
  systemPrompt: ScriptSystemPromptSchema,
  welcomeShortcuts: ScriptAgentWelcomeShortcutsSchema,
  readAccess: ScriptAgentReadAccessSchema
});
export type ScriptWorkspaceAgentSettingsInputAgent = z.infer<
  typeof ScriptWorkspaceAgentSettingsInputAgentSchema
>;

export const ScriptWorkspaceAgentSettingsInputSchema = z
  .object({
    workspaceType: z.literal("script"),
    agents: z
      .array(ScriptWorkspaceAgentSettingsInputAgentSchema)
      .length(SCRIPT_WORKSPACE_AGENT_IDS.length),
    baseAgents: z
      .array(ScriptWorkspaceAgentSettingsInputAgentSchema)
      .length(SCRIPT_WORKSPACE_AGENT_IDS.length)
      .optional()
  })
  .superRefine((value, context) => {
    validateCompleteScriptAgentSet(value.agents, context);
    if (value.baseAgents)
      validateCompleteScriptAgentSet(value.baseAgents, context);
  });
export type ScriptWorkspaceAgentSettingsInput = z.infer<
  typeof ScriptWorkspaceAgentSettingsInputSchema
>;

export const DEFAULT_SCRIPT_WORKSPACE_AGENT_SETTINGS: ScriptWorkspaceAgentSettings =
  {
    workspaceType: "script",
    agents: [...DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES]
  };
