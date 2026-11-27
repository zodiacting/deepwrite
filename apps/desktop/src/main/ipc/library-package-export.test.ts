import type { BrowserWindow } from "electron";
import { describe, expect, it, vi } from "vitest";
import { CommandEnvelopeSchema, createEnvelope } from "@maomaoxiezuo/contracts";
import { ImportPreviewRegistry } from "../import-preview-registry";
import {
  handleLibraryPackageCommands,
  type LibraryPackageCommandContext,
  type LibraryPackagePreviewSource
} from "./library-package-commands";

vi.mock("electron", () => ({}));
function harness() {
  const requestCommand = vi.fn();
  const showOpenDialog = vi.fn();
  const ctx: LibraryPackageCommandContext = {
    supervisor: { requestCommand },
    dialog: { showOpenDialog },
    window: {} as BrowserWindow,
    documentsPath: "/export",
    appVersion: "0.0.0-test",
    webContentsId: 1,
    previews: new ImportPreviewRegistry<LibraryPackagePreviewSource>({
      idPrefix: "test",
      expiredMessage: "expired",
      ttlMs: 1000,
      now: () => 0
    }),
    requireSelectedWorkspaceDirectory: vi.fn(async () => null)
  };
  return { ctx, requestCommand, showOpenDialog };
}
function command(
  domain: "skill" | "material",
  type: "library" | "group",
  id: string
) {
  return CommandEnvelopeSchema.parse(
    createEnvelope(
      "catalog.exportLibraryPackage",
      { domain, target: { type, id } },
      { id: "export-test" }
    )
  );
}
describe("Main library export boundary", () => {
  it.each([
    ["skill", "library", "cloud:method"],
    ["skill", "group", "skill-group"],
    ["skill", "library", "legacy-local-skill"],
    ["material", "library", "cloud:method"],
    ["material", "group", "cloud:group"]
  ] as const)(
    "rejects %s %s %s before Core reads or file picking",
    async (domain, type, id) => {
      const { ctx, requestCommand, showOpenDialog } = harness();
      const result = await handleLibraryPackageCommands(
        ctx,
        command(domain, type, id)
      );
      expect(result).toMatchObject({
        status: "rejected",
        requestId: "export-test",
        error: { message: "云端技能仅供授权调用，不支持导出。" }
      });
      expect(requestCommand).not.toHaveBeenCalled();
      expect(showOpenDialog).not.toHaveBeenCalled();
    }
  );
  it("keeps material export on the existing Core source and handles cancelled picking", async () => {
    const { ctx, requestCommand, showOpenDialog } = harness();
    requestCommand.mockResolvedValue({
      status: "accepted",
      requestId: "export-test-core",
      payload: {
        domain: "material",
        groupTitle: null,
        members: [{ slot: null, library: null }]
      }
    });
    showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] });
    expect(
      await handleLibraryPackageCommands(
        ctx,
        command("material", "library", "material-1")
      )
    ).toMatchObject({ status: "accepted", payload: { status: "cancelled" } });
    expect(requestCommand).toHaveBeenCalledWith(
      "core",
      expect.objectContaining({
        type: "catalog.readLibraryPackageSource",
        payload: {
          domain: "material",
          target: { type: "library", id: "material-1" }
        }
      }),
      0
    );
    expect(showOpenDialog).toHaveBeenCalledOnce();
  });
});
