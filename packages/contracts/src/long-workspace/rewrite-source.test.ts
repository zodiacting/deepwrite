import { describe, expect, it } from "vitest";
import { LongRewriteSourceSchema } from "./rewrite-source";

describe("LongRewriteSourceSchema", () => {
  it("accepts a source and preserves legacy omission", () => {
    const source = LongRewriteSourceSchema.parse({
      packId: "pack-a",
      packTitle: "参考",
      linkedAt: "2026-12-21T00:00:00.000Z",
      blockStatuses: { b1: "pending" },
      blockNotes: {}
    });
    expect(source.packId).toBe("pack-a");
    expect(LongRewriteSourceSchema.partial().parse({}).packId).toBeUndefined();
  });
  it("rejects invalid status", () => {
    expect(() =>
      LongRewriteSourceSchema.parse({
        packId: "pack-a",
        packTitle: "参考",
        linkedAt: "2026-12-21T00:00:00.000Z",
        blockStatuses: { b1: "bad" },
        blockNotes: {}
      })
    ).toThrow();
  });
});
