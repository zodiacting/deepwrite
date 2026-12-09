import type { AgentTool } from "@earendil-works/pi-agent-core";
import {
  allowedWritingSkill,
  isStyleSample,
  stripStyleAnchorContext,
  type WritingContextRole
} from "./writing-context-policy";

function filterMaterialCatalogText(text: string): string {
  return text
    .split(/(?=^- .+(?:[（(]id=))/mu)
    .filter((block) => {
      if (!block.startsWith("- ")) return true;
      const title = block
        .split("\n")[0]!
        .replace(/(?:\s*\[[^\]]+\])?[（(]id=.*$/u, "")
        .slice(2);
      const name = /^ {2}(?:名称：|Name: )([^\n]*)/mu.exec(block)?.[1];
      return !isStyleSample({ title, ...(name ? { metadata: { name } } : {}) });
    })
    .join("");
}

/** Final output boundary, including legacy factories that ignore the role argument. */
export function scopedWritingTools(
  tools: AgentTool[],
  role: WritingContextRole
): AgentTool[] {
  return tools.map((tool): AgentTool => {
    if (
      !["load_skill", "query_linked_material_entries", "read"].includes(
        tool.name
      )
    )
      return tool;
    return {
      ...tool,
      execute: async (id, args, signal, onUpdate) => {
        const name = (args as { name?: string }).name ?? "";
        const denied = () => ({
          content: [
            {
              type: "text" as const,
              text: "当前角色不可读取样章或文风锚点，请使用本书事实与本岗位工艺卡。"
            }
          ],
          details: { kind: "none" }
        });
        if (
          tool.name === "load_skill" &&
          !allowedWritingSkill({ id: name, title: name }, role)
        )
          return denied();
        const result = await tool.execute(
          id,
          args,
          signal,
          role === "planning" || role === "review" ? undefined : onUpdate
        );
        const text = result.content
          .filter((part) => part.type === "text")
          .map((part) => part.text)
          .join("\n");
        if (
          tool.name === "load_skill" &&
          !allowedWritingSkill(
            { id: name, title: text.split("\n")[0] ?? "" },
            role
          )
        )
          return denied();
        if (
          (role === "planning" || role === "review") &&
          ["query_linked_material_entries", "load_skill"].includes(tool.name) &&
          isStyleSample({
            title:
              tool.name === "load_skill"
                ? (text.split("\n")[0] ?? "")
                : (/^【([^】\n]+)】/mu.exec(text)?.[1] ?? "")
          })
        )
          return denied();
        if (role !== "planning" && role !== "review") return result;
        return {
          ...result,
          content: result.content.map((part) =>
            part.type === "text"
              ? {
                  ...part,
                  text: stripStyleAnchorContext(
                    tool.name === "query_linked_material_entries"
                      ? filterMaterialCatalogText(part.text)
                      : part.text
                  )
                }
              : part
          )
        };
      }
    };
  });
}
