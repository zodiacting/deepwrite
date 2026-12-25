import { describe, expect, it, vi } from "vitest";
import type {
  AgentTeamRunMode,
  LongBookSummary,
  MaomaoxiezuoApi,
  ScriptBook
} from "@maomaoxiezuo/contracts";
import { createScriptAdaptationHandoff } from "./scriptAdaptationHandoff";
import { nestAdaptationScripts } from "./useWorkspaceResourceTreeCoordinator";
import type { ResourceTreeNode } from "../types/workspace";

function fixture() {
  const planning = "第1集：保留原著门外对话，不提前泄露父亲身份。\n".repeat(
    1200
  );
  const source = {
    id: "longbook_source",
    title: "原著",
    linkedSkillIdsByKind: {
      general: [],
      plot: ["cloud:planner"],
      style: [],
      other: []
    }
  } as unknown as LongBookSummary;
  let existing: ScriptBook | undefined;
  const createScriptBook = vi.fn(async (input) => {
    existing = {
      id: "script-target",
      bookType: "script",
      title: input.title,
      adaptationSource: input.adaptation.source
    } as ScriptBook;
    return existing;
  });
  const index = vi.fn(async () => ({ books: existing ? [existing] : [] }));
  let outlineContent = "作者原有规划，必须保留。";
  const readDocument = vi.fn(async () => ({
    content: outlineContent,
    revision: "outline-revision",
    projectRevision: "project-revision"
  }));
  const saveDocument = vi.fn(async (input) => {
    outlineContent = input.content;
    return { projectRevision: "saved-revision" };
  });
  const updateBook = vi.fn(async (input) => {
    existing = { ...existing!, ...input, id: existing!.id };
    return existing;
  });
  const bindingCatalog = { bookBindings: { "script-target": ["studio"] } };
  const setBookBinding = vi.fn(async () => bindingCatalog);
  const api = {
    catalog: {
      index,
      createScriptBook,
      prepareScriptAdaptation: vi.fn(async () => existing),
      readDocument,
      saveDocument,
      updateBook
    },
    agentTeams: {
      list: async () => ({
        enabledTeamIds: { long: "studio" },
        teams: [{ id: "studio", workspaceType: "script" }]
      }),
      setBookBinding
    }
  } as unknown as Pick<MaomaoxiezuoApi, "catalog" | "agentTeams">;
  const open = vi.fn(async () => true);
  const resume = vi.fn();
  const success = vi.fn();
  const warn = vi.fn();
  const saveSource = vi.fn(async () => true);
  const teamCatalogChanged = vi.fn();
  const conversation = {
    sessionId: "planning-session",
    busy: false,
    pendingReview: false,
    teamMode: "team" as AgentTeamRunMode,
    messages: [
      {
        id: "plan",
        role: "assistant" as const,
        content: planning,
        createdAt: "2026-11-15T00:00:00.000Z"
      }
    ],
    cloudSkillIds: ["screenwriter"]
  };
  const handoff = createScriptAdaptationHandoff({
    api: () => api,
    source: () => source,
    conversation: () => conversation,
    saveSource,
    teamCatalogChanged,
    open,
    resume,
    warn,
    success
  });
  return {
    planning,
    createScriptBook,
    readDocument,
    saveDocument,
    updateBook,
    setBookBinding,
    bindingCatalog,
    teamCatalogChanged,
    saveSource,
    conversation,
    open,
    resume,
    success,
    warn,
    handoff
  };
}

