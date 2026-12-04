import { describe, expect, it } from "vitest";
import { validateToolArguments } from "@earendil-works/pi-ai";
import {
  buildLongWorkspaceTools,
  documentExecutor,
  fixtureIndex,
  profile,
  workspace
} from "./long-agent-tools.test-support";
import {
  buildScriptWorkspaceTools,
  buildShortWorkspaceTools
} from "./short-agent-tools";
import { writingInput } from "./subagent-workspace-handoff.test-support";
import { resultText, toolByName } from "./short-agent-tools.test-support";
import { createTeamResultStore } from "./team-result-store";

const body = "  The door opened. 😀\n\nA light flickered.  \n";
const continuity = "  The lantern stayed lit.\n";
const replacements = [{ original_text: "old", new_text: "new" }];

function resultStore() {
  const store = createTeamResultStore("team-lead");
  store.put({
    id: "result",
    name: "Writer",
    text: [body, continuity].join("\n\n"),
    sections: { body, continuity },
    metadata: {
      characterCount: body.length + continuity.length + 2,
      complete: true,
      completedSections: ["body", "continuity"],
      missingSections: []
    }
  });
  return store;
}

const source = { source_result_id: "result", source_section_id: "body" };
const stateSource = {
  state_source_result_id: "result",
  state_source_section_id: "continuity"
};

function longTools(teamDispatchOnly = true) {
  const index = fixtureIndex();
  index.plot.volumes[0]!.summary = "Old summary.";
  return buildLongWorkspaceTools({
    workspace: workspace("long", "plot_design", "chapter_one"),
    profile: profile("long"),
    sessionId: "team-lead",
    runId: "run",
    executor: documentExecutor(index, {
      [index.chapters[0]!.body.id]: "Old passage."
    }),
    teamResultStore: resultStore(),
    teamDispatchOnly,
    promptLocale: "en-US"
  });
}

function shortTools(type: "short" | "script", teamDispatchOnly = true) {
  const input = writingInput(type);
  const dispatch = {
    teamResultStore: resultStore(),
    teamDispatchOnly,
    promptLocale: "en-US" as const
  };
  return type === "short"
    ? buildShortWorkspaceTools({
        ...dispatch,
        workspace: input.workspaceContext!.shortWorkspace!,
        profile: input.agentProfile!
      })
    : buildScriptWorkspaceTools({
        ...dispatch,
        workspace: input.workspaceContext!.scriptWorkspace!,
        profile: input.scriptAgentProfile!
      });
}

