import { describe, expect, it, vi } from "vitest";
import type {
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
  const bindingCatalog = { bookBindings: { "script-target": ["studio"] } };
  const setBookBinding = vi.fn(async () => bindingCatalog);
  const api = {
    catalog: { index, createScriptBook },
    agentTeams: {
      list: async () => ({
        enabledTeamIds: { long: "studio" },
        teams: [{ id: "studio", workspaceType: "script" }]
      }),
      setBookBinding
    }
  } as unknown as Pick<MaomaoxiezuoApi, "catalog" | "agentTeams">;
  const open = vi.fn(async () => {});
  const warn = vi.fn();
  const saveSource = vi.fn(async () => true);
  const teamCatalogChanged = vi.fn();
  const conversation = {
    sessionId: "planning-session",
    busy: false,
    pendingReview: false,
    teamMode: "team" as const,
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
    warn,
    success: vi.fn()
  });
  return {
    planning,
    createScriptBook,
    setBookBinding,
    bindingCatalog,
    teamCatalogChanged,
    saveSource,
    conversation,
    open,
    warn,
    handoff
  };
}

describe("adaptation handoff in the existing workspace", () => {
  it("carries the full planning conversation, chosen skills and actual drama team without materials", async () => {
    const f = fixture();
    await f.handoff.start("longbook_source");
    expect(f.createScriptBook).toHaveBeenCalledOnce();
    const input = f.createScriptBook.mock.calls[0]![0];
    expect(input.adaptation.planningNotes).toContain(f.planning);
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