describe("adaptation handoff in the existing workspace", () => {
  it("never hands writing to a failed selection, for new and reused scripts", async () => {
    const f = fixture();
    f.open.mockResolvedValue(false);
    const options = { writingTask: "写第一集" };
    await f.handoff.start("longbook_source", options);
    await f.handoff.start("longbook_source", options);
    expect(f.open).toHaveBeenCalledTimes(2);
    expect(f.createScriptBook).toHaveBeenCalledOnce();
    expect(f.resume).not.toHaveBeenCalled();
    expect(f.success).not.toHaveBeenCalled();
    expect(f.warn).toHaveBeenCalledTimes(2);
    f.open.mockResolvedValue(true);
    await f.handoff.start("longbook_source", options);
    expect(f.resume).toHaveBeenCalledExactlyOnceWith("script-target", "写第一集");
    expect(f.createScriptBook).toHaveBeenCalledOnce();
  });
  it("shows the actionable Core failure instead of only a generic handoff message", async () => {
    const f = fixture();
    f.createScriptBook.mockRejectedValueOnce({
      code: "catalog.command_failed",
      message: "原著资料超出容量，请整理后重试。"
    });
    await f.handoff.start("longbook_source");
    expect(f.warn.mock.calls[0]?.[0]).toContain(
      "原著资料超出容量，请整理后重试。"
    );
    expect(f.open).not.toHaveBeenCalled();
  });
  it("deduplicates the same planning snapshot across tool and menu entry", async () => {
    const f = fixture();
    await f.handoff.start("longbook_source", { handoffId: "tool-run" });
    await f.handoff.start("longbook_source");
    expect(f.createScriptBook).toHaveBeenCalledOnce();
    expect(f.saveDocument).not.toHaveBeenCalled();
    expect(f.open).toHaveBeenCalledTimes(2);
  });
  it("retains the references to both source sessions without adopting either discussion", async () => {
    const f = fixture();
    await f.handoff.start("longbook_source");
    f.conversation.sessionId = "second-planning";
    f.conversation.messages = [
      {
        id: "next-plan",
        role: "assistant",
        content: "补充方案：第二集保留母女对话。",
        createdAt: "2026-11-15T01:00:00Z"
      }
    ];
    await f.handoff.start("longbook_source");
    expect(f.createScriptBook).toHaveBeenCalledOnce();
    expect(f.saveDocument).not.toHaveBeenCalled();
    expect((await f.readDocument()).content).toBe("作者原有规划，必须保留。");
    expect(f.updateBook).toHaveBeenCalledWith(
      expect.objectContaining({
        bookId: "script-target",
        adaptationSource: expect.objectContaining({
          sessionId: "second-planning",
          sessionIds: ["planning-session", "second-planning"]
        })
      })
    );
    await f.handoff.start("longbook_source");
    expect(f.createScriptBook).toHaveBeenCalledOnce();
    expect(f.saveDocument).not.toHaveBeenCalled();
  });
  it("keeps rejected ideas out of the outline and retains explicit legacy plans once as source records", async () => {
    const f = fixture();
    f.conversation.messages[0]!.content = "已经否决的想法，不要放进大纲";
    await f.handoff.start("longbook_source");
    expect(f.createScriptBook.mock.calls[0]![0].adaptation.planningNotes).toBe(
      ""
    );
    await f.handoff.start("longbook_source", { planningNotes: f.planning });
    await f.handoff.start("longbook_source", { planningNotes: f.planning });
    expect(f.createScriptBook).toHaveBeenCalledOnce();
    expect(f.saveDocument).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        bookId: "script-target",
        documentId: "adaptation_sources",
        baseRevision: "outline-revision",
        baseProjectRevision: "project-revision"
      })
    );
    const text = (await f.readDocument()).content;
    expect(text).toContain(f.planning);
    expect(text).not.toContain("已经否决");
  });
  it("does not continue after a conflicting source record write", async () => {
    const f = fixture();
    f.saveDocument.mockRejectedValueOnce(new Error("revision conflict"));
    await f.handoff.start("longbook_source", { planningNotes: f.planning });
    expect(f.open).not.toHaveBeenCalled();
    expect(f.warn).toHaveBeenCalled();
    expect((await f.readDocument()).content).toBe("作者原有规划，必须保留。");
  });

  it("does not steal navigation if the author leaves while creation is in flight", async () => {
    const f = fixture();
    let current = true;
    f.createScriptBook.mockImplementationOnce(async (input) => {
      current = false;
      return {
        id: "script-target",
        bookType: "script",
        title: input.title
      } as ScriptBook;
    });
    await f.handoff.start("longbook_source", {
      handoffId: "next-run",
      isCurrent: () => current
    });
    expect(f.createScriptBook).toHaveBeenCalledOnce();
    expect(f.open).not.toHaveBeenCalled();
    expect(f.handoff.pending.value).toBe(false);
  });
  it("carries source session identity, chosen skills and actual drama team without materials", async () => {
    const f = fixture();
    await f.handoff.start("longbook_source");
    expect(f.createScriptBook).toHaveBeenCalledOnce();
    const input = f.createScriptBook.mock.calls[0]![0];
    expect(input.adaptation.planningNotes).toBe("");
    expect(input.adaptation.source).toEqual({
      bookId: "longbook_source",
      title: "原著",
      sessionId: "planning-session"
    });
    expect(input.linkedSkillIdsByKind).toMatchObject({
      general: ["cloud:screenwriter"],
      plot: ["cloud:planner"]
    });
    expect(input.linkedMaterialIdsByKind).toBeUndefined();
    expect(f.setBookBinding).toHaveBeenCalledWith({
      bookId: "script-target",
      workspaceType: "script",
      teamIds: ["studio"]
    });
    expect(f.open).toHaveBeenCalledWith(
      expect.objectContaining({ id: "script-target" }),
      "team"
    );
    expect(f.teamCatalogChanged).toHaveBeenCalledWith(f.bindingCatalog);
    expect(f.teamCatalogChanged.mock.invocationCallOrder[0]).toBeLessThan(
      f.open.mock.invocationCallOrder[0]!
    );
    await f.handoff.start("longbook_source");
    expect(f.createScriptBook).toHaveBeenCalledOnce();
    expect(f.open).toHaveBeenCalledTimes(2);
  });

  it("keeps the saved screenplay accessible if the separate team binding fails", async () => {
    const f = fixture();
    f.setBookBinding.mockRejectedValueOnce(new Error("team unavailable"));
    await f.handoff.start("longbook_source");
    expect(f.open).toHaveBeenCalled();
    expect(f.warn).toHaveBeenCalled();
    expect(f.teamCatalogChanged).not.toHaveBeenCalled();
    expect(f.handoff.pending.value).toBe(false);
  });

  it("uses the requested studio mode for both new and existing screenplays after a normal source conversation", async () => {
    const f = fixture();
    f.conversation.teamMode = "normal";
    await f.handoff.start("longbook_source", { teamMode: "team" });
    await f.handoff.start("longbook_source", {
      preferExisting: true,
      teamMode: "team"
    });
    expect(f.createScriptBook).toHaveBeenCalledOnce();
    expect(f.open).toHaveBeenCalledTimes(2);
    for (const call of f.open.mock.calls)
      expect(call).toEqual([
        expect.objectContaining({ id: "script-target" }),
        "team"
      ]);
  });

  it("does not hand off a live run or unresolved proposals", async () => {
    const f = fixture();
    f.conversation.busy = true;
    await f.handoff.start("longbook_source");
    f.conversation.busy = false;
    f.conversation.pendingReview = true;
    await f.handoff.start("longbook_source");
    expect(f.createScriptBook).not.toHaveBeenCalled();
    expect(f.saveSource).not.toHaveBeenCalled();
  });

  it("shows the screenplay below its source and keeps it selectable after source removal", () => {
    const script: ResourceTreeNode = {
      id: "script",
      label: "改编剧本",
      workspaceType: "script",
      catalogNodeType: "book",
      adaptationSourceBookId: "source",
      children: [{ id: "episode", label: "第一集" }]
    };
    const parent: ResourceTreeNode = {
      id: "novel",
      longBookId: "source",
      label: "原书",
      workspaceType: "long",
      children: [{ id: "body", label: "原著正文" }]
    };
    const nested = nestAdaptationScripts([script], [parent]);
    expect(nested).toHaveLength(1);
    expect(nested[0]?.children?.map(({ id }) => id)).toEqual([
      "body",
      "script"
    ]);
    expect(nested[0]?.children?.[1]?.workspaceType).toBe("script");
    expect(parent.children).toHaveLength(1);
    expect(nestAdaptationScripts([script], [])[0]).toBe(script);
  });
});
