// @vitest-environment deepwrite-renderer
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BookPlotFusionApi } from "@maomaoxiezuo/contracts/renderer";
import LegacyPlotFusionSessions from "./LegacyPlotFusionSessions.vue";
import {
  activate,
  bindingText,
  renderBindings
} from "../../components/bookBindings.test-support";

afterEach(() => vi.unstubAllGlobals());

describe("LegacyPlotFusionSessions", () => {
  it("migrates the selected read-only session into the chosen creation type", async () => {
    const migrated = {
      book: { projectType: "script" as const, projectId: "new-script" },
      title: "旧会话",
      state: {
        version: 1 as const,
        revision: 1,
        includeRawText: true,
        blockedNames: [],
        mainSourceOverrides: [],
        cacheRetention: "long" as const,
        blocks: {},
        tree: [],
        legacyDrafts: [],
        activeLegacyDraftId: null,
        legacySourceSessionId: "legacy-1",
        updatedAt: "2026-12-22T00:00:00.000Z"
      }
    };
    const migrateLegacySession = vi.fn(async () => migrated);
    vi.stubGlobal("window", {
      maomaoxiezuo: {
        bookPlotFusion: {
          listLegacySessions: vi.fn(async () => ({
            sessions: [
              {
                sessionId: "legacy-1",
                title: "旧会话",
                createdAt: "2026-12-22T00:00:00.000Z",
                updatedAt: "2026-12-22T00:00:00.000Z",
                turnCount: 2,
                blockCount: 1,
                cacheRetention: "long" as const
              }
            ]
          })),
          migrateLegacySession
        } satisfies Partial<BookPlotFusionApi>
      }
    });
    const onMigrated = vi.fn();
    const view = renderBindings(LegacyPlotFusionSessions, {
      open: true,
      projectType: "script",
      genre: "悬疑",
      onMigrated
    });
    await vi.waitFor(() => {
      expect(
        view.nodes().some((node) => bindingText(node).includes("导入历史"))
      ).toBe(true);
    });
    const toggle = view
      .nodes()
      .find(
        (node) =>
          node.tag === "button" && bindingText(node).includes("导入历史")
      );
    expect(toggle).toBeDefined();
    await activate(toggle!);
    await vi.waitFor(() => {
      expect(
        view.nodes().some((node) => bindingText(node).includes("旧会话"))
      ).toBe(true);
    });
    const session = view
      .nodes()
      .find(
        (node) => node.tag === "button" && bindingText(node).includes("旧会话")
      );
    expect(session).toBeDefined();
    await activate(session!);
    expect(migrateLegacySession).toHaveBeenCalledWith({
      sessionId: "legacy-1",
      projectType: "script",
      title: "旧会话",
      genre: "悬疑"
    });
    expect(onMigrated).toHaveBeenCalledWith(migrated.book);
    view.app.unmount();
  });
});
