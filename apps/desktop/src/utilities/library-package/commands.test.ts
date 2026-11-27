import { describe, expect, it, vi } from "vitest";
import { CommandEnvelopeSchema, createEnvelope } from "@maomaoxiezuo/contracts";
import type { FolderCatalogStore } from "../folder-catalog-store";
import { withLibraryPackageCommands } from "./commands";

describe("Core library package export boundary", () => {
  it.each(["library", "group"] as const)(
    "rejects skill %s export before reading the catalog",
    async (type) => {
      const requireCatalog = vi.fn();
      const fallback = vi.fn();
      const command = CommandEnvelopeSchema.parse(
        createEnvelope(
          "catalog.readLibraryPackageSource",
          {
            domain: "skill",
            target: { type, id: "skill-source" }
          },
          { id: "export-test" }
        )
      );
      const result = await withLibraryPackageCommands(requireCatalog, fallback)(
        command,
        vi.fn()
      );
      expect(result).toMatchObject({
        status: "rejected",
        requestId: command.id,
        error: {
          code: "catalog.library_package_failed",
          message: "云端技能仅供授权调用，不支持导出。"
        }
      });
      expect(requireCatalog).not.toHaveBeenCalled();
      expect(fallback).not.toHaveBeenCalled();
    }
  );

  it("preserves material export through the catalog", async () => {
    const source = {
      domain: "material",
      groupTitle: null,
      members: [{ slot: null, library: null }]
    };
    const readLibraryPackageSource = vi.fn().mockResolvedValue(source);
    const requireCatalog = vi.fn(
      async () =>
        ({ readLibraryPackageSource }) as unknown as FolderCatalogStore
    );
    const command = CommandEnvelopeSchema.parse(
      createEnvelope(
        "catalog.readLibraryPackageSource",
        {
          domain: "material",
          target: { type: "library", id: "material-source" }
        },
        { id: "export-test" }
      )
    );
    const result = await withLibraryPackageCommands(requireCatalog, vi.fn())(
      command,
      vi.fn()
    );
    expect(result).toMatchObject({ status: "accepted", payload: source });
    expect(readLibraryPackageSource).toHaveBeenCalledWith(command.payload);
  });
});
