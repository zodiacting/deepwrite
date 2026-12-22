import type {
  StoryBlockCreateManualBlockInput,
  StoryBlockCreatePackFromSourceInput,
  StoryBlockDeleteBlockInput,
  StoryBlockMergeBlocksInput,
  StoryBlockReorderBlocksInput,
  StoryBlockSplitBlockInput,
  StoryBlockUpdateBlockInput,
  StoryBlockUpdatePackMetaInput
} from "./commands";
import type {
  StoryBlockPack,
  StoryBlockPackChapterReadResult,
  StoryBlockPackSummary,
  StoryBlockReadResult
} from "./schema";
export interface StoryBlockLibraryApi {
  listPacks(input?: Record<string, never>): Promise<StoryBlockPackSummary[]>;
  getPack(input: { packId: string }): Promise<StoryBlockPack>;
  readBlockText(input: {
    packId: string;
    blockId: string;
  }): Promise<StoryBlockReadResult>;
  readPackChapter(input: {
    packId: string;
    chapterId: string;
  }): Promise<StoryBlockPackChapterReadResult>;
  createPackFromSource(
    input: StoryBlockCreatePackFromSourceInput
  ): Promise<StoryBlockPack>;
  updatePackMeta(input: StoryBlockUpdatePackMetaInput): Promise<StoryBlockPack>;
  deletePack(input: {
    packId: string;
    expectedRevision: number;
  }): Promise<{ deleted: true }>;
  updateBlock(input: StoryBlockUpdateBlockInput): Promise<StoryBlockPack>;
  reorderBlocks(input: StoryBlockReorderBlocksInput): Promise<StoryBlockPack>;
  deleteBlock(input: StoryBlockDeleteBlockInput): Promise<StoryBlockPack>;
  mergeBlocks(input: StoryBlockMergeBlocksInput): Promise<StoryBlockPack>;
  splitBlock(input: StoryBlockSplitBlockInput): Promise<StoryBlockPack>;
  createManualBlock(
    input: StoryBlockCreateManualBlockInput
  ): Promise<StoryBlockPack>;
}
