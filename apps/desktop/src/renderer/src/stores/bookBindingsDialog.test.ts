import { afterEach, describe, expect, it, vi } from "vitest";
import {
  bookBindingsTarget,
  type BookBindingsTarget
} from "./bookBindingsDialog";
afterEach(() => {
  bookBindingsTarget.value = null;
});
describe("book binding target identity", () => {
  it.each(["short", "script", "long"] as const)(
    "retains the exact %s target for asynchronous save guards",
    (workspaceType) => {
      const target: BookBindingsTarget = {
        bookId: "book",
        title: "Title",
        workspaceType,
        initialSkills: {
          general: ["cloud:chosen"],
          plot: [],
          style: [],
          other: []
        },
        initialMaterials: {
          character: [],
          gimmick: [],
          plot: [],
          draft: [],
          other: []
        },
        saveLibraries: vi.fn(),
        close: vi.fn()
      };
      bookBindingsTarget.value = target;
      expect(bookBindingsTarget.value).toBe(target);
      const replacement = { ...target, bookId: "next" };
      bookBindingsTarget.value = replacement;
      expect(bookBindingsTarget.value).not.toBe(target);
      expect(target.initialSkills.general).toEqual(["cloud:chosen"]);
    }
  );
});
