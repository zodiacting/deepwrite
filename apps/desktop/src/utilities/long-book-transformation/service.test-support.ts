import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createEmptyLongMarkdownFileReference,
  longChapterBodyFileId,
  longChapterCardFileId,
  longChapterCharacterStateFileId,
  longChapterHandoffFileId,
  longChapterForeshadowingChangesFileId,
  longChapterContinuityFilePath,
  type TransformationDecision
} from "@maomaoxiezuo/contracts";
import { FolderCatalogStore } from "../folder-catalog-store";
import { LongWorkspaceService } from "../long-workspace-service";
import { chapterPath } from "../long-project-store/paths";
import { LongBookTransformationService } from "./service";

const roots = new Set<string>();

export const pathsFor = (book: string) => ({ book });

export async function cleanupTransformationFixtures() {
  for (const root of roots) await rm(root, { recursive: true, force: true });
  roots.clear();
}

export async function fixture(
  sourceCharacters = "主角在雨夜收到一封信，并决定追查寄信人。",
  targetCharacters?: number,
  kind: "screenplay_adaptation" | "condensation" = "screenplay_adaptation"
) {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), "deepwrite-transformation-"))
  );
  roots.add(root);
  const userDataPath = join(root, "user-data");
  const catalog = new FolderCatalogStore({ userDataPath });
  const longs = new LongWorkspaceService({ userDataPath });
  const source = await longs.create(root, { title: "来源长篇", genre: "悬疑" });
  const first = source.book.workspaceIndex.chapters[0]!;
  const sourceDirectory = (await longs.catalog.open(source.book.id))
    .projectDirectory;
  await longs.writeDocument({
    bookId: source.book.id,
    fileId: first.body.id,
    content: sourceCharacters
  });

  const secondId = "chapter_second";
  const updatedAt = new Date().toISOString();
  const file = (id: string, filename: string) =>
    createEmptyLongMarkdownFileReference(
      id,
      chapterPath(secondId, filename),
      updatedAt
    );
  await longs.store.applyWorkspaceOperations(sourceDirectory, {
    batch: {
      updatedAt,
      documentWrites: [],
      operations: [
        {
          type: "chapter.create",
          chapterCard: {
            id: secondId,
            volumeId: source.book.workspaceIndex.plot.volumes[0]!.id,
            primaryArcId: source.book.workspaceIndex.plot.arcs[0]!.id,
            title: "第二章",
            narrativeOrder: 2
          },
          files: {
            chapterCardId: secondId,
            body: file(longChapterBodyFileId(secondId), "body.md"),
            card: file(longChapterCardFileId(secondId), "card.md"),
            characterState: file(
              longChapterCharacterStateFileId(secondId),
              "character-state.md"
            ),
            handoff: file(longChapterHandoffFileId(secondId), "handoff.md"),
            foreshadowingChanges: createEmptyLongMarkdownFileReference(
              longChapterForeshadowingChangesFileId(secondId),
              longChapterContinuityFilePath(
                secondId,
                "foreshadowing-changes.md"
              ),
              updatedAt
            ),
            worldReveals: null,
            characterContinuity: [],
            bodyStatus: "empty",
            commitId: null
          }
        }
      ]
    }
  });
  const reopened = await longs.catalog.open(source.book.id);
  const second = reopened.book.workspaceIndex.chapters.find(
    ({ chapterCardId }) => chapterCardId === secondId
  )!;
  await longs.writeDocument({
    bookId: source.book.id,
    fileId: second.body.id,
    content: "守门人拒绝交代来信来源，主角选择独自进入旧城。"
  });

  const service = new LongBookTransformationService(root, longs, catalog);
  const job = await service.create({
    source: { kind: "long", bookId: source.book.id },
    kind,
    options: {
      targetTitle: "改编稿",
      brief: "保留追查来信的主线",
      fidelity: "balanced",
      targetUnits: 1,
      ...(targetCharacters === undefined ? {} : { targetCharacters }),
      preserveCharacters: [],
      preservePlotLines: []
    },
    modelId: "model-test",
    thinkingLevel: "medium",
    profileId: "transformation-general"
  });
  return { root, catalog, longs, source, service, job, bookDirectory: root };
}

