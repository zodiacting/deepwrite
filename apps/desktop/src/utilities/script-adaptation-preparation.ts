import { createHash } from "node:crypto";
import {
  CATALOG_PROJECT_MAX_CONTENT_ITEMS,
  CREATIVE_PLOT_STAGE_MAX_COUNT,
  SCRIPT_ADAPTATION_RECORDS_ID,
  SCRIPT_ADAPTATION_PROGRESS_ID,
  writeAdaptationCheckpoint,
  listLongWorkspaceFiles,
  type LongWorkspaceIndexSnapshot
} from "@maomaoxiezuo/contracts";
import { adaptationStoryBlockOverview, readAdaptationStoryBlockPack, type AdaptationStoryBlockReader } from "./script-adaptation-story-blocks";
import type { FolderCatalogStore } from "./folder-catalog-store";
import type { LongWorkspaceService } from "./long-workspace-service";
import type { ProjectTransactionFileOperation } from "./project-transaction";

const labels: Record<string, string> = {
  id: "来源ID",
  title: "标题",
  summary: "摘要",
  outline: "纲要",
  name: "姓名",
  aliases: "别名",
  group: "人物类型",
  order: "顺序",
  volumeId: "原著卷ID",
  arcId: "情节点ID",
  arcIds: "情节点ID",
  primaryArcId: "主要情节点ID",
  characterIds: "人物ID",
  narrativeOrder: "叙述顺序",
  storyOrder: "故事顺序",
  coreQuestion: "核心疑问",
  hiddenTruth: "隐藏真相",
  expectedReaderEffect: "读者效果",
  status: "原著状态",
  beats: "原著铺设与回收",
  type: "类型",
  note: "说明",
  plannedScope: "计划范围",
  chapterCardId: "原著章卡ID"
};
const sections: Record<string, string> = {
  volumes: "原著分卷",
  arcs: "原著情节点",
  chapterCards: "原著章卡",
  storyEvents: "原著事件",
  storyPlots: "原著故事情节",
  eventConnections: "原著事件关联",
  narrativePlacements: "原著叙述安排",
  foreshadowing: "原著伏笔"
};
function readable(value: unknown, depth = 0): string {
  if (value === null || value === undefined) return "未指定";
  if (typeof value !== "object") return String(value);
  const entries = Array.isArray(value)
    ? value.map((item, i) => [String(i + 1), item] as const)
    : Object.entries(value);
  return entries
    .map(
      ([key, item]) =>
        `${"  ".repeat(depth)}- ${labels[key] ?? key}：${typeof item === "object" && item !== null ? "\n" + readable(item, depth + 1) : readable(item)}`
    )
    .join("\n");
}
const stableId = (sourceId: string) =>
  "adaptation_character_" +
  createHash("sha256").update(sourceId).digest("hex").slice(0, 24);

type LongSourceReader = Pick<LongWorkspaceService, "getWorkspaceIndex" | "readDocument">;

async function readSupplementarySource(
  longs: LongSourceReader,
  sourceBookId: string,
  title: string
) {
  const { workspaceIndex: index } = await longs.getWorkspaceIndex({
    bookId: sourceBookId
  });
  const read = async (fileId: string) => {
    let content = "",
      offset = 0;
    for (;;) {
      const page = await longs.readDocument({
        bookId: sourceBookId,
        fileId,
        offset,
        maxCharacters: 12000
      });
      content += page.content;
      if (Buffer.byteLength(content) > 32 * 1024 * 1024)
        throw new Error("原著资料超出单文件容量，未写入剧本，请先整理资料。");
      if (page.nextOffset === null) return content;
      if (page.nextOffset <= offset)
        throw new Error("原著资料分页没有推进，未写入剧本。");
      offset = page.nextOffset;
    }
  };
  const header = `来源：《${title}》 · ${sourceBookId}\n\n这是原著拆书资料的承接副本，尚待改编确认。原著的状态和章节位置不代表剧本已写、已铺设或已回收；原文可在创作时按需参考。`;
  const characters: { id: string; title: string; content: string }[] = [];
  for (const character of index.characters) {
    const files = index.characterFiles.find(
      (entry) => entry.characterId === character.id
    );
    const parts = [`# ${character.name}`, header, readable(character)];
    if (files) {
      parts.push("## 原著核心档案", await read(files.coreProfile.id));
      parts.push("## 原著人物关系", await read(files.relationships.id));
    }
    parts.push(
      "## 剧本工作设定（待确认）\n\n保留/调整决定、目标集场及确认依据：待编剧室与作者完善。"
    );
    characters.push({
      id: stableId(character.id),
      title: character.name,
      content: parts.join("\n\n")
    });
  }
  const records = ["## 原著人物资料"];
  for (const character of characters) records.push(character.content);
  for (const [kind, title] of Object.entries(sections)) {
    const values = index.plot[kind as keyof LongWorkspaceIndexSnapshot["plot"]];
    records.push(`## ${title}（${values.length}）`);
    for (const value of values) records.push(readable(value));
  }
  for (const { file, title, root } of listLongWorkspaceFiles(index)) {
    if (root !== "plot_design" && root !== "worldbuilding") continue;
    records.push(`## ${title}\n\n来源文件ID：${file.id}`, await read(file.id));
  }
  const latest = (await longs.getWorkspaceIndex({ bookId: sourceBookId }))
    .workspaceIndex;
  if (JSON.stringify(latest) !== JSON.stringify(index))
    throw new Error("承接期间原著资料有更新，未写入剧本，请重试。");

  return { index, records, characters };
}

