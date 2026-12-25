import { createServer } from "node:http";

/** Disposable loopback provider: real tool calls, no account or paid model. */
export async function createScriptAdaptationSmokeModel() {
  if (process.env.MAOMAOXIEZUO_SMOKE !== "1")
    throw new Error("Adaptation smoke requires an isolated profile.");
  let requests = 0;
  let stateDrafts = 0;
  let sourceFileId = "",
    sectionId = "";
  const failures: string[] = [];
  const server = createServer(async (request, response) => {
    try {
      let raw = "";
      for await (const chunk of request) raw += chunk;
      const body = JSON.parse(raw) as {
        messages?: { role: string; content: unknown }[];
        tools?: { function: { name: string } }[];
      };
      // The separate continuity assistant is triggered by an accepted episode, not by
      // opening a script. Do not count its read-only draft as a writing turn.
      if (
        !body.tools?.length &&
        raw.includes("sourceRevision") &&
        raw.includes("chapterEndState")
      ) {
        const user = body.messages
          ?.filter((m) => m.role === "user")
          .at(-1)?.content;
        const text = Array.isArray(user)
          ? user.map((part) => part.text).join("")
          : String(user);
        const input = JSON.parse(text);
        if (
          input.workspaceType !== "script" ||
          !input.body?.includes("铜铃") ||
          !input.sourceRevision
        )
          throw new Error("Unexpected continuity source");
        const content = JSON.stringify({
          workspaceType: "script",
          workspaceId: input.workspaceId,
          sectionId: input.sectionId,
          sectionTitle: input.sectionTitle,
          sourceRevision: input.sourceRevision,
          chapterEndState: "剧集",
          handoff: "剧集",
          characterState: "少女听见铜铃。",
          foreshadowing: []
        });
        response.writeHead(200, { "content-type": "text/event-stream" });
        response.end(
          `data: ${JSON.stringify({ id: `state-${++stateDrafts}`, object: "chat.completion.chunk", created: 0, model: "adaptation-fixture", choices: [{ index: 0, delta: { content }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`
        );
        return;
      }
      const step = ++requests;
      if (
        step === 10 &&
        (!raw.includes("少女：你终于回来了。") ||
          !raw.includes("强化口语对白") ||
          raw.includes("这句先留在输入框不发送"))
      )
        throw new Error(
          "Polish must send the selection instead of the composer draft"
        );
      const bridge =
        step === 19
          ? "handoff_to_drafting"
          : step === 20
            ? "create"
            : step === 22
              ? "handoff_to_planning"
              : undefined;
      if (
        [20, 23].includes(step) &&
        (body.tools?.some((item) =>
          item.function.name.startsWith("handoff_to_")
        ) ||
          raw.includes("输入框不发送") ||
          raw.includes("留在正文输入框") ||
          !raw.includes("交接备注"))
      )
        throw new Error(`Cross-role context escaped at ${step}`);
      if (step === 23 && raw.includes("三集候选对白"))
        throw new Error("Declined manuscript entered planning");
      const tool =
        (step === 25 ? "read_fusion_source_block" : bridge) ??
        (step === 2 || step === 5 || step === 6
          ? "open_adaptation_workspace"
          : step === 3 || step === 7
            ? "read_adaptation_source"
            : step === 8
              ? "create"
              : [10, 13, 16].includes(step)
                ? "read"
                : [11, 14, 17].includes(step)
                  ? "edit"
                  : undefined);
      if (tool && !body.tools?.some((item) => item.function.name === tool))
        throw new Error(
          `Missing actual tool at step ${step}: ${tool}; offered ${body.tools?.map((item) => item.function.name).join(",")}`
        );
      if (
        step === 24 &&
        (!raw.includes("融梗成书方案") ||
          !raw.includes("先聊这两件事。") ||
          !raw.includes("甲书原文：去客栈讨债。") ||
          !raw.includes("乙书原文：找失踪的伙计。") ||
          !raw.includes("来源角色：主书") ||
          !raw.includes("来源角色：配书") ||
          raw.includes("保留我的正文草稿"))
      )
        throw new Error(
          "The edited novel plan did not carry exactly the intended context"
        );
      if (
        step === 25 &&
        (!raw.includes("讨债时发现欠条上有失踪伙计的签名") ||
          !raw.includes("用刚拖入的事件继续规划") ||
          !raw.includes("novel_ticket") ||
          !raw.includes("丙书原文：账簿里夹着半张船票。"))
      )
        throw new Error(
          "Newly dropped source missing in the same full-tree chat"
        );
      if (step === 26) {
        const result = JSON.stringify(
          body.messages?.filter((m) => m.role === "tool").at(-1)?.content ?? ""
        );
        if (
          !result.includes("novel_ticket") ||
          !result.includes("content_hash=") ||
          !result.includes("丙书原文：账簿里夹着半张船票。")
        )
          throw new Error(
            `Cold read did not return the verified new event: ${result.slice(0, 300)}`
          );
      }
      if (step > 26) throw new Error("Unexpected model call after handoff.");
      const args =
        step === 19
          ? { task: "根据铜铃线索写三集剧本正文，交作者看草稿。" }
          : step === 22
            ? { task: "仅讨论来客的动机，不执笔。" }
            : step === 20
              ? {
                  kind: "draft_section",
                  items: [2, 3, 4].map((n) => ({
                    title: `第${n}集 雨夜续篇`,
                    content: `${n}-1 内景 客栈 夜\n来客：三集候选对白${n}。`
                  })),
                  summary: "三集候选"
                }
              : step === 6
                ? {
                    reason: "作者已要求开写第一集",
                    writing_task:
                      "按已确认方案和原著写第一集《雨夜铜铃》，生成提案供我审阅。"
                  }
                : tool === "open_adaptation_workspace"
                  ? { reason: "进入关联剧本，等待作者命令" }
                  : step === 7
                    ? {
                        mode: "read",
                        id: sourceFileId,
                        offset: 0,
                        max_characters: 12000
                      }
                    : tool === "read_adaptation_source"
                      ? { mode: "plan", offset: 0, max_characters: 12000 }
                      : tool === "create"
                        ? {
                            kind: "draft_section",
                            meta: { title: "第1集 雨夜铜铃" },
                            content:
                              "1-1 外景 雨巷 夜\n△铜铃响了一声。\n少女：你终于回来了。",
                            summary: "第一集完整候选稿"
                          }
                        : tool === "read"
                          ? {
                              kind: "draft_section",
                              id: sectionId,
                              document: "body"
                            }
                          : {
                              kind: "draft_section",
                              id: sectionId,
                              document: "body",
                              replacements: [
                                {
                                  original_text:
                                    step === 17
                                      ? "少女：你终于回来了。\n△她把铜铃藏进袖口。"
                                      : "少女：你终于回来了。",
                                  new_text:
                                    step === 11
                                      ? "少女：这一稿应被拒绝。"
                                      : step === 14
                                        ? "少女：你终于回来了。\n△她握紧铜铃。"
                                        : "少女：你终于回来了。\n△她把铜铃藏进袖口。\n来客：我没有忘记约定。"
                                }
                              ],
                              summary: "按作者反馈修改第一集"
                            };
      const delta = tool
        ? {
            tool_calls: [
              {
                index: 0,
                id: `adaptation-${step}`,
                type: "function",
                function: {
                  name: tool,
                  arguments: JSON.stringify(
                    step === 25 ? { block_id: "novel_ticket" } : args
                  )
                }
              }
            ]
          }
        : {
            content:
              step === 21
                ? "三集提案已拒绝，未写入。"
                : step === 23
                  ? "来客的动机是找回姐姐留下的铜铃。"
                  : step === 1
                    ? "已确认规划：保留原著铜铃对白，第1集从雨夜开场。"
                    : step === 24
                      ? "成书方案草稿：讨债时发现欠条上有失踪伙计的签名。"
                      : step === 26
                        ? "核验后续纲：沿船票追查伙计的去向。"
                        : "已查阅原书讨论，等待作者命令。"
          };
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end(
        `data: ${JSON.stringify({ id: `fixture-${step}`, object: "chat.completion.chunk", created: 0, model: "adaptation-fixture", choices: [{ index: 0, delta, finish_reason: tool ? "tool_calls" : "stop" }] })}\n\ndata: [DONE]\n\n`
      );
    } catch (error) {
      failures.push(String(error));
      response.writeHead(500, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          error: { message: "Adaptation fixture request mismatch" }
        })
      );
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Missing fixture port");
  return {
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    requests: () => requests,
    stateDrafts: () => stateDrafts,
    failures: () => failures,
    setTargets: (sourceId: string, targetSectionId = "") => {
      sourceFileId = sourceId;
      sectionId = targetSectionId;
    },
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve()))
      )
  };
}
