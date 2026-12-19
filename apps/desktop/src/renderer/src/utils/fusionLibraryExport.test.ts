import { describe, expect, it, vi } from "vitest";
import { exportFusionLibrary } from "./fusionLibraryExport";
import type { ConversationExportApi } from "@maomaoxiezuo/contracts/renderer";

function api(canceled = false) {
  const values: string[] = [];
  const calls = {
    begin: vi.fn(
      async (_input: Parameters<ConversationExportApi["begin"]>[0]) =>
        canceled
          ? { canceled: true as const }
          : {
              canceled: false as const,
              token: "d381ec46-2396-4cd0-aad2-6392c03079bc"
            }
    ),
    append: vi.fn(async ({ text }: { text: string }) => {
      values.push(text);
      return { nextSeq: 1, bytes: new TextEncoder().encode(text).length };
    }),
    finish: vi.fn(async () => ({
      fileName: "private.json",
      bytes: new TextEncoder().encode(values.join("")).length
    })),
    cancel: vi.fn(async () => ({ canceled: true as const }))
  };
  return {
    calls: calls as unknown as ConversationExportApi,
    values,
    mocks: calls
  };
}
const snapshot = {
  version: 1 as const,
  personal: ["我的创意"],
  books: { longbook_private: ["只属于这本书"] }
};

describe("private creative library export", () => {
  it("exports only the selected shelf and omits account, work IDs and other notes", async () => {
    const mock = api();
    await exportFusionLibrary(
      mock.calls,
      snapshot,
      "book",
      "longbook_private",
      false
    );
    expect(JSON.parse(mock.values.join(""))).toEqual({
      format: "maomaoxiezuo.fusion-library",
      version: 1,
      scope: "book",
      notes: ["只属于这本书"]
    });
    expect(mock.values.join("")).not.toMatch(/longbook_private|我的创意/);
    expect(mock.mocks.begin.mock.calls[0]![0].suggestedName).toBe(
      "创意收藏-本书.json"
    );
    expect(mock.mocks.finish).toHaveBeenCalledTimes(1);
  });
  it("respects cancel and cleans up failed export sessions", async () => {
    const canceled = api(true);
    expect(
      await exportFusionLibrary(
        canceled.calls,
        snapshot,
        "personal",
        "longbook_private",
        true
      )
    ).toBeUndefined();
    expect(canceled.mocks.append).not.toHaveBeenCalled();
    const failed = api();
    failed.mocks.append.mockRejectedValueOnce(new Error("write failed"));
    await expect(
      exportFusionLibrary(
        failed.calls,
        snapshot,
        "personal",
        "longbook_private",
        true
      )
    ).rejects.toThrow();
    expect(failed.mocks.cancel).toHaveBeenCalledTimes(1);
  });
});
