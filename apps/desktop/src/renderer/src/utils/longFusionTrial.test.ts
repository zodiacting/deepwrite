import { expect, it } from "vitest";
import { fusionTrialPrompt } from "./longFusionTrial";
import { officialIds } from "./longFusionGenes";

it.each([undefined, "   ", "其他", " Other ", "OTHER"])(
  "does not assume a genre from a title or two selected cards when the label is %j",
  (label) => {
    const picks = officialIds
      .slice(0, 2)
      .map((id) => ({ type: "official" as const, id }));
    const prompt = fusionTrialPrompt(
      "",
      false,
      [],
      picks,
      undefined,
      true,
      label
    );
    expect(prompt).toContain("本书未设具体题材");
    expect(prompt).not.toContain("本书设置的题材");
    expect(prompt).not.toContain("自行提出适配题材");
    expect(prompt).toContain("不把选卡当作选择主类型");
    expect(prompt).toContain("不凭书名或参考书组合推断");
    expect(prompt).toMatch(/意向不足时.*ask_user_question.*multiple.*问完即停/);
    expect(prompt).toContain("番茄长篇选题试推");
    expect(prompt.indexOf("问完即停")).toBeLessThan(
      prompt.indexOf("优先阶段门")
    );
    expect(prompt.indexOf("优先阶段门")).toBeLessThan(
      prompt.indexOf("番茄长篇选题试推")
    );
  }
);

it("encodes custom genre labels as data while separating a new book's intent", () => {
  const label = '旧城"探案"\n市井故事';
  const prompt = fusionTrialPrompt(
    "另开新书，写母女合伙开小店",
    false,
    [],
    [],
    undefined,
    false,
    ` ${label} `
  );
  expect(prompt).toContain(JSON.stringify(label));
  expect(prompt).not.toContain(label);
  expect(prompt).toContain("作者已为目标书指定主类型就照用");
  expect(prompt).toContain("只能根据作者明确表达的创作意向推荐");
  expect(prompt).toContain("推断、暂定、可修改");
});

it("distinguishes a selected genre from missing metadata in English", () => {
  const brief = "Start a separate book about a family rebuilding a shop";
  const prompt = fusionTrialPrompt(
    brief,
    true,
    [],
    [],
    undefined,
    false,
    "Mystery"
  );
  expect(prompt).toContain('"Mystery"');
  expect(prompt).toContain("ignore the active book's genre");
  expect(prompt).toContain("only from the author's stated intent");
  expect(prompt).toContain("provisional and editable");
  const open = fusionTrialPrompt(brief, true);
  expect(open).toContain("No specific active-book genre");
  expect(open).toContain("ask one concise question");
  expect(open).toContain("stop before any pairings or pitches");
  expect(open).toContain("Never infer a genre from a title");
});

it("chooses fusion strategy from appeal while protecting author locks and no-go rules", () => {
  const prompt = fusionTrialPrompt(
    "锁定：母女必须一起经营铺子；禁区：不写系统和重生。",
    false,
    [
      {
        bookId: "private-book-id",
        title: "章卡参考",
        updatedAt: "2026-12-15T12:00:00.000Z",
        focus: "借来的铺契会反噬",
        locked: true,
        card: {
          id: "private-card-id",
          title: "样章卡",
          status: "ready",
          excerpt: "一纸借据让邻里卷入纠纷。",
          partial: false
        }
      }
    ]
  );

  expect(prompt).toContain("自适应融梗");
  expect(prompt).toContain("创作假设而非市场事实");
  expect(prompt).toContain("必须保留、不可改动的要求和创作禁区，按硬约束执行");
  expect(prompt).toContain("locked 为真的看点");
  expect(prompt).toContain("保留核心机制、重做人物和表达");
  expect(prompt).toContain("保留可能的情绪回报、另造因果不同的机制");
  expect(prompt).toContain("只有确有未决取舍时，才围绕该取舍精确比较两条路线");
  expect(prompt).toContain("方向明确时只给一条完整创意");
  expect(prompt).toContain("真实取舍时给两条");
  expect(prompt).toContain(
    "仅当三条都各自因果不同且每条都能帮助作者决策时才给三条"
  );
  expect(prompt).toContain("不要求每个来源各出一案，也不固定套用某种策略");
  expect(prompt).toContain("其余情况减少数量，不用换皮方案凑数");
  expect(prompt).toContain("探索衍生新机制");
  expect(prompt).toContain(
    "未锁定素材确实没有合乎约束的转化方式时，才可建议暂不采用"
  );
  expect(prompt).toContain("未获同意前仍须让每个已选来源在方案中有体现");
  expect(prompt).toContain("不输出隐藏思维过程");
  expect(prompt).toContain("分阶段交付是硬规则");
  expect(prompt).toContain("第一阶段——核心设定与开篇钩子");
  expect(prompt).toContain("第二阶段——开篇三章规划");
  expect(prompt).toContain("只有第一阶段已获作者明确确认");
  expect(prompt).toContain("第三阶段——长篇连载长线");
  expect(prompt).toContain("只有第二阶段规划已获作者明确确认");
  expect(prompt).toContain("修改或否决，只回到该阶段，不得越级");
  expect(prompt).toContain("只有作者明确要求跳过时才可跳阶段");
  expect(prompt).toContain('"locked":true');
  expect(prompt).toContain(
    JSON.stringify("锁定：母女必须一起经营铺子；禁区：不写系统和重生。")
  );
});

