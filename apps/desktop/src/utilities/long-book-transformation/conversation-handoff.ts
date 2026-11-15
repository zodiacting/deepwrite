import { DecompositionService } from "../long-book-decomposition/service";
import { openDecompositionWritingSource } from "../long-book-decomposition/writing-source";
import {
  readRequiredUtf8File,
  secureExistingProjectPath
} from "../folder-catalog-store/paths-io";
import { projectTransactionContentSha256 } from "../project-transaction";
import type { LongBookTransformationService } from "./service";

/** Resolve the original and saved plan in Core; never restart a batch task to enter chat. */
export async function prepareTransformationConversation(
  service: LongBookTransformationService,
  jobId: string
) {
  const job = await service.store.load(jobId);
  if (job.status === "running" || service.activeAttempts.get(jobId)?.size)
    throw new Error("请先停止批量任务，再进入对话继续完善。");
  const sourceBookId =
    job.source.kind === "long"
      ? job.source.bookId
      : job.source.kind === "decomposition"
        ? (
            await openDecompositionWritingSource(
              new DecompositionService(
                service.workspace,
                service.longs,
                service.catalog
              ),
              job.source.jobId
            )
          ).bookId
        : undefined;
  if (!sourceBookId)
    throw new Error(
      "请先完成这本书的整书拆解，再从拆书结果进入对话改编；已有批量结果仍可打开。"
    );
  const source = (await service.longs.open({ bookId: sourceBookId })).book;
  const planningNotes = [
    `# ${job.kind === "screenplay_adaptation" ? "改编" : "精编"}规划`,
    "以下为历史任务保存的方案，作为创作参考；以作者最后确认的意见为准，尚未确认的内容继续对话完善。",
    job.options.brief,
    job.plan
      ? JSON.stringify(job.plan, null, 2)
      : job.structureStrategy
        ? JSON.stringify(job.structureStrategy, null, 2)
        : ""
  ]
    .filter(Boolean)
    .join("\n\n");
  let target = job.target;
  if (!target && job.kind === "screenplay_adaptation") {
    const existing = (await service.catalog.indexSnapshot()).books.find(
      (book) =>
        book.bookType === "script" &&
        book.adaptationSource?.bookId === sourceBookId
    );
    if (existing)
      target = { kind: "script", bookId: existing.id, title: existing.title };
  }
  if (target?.kind === "script") {
    await service.catalog.transactManagedBook(
      target.bookId,
      async (root, manifest) => {
        if (manifest.bookType !== "script")
          throw new Error("已保存目标不是剧本。");
        if (
          manifest.adaptationSource &&
          manifest.adaptationSource.bookId !== sourceBookId
        )
          throw new Error("该剧本已关联另一部原书，请保留现有内容并检查来源。");
        const outline = manifest.documents.find(({ id }) => id === "outline");
        if (!outline) throw new Error("剧本大纲文档缺失。");
        const content = await readRequiredUtf8File(
          await secureExistingProjectPath(root, outline.path, true),
          32 * 1024 * 1024,
          "剧本大纲"
        );
        const current = {
          content,
          sha256: projectTransactionContentSha256(content)
        };
        const marker = `<!-- transformation:${job.id}:planning -->`;
        if (manifest.adaptationSource && current.content.includes(marker))
          return { operations: [], result: undefined };
        for (const kind of [
          "character",
          "plot",
          "draft",
          "other",
          "gimmick"
        ] as const)
          manifest.linkedMaterialIdsByKind[kind] = [
            ...new Set([
              ...manifest.linkedMaterialIdsByKind[kind],
              ...source.linkedMaterialIdsByKind[kind]
            ])
          ];
        manifest.adaptationSource = {
          ...manifest.adaptationSource,
          bookId: sourceBookId,
          title: source.title
        };
        return {
          operations: [
            {
              path: outline.path,
              content: current.content.includes(marker)
                ? current.content
                : [current.content, marker, planningNotes]
                    .filter(Boolean)
                    .join("\n\n"),
              expectedSha256: current.sha256
            }
          ],
          result: undefined
        };
      }
    );
  }
  return {
    sourceBookId,
    kind: job.kind,
    planningNotes,
    ...(target ? { target } : {})
  };
}
