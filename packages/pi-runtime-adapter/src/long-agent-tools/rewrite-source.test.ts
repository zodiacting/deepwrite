import { describe, expect, it, vi } from "vitest";
import { buildLongWorkspaceTools } from "./index";
import {
  createLongWorkspaceNavigationSnapshot,
  fixtureIndex,
  profile,
  toolByName
} from "./../long-agent-tools.test-support";

describe("read_rewrite_source", () => {
  it("uses bookId resource context and packId payload", async () => {
    const index = fixtureIndex();
    type Executor = NonNullable<
      Parameters<
        typeof buildLongWorkspaceTools
      >[0]["rewriteSourceBlockExecutor"]
    >;
    const executor = vi.fn<Executor>(async (command) => ({
      status: "accepted",
      requestId: command.id,
      payload: {
        schemaVersion: 1,
        packId: "pack-a",
        revision: 1,
        title: "参考",
        tags: [],
        source: {
          kind: "analysis_source",
          fingerprint: "a".repeat(64),
          range: { start: 1, end: 1 },
          chapterCount: 1
        },
        chapters: [
          {
            chapterId: "c",
            order: 1,
            title: "一",
            charCount: 1,
            codePointLength: 1,
            textSha256: "b".repeat(64)
          }
        ],
        blocks: [],
        createdAt: "2026-12-21T00:00:00.000Z",
        updatedAt: "2026-12-21T00:00:00.000Z"
      }
    }));
    const tools = buildLongWorkspaceTools({
      workspace: {
        bookId: index.bookId,
        title: "重写",
        activeAgentId: "long",
        activeRoot: "draft",
        navigation: createLongWorkspaceNavigationSnapshot(index),
        rewriteSource: {
          packId: "pack-a",
          packTitle: "参考",
          linkedAt: "2026-12-21T00:00:00.000Z",
          blockStatuses: {},
          blockNotes: {}
        }
      },
      profile: profile("long"),
      sessionId: "s",
      runId: "r",
      rewriteSourceBlockExecutor: executor
    });
    const tool = toolByName(tools, "read_rewrite_source");
    await tool.execute("call", { mode: "blocks" });
    expect(executor.mock.calls[0]?.[0]!.context.resourceId).toBe(index.bookId);
    expect(executor.mock.calls[0]?.[0]!.payload.packId).toBe("pack-a");
  });

  it("mounts only when a rewrite source and bridge exist", () => {
    const index = fixtureIndex();
    const input: Parameters<typeof buildLongWorkspaceTools>[0] = {
      workspace: {
        bookId: index.bookId,
        title: "重写",
        activeAgentId: "long",
        activeRoot: "draft",
        navigation: createLongWorkspaceNavigationSnapshot(index),
        rewriteSource: {
          packId: "pack-a",
          packTitle: "参考",
          linkedAt: "2026-12-21T00:00:00.000Z",
          blockStatuses: {},
          blockNotes: {}
        }
      },
      profile: profile("long"),
      sessionId: "s",
      runId: "r"
    };
    const bridge = vi.fn();
    const tools = buildLongWorkspaceTools({
      ...input,
      rewriteSourceBlockExecutor: bridge
    });
    expect(toolByName(tools, "read_rewrite_source").name).toBe(
      "read_rewrite_source"
    );
    const workspace = { ...input.workspace };
    delete workspace.rewriteSource;
    const withoutSource = buildLongWorkspaceTools({
      ...input,
      workspace,
      rewriteSourceBlockExecutor: bridge
    });
    expect(withoutSource.map(({ name }) => name)).not.toContain(
      "read_rewrite_source"
    );
    const withoutBridge = buildLongWorkspaceTools(input);
    expect(withoutBridge.map(({ name }) => name)).not.toContain(
      "read_rewrite_source"
    );
  });
});
