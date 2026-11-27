import { describe, expect, it, vi } from "vitest";
import type { MaomaoxiezuoApi } from "@maomaoxiezuo/contracts";
import {
  action,
  createHarness,
  libraryNode,
  materialLibrary
} from "./useCatalogLibraryTransactionsCoordinator.test-support";

describe("catalog export entry points", () => {
  it.each(["export-library", "export-group"] as const)(
    "routes the existing %s menu action into confirmation before file picking",
    async (menuAction) => {
      const exportPackage = vi.fn().mockResolvedValue({ status: "cancelled" });
      const harness = createHarness({
        materials: [materialLibrary("material-1", "plot")],
        libraryPackageApi: {
          exportPackage
        } as unknown as MaomaoxiezuoApi["libraryPackage"]
      });
      harness.coordinator.handleResourceNodeAction(
        action(
          "material",
          menuAction,
          libraryNode("material-1", "material", { groupId: "group-1" })
        )
      );
      const flow = harness.coordinator.libraryPackage;
      expect(flow.exportDialog.value).toMatchObject({
        domain: "material",
        target: {
          type: menuAction === "export-group" ? "group" : "library",
          id: menuAction === "export-group" ? "group-1" : "material-1"
        }
      });
      expect(exportPackage).not.toHaveBeenCalled();
      expect(harness.prepareProjectsForDuplicate).not.toHaveBeenCalled();
      await flow.submitExport();
      expect(harness.prepareProjectsForDuplicate).toHaveBeenCalledWith(
        expect.any(Set),
        "export"
      );
      expect(exportPackage).toHaveBeenCalledOnce();
      expect(flow.exportDialog.value).not.toBeNull();
    }
  );
  it("rejects a skill export action at the catalog entry point", () => {
    const exportPackage = vi.fn();
    const harness = createHarness({
      libraryPackageApi: {
        exportPackage
      } as unknown as MaomaoxiezuoApi["libraryPackage"]
    });
    harness.coordinator.handleResourceNodeAction(
      action("skill", "export-library", libraryNode("cloud:method", "skill"))
    );
    expect(harness.coordinator.libraryPackage.exportDialog.value).toBeNull();
    expect(exportPackage).not.toHaveBeenCalled();
    expect(harness.prepareProjectsForDuplicate).not.toHaveBeenCalled();
  });
});
