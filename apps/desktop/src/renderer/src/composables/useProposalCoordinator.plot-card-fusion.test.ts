import {
  createEnvelope,
  createShortWorkspaceContentRevision,
  type Book,
  type BookPlotFusionState,
  type MaomaoxiezuoApi,
  type WorkspaceEditorMutationEventEnvelope
} from "@maomaoxiezuo/contracts";
import { describe, expect, it, vi } from "vitest";
import type { WorkspaceDocument } from "../types/workspace";
import {
  BOOK_ID,
  NOW,
  RUN_ID,
  SESSION_ID,
  createFixture
} from "./useProposalCoordinator.short-script.test-support";
import type { ProposalCoordinatorContext } from "./useProposalCoordinator";

const INITIAL_CARD_CONTENT = "雨夜里寄来一封没有署名的信。";
const ITEM_ID = "plot-card-from-agent";

function fusionState(): BookPlotFusionState {
  return {
    version: 1,
    revision: 2,
    includeRawText: true,
    blockedNames: [],
    mainSourceOverrides: [],
    cacheRetention: "long",
    blocks: {
      block_one: {
        blockId: "block_one",
        sourceRef: {
          kind: "paste",
          pasteId: "paste_one",
          title: "参考材料",
          chapterLabel: "第一章",
          text: "一封匿名来信改变了主角的选择。"
        },
        title: "匿名来信",
        summary: "来信推动人物改变行动。",
        charCount: 18,
        estimatedTokens: 18
      }
    },
    tree: [
      {
        nodeId: "fusion-node-one",
        blockId: "block_one",
        parentId: null,
        order: 0,
        relation: "sequence",
        enabled: true,
        rawTextOverride: "inherit",
        styleAnchor: false,
        instruction: "借用选择压力，不沿用人名或句子。",
        targetLinks: []
      }
    ],
    legacyDrafts: [],
    activeLegacyDraftId: null,
    updatedAt: NOW
  };
}

function creationEvent(
  bookType: "short" | "script",
  second: number
): WorkspaceEditorMutationEventEnvelope {
  const title = bookType === "short" ? "短篇剧情卡" : "剧本剧情卡";
  return createEnvelope(
    "workspace.editor_mutation",
    {
      sessionId: SESSION_ID,
      runId: RUN_ID,
      toolCallId: `plot-card-tool-${bookType}`,
      workspaceId: BOOK_ID,
      stageId: "plot_design",
      text: INITIAL_CARD_CONTENT,
      mutationTarget: {
        kind: "plot-card-structure",
        mutation: {
          type: "createItem",
          title,
          provisionalItemId: ITEM_ID,
          initialContent: INITIAL_CARD_CONTENT
        }
      },
      baseRevision: createShortWorkspaceContentRevision(
        JSON.stringify({ format: "list", items: [] })
      ),
      summary: "创建并保存独立剧情卡",
      fusionBook: { projectType: bookType, projectId: BOOK_ID },
      fusionSourceNodeIds: ["fusion-node-one"],
      fusionTargetLinks: [{ kind: "catalog_plot_card", targetId: ITEM_ID }],
      runtime: {
        provider: "example-provider",
        model: "example-model",
        mode: "provider"
      }
    },
    {
      id: `plot-card-event-${bookType}-${second}`,
      timestamp: `2026-08-30T00:00:0${second}.000Z`,
      context: { sessionId: SESSION_ID, runId: RUN_ID, resourceId: BOOK_ID }
    }
  );
}

function createdDocument(bookType: "short" | "script"): WorkspaceDocument {
  return {
    id: ITEM_ID,
    domain: "creation",
    title: bookType === "short" ? "短篇剧情卡" : "剧本剧情卡",
    eyebrow: "剧情设计",
    path: ["剧情设计", bookType === "short" ? "短篇剧情卡" : "剧本剧情卡"],
    content: INITIAL_CARD_CONTENT,
    workspaceId: BOOK_ID,
    workspaceType: bookType,
    workspaceTitle: "融梗作品",
    stageId: "plot_design",
    catalogDocumentId: ITEM_ID,
    catalogProjectRevision: 9,
    catalogContentLoaded: true
  };
}

