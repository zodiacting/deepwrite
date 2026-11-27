import { describe, expect, it } from "vitest";
import * as catalog from "./catalog";
import * as mutations from "./catalog/mutations";

describe.each([catalog, mutations])("catalog reorder contracts", (schemas) => {
  const section = { bookId: "book-test", sectionId: "section-a" };

  it("accepts legacy direction and complete anchor requests", () => {
    for (const target of [
      { direction: "up" },
      { anchorSectionId: "section-b", position: "before" },
      { anchorSectionId: "section-b", position: "after" }
    ]) {
      expect(
        schemas.MoveDraftSectionInputSchema.safeParse({ ...section, ...target })
          .success
      ).toBe(true);
    }
  });

  it.each([
    {},
    { anchorSectionId: "section-b" },
    { position: "before" },
    { anchorSectionId: "section-a", position: "before" },
    { direction: "up", anchorSectionId: "section-b", position: "before" }
  ])("rejects incomplete or ambiguous targets %j", (target) => {
    expect(
      schemas.MoveDraftSectionInputSchema.safeParse({ ...section, ...target })
        .success
    ).toBe(false);
  });

  it("accepts plot and character anchor payloads without dropping the target", () => {
    const plot = {
      type: "reorder",
      stageId: "stage-a",
      anchorId: "stage-b",
      position: "after"
    };
    const character = {
      type: "reorderItem",
      itemId: "character-a",
      anchorId: "character-b",
      position: "before"
    };
    expect(schemas.PlotStructureMutationSchema.parse(plot)).toEqual(plot);
    expect(schemas.CharacterStructureMutationSchema.parse(character)).toEqual(
      character
    );
  });
});
