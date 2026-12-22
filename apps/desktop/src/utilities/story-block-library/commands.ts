import {
  StoryBlockLibraryCoreInputSchema,
  StoryBlockPackChapterReadResultSchema,
  StoryBlockPackSchema,
  StoryBlockPackSummarySchema,
  StoryBlockReadResultSchema,
  type CommandEnvelope,
  type StoryBlockLibraryCoreOperation
} from "@maomaoxiezuo/contracts";
import type { UtilityRuntimeOptions } from "../runtime";
import type { LongWorkspaceService } from "../long-workspace-service";
import { LongBookAnalysisSourceStore } from "../../extras/agents/sources/long-book-source-store";
import { StoryBlockLibraryService } from "./service";

export function createWorkspaceStoryBlockLibrary(
  workspaceDirectory: string,
  longs: LongWorkspaceService
) {
  return new StoryBlockLibraryService({
    workspaceDirectory,
    longs,
    analysisSources: new LongBookAnalysisSourceStore(workspaceDirectory)
  });
}

type Handler = NonNullable<UtilityRuntimeOptions["commandHandler"]>;
export function withStoryBlockLibraryCommands(
  longs: LongWorkspaceService,
  handler: Handler
): Handler {
  let tail: Promise<unknown> = Promise.resolve();
  return async (command, emitEvent, context) => {
    if (command.type !== "storyBlockLibrary.core")
      return handler(command, emitEvent, context);
    const parsed = StoryBlockLibraryCoreInputSchema.parse(
      (command as Extract<CommandEnvelope, { type: "storyBlockLibrary.core" }>)
        .payload
    );
    const service = createWorkspaceStoryBlockLibrary(
      parsed.workspaceDirectory,
      longs
    );
    const run = async () => {
      const request = parsed.request as StoryBlockLibraryCoreOperation;
      switch (request.operation) {
        case "listPacks":
          return (await service.listPacks()).map((pack) =>
            StoryBlockPackSummarySchema.parse(pack)
          );
        case "getPack":
          return StoryBlockPackSchema.parse(
            await service.getPack(request.packId)
          );
        case "readBlockText":
          return StoryBlockReadResultSchema.parse(
            await service.readBlockText(request.packId, request.blockId)
          );
        case "readPackChapter":
          return StoryBlockPackChapterReadResultSchema.parse(
            await service.readPackChapter(request.packId, request.chapterId)
          );
        case "createPackFromSource":
          return StoryBlockPackSchema.parse(
            await service.createPackFromSource(request)
          );
        case "updatePackMeta":
          return StoryBlockPackSchema.parse(
            await service.updatePackMeta(request)
          );
        case "deletePack":
          return await service.deletePack(request);
        case "updateBlock":
          return StoryBlockPackSchema.parse(await service.updateBlock(request));
        case "reorderBlocks":
          return StoryBlockPackSchema.parse(
            await service.reorderBlocks(request)
          );
        case "deleteBlock":
          return StoryBlockPackSchema.parse(await service.deleteBlock(request));
        case "mergeBlocks":
          return StoryBlockPackSchema.parse(await service.mergeBlocks(request));
        case "splitBlock":
          return StoryBlockPackSchema.parse(await service.splitBlock(request));
        case "createManualBlock":
          return StoryBlockPackSchema.parse(
            await service.createManualBlock(request)
          );
      }
    };
    try {
      const writes = ![
        "listPacks",
        "getPack",
        "readBlockText",
        "readPackChapter"
      ].includes(parsed.request.operation);
      const task = writes ? tail.catch(() => undefined).then(run) : run();
      if (writes) tail = task;
      return { status: "accepted", requestId: command.id, payload: await task };
    } catch (error) {
      return {
        status: "rejected",
        requestId: command.id,
        error: {
          code: "story_block_library.failed",
          message: error instanceof Error ? error.message : "剧情块库操作失败。"
        }
      };
    }
  };
}
