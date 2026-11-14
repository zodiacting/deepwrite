import { describe, expect, it } from "vitest";
import { EXTERNAL_CONTROL_TOOLS, findExternalControlTool } from "./tools";

describe("毛毛写作 MCP capabilities", () => {
  it("exposes local reads and delegated runs without direct mutation tools", () => {
    expect(EXTERNAL_CONTROL_TOOLS.map(({ name }) => name)).toEqual([
      "get_app_status",
      "list_works",
      "get_work",
      "read_document",
      "search_text",
      "list_libraries",
      "get_library",
      "read_entry",
      "open_in_app",
      "run_agent",
      "get_agent_run",
      "answer_agent_question",
      "stop_agent_run"
    ]);
    for (const name of [
      "write_document",
      "write_entry",
      "manage_document",
      "manage_work",
      "manage_entry",
      "manage_library",
      "save_agent_team",
      "manage_agent_team",
      "restore_trash_item"
    ]) {
      expect(findExternalControlTool(name)).toBeUndefined();
    }
  });

  it("marks delegation as consequential and reports the review boundary", () => {
    const run = findExternalControlTool("run_agent");
    expect(run?.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: true
    });
    expect(run?.description).toContain("current approval settings");
    expect(run?.description).toContain("waiting_for_user");
  });
});
