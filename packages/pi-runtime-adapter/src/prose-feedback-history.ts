/** Remove machine-generated shape receipts from model history, never from saved chats. */
export function withoutProseFeedback(text: string): string {
  return text
    .split("\n")
    .filter(
      (line) =>
        !/^\s*(?:【(?:程序实测排版几何|AI句式告警|硬指标机检)】|\[(?:Measured Prose Geometry|AI Prose Signal Warnings)\])/u.test(
          line
        )
    )
    .join("\n");
}
