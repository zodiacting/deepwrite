import { expect, it } from "vitest";
import {
  assistant,
  manager,
  policy,
  response,
  user
} from "./context.test-support";
import { SNAPSHOT_STUB } from "./prune";
import { estimateMessagesTokens } from "./token-count";

const fusion = {
  ...policy,
  task: "plot-fusion" as const,
  pinnedPrefixMessages: 2
};

it("prunes only unpinned snapshots and counts the pinned messages", async () => {
  const first = user("固定材料".repeat(2300));
  const second = user("固定选择");
  const old = user("旧快照".repeat(2500));
  const incoming = user("继续");
  const { agent, guard, events } = manager([first, second, old], {
    policy: fusion
  });
  for (const message of [first, second, old])
    guard.state.runtimeTurns.set(message, {
      snapshot: true,
      rawContent: "原话"
    });
  guard.noteRunStart(incoming, undefined);
  await guard.beforeRun(incoming);
  const kept = agent.state.messages.filter((m) => m.role !== "system");
  expect(kept[0]).toBe(first);
  expect(kept[1]).toBe(second);
  expect(JSON.stringify(kept[2])).toContain(SNAPSHOT_STUB);
  expect(events.at(-1)).toMatchObject({
    payload: {
      level: "prune",
      tokensAfter: 100 + estimateMessagesTokens([...kept, incoming])
    }
  });
});

it("summarizes only the suffix twice and restores the checkpoint after the prefix", async () => {
  const first = user("固定选材".repeat(2500));
  const second = assistant("固定答复");
  const requests: string[] = [];
  const { agent, guard } = manager([first, second], {
    policy: { ...fusion, manual: {}, inPlaceSummary: true },
    streamFn: (_model, context) => {
      requests.push(JSON.stringify(context));
      return response();
    }
  });
  for (const n of [1, 2]) {
    const old = user(`旧决定${n}`);
    const latest = assistant("后续".repeat(900));
    agent.state.messages.push(old, assistant("过程".repeat(1200)), latest);
    await guard.beforeRun();
    const kept = agent.state.messages.filter((m) => m.role !== "system");
    expect(guard.state.summaryMessage).toBeDefined();
    expect(kept).toEqual([
      first,
      second,
      guard.state.summaryMessage,
      old,
      latest
    ]);
    expect(requests.at(-1)).toContain("过程");
    expect(requests.join("")).not.toMatch(/固定选材|固定答复/);
  }
  const restored = manager([first, second, user("新消息")], {
    policy: { ...fusion, checkpoint: guard.state.checkpoint! }
  });
  await restored.guard.restore(undefined);
  expect(
    restored.agent.state.messages.filter((m) => m.role !== "system").slice(0, 3)
  ).toEqual([first, second, restored.guard.state.summaryMessage]);
});

it("rejects a prefix that alone exceeds the hard limit", async () => {
  const first = user("原文".repeat(30000));
  const { agent, guard } = manager([first, assistant()], { policy: fusion });
  const incoming = user("继续");
  await guard.beforeRun(incoming);
  expect(agent.state.messages).toContain(first);
  expect(() => guard.assertFits(incoming)).toThrow(/超过模型上下文容量/);
});

it("keeps the exact two-part opening user message outside a real compaction", async () => {
  const first = user("");
  first.content = [
    {
      type: "text",
      text: '<fusion_source_corpus pack_hash="fixed">\n冻结原文\n</fusion_source_corpus>'
    },
    {
      type: "text",
      text: '<plot_tree_state version="1">首轮拓扑</plot_tree_state>\n\n<user_instruction>初稿</user_instruction>'
    }
  ];
  const bytes = JSON.stringify(first);
  const requests: string[] = [];
  const { agent, guard } = manager(
    [
      first,
      assistant("陈旧答复".repeat(1800)),
      user("追问"),
      assistant("近况".repeat(1600))
    ],
    {
      policy: { ...fusion, pinnedPrefixMessages: 1, manual: {} },
      streamFn: (_model, context) => {
        requests.push(JSON.stringify(context));
        return response();
      }
    }
  );
  await guard.beforeRun();
  const kept = agent.state.messages.filter((m) => m.role !== "system");
  expect(guard.state.summaryMessage).toBeDefined();
  expect(kept[0]).toBe(first);
  expect(JSON.stringify(kept[0])).toBe(bytes);
  expect(kept[1]).toBe(guard.state.summaryMessage);
  expect(requests.join("")).toContain("陈旧答复");
  expect(requests.join("")).not.toMatch(/冻结原文|首轮拓扑/);
});

