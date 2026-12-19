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

/** One source snapshot, one recoverable Core transaction; no model or agent writes. */
export async function prepareScriptAdaptationWorkspace(
  catalog: Pick<FolderCatalogStore, "indexSnapshot" | "transactManagedBook">,
  longs: Pick<LongWorkspaceService, "getWorkspaceIndex" | "readDocument">,
  bookId: string
): Promise<void> {
  const script = (await catalog.indexSnapshot()).books.find(
    (book) => book.id === bookId
  );
  if (script?.bookType !== "script" || !script.adaptationSource)
    throw new Error("当前作品没有关联的改编原书。");
  if (script.adaptationSource.preparedAt) return;
  const source = script.adaptationSource;
  const { workspaceIndex: index } = await longs.getWorkspaceIndex({
    bookId: source.bookId
  });
  const read = async (fileId: string) => {
    let content = "",
      offset = 0;
    for (;;) {
      const page = await longs.readDocument({
        bookId: source.bookId,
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
  const header = `来源：《${source.title}》 · ${source.bookId}\n\n这是原著拆书资料的承接副本，尚待改编确认。原著的状态和章节位置不代表剧本已写、已铺设或已回收；逐字原文仍从关联原书读取。`;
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
  const records = ["# 原著资料与改编映射", header, "## 原著人物资料"];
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
  records.push(
    "## 剧本改编决定与分集映射（待确认）\n\n原著人物/情节点/伏笔ID → 剧本人物/集场 → 保留或调整决定 → 作者确认依据 → 已保存文档：待编剧室与作者完善。"
  );
  const latest = (await longs.getWorkspaceIndex({ bookId: source.bookId }))
    .workspaceIndex;
  if (JSON.stringify(latest) !== JSON.stringify(index))
    throw new Error("承接期间原著资料有更新，未写入剧本，请重试。");

  await catalog.transactManagedBook(bookId, async (_root, manifest) => {
    if (
      manifest.bookType !== "script" ||
      manifest.adaptationSource?.bookId !== source.bookId
    )
      throw new Error("剧本来源已变化，请重新打开。");
    if (manifest.adaptationSource.preparedAt)
      return { operations: [], result: undefined };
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
    manifest.characterStructure = { format: "list", items };
    const overview = manifest.documents.find(
      (document) => document.id === "character_design"
    );
    if (overview) overview.title = "概览";
    const stages = [
      {
        id: SCRIPT_ADAPTATION_RECORDS_ID,
        title: "原著资料与改编映射",
        content: records.join("\n\n")
      },
      {
        id: SCRIPT_ADAPTATION_PROGRESS_ID,
        title: "改编进度",
        content: writeAdaptationCheckpoint(
          `# 改编进度\n\n${header}\n\n## 已承接\n\n人物卡 ${characters.length} 份；情节点 ${index.plot.arcs.length}；伏笔 ${index.plot.foreshadowing.length}；章卡 ${index.plot.chapterCards.length}。\n\n来源版本时间：${index.updatedAt}\n\n## 下一步\n\n承接已有大纲规划，核对本次目标集所需人设、情节点与伏笔；将确认结果保存到人物设计、剧情设计、剧情细化和大纲，再保存分集正文及人物状态。已有规划可直接使用，不必重新拆书。\n\n## 已确认与已保存\n\n记录目标范围、确认依据、对应文档及下一步；当前仅完成资料承接，未自动确认改编方案、铺设/回收伏笔或生成剧集。`,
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
    if (
      manifest.plotStages.length > CREATIVE_PLOT_STAGE_MAX_COUNT ||
      manifest.documents.length + manifest.draft.sections.length * 2 >
        CATALOG_PROJECT_MAX_CONTENT_ITEMS
    )
      throw new Error("剧本资料数量已达上限，未改动现有内容，请整理后重试。");
    manifest.adaptationSource = {
      ...manifest.adaptationSource,
      preparedAt: now,
      preparedSourceUpdatedAt: index.updatedAt
    };
    return { operations, result: undefined };
  });
}
