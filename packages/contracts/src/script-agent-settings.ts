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
  SCREENPLAY_DELIVERY_EXAMPLE_EN
} from "./screenplay-example";
import type { PromptLocale } from "./prompt-locale";
import {
  STUDIO_DRAMA_BODY_REQUIREMENTS,
  AI_DRAMA_BODY_REQUIREMENTS,
  AI_DRAMA_DELIVERY_SCOPE
} from "./screenplay-delivery";

export { DEFAULT_SCRIPT_SYSTEM_PROMPT } from "./writing-agent-prompts";

/** Hard constraints appended after every customizable script prompt. */
export const SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS = AI_DRAMA_BODY_REQUIREMENTS;

/** English counterpart of {@link SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS}. */
export const SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS_EN = `Screenplay pages must follow this format exactly:
- UI language does not change the requested Chinese AI-drama syntax. Put a Chinese-numeral episode heading on its own line ("第一集"), then a separate scene heading ("1-1 地点 日 外"), then "出场人物：甲，乙" with Chinese commas and no final full stop. Number scenes from 1 within each episode; the scene episode number matches its title. Start a new scene whenever location, time or interior/exterior changes. Include every on-screen or speaking character, including OS and VO voices; list individual speakers separately from groups.
- Action and visual description go on their own lines starting with "△", and describe only what the camera can show.
- Introduce each major character with brief visual details and a name subtitle ("【字幕：人物名】") on the same action line. Use one main action, dialogue or sound per line.
- Write each spoken line in full after the character’s name and a colon, with necessary performance cues in parentheses. Alternate dialogue with concrete action, reactions, blocking and prop changes. Do not replace key exchanges with a synopsis such as "they argue".
- A requested complete episode requires all its scenes and word-for-word dialogue. Follow the density of the original sample below without copying its characters or story. Duration requires reading and performance checks; do not pad to a mechanical word count.
- Use "人物（OS）：inner monologue" for a named inner voice; "【VO】人物（低声）：dialogue" for a named off-screen voice; "【VO】sound" for environmental sound. Identify system/phone/broadcast sources. Never use an anonymous OS marker or mix OS and VO on one line.
- Temporary flashbacks and dreams use clear, paired start and end markers and identify the return location. After a subjective view or black screen, make the return clear when resuming the current scene; an episode-ending black screen need not add another scene.
- Use full-width Chinese technical brackets only when narratively needed, e.g. "【快闪】△...", without shot lists, camera plans or production notes. Subtitles use "【字幕：内容】" and only appear once per fact. Carry only one to three necessary lines over from the previous episode; ordinary within-scene actions do not need transition labels.
- End every episode with the exact separate line "（本集完）", never an English equivalent. Finish on a clear action, danger, reveal or relationship development; keep the agreed finale instead of adding a new subplot just to force a hook.
- When writing document=body through edit, never use Markdown tables, analysis headings or format explanations; write only screenplay text ready for the final draft.
- New pages and final submissions follow the requested template. For local edits to old pages, protect everything outside the authorized scope; use ordinary proposals for whole-draft format changes.
`;

const AI_DRAMA_DELIVERY_SCOPE_EN = `AI-drama manuscript scope: implement the screenplay-body rules from the supplied template. Each episode body contains only that episode's pages. Do not display or require title/IP details, synopsis, outline or character biographies in every episode. Missing IP identifiers or synopsis cannot block an otherwise supported episode-writing task. Assemble front matter only when the user explicitly requests a full submission attachment.
Episode writing, local dialogue edits and reviews keep their authorized scope; do not reformat unrelated existing pages. Split long work into episodes and read full results. Report unfinished or unread scope outside the pages, never substitute summaries or placeholders for a complete script. Do not wrap manuscript text in Markdown code fences or add a section-13 explanation heading. Keep reviews, source mappings, timing, revision history, office notes, comments, market analysis and production plans outside the manuscript. Check the same draft separately for format, playable action, necessary information and continuity. continuous reading and performance remain the author's judgment.`;

export function scriptScreenplayFormatRequirements(
  locale: PromptLocale | undefined,
  format: "studio" | "classic" = "classic"
): string {
  if (format === "studio")
    return [
      locale === "en-US" ? AI_DRAMA_DELIVERY_SCOPE_EN : AI_DRAMA_DELIVERY_SCOPE,
      locale === "en-US"
        ? "Studio layout only. Use the actual episode number in 第1集, then 场1-1 time 内/外 place with consecutive scene numbers, 人物： and space-separated names, △ for visible actions, 角色（表演）：台词 for dialogue, 角色OS or 角色VO for inner/offscreen speech. Use 字幕：音效：旁白： only when needed. End on action or dialogue without a routine end marker. Do not reuse sample content."
        : STUDIO_DRAMA_BODY_REQUIREMENTS,
      locale === "en-US"
        ? "Three unrelated reference scenes show a probing question after a reveal, a VO flashback returning to an interrupted gesture, and subtext in a final action. Follow their line breaks and pacing only. Do not import names, props, plot, lines, example numbers or labels."
        : "以下为三个独立改写场例，依次示范听到称呼后试探、VO带出闪回并接回未完动作、用动作揭穿嘴硬。参考换行和对手戏密度，不照搬人名、道具、剧情、台词、集号或示例标签。按本书的需要选择写法。",
      ...STUDIO_SCENE_EXAMPLES.map(({ body }) => `\n${body}\n`)
    ].join("\n");
  return locale === "en-US"
    ? `${AI_DRAMA_DELIVERY_SCOPE_EN}\n${SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS_EN}\n${SCREENPLAY_DELIVERY_EXAMPLE_EN}`
    : `${AI_DRAMA_DELIVERY_SCOPE}\n${SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS}\n${SCREENPLAY_DELIVERY_EXAMPLE}`;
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
