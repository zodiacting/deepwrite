import { describe, expect, it } from "vitest";
import dialogSource from "./BookResourceDialog.vue?raw";
import shellSource from "../WorkspaceShell.vue?raw";
import layerSource from "./WorkspaceDialogLayer.vue?raw";

describe("BookResourceDialog management boundary", () => {
  it("keeps rename and removal in the management dialog and delegates bindings to the unified dialog", () => {
    expect(dialogSource).toContain(
      'mode: "rename" | "remove" | "delete" | null'
    );
    expect(dialogSource).not.toContain("BookCloudSkillBindings");
    expect(dialogSource).not.toContain("useBookResourceBindings");
    expect(layerSource).not.toContain("LongBookBindingsDialog");
    expect(shellSource).toContain("<BookBindingsDialog");
    expect(shellSource).toContain('@book-action="openUnifiedBookAction"');
    expect(shellSource).toContain(
      '@long-book-action="handleUnifiedLongBookAction"'
    );
  });
});