/** One source snapshot, one recoverable Core transaction; no model or agent writes. */
export async function prepareScriptAdaptationWorkspace(
  catalog: Pick<FolderCatalogStore, "indexSnapshot" | "transactManagedBook">,
  longs: Pick<LongWorkspaceService, "getWorkspaceIndex" | "readDocument">,
  bookId: string,
  storyBlocks?: AdaptationStoryBlockReader
): Promise<void> {
  const script = (await catalog.indexSnapshot()).books.find(
    (book) => book.id === bookId
  );
  if (script?.bookType !== "script")
    throw new Error("当前作品没有关联的改编来源。");
  if(!script.adaptationSource){
   if(script.documents.some(d=>d.id===SCRIPT_ADAPTATION_PROGRESS_ID))return;
   await catalog.transactManagedBook(bookId,async(_root,manifest)=>{
    if(manifest.bookType!=="script"||manifest.adaptationSource)throw new Error("剧本来源已变化，请重新打开。");
    const id=SCRIPT_ADAPTATION_PROGRESS_ID;
    if(manifest.documents.some(d=>d.id===id))return {operations:[],result:undefined};
    const now=new Date().toISOString();const path=`adaptation/${id}.md`;const title="剧本制作进度";
    if(manifest.plotStages.length>=CREATIVE_PLOT_STAGE_MAX_COUNT||manifest.plotStages.some(s=>s.id===id||s.title===title))throw new Error("制作进度阶段不可用，请检查剧情阶段。");
    manifest.plotStages.push({id,title,enabled:true,description:"制作设置与分集进度"});
    manifest.documents.push({id,title,path,createdAt:now,updatedAt:now});
    const content=writeAdaptationCheckpoint("# 剧本制作进度",{version:1,production:{strategy:"commercial",mode:"auto",format:"studio"}});
    return {operations:[{path,content,expectedSha256:null}],result:undefined};
   });return;
  }
  const source = script.adaptationSource;
  if (
    source.preparedAt &&
    (!source.bookId || source.preparedSourceUpdatedAt)
  )
    return;
  const pack = source.storyBlockPackId
    ? await readAdaptationStoryBlockPack(source.storyBlockPackId, storyBlocks)
    : undefined;
  const supplementary = source.bookId
    ? await readSupplementarySource(longs, source.bookId, source.title).catch((error: unknown) => {
        if (!pack) throw error;
        return undefined;
      })
    : undefined;
  if (source.preparedAt && !supplementary) return;
  const { characters = [], index } = supplementary ?? {};
  const header = `来源：《${source.title}》。承接资料用于商业改编参考，等待作者确认。`;
  const fallback = source.bookId && !supplementary
    ? "补充长篇暂不可读，已承接剧情块事件。需要补充人物或世界观时，请重新打开原长篇。"
    : "";
  const records = [
    "# 改编来源与事件取舍",
    header,
    ...(pack ? [adaptationStoryBlockOverview(pack)] : []),
    ...(supplementary?.records ?? []),
    fallback,
    "## 分集事件取舍（待确认）\n\n在大纲记录各集采用的核心事件和主要保留、合并、重排或删减决定。"
  ].filter(Boolean);
  if (pack && (await readAdaptationStoryBlockPack(pack.packId, storyBlocks)).revision !== pack.revision)
    throw new Error("承接期间剧情块集已更新，请重试。");

  await catalog.transactManagedBook(bookId, async (_root, manifest) => {
    if (
      manifest.bookType !== "script" ||
      !manifest.adaptationSource ||
      manifest.adaptationSource.bookId !== source.bookId ||
      manifest.adaptationSource.storyBlockPackId !== source.storyBlockPackId
    )
      throw new Error("剧本来源已变化，请重新打开。");
    if (
      manifest.adaptationSource.preparedSourceUpdatedAt ||
      (manifest.adaptationSource.preparedAt && !supplementary)
    )
      return { operations: [], result: undefined };
    const completingSupplementarySource =
      Boolean(manifest.adaptationSource.preparedAt && supplementary);
    const now = new Date().toISOString();
    const operations: ProjectTransactionFileOperation[] = [];
    const addDocument = (id: string, title: string, content: string) => {
      if (manifest.documents.some((document) => document.id === id))
        throw new Error("改编承接位置已有资料，已保留现有内容，请检查后重试。");
      const path = `adaptation/${id}.md`;
      manifest.documents.push({
        id,
        title,
        path,
        createdAt: now,
        updatedAt: now
      });
      operations.push({ path, content, expectedSha256: null });
    };
    const existingItems =
      manifest.characterStructure.format === "list"
        ? manifest.characterStructure.items
        : [];
    const items = [...existingItems];
    let order = Math.max(0, ...items.map((item) => item.order));
    for (const character of characters) {
      // Existing author-owned cards keep their identity and content. Full source
      // cards remain available in the separate source handoff document.
      if (items.some((item) => item.title === character.title)) continue;
      addDocument(character.id, character.title, character.content);
      items.push({ id: character.id, title: character.title, order: ++order });
    }
    if (characters.length) manifest.characterStructure = { format: "list", items };
    const overview = manifest.documents.find(
      (document) => document.id === "character_design"
    );
    if (overview && characters.length) overview.title = "概览";
    if (completingSupplementarySource) {
      const supplementaryId = "adaptation_sources_long_book";
      if (!manifest.documents.some((document) => document.id === supplementaryId))
        addDocument(
          supplementaryId,
          "补充原长篇承接",
          [header, ...(supplementary?.records ?? [])].join("\n\n")
        );
    } else {
      const stages = [
        {
          id: SCRIPT_ADAPTATION_RECORDS_ID,
          title: "改编来源与事件取舍",
          content: records.join("\n\n")
        },
        {
          id: SCRIPT_ADAPTATION_PROGRESS_ID,
          title: "改编进度",
          content: writeAdaptationCheckpoint(
          [
            "# 改编进度", header, "## 已承接",
            pack ? `剧情块 ${pack.blocks.length} 个，修订 ${pack.revision}。` : "",
            index ? `人物卡 ${characters.length} 份；情节点 ${index.plot.arcs.length}；伏笔 ${index.plot.foreshadowing.length}；章卡 ${index.plot.chapterCards.length}。\n\n来源版本时间：${index.updatedAt}` : "",
            fallback,
            "## 下一步\n\n承接已有规划。围绕目标集选择核心事件及主要取舍，并将确认结果保存至对应原生文档。",
            "## 已确认与已保存\n\n当前完成资料承接。后续记录目标范围、确认依据、保存文档及下一步。"
          ].filter(Boolean).join("\n\n"),
          script.draft.sections.some(({ body }) => body.contentBytes)
            ? { version: 1 }
            : {
                version: 1,
                production: {
                  strategy: "commercial",
                  mode: "auto",
                  format: "studio"
                }
              }
          )
        }
      ];
      for (const stage of stages) {
        if (
          manifest.plotStages.some(
            (item) => item.id === stage.id || item.title === stage.title
          )
        )
          throw new Error("改编资料阶段与现有阶段重名，已保留现有内容。");
        manifest.plotStages.push({
          id: stage.id,
          title: stage.title,
          enabled: true,
          description: "原著改编资料与确认结果；由编剧室通过现有提案更新。"
        });
        addDocument(stage.id, stage.title, stage.content);
      }
    }
    if (
      manifest.plotStages.length > CREATIVE_PLOT_STAGE_MAX_COUNT ||
      manifest.documents.length + manifest.draft.sections.length * 2 >
        CATALOG_PROJECT_MAX_CONTENT_ITEMS
    )
      throw new Error("剧本资料数量已达上限，未改动现有内容，请整理后重试。");
    manifest.adaptationSource = {
      ...manifest.adaptationSource,
      preparedAt: manifest.adaptationSource.preparedAt ?? now,
      ...(index ? { preparedSourceUpdatedAt: index.updatedAt } : {}),
      ...(pack ? { preparedPackRevision: pack.revision } : {})
    };
    return { operations, result: undefined };
  });
}