export async function diagnoseAndApprove(
  value: Awaited<ReturnType<typeof fixture>>,
  sections?: NonNullable<
    Awaited<ReturnType<LongBookTransformationService["get"]>>["plan"]
  >["sections"]
) {
  const { service, job, bookDirectory } = value;
  let current = await service.get(job.id);
  let unit = current.units.find(
    ({ phase, status }) => phase === "diagnose" && status === "pending"
  )!;
  let prepared = await service.prepareUnit({
    jobId: job.id,
    unitId: unit.id,
    attemptId: "attempt_diagnose",
    evidenceTokens: 24_000,
    outputTokens: 4_000
  });
  const decisions: TransformationDecision[] = prepared.input.sourceOrders.map(
    (chapterOrder) => ({
      chapterOrder,
      action: "keep" as const,
      functions: ["main_plot"],
      reason: "推进主角目标并造成新选择。",
      preservedInformation: "来信推动追查。",
      risk: "保留人物动机。"
    })
  );
  await service.submit(
    {
      jobId: job.id,
      unitId: unit.id,
      attemptId: prepared.input.attemptId,
      inputRevision: prepared.input.inputRevision,
      planVersion: prepared.input.planVersion,
      result: {
        kind: "diagnosis",
        summary: "两章均推进来信追查。",
        chapters: decisions
      }
    },
    pathsFor(bookDirectory)
  );

  current = await service.get(job.id);
  unit = current.units.find(
    ({ phase, status }) => phase === "structure" && status === "pending"
  )!;
  prepared = await service.prepareUnit({
    jobId: job.id,
    unitId: unit.id,
    attemptId: "attempt_structure",
    evidenceTokens: 8_000,
    outputTokens: 4_000
  });
  await service.submit(
    {
      jobId: job.id,
      unitId: unit.id,
      attemptId: prepared.input.attemptId,
      inputRevision: prepared.input.inputRevision,
      planVersion: prepared.input.planVersion,
      result: {
        kind: "strategy",
        strategy: {
          premise: "追查一封来信，揭开旧城秘密。",
          theme: "真相与承担",
          protagonistArc: "從迟疑到主动追查",
          ending: "主角找到寄信人并承担真相带来的后果。",
          rules: "保留来信、追查和入城的因果。",
          characterMerges: [],
          arcs: [
            {
              title: "追查来信",
              summary: "主角循线进入旧城。",
              sourceOrders: [1, 2]
            }
          ]
        }
      }
    },
    pathsFor(bookDirectory)
  );

  current = await service.get(job.id);
  unit = current.units.find(
    ({ phase, status }) => phase === "plan" && status === "pending"
  )!;
  prepared = await service.prepareUnit({
    jobId: job.id,
    unitId: unit.id,
    attemptId: "attempt_plan",
    evidenceTokens: 8_000,
    outputTokens: 4_000
  });
  await service.submit(
    {
      jobId: job.id,
      unitId: unit.id,
      attemptId: prepared.input.attemptId,
      inputRevision: prepared.input.inputRevision,
      planVersion: prepared.input.planVersion,
      result: {
        kind: "plan",
        sections: [
          {
            id: "section_1",
            title: "来信与旧城",
            sourceOrders: [1, 2],
            summary: "主角循着来信追查并进入旧城。",
            goal: "找出寄信人。",
            conflict: "守门人阻止主角入城。",
            turn: "主角决定独自进入。",
            hook: "城中有人认出信封。",
            scene: "雨夜，旧城门外。",
            targetCharacters: 3_000
          }
        ]
      }
    },
    pathsFor(bookDirectory)
  );

  current = await service.get(job.id);
  if (sections) {
    current = await service.savePlan({
      jobId: job.id,
      baseRevision: current.revision,
      plan: { ...current.plan!, sections }
    });
  }
  const approved = await service.approvePlan(
    { jobId: job.id, baseRevision: current.revision },
    pathsFor(bookDirectory)
  );
  return { ...value, job: approved };
}

export async function prepareDraft(
  value: Awaited<ReturnType<typeof diagnoseAndApprove>>
) {
  const unit = value.job.units.find(
    ({ phase, status }) => phase === "draft" && status === "pending"
  )!;
  const prepared = await value.service.prepareUnit({
    jobId: value.job.id,
    unitId: unit.id,
    attemptId: "attempt_draft",
    evidenceTokens: 12_000,
    outputTokens: 4_000
  });
  return { unit, prepared };
}

export async function targetBody(
  value: Awaited<ReturnType<typeof diagnoseAndApprove>>
) {
  const directory = await value.catalog.managedProjectDirectory(
    value.job.target!.bookId
  );
  const opened = await value.catalog.openBookProject(directory);
  const section = opened.resource.draft.sections.find(
    ({ title }) => title === "来信与旧城"
  )!;
  const manifest = JSON.parse(
    await readFile(join(directory, "deepwrite.json"), "utf8")
  ) as {
    draft: { sections: Array<{ id: string; body: { path: string } }> };
  };
  const stored = manifest.draft.sections.find(({ id }) => id === section.id)!;
  return { path: join(directory, stored.body.path), section, directory };
}