describe("long-form team lead tools", () => {
  it("rejects freehand edits, new prose and direct continuity text", async () => {
    const tools = longTools();
    const edit = toolByName(tools, "edit");
    const create = toolByName(tools, "create");
    for (const args of [{ content: "Draft prose" }, { replacements }])
      await expect(
        edit.execute("blocked", { id: "volume_one", ...args })
      ).rejects.toThrow(/spawn_subagent.*source_result_id/);
    await expect(
      create.execute("blocked", {
        kind: "volume",
        meta: { title: "New" },
        content: body
      })
    ).rejects.toThrow("The team lead cannot draft");
    await expect(
      toolByName(tools, "propose_continuity_commit").execute("blocked", {
        documents: { chapter_end_state: "Freehand", handoff: "Freehand" }
      })
    ).rejects.toThrow("The team lead cannot draft");
  });

  it.each(["证据".repeat(41), "线索一\n线索二"])(
    "rejects oversized or multiline continuity evidence before preparing a commit",
    async (evidence) => {
      const commit = toolByName(longTools(), "propose_continuity_commit");
      await expect(
        commit.execute("blocked", {
          summary: "登记伏笔",
          foreshadowing_touchpoint_decisions: [
            {
              foreshadowing_id: "foreshadow_one",
              beat_id: "beat_one",
              status: "committed",
              evidence
            }
          ]
        })
      ).rejects.toThrow("continuity evidence must be a single-line reference");
    }
  );

  it("requires existing read evidence and full-overwrite approval for referenced prose", async () => {
    const tools = longTools();
    const edit = toolByName(tools, "edit");
    const read = toolByName(tools, "read");
    for (const target of [
      { id: "volume_one" },
      { id: "chapter_one", document: "body" }
    ]) {
      const args = { ...target, ...source };
      expect(
        resultText(
          await edit.execute("unread", {
            ...args,
            overwrite_mode: "replace_all"
          })
        )
      ).toContain("完整读取");
      await read.execute("read", target);
      expect(resultText(await edit.execute("no-overwrite", args))).toContain(
        "overwrite_mode=replace_all"
      );
      const saved = await edit.execute("save", {
        ...args,
        overwrite_mode: "replace_all"
      });
      expect(resultText(saved)).toContain("Writer (result)");
      expect(saved.details).toMatchObject({
        batch: target.document
          ? { documentWrites: [{ content: body }] }
          : { operations: [{ patch: { summary: body } }] }
      });
    }
  });

  it("allows metadata, clearing, empty creation, and creation from a result", async () => {
    const tools = longTools();
    const edit = toolByName(tools, "edit");
    const create = toolByName(tools, "create");
    expect(
      (
        await edit.execute("rename", {
          id: "volume_one",
          meta: { title: "Renamed" }
        })
      ).details
    ).toMatchObject({
      batch: { operations: [{ patch: { title: "Renamed" } }] }
    });
    await toolByName(tools, "read").execute("read", { id: "volume_one" });
    expect(
      (
        await edit.execute("clear", {
          id: "volume_one",
          content: "",
          overwrite_mode: "replace_all"
        })
      ).details
    ).toMatchObject({ batch: { operations: [{ patch: { summary: "" } }] } });
    for (const [reference, summary] of [
      [{}, ""],
      [source, body]
    ] as const) {
      expect(
        (
          await create.execute("create", {
            kind: "volume",
            meta: { title: summary ? "Verbatim" : "Empty" },
            ...reference
          })
        ).details
      ).toMatchObject({ batch: { operations: [{ volume: { summary } }] } });
    }
  });

  it("validates reference dependencies and incompatible arguments", async () => {
    const tools = longTools(false);
    const edit = toolByName(tools, "edit");
    const create = toolByName(tools, "create");
    const target = { id: "chapter_one", document: "body" };
    await expect(
      edit.execute("missing", { ...target, source_section_id: "body" })
    ).rejects.toThrow("requires source_result_id");
    for (const conflict of [
      { content: "" },
      { replacements },
      { meta: { title: "New" } }
    ])
      await expect(
        edit.execute("conflict", { ...target, ...source, ...conflict })
      ).rejects.toThrow();
    await expect(
      create.execute("conflict", {
        kind: "volume",
        meta: { title: "New" },
        ...source,
        content: ""
      })
    ).rejects.toThrow("cannot be combined with content");
  });
});

