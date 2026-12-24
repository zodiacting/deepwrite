import { describe, expect, it } from "vitest";
import {
  CommandEnvelopeSchema,
  createEnvelope,
  type CommandEnvelope,
  type UtilityInternalCommandRequestMessage
} from "@maomaoxiezuo/contracts";
import {
  AGENT_CORE_LONG_QUERY_COMMANDS,
  authorizeMainInternalCommand,
  type MainInternalCommandActiveRun
} from "./internal-command-authorizer";
import type { UtilityInternalCommandAuthorizationContext } from "./supervisor";

const RUN_ID = "run-long-authorized";
const SESSION_ID = "session-long-authorized";
const BOOK_ID = "longbook_authorized";
const PROMPT_REQUEST_ID = "command-session-prompt";

function queryCommand(
  type: (typeof AGENT_CORE_LONG_QUERY_COMMANDS)[number],
  overrides: {
    runId?: string;
    sessionId?: string;
    resourceId?: string;
    bookId?: string;
  } = {}
): CommandEnvelope {
  const bookId = overrides.bookId ?? BOOK_ID;
  const payload =
    type === "long.getWorkspaceIndex"
      ? { bookId }
      : type === "long.readDocument"
        ? {
            bookId,
            fileId: "file_world_rules:content",
            offset: 0,
            maxCharacters: 100
          }
        : {
            bookId,
            query: "规则",
            scope: "worldbuilding" as const,
            limit: 20,
            maxSnippetCharacters: 320
          };
  return CommandEnvelopeSchema.parse(
    createEnvelope(type, payload, {
      id: `query-${type}`,
      context: {
        sessionId: overrides.sessionId ?? SESSION_ID,
        runId: overrides.runId ?? RUN_ID,
        resourceId: overrides.resourceId ?? BOOK_ID
      }
    })
  );
}

function authorizationContext(
  command: CommandEnvelope,
  overrides: Partial<
    Pick<UtilityInternalCommandAuthorizationContext, "source" | "target">
  > & {
    parentRequestId?: string;
  } = {}
): UtilityInternalCommandAuthorizationContext {
  const message: UtilityInternalCommandRequestMessage = {
    kind: "utility.internal.command.request",
    worker: "agent",
    target: overrides.target ?? "core",
    requestId: `bridge-${command.id}`,
    parentRequestId: overrides.parentRequestId ?? PROMPT_REQUEST_ID,
    timeoutMs: 60_000,
    command
  };
  return {
    source: overrides.source ?? "agent",
    target: overrides.target ?? "core",
    message
  };
}

function acceptedRun(
  overrides: Partial<MainInternalCommandActiveRun> = {}
): Map<string, MainInternalCommandActiveRun> {
  return new Map([
    [
      RUN_ID,
      {
        sessionId: SESSION_ID,
        resourceId: BOOK_ID,
        promptRequestId: PROMPT_REQUEST_ID,
        accepted: true,
        ...overrides
      }
    ]
  ]);
}

function acceptedScriptRun(
  overrides: Partial<MainInternalCommandActiveRun> = {}
) {
  const runs = acceptedRun(overrides);
  delete runs.get(RUN_ID)!.resourceId;
  return runs;
}

