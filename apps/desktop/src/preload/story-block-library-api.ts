import {
  CommandEnvelopeSchema,
  StoryBlockCreateManualBlockInputSchema,
  StoryBlockCreatePackFromSourceInputSchema,
  StoryBlockDeleteBlockInputSchema,
  StoryBlockDeletePackResultSchema,
  StoryBlockDeletePackInputSchema,
  StoryBlockGetPackInputSchema,
  StoryBlockListPacksInputSchema,
  StoryBlockMergeBlocksInputSchema,
  StoryBlockPackChapterReadResultSchema,
  StoryBlockPackSchema,
  StoryBlockPackSummarySchema,
  StoryBlockReadBlockTextInputSchema,
  StoryBlockReadPackChapterInputSchema,
  StoryBlockReadResultSchema,
  StoryBlockReorderBlocksInputSchema,
  StoryBlockSplitBlockInputSchema,
  StoryBlockUpdateBlockInputSchema,
  StoryBlockUpdatePackMetaInputSchema,
  createEnvelope,
  type CommandEnvelope,
  type StoryBlockLibraryApi
} from "@maomaoxiezuo/contracts";
import { browserId, invokeCommand } from "./invoke";

async function invoke(
  type: CommandEnvelope["type"],
  payload: unknown
): Promise<unknown> {
  const id = browserId("cmd_story_block_library");
  return invokeCommand(
    CommandEnvelopeSchema.parse(
      createEnvelope(type, payload, { id, correlationId: id })
    )
  );
}
export const storyBlockLibrary: StoryBlockLibraryApi = {
  async listPacks(input = {}) {
    return StoryBlockPackSummarySchema.array().parse(
      await invoke(
        "storyBlockLibrary.listPacks",
        StoryBlockListPacksInputSchema.parse(input)
      )
    );
  },
  async getPack(input) {
    return StoryBlockPackSchema.parse(
      await invoke(
        "storyBlockLibrary.getPack",
        StoryBlockGetPackInputSchema.parse(input)
      )
    );
  },
  async readBlockText(input) {
    return StoryBlockReadResultSchema.parse(
      await invoke(
        "storyBlockLibrary.readBlockText",
        StoryBlockReadBlockTextInputSchema.parse(input)
      )
    );
  },
  async readPackChapter(input) {
    return StoryBlockPackChapterReadResultSchema.parse(
      await invoke(
        "storyBlockLibrary.readPackChapter",
        StoryBlockReadPackChapterInputSchema.parse(input)
      )
    );
  },
  async createPackFromSource(input) {
    return StoryBlockPackSchema.parse(
      await invoke(
        "storyBlockLibrary.createPackFromSource",
        StoryBlockCreatePackFromSourceInputSchema.parse(input)
      )
    );
  },
  async updatePackMeta(input) {
    return StoryBlockPackSchema.parse(
      await invoke(
        "storyBlockLibrary.updatePackMeta",
        StoryBlockUpdatePackMetaInputSchema.parse(input)
      )
    );
  },
  async deletePack(input) {
    return StoryBlockDeletePackResultSchema.parse(
      await invoke(
        "storyBlockLibrary.deletePack",
        StoryBlockDeletePackInputSchema.parse(input)
      )
    );
  },
  async updateBlock(input) {
    return StoryBlockPackSchema.parse(
      await invoke(
        "storyBlockLibrary.updateBlock",
        StoryBlockUpdateBlockInputSchema.parse(input)
      )
    );
  },
  async reorderBlocks(input) {
    return StoryBlockPackSchema.parse(
      await invoke(
        "storyBlockLibrary.reorderBlocks",
        StoryBlockReorderBlocksInputSchema.parse(input)
      )
    );
  },
  async deleteBlock(input) {
    return StoryBlockPackSchema.parse(
      await invoke(
        "storyBlockLibrary.deleteBlock",
        StoryBlockDeleteBlockInputSchema.parse(input)
      )
    );
  },
  async mergeBlocks(input) {
    return StoryBlockPackSchema.parse(
      await invoke(
        "storyBlockLibrary.mergeBlocks",
        StoryBlockMergeBlocksInputSchema.parse(input)
      )
    );
  },
  async splitBlock(input) {
    return StoryBlockPackSchema.parse(
      await invoke(
        "storyBlockLibrary.splitBlock",
        StoryBlockSplitBlockInputSchema.parse(input)
      )
    );
  },
  async createManualBlock(input) {
    return StoryBlockPackSchema.parse(
      await invoke(
        "storyBlockLibrary.createManualBlock",
        StoryBlockCreateManualBlockInputSchema.parse(input)
      )
    );
  }
};