describe.each(["short", "script"] as const)("%s team lead tools", (type) => {
  const target = { kind: "draft_section", id: "section-1", document: "body" };
  const single = { kind: "draft_section", meta: { title: "Next" } };
  const getTools = () => shortTools(type);

  it("accepts brief plot labels and rejects long or multiline descriptions on create and edit", async () => {
    const tools = getTools();
    const create = toolByName(tools, "create");
    const edit = toolByName(tools, "edit");
    const kind = "plot_stage";
    const id = "plot_design";
    const title = "New plot stage";
    for (const description of [
      "a".repeat(81),
      "line one\nline two",
      "\nlabel"
    ]) {
      await expect(
        create.execute("blocked", { kind, meta: { title, description } })
      ).rejects.toThrow("single-line structural label");
      await expect(
        edit.execute("blocked", { kind, id, meta: { description } })
      ).rejects.toThrow("single-line structural label");
    }
    const description = "a".repeat(80);
    expect(
      (await create.execute("create", { kind, meta: { title, description } }))
        .details
    ).toMatchObject({ mutation: { type: "create", description } });
    expect(
      (await edit.execute("edit", { kind, id, meta: { description } })).details
    ).toMatchObject({ mutation: { type: "update", description } });
  });

  it("blocks every freehand edit and single or batch creation with prose or state", async () => {
    const tools = getTools();
    const edit = toolByName(tools, "edit");
    const create = toolByName(tools, "create");
    for (const args of [
      { content: body },
      { replacements },
      { append: "" },
      { insert: { anchor: "x", position: "after", text: "y" } }
    ])
      await expect(
        edit.execute("blocked", { ...target, ...args })
      ).rejects.toThrow(/spawn_subagent.*source_result_id/);
    for (const field of ["content", "state", "character_state"]) {
      await expect(
        create.execute("blocked", { ...single, [field]: body })
      ).rejects.toThrow("state_source_result_id");
      await expect(
        create.execute("blocked", {
          kind: "draft_section",
          items: [{ title: "Next", [field]: body }]
        })
      ).rejects.toThrow("state_source_result_id");
    }
  });

  it("persists referenced text through the normal overwrite checks, with metadata and clearing available", async () => {
    const tools = getTools();
    const edit = toolByName(tools, "edit");
    expect(
      resultText(
        await edit.execute("unread", {
          ...target,
          ...source,
          overwrite_mode: "replace_all"
        })
      )
    ).toContain("in full");
    await toolByName(tools, "read").execute("read", target);
    expect(
      resultText(await edit.execute("no-overwrite", { ...target, ...source }))
    ).toContain("overwrite_mode=replace_all");
    expect(
      (
        await edit.execute("write", {
          ...target,
          ...source,
          overwrite_mode: "replace_all"
        })
      ).details
    ).toMatchObject({ text: body });
    expect(
      (
        await edit.execute("clear", {
          ...target,
          content: "",
          overwrite_mode: "replace_all"
        })
      ).details
    ).toMatchObject({ text: "" });
    expect(
      (
        await edit.execute("rename", {
          kind: "draft_section",
          id: "section-2",
          meta: { title: "Renamed" }
        })
      ).details
    ).toMatchObject({ kind: "workspace-expert-draft-section-rename" });
  });

  it("accepts verbatim body and state references in single and batch creates", async () => {
    const create = toolByName(getTools(), "create");
    const args = { ...single, ...source, ...stateSource };
    for (const [i, parameters] of [
      args,
      {
        kind: "draft_section",
        items: [
          { title: "Batch", ...source, ...stateSource },
          { title: "Empty", content: "", state: "" }
        ]
      }
    ].entries()) {
      const validated = validateToolArguments(create, {
        type: "toolCall",
        name: "create",
        id: `create-${i}`,
        arguments: parameters
      });
      const { details } = await create.execute(`create-${i}`, validated);
      expect(details).toMatchObject({
        sections: i
          ? [
              { bodyContent: body, characterStateContent: continuity },
              { title: "Empty" }
            ]
          : [{ bodyContent: body, characterStateContent: continuity }]
      });
    }
    const { details } = await create.execute("empty", {
      ...single,
      meta: { title: "Empty shell" },
      content: "",
      state: ""
    });
    expect(details).toMatchObject({ sections: [{ title: "Empty shell" }] });
  });

  it("rejects incompatible, misplaced and missing references", async () => {
    const tools = shortTools(type, false);
    const edit = toolByName(tools, "edit");
    const create = toolByName(tools, "create");
    await expect(
      edit.execute("missing", { ...target, source_section_id: "body" })
    ).rejects.toThrow("requires source_result_id");
    for (const conflict of [
      { content: "" },
      { append: "" },
      { insert: {} },
      { meta: {} },
      { replacements }
    ])
      await expect(
        edit.execute("conflict", { ...target, ...source, ...conflict })
      ).rejects.toThrow();
    for (const args of [
      { ...single, ...source, content: "" },
      { ...single, ...stateSource, state: "" },
      { ...single, ...stateSource, character_state: "" },
      { ...single, state_source_section_id: "continuity" },
      { kind: "draft_section", ...source, items: [{ title: "Batch" }] },
      { kind: "draft_section", ...stateSource, items: [{ title: "Batch" }] },
      {
        kind: "draft_section",
        items: [{ title: "Batch", ...stateSource, state: "" }]
      },
      {
        kind: "draft_section",
        items: [{ title: "Batch", source_section_id: "body" }]
      },
      { ...single, ...stateSource, kind: "character" },
      { ...single, ...stateSource, kind: "plot_stage" }
    ])
      await expect(create.execute("conflict", args)).rejects.toThrow();
  });
});