describe("linked screenplay source authority", () => {
  it("allows only same-pack story-block reads for an accepted screenplay run", () => {
    const runs = acceptedScriptRun({
      adaptationTargetBookId: "script-target",
      adaptationSourceStoryBlockPackId: "pack-current",
      adaptationSourceWorkspaceDirectory: "/trusted/source-workspace"
    });
    const command = (
      type: "storyBlockLibrary.getPack" | "storyBlockLibrary.readBlockText",
      packId: string
    ) =>
      CommandEnvelopeSchema.parse(
        createEnvelope(
          type,
          type === "storyBlockLibrary.getPack"
            ? { packId }
            : { packId, blockId: "block-one" },
          {
            id: `read-${type}`,
            context: {
              runId: RUN_ID,
              sessionId: SESSION_ID,
              resourceId: "script-target"
            }
          }
        )
      );
    for (const type of [
      "storyBlockLibrary.getPack",
      "storyBlockLibrary.readBlockText"
    ] as const)
      expect(
        authorizeMainInternalCommand(
          authorizationContext(command(type, "pack-current")),
          runs
        )
      ).toBe(true);
    for (const type of [
      "storyBlockLibrary.getPack",
      "storyBlockLibrary.readBlockText"
    ] as const)
      expect(
        authorizeMainInternalCommand(
          authorizationContext(command(type, "pack-other")),
          runs
        )
      ).toMatchObject({ authorized: false });
    const write = CommandEnvelopeSchema.parse(
      createEnvelope(
        "storyBlockLibrary.deletePack",
        { packId: "pack-current", expectedRevision: 1 },
        { id: "write-pack" }
      )
    );
    expect(
      authorizeMainInternalCommand(authorizationContext(write), runs)
    ).toMatchObject({ authorized: false });
    const missingWorkspace = acceptedScriptRun({
      adaptationTargetBookId: "script-target",
      adaptationSourceStoryBlockPackId: "pack-current"
    });
    expect(
      authorizeMainInternalCommand(
        authorizationContext(
          command("storyBlockLibrary.getPack", "pack-current")
        ),
        missingWorkspace
      )
    ).toMatchObject({ authorized: false });
  });

  it("reads only the current screenplay outline, source handoff and progress through the adaptation bridge", () => {
    const runs = acceptedScriptRun({
      adaptationSourceBookId: BOOK_ID,
      adaptationTargetBookId: "script-target"
    });
    const query = (projectId: string, documentId: string) =>
      CommandEnvelopeSchema.parse(
        createEnvelope(
          "catalog.readDocument",
          { projectId, target: "document", documentId },
          {
            id: "read-adaptation-plan",
            context: {
              runId: RUN_ID,
              sessionId: SESSION_ID,
              resourceId: "script-target"
            }
          }
        )
      );
    expect(
      authorizeMainInternalCommand(
        authorizationContext(query("script-target", "outline")),
        runs
      )
    ).toBe(true);
    for (const documentId of ["adaptation_sources", "adaptation_progress"]) {
      expect(
        authorizeMainInternalCommand(
          authorizationContext(query("script-target", documentId)),
          runs
        )
      ).toBe(true);
      expect(
        authorizeMainInternalCommand(
          authorizationContext(query("other-work", documentId)),
          runs
        )
      ).toMatchObject({ authorized: false });
    }
    expect(
      authorizeMainInternalCommand(
        authorizationContext(query("script-target", "draft")),
        runs
      )
    ).toMatchObject({ authorized: false });
    expect(
      authorizeMainInternalCommand(
        authorizationContext(query("other-work", "outline")),
        runs
      )
    ).toMatchObject({ authorized: false });
    expect(
      authorizeMainInternalCommand(
        authorizationContext(query("script-target", "outline")),
        acceptedScriptRun()
      )
    ).toMatchObject({ authorized: false });
  });

  it("allows source queries only under the accepted screenplay source binding", () => {
    const runs = acceptedScriptRun({
      adaptationSourceBookId: BOOK_ID
    });
    expect(
      authorizeMainInternalCommand(
        authorizationContext(queryCommand("long.readDocument")),
        runs
      )
    ).toBe(true);
    expect(
      authorizeMainInternalCommand(
        authorizationContext(
          queryCommand("long.readDocument", {
            bookId: "longbook_other",
            resourceId: "longbook_other"
          })
        ),
        runs
      )
    ).toMatchObject({ authorized: false });
    expect(
      authorizeMainInternalCommand(
        authorizationContext(queryCommand("long.readDocument"), {
          parentRequestId: "forged-prompt"
        }),
        runs
      )
    ).toMatchObject({ authorized: false });
    expect(
      authorizeMainInternalCommand(
        authorizationContext(queryCommand("long.readDocument")),
        acceptedScriptRun()
      )
    ).toMatchObject({ authorized: false });
  });

  it("allows only the linked planning session's saved team results", () => {
    const runs = acceptedScriptRun({
      adaptationSourceBookId: BOOK_ID,
      adaptationSourceSessionId: "source-planning",
      adaptationSourceSessionIds: ["older-planning", "source-planning"]
    });
    const query = (sessionId: string) =>
      CommandEnvelopeSchema.parse(
        createEnvelope(
          "rendererState.history.teamResult",
          { sessionId, resultId: "list", offset: 0, limit: 8000 },
          {
            id: "source-team-read",
            context: { runId: RUN_ID, sessionId: SESSION_ID }
          }
        )
      );
    expect(
      authorizeMainInternalCommand(
        authorizationContext(query("source-planning")),
        runs
      )
    ).toBe(true);
    expect(
      authorizeMainInternalCommand(
        authorizationContext(query("older-planning")),
        runs
      )
    ).toBe(true);
    expect(
      authorizeMainInternalCommand(
        authorizationContext(query("unrelated-conversation")),
        runs
      )
    ).toMatchObject({ authorized: false });
    expect(
      authorizeMainInternalCommand(
        authorizationContext(query("source-planning")),
        acceptedRun()
      )
    ).toMatchObject({ authorized: false });
  });
});