it("keeps later corpus_append messages byte-for-byte during compaction", async () => {
  const first = user("初次对话");
  const answer = assistant("第一次答复");
  const appended = user("");
  appended.content = [
    {
      type: "text",
      text: '<corpus_append mode="fulltext_upgrade">[BLOCK B5] 新增 E 原文 🧭</corpus_append>'
    },
    { type: "text", text: "<user_instruction>继续改写</user_instruction>" }
  ];
  const appendedBytes = JSON.stringify(appended);
  const old = user("旧上下文".repeat(2500));
  const latest = assistant("最近答复".repeat(1600));
  const { agent, guard } = manager([first, answer, appended, old, latest], {
    policy: {
      ...fusion,
      pinnedPrefixMessages: 1,
      isPinnedMessage: (message) => {
        if (message.role !== "user") return false;
        const text =
          typeof message.content === "string"
            ? message.content
            : message.content
                .filter((part) => part.type === "text")
                .map((part) => part.text)
                .join("\n");
        return /<(?:fusion_source_corpus|corpus_append)\b/u.test(text);
      },
      manual: {}
    }
  });
  await guard.beforeRun();
  const kept = agent.state.messages.filter(
    (message) => message.role !== "system"
  );
  expect(kept).toContain(appended);
  expect(JSON.stringify(kept.find((message) => message === appended))).toBe(
    appendedBytes
  );
  expect(JSON.stringify(kept)).toContain("新增 E 原文");
});

it("never sends late pinned corpus originals to the summary model", async () => {
  const first = user("空树首轮".repeat(2500));
  const lateL1 = user("");
  lateL1.content = [
    { type: "text", text: "<fusion_source_corpus>RAW_A</fusion_source_corpus>" },
    { type: "text", text: "<user_instruction>整合材料</user_instruction>" }
  ];
  const append = user("");
  append.content = [
    { type: "text", text: "<corpus_append>RAW_B</corpus_append>" },
    { type: "text", text: "<user_instruction>继续使用补充</user_instruction>" }
  ];
  const lateBytes = JSON.stringify(lateL1);
  const appendBytes = JSON.stringify(append);
  const requests: string[] = [];
  const { agent, guard } = manager(
    [first, assistant("首轮答复"), lateL1, assistant("陈旧答复".repeat(2500)), append, user("追问"), assistant("近况".repeat(1600))],
    {
      policy: {
        ...fusion,
        pinnedPrefixMessages: 1,
        isPinnedMessage: (message) => {
          if (message.role !== "user") return false;
          const content = typeof message.content === "string" ? message.content : message.content.filter((part) => part.type === "text").map((part) => part.text).join("\n");
          return /<(?:fusion_source_corpus|corpus_append)\b/u.test(content);
        },
        manual: {}
      },
      streamFn: (_model, context) => {
        requests.push(JSON.stringify(context));
        return response();
      }
    }
  );
  await guard.beforeRun();
  const serialized = requests.join("");
  expect(guard.state.summaryMessage).toBeDefined();
  expect(serialized).not.toContain("RAW_A");
  expect(serialized).not.toContain("RAW_B");
  const retained = agent.state.messages.filter((message) => message === lateL1 || message === append);
  expect(retained).toHaveLength(2);
  expect(JSON.stringify(retained[0])).toBe(lateBytes);
  expect(JSON.stringify(retained[1])).toBe(appendBytes);
});
