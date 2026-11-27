import { describe, expect, it } from "vitest";
import type { ToolCall, ToolResultMessage } from "@earendil-works/pi-ai";
import { WORKSPACE_TOOL_COMPACTORS as compactors } from "./workspace-context-policy";
import { headTail } from "./kernel/context";

const call = (name: string, args = {}): ToolCall => ({
  type: "toolCall",
  id: "call",
  name,
  arguments: args
});
const result = (text: string, isError = false): ToolResultMessage => ({
  role: "toolResult",
  toolCallId: "call",
  toolName: "read",
  content: [{ type: "text", text }],
  isError,
  timestamp: 0
});

describe("workspace L1 compaction", () => {
  it("keeps reads through 2000 characters and stubs only larger successful results", () => {
    expect(
      compactors.read!.result!(result("x".repeat(2000)), call("read"))
    ).toBeUndefined();
    const stub = compactors.read!.result!(
      result("x".repeat(2001)),
      call("read", { id: "chapter_a", document: "body" })
    );
    expect(stub).toContain("chapter_a/body");
    expect(stub).toContain("重新读取");
    expect(
      compactors.read!.result!(result("x".repeat(2001), true), undefined)
    ).toBeUndefined();
  });
  it("keeps subagent handoffs through 6000 characters and retains 3500 head / 1500 tail above that", () => {
    const text = "a".repeat(3500) + "MIDDLE".repeat(200) + "z".repeat(1500);
    expect(
      compactors.spawn_subagent!.result!(result("x".repeat(6000)), undefined)
    ).toBeUndefined();
    expect(
      compactors.spawn_subagent!.result!(result("x".repeat(6001)), undefined)
    ).toBe(headTail("x".repeat(6001), 3500, 1500));
    expect(compactors.spawn_subagent!.result!(result(text), undefined)).toBe(
      headTail(text, 3500, 1500)
    );
  });
  it.each(["【技能：Craft card】", "[Skill: Craft card]"])(
    "preserves skill methods and tracks localized title %s",
    (heading) => {
      const output = result(heading + "\n" + "method".repeat(1000));
      expect(
        compactors.load_skill!.result!(output, call("load_skill"))
      ).toBeUndefined();
      expect(compactors.load_skill!.refs!(call("load_skill"), output)).toEqual({
        skills: ["Craft card"]
      });
    }
  );
  it("compacts material reads only above the read budget and records their identity", () => {
    const read = call("query_linked_material_entries", {
      mode: "read",
      entry_id: "material_a"
    });
    expect(
      compactors.query_linked_material_entries!.result!(
        result("m".repeat(2000)),
        read
      )
    ).toBeUndefined();
    expect(
      compactors.query_linked_material_entries!.result!(
        result("m".repeat(2001)),
        read
      )
    ).toContain("material_a");
    expect(
      compactors.query_linked_material_entries!.refs!(read, undefined)
    ).toEqual({ materials: ["material_a"] });
    expect(
      compactors.query_linked_material_entries!.result!(
        result("m".repeat(3000)),
        call("query_linked_material_entries", { mode: "list" })
      )
    ).toBeUndefined();
  });
});