describe("Main internal command authorizer", () => {
  it.each(["short", "script"] as const)(
    "binds %s writing reads to the accepted prompt, session and work",
    (bookType) => {
      const scope = { bookType, bookId: BOOK_ID };
      const command = CommandEnvelopeSchema.parse(
        createEnvelope(
          "catalog.readWritingWorkspace",
          { ...scope, query: { mode: "index" } },
          {
            id: "writing-read",
            context: {
              runId: RUN_ID,
              sessionId: SESSION_ID,
              resourceId: BOOK_ID
            }
          }
        )
      );
      const authorized = acceptedRun({ writingScope: scope });
      expect(
        authorizeMainInternalCommand(authorizationContext(command), authorized)
      ).toBe(true);
      for (const runs of [
        acceptedRun(),
        acceptedRun({ accepted: false, writingScope: scope }),
        acceptedRun({ writingScope: { ...scope, bookId: "other" } }),
        acceptedRun({ sessionId: "other", writingScope: scope }),
        acceptedRun({
          writingScope: {
            ...scope,
            bookType: bookType === "short" ? "script" : "short"
          }
        })
      ]) {
        expect(
          authorizeMainInternalCommand(authorizationContext(command), runs)
        ).toMatchObject({ authorized: false });
      }
      expect(
        authorizeMainInternalCommand(
          authorizationContext(command, { parentRequestId: "different" }),
          authorized
        )
      ).toMatchObject({ authorized: false });
    }
  );

  it("allows only the three long queries for the exact accepted run binding", () => {
    expect(AGENT_CORE_LONG_QUERY_COMMANDS).toEqual([
      "long.getWorkspaceIndex",
      "long.readDocument",
      "long.search"
    ]);
    for (const type of AGENT_CORE_LONG_QUERY_COMMANDS) {
      expect(
        authorizeMainInternalCommand(
          authorizationContext(queryCommand(type)),
          acceptedRun()
        )
      ).toBe(true);
    }
  });

  it.each([
    {
      name: "unknown run",
      command: queryCommand("long.getWorkspaceIndex", {
        runId: "run-other"
      }),
      runs: acceptedRun(),
      code: "main.run_not_accepted"
    },
    {
      name: "unaccepted run",
      command: queryCommand("long.getWorkspaceIndex"),
      runs: acceptedRun({ accepted: false }),
      code: "main.run_not_accepted"
    },
    {
      name: "non-long run",
      command: queryCommand("long.getWorkspaceIndex"),
      runs: new Map([
        [
          RUN_ID,
          {
            sessionId: SESSION_ID,
            promptRequestId: PROMPT_REQUEST_ID,
            accepted: true
          }
        ]
      ]),
      code: "main.run_not_long_form"
    },
    {
      name: "session mismatch",
      command: queryCommand("long.getWorkspaceIndex", {
        sessionId: "session-other"
      }),
      runs: acceptedRun(),
      code: "main.session_mismatch"
    },
    {
      name: "resource mismatch",
      command: queryCommand("long.getWorkspaceIndex", {
        resourceId: "longbook_other"
      }),
      runs: acceptedRun(),
      code: "main.resource_mismatch"
    },
    {
      name: "payload book mismatch",
      command: queryCommand("long.getWorkspaceIndex", {
        bookId: "longbook_other"
      }),
      runs: acceptedRun(),
      code: "main.book_mismatch"
    }
  ])("rejects $name", ({ command, runs, code }) => {
    expect(
      authorizeMainInternalCommand(authorizationContext(command), runs)
    ).toMatchObject({
      authorized: false,
      code
    });
  });

  it("rejects commands detached from the accepted prompt request", () => {
    expect(
      authorizeMainInternalCommand(
        authorizationContext(queryCommand("long.search"), {
          parentRequestId: "command-other-prompt"
        }),
        acceptedRun()
      )
    ).toMatchObject({
      authorized: false,
      code: "main.parent_request_mismatch"
    });
  });

  it("rejects non-Agent routes and long mutation commands defensively", () => {
    expect(
      authorizeMainInternalCommand(
        authorizationContext(queryCommand("long.search"), {
          source: "tool"
        }),
        acceptedRun()
      )
    ).toMatchObject({
      authorized: false,
      code: "main.invalid_bridge_route"
    });

    const write = CommandEnvelopeSchema.parse(
      createEnvelope(
        "long.writeDocument",
        {
          bookId: BOOK_ID,
          fileId: "file_world_rules:content",
          content: "不得直写"
        },
        {
          id: "long-write-forbidden",
          context: {
            sessionId: SESSION_ID,
            runId: RUN_ID,
            resourceId: BOOK_ID
          }
        }
      )
    );
    expect(
      authorizeMainInternalCommand(authorizationContext(write), acceptedRun())
    ).toMatchObject({
      authorized: false,
      code: "main.command_not_long_query"
    });
  });
});

