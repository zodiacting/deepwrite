import type { AgentTool } from "@earendil-works/pi-agent-core";
import { isGenreMethod, genreProseMethod } from "./genre-prose-method";
import {
  isProseVoiceReference,
  proseVoiceReference
} from "./prose-voice-reference";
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
  role: WritingContextRole,
  authorVoiceSelected = false,
  voiceQuery = ""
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
        if (
          tool.name === "load_skill" &&
          authorVoiceSelected &&
          isProseVoiceReference({ id: name, title: name })
        )
          return {
            content: [
              {
                type: "text",
                text: "已有作者选定文风，沿用本书样章，不叠加通用语流片段。"
              }
            ],
            details: { kind: "none" }
          };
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
          tool.name === "load_skill" || role === "planning" || role === "review"
            ? undefined
            : onUpdate
        );
        const text = result.content
          .filter((part) => part.type === "text")
          .map((part) => part.text)
          .join("\n");
        const firstLine = text.split("\n")[0] ?? "";
        const skillHeader = /^(?:【技能：|\[Skill:)/u.test(firstLine)
          ? firstLine
          : "";
        const skillBody = skillHeader
          ? text.slice(skillHeader.length).trimStart()
          : text;
        // Public event summaries use this header to hide private skill bodies.
        const scopedSkillResult = (body: string) => ({
          ...result,
          content: [
            {
              type: "text" as const,
              text: skillHeader ? `${skillHeader}\n\n${body}` : body
            }
          ]
        });
        if (
          tool.name === "load_skill" &&
          role === "drafting" &&
          isGenreMethod({ id: name, title: text.split("\n")[0] ?? "" })
        ) {
          const method = genreProseMethod(skillBody);
          return method ? scopedSkillResult(method) : denied();
        }
        if (
          tool.name === "load_skill" &&
          isProseVoiceReference({ id: name, title: text.split("\n")[0] ?? "" })
        ) {
          if (authorVoiceSelected || role !== "drafting") return denied();
          const voice = proseVoiceReference(skillBody, false, voiceQuery);
          if (!voice) return denied();
          return scopedSkillResult(voice);
        }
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
