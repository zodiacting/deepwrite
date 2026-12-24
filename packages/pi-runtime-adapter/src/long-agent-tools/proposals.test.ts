import { describe, expect, it } from "vitest";
import { LONG_BOOK_LINE_FILE_ID } from "@maomaoxiezuo/contracts";
import { fusionTargetsForBatch, type LongFileChangeInput } from "./proposals";

describe("long fusion proposal target identity", () => {
  it("links outline proposals to the canonical long-book id", () => {
    const change = {
      file: { id: LONG_BOOK_LINE_FILE_ID }
    } as LongFileChangeInput;
    expect(fusionTargetsForBatch("longbook_current", [], [change])).toEqual([
      { kind: "long_outline", targetId: "longbook_current" }
    ]);
  });
});