describe("domain library agent read authorization", () => {
  const command = CommandEnvelopeSchema.parse(
    createEnvelope(
      "catalog.readLibraryAgentLibrary",
      {
        domain: "material",
        libraryId: "other-library"
      },
      { id: "domain-query", context: { sessionId: SESSION_ID, runId: RUN_ID } }
    )
  );
  it("accepts only the accepted matching domain, session and parent prompt", () => {
    const runs = acceptedRun({ libraryAgentScope: { domain: "material" } });
    expect(
      authorizeMainInternalCommand(authorizationContext(command), runs)
    ).toBe(true);
    for (const overrides of [
      { accepted: false },
      { libraryAgentScope: { domain: "skill" as const } },
      { sessionId: "other" },
      {}
    ]) {
      expect(
        authorizeMainInternalCommand(
          authorizationContext(command),
          acceptedRun(overrides)
        )
      ).toMatchObject({ authorized: false });
    }
    expect(
      authorizeMainInternalCommand(
        authorizationContext(command, { parentRequestId: "other" }),
        runs
      )
    ).toMatchObject({ authorized: false });
  });
});

describe("library structure preview authorization", () => {
  const preview = () =>
    CommandEnvelopeSchema.parse(
      createEnvelope(
        "catalog.previewLibraryStructure",
        {
          domain: "material",
          requestId: "organize",
          operations: [
            { action: "rename-library", id: "library", title: "新名称" }
          ]
        },
        {
          id: "preview-test",
          context: { runId: RUN_ID, sessionId: SESSION_ID }
        }
      )
    );
  it("permits previews only for the accepted domain and prompt", () => {
    expect(
      authorizeMainInternalCommand(
        authorizationContext(preview()),
        acceptedRun({ libraryAgentScope: { domain: "material" } })
      )
    ).toBe(true);
    for (const runs of [
      acceptedRun(),
      acceptedRun({ libraryAgentScope: { domain: "skill" } }),
      acceptedRun({
        libraryAgentScope: { domain: "material" },
        accepted: false
      })
    ]) {
      expect(
        authorizeMainInternalCommand(authorizationContext(preview()), runs)
      ).toMatchObject({ authorized: false });
    }
    expect(
      authorizeMainInternalCommand(
        authorizationContext(preview(), { parentRequestId: "other" }),
        acceptedRun({ libraryAgentScope: { domain: "material" } })
      )
    ).toMatchObject({ authorized: false });
  });
  it("never permits the agent bridge to apply a plan", () => {
    const command = preview();
    const apply = CommandEnvelopeSchema.parse({
      ...command,
      type: "catalog.applyLibraryStructure",
      payload: {
        ...command.payload,
        baseVersion: "a".repeat(64),
        summary: "改名"
      }
    });
    expect(
      authorizeMainInternalCommand(
        authorizationContext(apply),
        acceptedRun({ libraryAgentScope: { domain: "material" } })
      )
    ).toMatchObject({ authorized: false });
  });
});