it("keeps adaptive fusion guidance bilingual", () => {
  const prompt = fusionTrialPrompt(
    "Keep the sisters running the shop; no time travel.",
    true,
    [],
    [{ type: "personal", text: "Borrowed contracts have a cost" }]
  );

  expect(prompt).toContain("Adaptive fusion");
  expect(prompt).toContain("creative hypothesis, not market fact");
  expect(prompt).toContain("hard creative constraints");
  expect(prompt).toContain("preserve every source focus marked locked");
  expect(prompt).toContain("invent a causally distinct mechanism");
  expect(prompt).toContain(
    "compare exactly two routes for a real unresolved trade-off"
  );
  expect(prompt).toContain("recommend setting aside an unlocked ingredient");
  expect(prompt).toContain("ask the author to approve before omitting it");
  expect(prompt).toContain("not hidden chain-of-thought");
  expect(prompt).toContain("Stage 1 — core premise and opening hook");
  expect(prompt).toContain("Stage 2 — opening three-chapter plan");
  expect(prompt).toContain("only after explicit stage-one approval");
  expect(prompt).toContain("Stage 3 — long serial arc");
  expect(prompt).toContain("only after explicit stage-two approval");
  expect(prompt).toContain("Skip a stage only when the author explicitly asks");
});

it("keeps the optional Fanqie pitch inside the same approval gates", () => {
  const prompt = fusionTrialPrompt(
    "年代文，母女经营旧书铺",
    false,
    [],
    [{ type: "personal", text: "旧债逼人做选择" }],
    undefined,
    true
  );

  expect(prompt).toContain("当前第一阶段先交付每案暂定书名");
  expect(prompt).toContain("开局结束后依然想追");
  expect(prompt).toContain("不要让同一件事包办所有看点");
  expect(prompt).not.toContain("同时兑现选中的看点");
  expect(prompt).toContain("第一阶段获作者确认后，下一阶段才规划开篇三章");
  expect(prompt).toContain("三章规划获确认后，后续阶段才展开长线连载规划");
  expect(prompt).not.toContain("简述开篇三章内怎样首次兑现");
});

it("separates approval of the long arc from approval to save the active storyline", () => {
  const zh = fusionTrialPrompt("另开新书，母女经营旧书铺", false);
  expect(zh).toContain("聊天里的确认或“继续”不等于批准写入");
  expect(zh).toMatch(/另开新书、目标书不明.*不得改动当前作品/);
  expect(zh).toMatch(/read\(id=book_line\).*冲突先问.*edit\(id=book_line\)/);
  expect(zh).toContain("不带入参考原文或未选方案");
  expect(zh).toContain("不得新建、删除或改动分卷、章卡、正文和账本");
  expect(zh).toContain("write_approval 成功回执后才可说已保存");
  expect(zh).toContain("不自动重试");
  const en = fusionTrialPrompt("A separate book about a shop", true);
  expect(en).toContain(
    "Until the author explicitly confirms the stage-three arc"
  );
  expect(en).toContain("do not modify the open book");
  expect(en).toMatch(/read\(id=book_line\).*edit\(id=book_line\)/);
  expect(en).toContain("successful write_approval receipt");
  expect(en).toContain("never retry automatically");
});
