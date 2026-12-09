import { z } from "zod";
import { EnvelopeBaseSchema } from "./envelope";

export const WRITING_CONTEXT_PATH = "AGENTS.md" as const;
import {
  WRITING_CONTEXT_MAX_CHARACTERS,
  writingContextCharacterCount
} from "./writing-context-limits";
export {
  WRITING_CONTEXT_MAX_CHARACTERS,
  writingContextCharacterCount
} from "./writing-context-limits";
const WritingContextWorkspaceTypeSchema = z.enum(["short", "script"]);

export const DEFAULT_SHORT_WRITING_CONTEXT = `# 短篇上下文

## 建设思路
建设思路由作者自由定义，可以从人物开始，也可以从剧情某个阶段开始；阶段以当前作品目录为准，按当前任务读取必要资料。未读原文不作为事实，冲突交作者判断。

## 人物与剧情
文本样式可维护一份整体人设，人物资料写回人物对象，剧情成果写回对应阶段。规划不读取外部剧情样章、用户样章或文风锚点；用当前场景、主角目标、主动动作、具体阻滞、可见变化及结尾动作或台词表达具体设计。

## 正文与状态
需要导语时，将已有导语写入导语小节。正文依据已确认剧情与必要相邻正文。文风参考只用于表达，不引入示例情节。正文与状态分别保存，状态记录知情范围、物品和待解决事项，只供接续参考。所有修改先展示提案，经作者接受后由 Core 保存。
`;

export const DEFAULT_SCRIPT_WRITING_CONTEXT = `# 剧本上下文

本文说明当前剧本各阶段写什么、根据什么来写。人物、剧情与剧本正文由同一个剧本智能体统一维护，可以跨阶段查阅，但内容必须写回它所属的对象。未读取的正文、剧情或人设不得当成事实；技能是方法，素材是参考，不会自动成为本剧本设定。发现冲突时先指出，再用最小改动方案，不要默默覆盖其他阶段已经确认的内容。

## 建设思路
- 阶段及依赖关系由用户定义。按需读取当前阶段依赖的内容。

## 人物阶段

- 文本样式可维护一份整体人设；条目样式的概览只做姓名、定位和一句话摘要的索引，完整人物卡写入独立条目。
- 完整人物卡至少包含身份与处境，欲望、恐惧、缺陷、秘密与底线，选择时的行动逻辑，关系中的利益与情感张力，语言/动作辨识度，以及人物弧起点。
- 人物特征要能通过表演、行为、对白或视听细节呈现。不把尚未发生的剧情写成既成事实。

## 剧情阶段

- 当前作品启用了哪些阶段、它们的顺序和说明，以当前作品目录为准。
- 上层阶段回答命题和主线为何成立，下层阶段把它拆成分集、场景链、节拍、对抗、信息顺序、转折、悬念与兑现。
- 区分故事真相与观众看到的呈现顺序；结构稿写到可执行场景为止，不把成片对白和动作正文抄进去。

## 正文阶段

- 目录依据已确认的剧情结构建立。依据不足且用户没有明确给出时，不猜测整套分集或分场清单。
- 写当前剧集前，按需读取相关人物、剧情、相邻正文和上一集状态；延续时间、空间、关系、知情范围、道具、伤势与情绪。
- 冲突通过可见行动、对白、调度与视听信息推进，不用解释代替画面；正文遵守应用注入的场景标题、动作、对白、OS/VO 与时空转换格式。
- 状态可记录人物、剧情、情感及其他需要延续的信息。例如，记录本集结束时的处境、关系、情绪、已知与隐瞒信息、关键道具、未解决冲突和下一集接续点。它只供连续创作参考，不锁定正文修订。
- 按剧情设计初始化剧集目录，正文可留空。
`;

function refineWritingContext(
  content: string,
  context: z.core.$RefinementCtx<unknown>,
  path: Array<string | number> = ["content"]
): void {
  if (writingContextCharacterCount(content) > WRITING_CONTEXT_MAX_CHARACTERS) {
    context.addIssue({
      code: "custom",
      path,
      message: "Writing context exceeds the maximum character count."
    });
  }
}

const WritingContextBookIdSchema = z.string().trim().min(1).max(512);

export const ReadWritingContextInputSchema = z
  .object({ bookId: WritingContextBookIdSchema })
  .strict();
export type ReadWritingContextInput = z.infer<
  typeof ReadWritingContextInputSchema
>;

export const ReadWritingContextResultSchema = z
  .object({
    bookId: WritingContextBookIdSchema,
    workspaceType: WritingContextWorkspaceTypeSchema,
    content: z.string().max(WRITING_CONTEXT_MAX_CHARACTERS * 2),
    truncated: z.boolean()
  })
  .strict()
  .superRefine((value, context) => {
    refineWritingContext(value.content, context);
  });
export type ReadWritingContextResult = z.infer<
  typeof ReadWritingContextResultSchema
>;

export const WriteWritingContextInputSchema = z
  .object({
    bookId: WritingContextBookIdSchema,
    content: z.string().max(WRITING_CONTEXT_MAX_CHARACTERS * 2),
    expectedContent: z
      .string()
      .max(WRITING_CONTEXT_MAX_CHARACTERS * 2)
      .optional()
  })
  .strict()
  .superRefine((value, context) => {
    refineWritingContext(value.content, context);
  });
export type WriteWritingContextInput = z.infer<
  typeof WriteWritingContextInputSchema
>;

export const WriteWritingContextResultSchema = z
  .object({
    bookId: WritingContextBookIdSchema,
    workspaceType: WritingContextWorkspaceTypeSchema
  })
  .strict();
export type WriteWritingContextResult = z.infer<
  typeof WriteWritingContextResultSchema
>;

export const CatalogReadWritingContextCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("catalog.readWritingContext"),
    payload: ReadWritingContextInputSchema
  });

export const CatalogWriteWritingContextCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("catalog.writeWritingContext"),
    payload: WriteWritingContextInputSchema
  });
