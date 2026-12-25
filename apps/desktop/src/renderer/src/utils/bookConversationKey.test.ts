import { describe, expect, it } from "vitest";
import {
  canonicalBookConversationKey,
  conversationHistoryOwnerKey,
  longBookConversationKey,
  roleConversationKey
} from "./bookConversationKey";

describe("role conversation keys", () => {
  it("keeps roles as separate runtimes under one durable book history owner", () => {
    const base = longBookConversationKey("book one");
    const planning = roleConversationKey(base, "planning");
    const drafting = roleConversationKey(base, "drafting");

    expect(planning).not.toBe(drafting);
    expect(conversationHistoryOwnerKey(planning)).toBe(base);
    expect(conversationHistoryOwnerKey(drafting)).toBe(base);
    expect(
      canonicalBookConversationKey(planning, "long:book one:planning")
    ).toBe(planning);
    expect(
      canonicalBookConversationKey(drafting, "long:book one:drafting")
    ).toBe(drafting);
  });
});