it("binds full team result reads to the accepted session and creating prompt", () => {
  const command = createEnvelope(
    "rendererState.history.teamResult",
    { sessionId: SESSION_ID, resultId: "child", offset: 0, limit: 8000 },
    {
      id: "team-result-query",
      context: { runId: RUN_ID, sessionId: SESSION_ID }
    }
  );
  expect(
    authorizeMainInternalCommand(authorizationContext(command), acceptedRun())
  ).toBe(true);
  for (const runs of [
    new Map<string, MainInternalCommandActiveRun>(),
    acceptedRun({ accepted: false }),
    acceptedRun({ sessionId: "other" })
  ])
    expect(
      authorizeMainInternalCommand(authorizationContext(command), runs)
    ).toMatchObject({ authorized: false });
  expect(
    authorizeMainInternalCommand(
      authorizationContext(command, { parentRequestId: "wrong" }),
      acceptedRun()
    )
  ).toMatchObject({ authorized: false });
  const crossSession = {
    ...command,
    payload: { ...command.payload, sessionId: "other" }
  };
  expect(
    authorizeMainInternalCommand(
      authorizationContext(crossSession),
      acceptedRun()
    )
  ).toMatchObject({ authorized: false });
});

describe("native book plot-fusion cold-read bridge", () => {
  const fusionBook = {
    projectType: "short" as const,
    projectId: "short_fusion"
  };
  const coldReadCommand = () =>
    CommandEnvelopeSchema.parse(
      createEnvelope(
        "bookPlotFusion.readRunSourceBlock",
        { blockId: "block_fusion" },
        {
          id: "cold-read-fusion",
          context: {
            sessionId: SESSION_ID,
            runId: RUN_ID,
            resourceId: fusionBook.projectId
          }
        }
      )
    );

  it("allows cold reads only for the accepted run's matching fusion book", () => {
    const runs = acceptedRun({ bookPlotFusionBook: fusionBook });
    expect(
      authorizeMainInternalCommand(
        authorizationContext(coldReadCommand()),
        runs
      )
    ).toEqual(true);
  });

  it("rejects a different project id even if the block id is valid elsewhere", () => {
    const runs = acceptedRun({ bookPlotFusionBook: fusionBook });
    const mismatched = CommandEnvelopeSchema.parse(
      createEnvelope(
        "bookPlotFusion.readRunSourceBlock",
        { blockId: "block_fusion" },
        {
          id: "cold-read-fusion-other-book",
          context: {
            sessionId: SESSION_ID,
            runId: RUN_ID,
            resourceId: "another_book"
          }
        }
      )
    );
    expect(
      authorizeMainInternalCommand(authorizationContext(mismatched), runs)
    ).toMatchObject({
      authorized: false,
      code: "main.fusion_source_read_not_authorized"
    });
  });
});
