import { prepareScriptAdaptationWorkspace } from "./script-adaptation-preparation";
import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  AgentPromptCommandPayloadSchema,
  createShortWorkspaceContentRevision,
  readAdaptationCheckpoint,
  type WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts";
import { FolderCatalogStore } from "./folder-catalog-store";
import { LongWorkspaceService } from "./long-workspace-service";
import { handleLongCoreCommand } from "./long-core-commands";
import { prepareScriptAdaptationCreation } from "./script-adaptation-creation";
import { prepareScriptAdaptationSource } from "../main/script-adaptation-run-context";
import { authorizeMainInternalCommand } from "../main/internal-command-authorizer";
import { createAgentRunInput } from "./agent-run-input";
import {
  screenplayWorkspace,
  scriptAgentProfile
} from "../../../../packages/pi-runtime-adapter/src/index.test-support";
import { buildScriptAdaptationTools } from "../../../../packages/pi-runtime-adapter/src/script-adaptation-tools";
import { applySubagentAgentMode } from "../../../../packages/pi-runtime-adapter/src/subagent-mode";
type SourceToolResult = Awaited<
  ReturnType<ReturnType<typeof buildScriptAdaptationTools>[number]["execute"]>
>;

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))
  );
});
const resultText = (result: SourceToolResult) =>
  result.content
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");

async function fixture() {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), "maomao-adaptation-"))
  );
  roots.push(root);
  const userDataPath = join(root, "profile");
  const longs = new LongWorkspaceService({ userDataPath });
  const source = await longs.create(root, { title: "原著", genre: "悬疑" });
  const chapter = source.book.workspaceIndex.chapters[0]!;
  const original = "△她推开门。\n他说：‘你终于回来了。’😀\n".repeat(900);
  await longs.writeDocument({
    bookId: source.book.id,
    fileId: chapter.body.id,
    content: original
  });
  await longs.writeDocument({
    bookId: source.book.id,
    fileId: chapter.card.id,
    content: "拆书成果：误会在本章解除，保留人物动机。"
  });
  const catalog = new FolderCatalogStore({ userDataPath });
  const notes = "100集规划：保留父女关系；第1集门外来客。\n".repeat(1500);
  const input = await prepareScriptAdaptationCreation(
    {
      title: "原著 · 剧本",
      genre: "其他",
      linkedSkillIdsByKind: { general: ["cloud:screenplay-method"] },
      adaptation: {
        source: {
          bookId: source.book.id,
          title: "过期标题",
          preparedAt: "2000-01-01T00:00:00.000Z",
          preparedSourceUpdatedAt: "2000-01-01T00:00:00.000Z",
          sessionId: "source-planning"
        },
        planningNotes: notes
      }
    },
    longs
  );
  const created = await catalog.createScriptBook(input, root);
  return {
    root,
    userDataPath,
    longs,
    catalog,
    source,
    chapter,
    original,
    notes,
    created
  };
}

