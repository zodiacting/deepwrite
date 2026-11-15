import { createServer } from "node:http";

/** Disposable loopback provider: real tool calls, no account or paid model. */
export async function createScriptAdaptationSmokeModel() {
  if (process.env.MAOMAOXIEZUO_SMOKE !== "1")
    throw new Error("Adaptation smoke requires an isolated profile.");
  let requests = 0;
  let sourceFileId = "",
    sectionId = "";
  const failures: string[] = [];
  const server = createServer(async (request, response) => {
    try {
      let raw = "";
      for await (const chunk of request) raw += chunk;
      const body = JSON.parse(raw) as {
        tools?: { function: { name: string } }[];
      };
      const step = ++requests;
      const tool =
        step === 2 || step === 5 || step === 6
          ? "open_adaptation_workspace"
          : step === 3 || step === 7
            ? "read_adaptation_source"
            : step === 8
              ? "create"
              : [10, 13, 16].includes(step)
                ? "read"
                : [11, 14, 17].includes(step)
                  ? "edit"
                  : undefined;
      if (tool && !body.tools?.some((item) => item.function.name === tool))
        throw new Error(`Missing actual tool at step ${step}: ${tool}`);
      if (step > 18) throw new Error("Unexpected model call after handoff.");
      const args =
        step === 6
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
                        "1-1 外景 雨巷 夜\n△铜铃响了。\n少女：你终于回来了。",
                      summary: "第一集完整候选稿"
                    }
                  : tool === "read"
                    ? { kind: "draft_section", id: sectionId, document: "body" }
                    : {
                        kind: "draft_section",
                        id: sectionId,
                        document: "body",
                        replacements: [
                          {
                            original_text:
                              step === 17
                                ? "少女：你终于回来了。\n△她握紧铜铃。"
                                : "少女：你终于回来了。",
                            new_text:
                              step === 11
                                ? "少女：这一稿应被拒绝。"
                                : step === 14
                                  ? "少女：你终于回来了。\n△她握紧铜铃。"
                                  : "少女：你终于回来了。\n△她握紧铜铃。\n来客：我没有忘记约定。"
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
                  arguments: JSON.stringify(args)
                }
              }
            ]
          }
        : {
            content:
              step === 1
                ? "已确认规划：保留原著铜铃对白，第1集从雨夜开场。"
                : "已回读剧本大纲中的原书规划，等待作者命令。"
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