describe.each(["short", "script"] as const)(
  "%s approved plot-card fusion back-links",
  (bookType) => {
    it.each(["request-approval", "auto-approve"] as const)(
      "writes the card and waits for Core readback before linking (%s)",
      async (approvalMode) => {
        const calls: string[] = [];
        const fusion = fusionState();
        let currentFusion = fusion;
        let currentBook: Book | undefined;
        const mutateBookPlotStructure = vi.fn(
          async (input: {
            bookId: string;
            baseProjectRevision: number;
            force: boolean;
            mutation: { type: "createItem"; title: string; itemId: string };
          }) => {
            calls.push("core-structure-write");
            const book = currentBook;
            if (!book || input.bookId !== BOOK_ID) {
              throw new Error("Missing test book");
            }
            const updated: Book = {
              ...book,
              plotStructure: {
                format: "list",
                items: [
                  {
                    id: input.mutation.itemId,
                    title: input.mutation.title,
                    order: 1
                  }
                ]
              },
              projectRevision: input.baseProjectRevision + 1,
              updatedAt: NOW
            };
            currentBook = updated;
            return updated;
          }
        );
        const getState = vi.fn(async () => {
          calls.push("fusion-state-read");
          return currentFusion;
        });
        const linkTargets = vi.fn(
          async (input: {
            expectedRevision: number;
            nodeId: string;
            links: BookPlotFusionState["tree"][number]["targetLinks"];
          }) => {
            calls.push("fusion-link-write");
            currentFusion = {
              ...currentFusion,
              revision: input.expectedRevision + 1,
              tree: currentFusion.tree.map((node) =>
                node.nodeId === input.nodeId
                  ? { ...node, targetLinks: input.links }
                  : node
              )
            };
            return currentFusion;
          }
        );
        let fixtureContext: ProposalCoordinatorContext | undefined;
        const fixture = createFixture(bookType, {
          approvalMode,
          holdFirstSave: false,
          configure(context) {
            fixtureContext = context;
            currentBook = context.catalog.catalogBook(BOOK_ID);
            context.catalog.catalogBook = (bookId) =>
              bookId === BOOK_ID ? currentBook : undefined;
            const baseApi = context.api();
            if (!baseApi) throw new Error("Missing API fixture");
            const saveDocument = vi.fn(async (input) => {
              calls.push("core-document-write");
              return baseApi.catalog.saveDocument(input);
            });
            context.api = () =>
              ({
                ...baseApi,
                catalog: {
                  ...baseApi.catalog,
                  saveDocument,
                  mutateBookPlotStructure
                },
                bookPlotFusion: { getState, linkTargets }
              }) as unknown as MaomaoxiezuoApi;
            context.catalog.loadSnapshot = vi.fn(async () => {
              calls.push("core-readback");
              context.editor.documents.value = [
                ...context.editor.documents.value,
                createdDocument(bookType)
              ];
            });
          }
        });

        await fixture.coordinator.stageAgentEditProposal(
          creationEvent(bookType, bookType === "short" ? 1 : 2)
        );
        if (approvalMode === "request-approval") {
          const proposal = fixture.conversation.listEditProposals(RUN_ID)[0];
          expect(proposal?.status).toBe("pending");
          expect(mutateBookPlotStructure).not.toHaveBeenCalled();
          expect(linkTargets).not.toHaveBeenCalled();
          await fixture.coordinator.reviewAgentEdit({
            runId: RUN_ID,
            proposalId: proposal!.id,
            decision: "accept"
          });
          await fixture.coordinator.drain();
        } else {
          await fixture.coordinator.drain();
        }

        const proposal = fixture.conversation.listEditProposals(RUN_ID)[0];
        expect(proposal).toMatchObject({ status: "accepted" });
        expect(mutateBookPlotStructure).toHaveBeenCalledWith({
          bookId: BOOK_ID,
          baseProjectRevision: 7,
          force: true,
          mutation: {
            type: "createItem",
            title: bookType === "short" ? "短篇剧情卡" : "剧本剧情卡",
            itemId: ITEM_ID
          }
        });
        expect(linkTargets).toHaveBeenCalledWith({
          book: { projectType: bookType, projectId: BOOK_ID },
          expectedRevision: 2,
          nodeId: "fusion-node-one",
          links: [
            {
              kind: "catalog_plot_card",
              targetId: ITEM_ID,
              relation: "source"
            }
          ]
        });
        expect(calls.indexOf("fusion-link-write")).toBeGreaterThan(
          calls.indexOf("core-document-write")
        );
        expect(calls.indexOf("fusion-link-write")).toBeGreaterThan(
          calls.indexOf("core-readback")
        );
        expect(fixtureContext?.editor.documents.value).toContainEqual(
          createdDocument(bookType)
        );
        expect(currentBook?.plotStructure).toMatchObject({
          format: "list",
          items: [{ id: ITEM_ID }]
        });
        expect(currentFusion.tree[0]?.targetLinks).toContainEqual({
          kind: "catalog_plot_card",
          targetId: ITEM_ID,
          relation: "source"
        });

        await fixture.coordinator.dispose();
      }
    );
  }
);
