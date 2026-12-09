import { createHash, randomUUID } from "node:crypto";
import { Agent } from "@earendil-works/pi-agent-core";
import {
  ProseLocalPolishRequestSchema,
  type ProseLocalPolishRequest,
  type ProseLocalPolishResult
} from "@maomaoxiezuo/contracts";
import { auditProseFastGate } from "./prose-geometry";
import { SAFE_PROSE_REWRITES } from "./prose-local-polish-constraints";
import { runSubagentLifecycle } from "./subagent-lifecycle";
import { isAssistantMessage, readAssistantText } from "./subagent-helpers";
import { withoutProviderRetries } from "./subagent-model";
import type { BuildSpawnSubagentToolInput } from "./subagent-types";
import type { ProseGenreTier } from "./prose-genre-tier";
import {
  buildProseLocalPolishRequest,
  validateProseLocalPolishPatch
} from "./prose-local-polish";

const SYSTEM_PROMPT = `仅允许下面列出的等义表层替换，其余文字（包括人名和道具）逐字不动。不能安全修改就返回空 edits。
${JSON.stringify(SAFE_PROSE_REWRITES)}
只修改 targets 内的段落，保留该段的人物、专名、动作、道具、事件、因果、事实及顺序。不要添加情节，不要用旁白代替对白。immutableTokens 必须逐字保留。ending 用原有的动作或台词收住，不总结主题。before 必须逐字复制。单段字数变动不超过 20%，不要换行。无法安全修改就不交该段。只输出 JSON {"edits":[{"paragraph":1,"before":"原段","after":"修改后"}]}。
下面仅示范表达手法，禁止照抄或补入稿件：
内心震撼 → 手停了一下
他感到犹豫 → 他顿了顿
语气冰冷而淡漠 → 她没抬头
然而下一刻 → 可还没等他说完
这件事改变了一切 → 他把门带上
他心里生出一阵焦虑 → “还要等多久？”`;

type Runtime = Pick<
  BuildSpawnSubagentToolInput,
  "model" | "streamFn" | "parentRuntime" | "parentSignal"
> & { parentSessionId: string };
type RequestPatch = (
  request: ProseLocalPolishRequest,
  signal?: AbortSignal
) => Promise<unknown>;

export type LocalPolishRunner = (
  text: string,
  baseRevision: string,
  tier?: ProseGenreTier,
  signal?: AbortSignal
) => Promise<ProseLocalPolishResult>;

export function createLocalPolishRunner(
  requestPatch: RequestPatch
): LocalPolishRunner {
  const attempts = new Map<string, Promise<ProseLocalPolishResult>>();
  return async (text, revision, tier, signal) => {
    signal?.throwIfAborted();
    const request = buildProseLocalPolishRequest(text, tier);
    if (!request)
      return auditProseFastGate(text, undefined, tier)?.status === "ALERT"
        ? {
            ok: false,
            reason: "正文几何机检未通过，保持段落结构的局部修订无法安全修复。"
          }
        : { ok: true, text };
    const key = createHash("sha256")
      .update(
        JSON.stringify([
          text,
          revision,
          tier,
          request.targets.map(({ paragraph }) => paragraph)
        ])
      )
      .digest("hex");
    let attempt = attempts.get(key);
    if (!attempt) {
      attempt = (async (): Promise<ProseLocalPolishResult> => {
        let current = text;
        let pending = request;
        for (let round = 0; round < 2; round++) {
          signal?.throwIfAborted();
          const result = validateProseLocalPolishPatch(
            current,
            await requestPatch(pending, signal),
            tier
          );
          signal?.throwIfAborted();
          if (!result.ok) return result;
          current = result.text;
          const remaining = buildProseLocalPolishRequest(current, tier);
          if (!remaining)
            return auditProseFastGate(current, undefined, tier)?.status ===
              "ALERT"
              ? { ok: false, reason: "局部修订后几何机检仍未通过。" }
              : result;
          pending = remaining;
        }
        return { ok: false, reason: "两轮局部修改后仍有待修改段落。" };
      })().catch((error: unknown): ProseLocalPolishResult => {
        if (signal?.aborted) throw error;
        return { ok: false, reason: "局部修改请求失败或模型返回无效。" };
      });
      attempts.set(key, attempt);
      void attempt.catch(() => {
        if (attempts.get(key) === attempt) attempts.delete(key);
      });
    }
    let cancelWait: (() => void) | undefined;
    const result = await (signal
      ? Promise.race([
          attempt,
          new Promise<never>((_, reject) => {
            cancelWait = () => reject(signal.reason ?? new Error("Aborted"));
            signal.addEventListener("abort", cancelWait, { once: true });
            if (signal.aborted) cancelWait();
          })
        ]).finally(() => {
          if (cancelWait) signal.removeEventListener("abort", cancelWait);
        })
      : attempt);
    signal?.throwIfAborted();
    return result;
  };
}

export function createRuntimeLocalPolishRunner(
  runtime: Runtime
): LocalPolishRunner {
  return createLocalPolishRunner(async (input, toolSignal) => {
    const parentRuntime = runtime.parentRuntime;
    if (!parentRuntime) throw new Error("局部修改缺少模型运行配置。");
    const signals = [runtime.parentSignal, toolSignal].filter(
      (signal): signal is AbortSignal => !!signal
    );
    const signal = AbortSignal.any(signals);
    const subagentRunId = randomUUID();
    const model = {
      ...runtime.model,
      maxTokens: Math.min(4096, runtime.model.maxTokens)
    };
    const child = new Agent({
      initialState: {
        systemPrompt: SYSTEM_PROMPT,
        model,
        thinkingLevel: "off",
        messages: [],
        tools: []
      },
      streamFn: withoutProviderRetries(runtime.streamFn),
      sessionId: `${runtime.parentSessionId}:${subagentRunId}`
    });
    const outcome = await runSubagentLifecycle(
      child,
      {
        ...runtime,
        model,
        thinkingLevel: "off",
        definitions: [],
        buildChildTools: () => [],
        timeoutMs: 60_000
      },
      {
        parentToolCallId: subagentRunId,
        subagentRunId,
        subagentId: "local-polish",
        name: "局部修改"
      },
      JSON.stringify(ProseLocalPolishRequestSchema.parse(input)),
      parentRuntime,
      () => {},
      signal
    );
    if (outcome.status !== "completed") throw new Error(outcome.summary);
    const reply = child.state.messages.findLast(isAssistantMessage);
    if (
      !reply ||
      reply.stopReason !== "stop" ||
      reply.content.some(({ type }) => type === "toolCall")
    )
      throw new Error("局部修改回复未完整交付。");
    return JSON.parse(readAssistantText(reply));
  });
}
