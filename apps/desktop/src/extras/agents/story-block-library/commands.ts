import {
  CommandEnvelopeSchema,
  createEnvelope,
  type CommandEnvelope,
  type CommandResult,
  type StoryBlockLibraryCoreOperation
} from "@maomaoxiezuo/contracts";
import type { ExtrasAgentCommandContext } from "../index";
export async function handleStoryBlockLibraryCommands(
  context: Pick<ExtrasAgentCommandContext, "core" | "getWorkspaceDirectory">,
  command: CommandEnvelope
): Promise<CommandResult | undefined> {
  if (
    !command.type.startsWith("storyBlockLibrary.") ||
    command.type === "storyBlockLibrary.core"
  )
    return undefined;
  try {
    const workspaceDirectory = await context.getWorkspaceDirectory();
    if (!workspaceDirectory) throw new Error("当前没有打开的工作目录。");
    const request = {
      operation: command.type.slice("storyBlockLibrary.".length),
      ...(command.payload as object)
    } as StoryBlockLibraryCoreOperation;
    const result = await context.core(
      CommandEnvelopeSchema.parse(
        createEnvelope(
          "storyBlockLibrary.core",
          { workspaceDirectory, request },
          { id: `${command.id}-core`, context: command.context }
        )
      )
    );
    return { ...result, requestId: command.id };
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
}
