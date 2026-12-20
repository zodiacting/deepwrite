/**
 * Some Gemini relays only cache request prefixes after a tool interaction.
 * Keep a stable synthetic interaction at the end of the shared prefix so each
 * turn presents the same cacheable context before its task-specific content.
 */
export const GEMINI_CACHE_ANCHOR_ID = "call_maomao_context_anchor";

const ANCHOR_TOOL_PREFERENCES = [
  "read",
  "list",
  "search",
  "library_read",
  "read_team_result"
] as const;

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function toolName(value: unknown): string | undefined {
  const name = record(record(value)?.function)?.name;
  return typeof name === "string" && name.length > 0 ? name : undefined;
}

export function withGeminiCacheAnchor(payload: unknown): unknown {
  const request = record(payload);
  if (
    !request ||
    !Array.isArray(request.messages) ||
    !Array.isArray(request.tools) ||
    request.tools.length === 0
  ) {
    return payload;
  }

  const messages = request.messages;
  if (
    messages.some((value) => {
      const message = record(value);
      return (
        message?.role === "assistant" &&
        Array.isArray(message.tool_calls) &&
        message.tool_calls.some(
          (call) => record(call)?.id === GEMINI_CACHE_ANCHOR_ID
        )
      );
    })
  ) {
    return payload;
  }

  let firstUserIndex = -1;
  for (let index = 0; index < messages.length; index++) {
    const role = record(messages[index])?.role;
    if (role === "system" || role === "developer") continue;
    if (role !== "user") return payload;
    firstUserIndex = index;
    break;
  }
  if (firstUserIndex < 0) return payload;

  let userSegmentEnd = firstUserIndex + 1;
  while (record(messages[userSegmentEnd])?.role === "user") {
    userSegmentEnd++;
  }

  const insertionIndex =
    userSegmentEnd - firstUserIndex >= 2
      ? userSegmentEnd - 1
      : firstUserIndex + 1;

  const availableToolNames = request.tools
    .map(toolName)
    .filter((name): name is string => name !== undefined);
  const anchorToolName =
    ANCHOR_TOOL_PREFERENCES.find((name) => availableToolNames.includes(name)) ??
    toolName(request.tools[0]);
  if (!anchorToolName) return payload;

  const anchorMessages = [
    {
      role: "assistant",
      content: null,
      tool_calls: [
        {
          id: GEMINI_CACHE_ANCHOR_ID,
          type: "function",
          function: { name: anchorToolName, arguments: "{}" },
          extra_content: {
            google: { thought_signature: "skip_thought_signature_validator" }
          }
        }
      ]
    },
    {
      role: "tool",
      tool_call_id: GEMINI_CACHE_ANCHOR_ID,
      name: anchorToolName,
      content: "上文为本次会话的固定上下文，已完整载入。"
    }
  ];

  const first = record(messages[firstUserIndex]);
  const parts = first?.content;
  const head = Array.isArray(parts) ? record(parts[0]) : undefined;
  if (
    first &&
    Array.isArray(parts) &&
    parts.length > 1 &&
    head?.type === "text" &&
    typeof head.text === "string" &&
    /^\s*<fusion_source_corpus(?=[\s>])/u.test(head.text) &&
    parts.slice(1).every((part) => {
      const block = record(part);
      return (
        (block?.type === "text" && typeof block.text === "string") ||
        block?.type === "image_url"
      );
    })
  ) {
    return {
      ...request,
      messages: [
        ...messages.slice(0, firstUserIndex),
        { ...first, content: [head] },
        ...anchorMessages,
        { ...first, content: parts.slice(1) },
        ...messages.slice(firstUserIndex + 1)
      ]
    };
  }

  return {
    ...request,
    messages: [
      ...messages.slice(0, insertionIndex),
      ...anchorMessages,
      ...messages.slice(insertionIndex)
    ]
  };
}