describe("source novel to linked screenplay", () => {
  it("persists the full plan and source across restart, writes screenplay separately without materials", async () => {
    const f = await fixture();
    expect(f.created.resource.adaptationSource).toEqual({
      bookId: f.source.book.id,
      title: "原著",
      sessionId: "source-planning"
    });
    expect(
      f.created.resource.plotStages.find((stage) => stage.id === "outline")
        ?.enabled
    ).toBe(true);
    const section = f.created.resource.draft.sections[0]!;
    expect(section.body.content).toBe("");
    const screenplay = "1-1 内景 客厅 夜\n△门开了。\n女儿：爸，我回来了。";
    await f.catalog.saveDocument({
      bookId: f.created.resource.id,
      documentId: section.body.id,
      content: screenplay,
      baseRevision: createShortWorkspaceContentRevision("")
    });
    const latest = await f.catalog.readDocument({
      projectId: f.created.resource.id,
      target: "document",
      documentId: "outline"
    });
    await f.catalog.updateBook({
      bookId: f.created.resource.id,
      baseProjectRevision: latest.projectRevision,
      adaptationSource: {
        ...f.created.resource.adaptationSource!,
        sessionId: "next-plan",
        sessionIds: ["source-planning", "next-plan"]
      }
    });
    await expect(
      f.catalog.updateBook({
        bookId: f.created.resource.id,
        adaptationSource: { bookId: "other-book", title: "无关原著" }
      })
    ).rejects.toThrow("source association");
    const restarted = new FolderCatalogStore({ userDataPath: f.userDataPath });
    const snapshot = await restarted.snapshot();
    expect(snapshot.materials).toEqual([]);
    const book = snapshot.books.find(
      (book) => book.id === f.created.resource.id
    )!;
    expect(book.bookType === "script" && book.adaptationSource?.bookId).toBe(
      f.source.book.id
    );
    expect(
      book.bookType === "script" && book.adaptationSource?.sessionIds
    ).toEqual(["source-planning", "next-plan"]);
    expect(book.documents.find((doc) => doc.id === "outline")?.content).toBe(
      f.notes
    );
    expect(book.draft.sections[0]?.body.content).toBe(screenplay);
    expect(book.linkedSkillIdsByKind.general).toEqual([
      "cloud:screenplay-method"
    ]);
    const originalDirectory = (await f.longs.catalog.open(f.source.book.id))
      .projectDirectory;
    expect(
      await readFile(join(originalDirectory, f.chapter.body.path), "utf8")
    ).toBe(f.original);
    const workspace = {
      scriptWorkspace: { id: book.id, adaptationSource: { bookId: "forged" } }
    } as unknown as WorkspaceRuntimeContext;
    const resolved = await prepareScriptAdaptationSource(
      workspace,
      async (command) => ({
        status: "accepted",
        requestId: command.id,
        payload:
          command.type === "catalog.readDocument"
            ? await restarted.readDocument(command.payload)
            : await restarted.indexSnapshot()
      })
    );
    expect(resolved?.bookId).toBe(f.source.book.id);
  });

  it("lets pure-read drama members page the entire original and read decomposition records", async () => {
    const f = await fixture();
    const commands: string[] = [];
    const payload = AgentPromptCommandPayloadSchema.parse({
      sessionId: "script-session",
      message: "按规划开写",
      scriptAgentProfile: scriptAgentProfile(),
      adaptationSource: f.created.resource.adaptationSource,
      workspaceContext: {
        scriptWorkspace: { ...screenplayWorkspace(), id: f.created.resource.id }
      }
    });
    const activeRuns = new Map([
      [
        "script-run",
        {
          sessionId: payload.sessionId,
          accepted: true,
          promptRequestId: "accepted-prompt",
          adaptationSourceBookId: f.source.book.id,
          adaptationTargetBookId: f.created.resource.id
        }
      ]
    ]);
    const runtimeInput = createAgentRunInput(
      payload,
      "script-run",
      new AbortController().signal,
      {
        worker: "agent",
        requestId: "accepted-prompt",
        requestInternalCommand: async (target, command) => {
          commands.push(command.type);
          expect(
            authorizeMainInternalCommand(
              {
                source: "agent",
                target,
                message: {
                  kind: "utility.internal.command.request",
                  worker: "agent",
                  target,
                  requestId: command.id,
                  parentRequestId: "accepted-prompt",
                  timeoutMs: 60_000,
                  command
                }
              },
              activeRuns
            )
          ).toBe(true);
          if (command.type === "catalog.readDocument")
            return {
              status: "accepted",
              requestId: command.id,
              payload: await f.catalog.readDocument(command.payload)
            };
          const result = await handleLongCoreCommand(f.longs, command);
          if (!result) throw new Error("unknown query");
          return result;
        }
      }
    );
    await prepareScriptAdaptationWorkspace(
      f.catalog,
      f.longs,
      f.created.resource.id
    );
    const linked = await prepareScriptAdaptationSource(
      {
        scriptWorkspace: { id: f.created.resource.id }
      } as WorkspaceRuntimeContext,
      async (command) => ({
        status: "accepted",
        requestId: command.id,
        payload:
          command.type === "catalog.readDocument"
            ? await f.catalog.readDocument(command.payload)
            : await f.catalog.indexSnapshot()
      })
    );
    expect(linked?.production).toEqual({
      strategy: "commercial",
      mode: "auto",
      format: "studio"
    });
    expect(
      AgentPromptCommandPayloadSchema.parse({
        ...payload,
        adaptationSource: linked
      }).adaptationSource
    ).toEqual(linked);
    const tools = buildScriptAdaptationTools(runtimeInput);
    const reader = applySubagentAgentMode(tools, "pure-read")[0]!;
    const progress = JSON.parse(
      resultText(await reader.execute("workspace", { mode: "workspace" }))
    );
    expect(progress.documentId).toBe("adaptation_progress");
    expect(progress.content).toContain("等待作者确认");
    expect(progress.content).toContain("## 下一步");
    expect(readAdaptationCheckpoint(progress.content)).toEqual({
      version: 1,
      production: { strategy: "commercial", mode: "auto", format: "studio" }
    });
    const sources = JSON.parse(
      resultText(
        await reader.execute("workspace-source", {
          mode: "workspace",
          document: "adaptation_sources"
        })
      )
    );
    expect(sources.content).toContain("拆书成果：误会在本章解除");
    await expect(
      reader.execute("forbidden-workspace", {
        mode: "workspace",
        document: "../other"
      })
    ).rejects.toThrow();
    const listing = JSON.parse(
      resultText(await reader.execute("list", { mode: "list", query: "draft" }))
    );
    expect(
      listing.entries.some(
        (entry: { id: string }) => entry.id === f.chapter.body.id
      )
    ).toBe(true);
    let offset = 0,
      restored = "";
    for (;;) {
      const page = JSON.parse(
        resultText(
          await reader.execute("read", {
            mode: "read",
            id: f.chapter.body.id,
            offset,
            max_characters: 1000
          })
        )
      );
      restored += page.content;
      if (page.nextOffset === null) break;
      expect(page.nextOffset).toBeGreaterThan(offset);
      offset = page.nextOffset;
    }
    expect(restored).toBe(f.original);
    const card = JSON.parse(
      resultText(
        await reader.execute("card", { mode: "read", id: f.chapter.card.id })
      )
    );
    expect(card.content).toContain("保留人物动机");
    const plan = JSON.parse(
      resultText(
        await reader.execute("plan", {
          mode: "plan",
          offset: 12000,
          max_characters: 12000
        })
      )
    );
    expect(plan.content).toBe(Array.from(f.notes).slice(12000, 24000).join(""));
    expect(plan.nextOffset).toBe(24000);
    expect(new Set(commands)).toEqual(
      new Set([
        "long.getWorkspaceIndex",
        "long.readDocument",
        "catalog.readDocument"
      ])
    );
    await expect(
      reader.execute("path", { mode: "read", id: "../../outside.md" })
    ).rejects.toThrow();
  });

  it("rejects a missing source before creating a project", async () => {
    const f = await fixture();
    await expect(
      prepareScriptAdaptationCreation(
        {
          title: "不能创建",
          genre: "其他",
          adaptation: {
            source: { bookId: "longbook_missing", title: "不存在" },
            planningNotes: "计划"
          }
        },
        f.longs
      )
    ).rejects.toThrow();
    expect((await f.catalog.snapshot()).books).toHaveLength(1);
  });
});
