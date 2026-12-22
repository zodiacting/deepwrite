import { describe, expect, it } from "vitest";
import { createEnvelope } from "@maomaoxiezuo/contracts";
import type { ExtrasAgentCommandContext } from "../index";
import { handleStoryBlockLibraryCommands } from "./commands";

describe("story block Main command bridge", () => {
  it("restores the public request ID on successful Core replies", async () => {
    const command = createEnvelope(
      "storyBlockLibrary.listPacks",
      {},
      {
        id: "story-block-request"
      }
    );
    const context = {
      getWorkspaceDirectory: async () => "/workspace",
      core: async (coreCommand: { id: string }) => ({
        status: "accepted" as const,
        requestId: coreCommand.id,
        payload: []
      })
    } as unknown as Pick<
      ExtrasAgentCommandContext,
      "core" | "getWorkspaceDirectory"
    >;

    const result = await handleStoryBlockLibraryCommands(context, command);

    expect(result?.status).toBe("accepted");
    expect(result?.requestId).toBe(command.id);
  });
});
