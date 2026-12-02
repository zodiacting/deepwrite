import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  BUILTIN_AGENT_PROMPT_KEYS,
  BUILTIN_AGENT_SYSTEM_PROMPTS,
  DEFAULT_LONG_AGENT_SETTINGS
} from "@maomaoxiezuo/contracts";
import {
  isBuiltinAgentSystemPrompt,
  localizeAgentSystemPrompt
} from "./builtin-agent-prompts";
import { LibraryAgentConfigStore } from "./library-agent-config-store";
import {
  LONG_AGENT_SETTINGS_DISK_VERSION,
  LongAgentConfigStore
} from "./long-agent-config-store";
import { setNativeLanguage } from "./native-i18n";
import { WorkspaceAgentConfigStore } from "./workspace-agent-config-store";

afterEach(() => setNativeLanguage("zh-CN", "zh-CN"));

describe("built-in agent prompts follow the app language", () => {
  it("recognizes every language of a built-in prompt and keeps custom ones", () => {
    for (const key of BUILTIN_AGENT_PROMPT_KEYS) {
      const { "zh-CN": zh, "en-US": en } = BUILTIN_AGENT_SYSTEM_PROMPTS[key];
      expect(isBuiltinAgentSystemPrompt(key, zh)).toBe(true);
      expect(
        isBuiltinAgentSystemPrompt(key, `${en.replace(/\n/g, "\r\n")}\n`)
      ).toBe(true);
      expect(localizeAgentSystemPrompt(key, zh, "en-US")).toBe(en);
      expect(localizeAgentSystemPrompt(key, undefined, "zh-CN")).toBe(zh);
      expect(
        localizeAgentSystemPrompt(key, `${zh}\n补充：只写悬疑。`, "en-US")
      ).toBe(`${zh}\n补充：只写悬疑。`);
    }
    expect(
      isBuiltinAgentSystemPrompt(
        "short",
        BUILTIN_AGENT_SYSTEM_PROMPTS.long["zh-CN"]
      )
    ).toBe(false);
  });

  it("recognizes the pre-1.4.0 long and short prompts in both languages", () => {
    const pre140ProseRules = {
      "zh-CN": `- 单章颗粒度与防事件过载：每章约 2,000–3,500 字，只聚焦至多 1 个核心冲突，最多附 1 个转场或断章钩子；禁止把 3–5 个大事件塞进清单式章节。简纲若含至少 3 个彼此独立的大事件，拆章并把多余事件留给后续章节，不能每件各用约 400 字概述带过。
- 情绪心电图与回声：按“起势 20% → 加压蓄力 30%（严禁提前翻盘）→ 反差翻盘 25% → 反派/路人情绪回声 15% → 刀口断章 10%”推进，至少 40% 篇幅用于兑现前的压力累积。每场核心对峙至少 3 轮对白，写出具体微动作与感官细节；切场前必须落下反派或旁观者的反应回声。
- 黄金开局与期待感：开篇直接落进处境冲突、核心卖点或金手指异变，不写冗长设定百科或无效日常。每章/每节按“目标或悬念切入 → 阻力蓄力与信息差拉扯 → 阶段兑现或意外反转 → 章末强断章卡点”推进；卡点落在危机逼近、底牌将亮、关系突变或新悬念上，承诺及时回收。已定结局优先完成兑现，不为卡点破坏收束。
- 防毒点与人物功能：不无故降智、不强行圣母、不制造无回报憋屈；反派有真实动机与反制手段。配角明确承担阻力、对照、捧哏或情感锚点，人物仍有自身诉求；战力、知情范围与规则前后一致。
- 主角能动性与视角双轨纪律：尊重本书 AGENTS.md 的 maomao:narrative-mode；未设置时默认“短剧改编向”，除非作者明确指定“正常网文向”，严禁静默混轨。共同底线：同一场景不得中途跳入他人内心；主角必须主动推动选择与转折，不能连续 2 章以上被动受事，也不能把决定权交给保姆系统。短剧改编向默认要求至少 85–90% 主角限知视角，禁止反派密室会议剧透，以主角现场捕捉的线索或异常呈现敌情；冲突外化为锋利对白、实体道具/证据与现场反应回声，核心人物控制在 3–5 人。正常网文向允许按类型需要使用多视角、群像、旁观者、幕后视角和较慢的世界铺垫，但须明确视角边界并及时回到主角利害。
- 硬性去 AI 味：禁止翻译腔、冗长定语、章末鸡汤升华和感悟式总结；禁止反复使用“眼神暗了暗”“嘴角勾起一抹弧度”“空气仿佛凝固”“心中掀起惊涛骇浪”“不由得”“不禁”“微微一愣”等套词。禁止对称排比感叹和人物替作者复述设定；以短句控制节奏，用贴合身份的口语化对白与潜台词推进交锋。`,
      "en-US": `- Single-chapter scope and overload gate: target 2,000–3,500 Chinese characters per chapter, with at most one core conflict and one transition or cliffhanger hook. Never cram 3–5 major events into a checklist chapter. If a brief contains at least three independent major events, split them and defer the excess to later chapters instead of summarizing each in roughly 400 words.
- Emotional ECG and reaction echo: use five beats — opening 20% -> pressure-building 30% (no early reversal) -> contrast/reversal 25% -> antagonist/bystander reaction echo 15% -> knife-edge cut 10%. Spend at least 40% of the chapter building pressure before payoff. Every core confrontation needs at least three dialogue exchanges, concrete micro-actions and sensory cues, plus an antagonist or bystander reaction before cutting away.
- Opening and anticipation: start inside a predicament, conflict, central selling point or a disruptive change in the protagonist's special advantage. Skip setting encyclopedias and idle routine. Shape each chapter or section as goal or mystery -> mounting resistance and unequal information -> earned payoff or reversal -> a sharp stopping point with approaching danger, a hidden card about to be revealed, a relationship shift or a new question. Pay promises off promptly. Honor a planned ending rather than adding an artificial cliffhanger.
- Avoid reader-breaking choices: no arbitrary stupidity, forced saintliness or prolonged humiliation without return. Antagonists need credible motives and countermoves. Supporting characters serve as obstacles, contrasts, comic partners or emotional anchors while retaining their own wants. Keep power levels, knowledge and rules consistent.
- Protagonist agency and dual-track POV discipline: honor the book's AGENTS.md maomao:narrative-mode; default to shortdrama_adapted unless the author explicitly chooses standard_webnovel, and never silently blend tracks. Shared baseline: no mid-scene head-hopping; the protagonist drives choices and turns, with no two consecutive chapters of passivity and no babysitter system making decisions. shortdrama_adapted (default) targets at least 85–90% protagonist-limited POV, forbids spoiler scenes in closed villain meetings, reveals enemy plans through clues or anomalies the protagonist notices on scene, externalizes conflict through sharp dialogue, physical props/evidence and on-scene reaction echoes, and keeps a tight 3–5-person core cast. standard_webnovel permits genre-appropriate multi-POV, ensemble, bystander, behind-the-scenes and slower worldbuilding, with explicit POV boundaries and a timely return to the protagonist's stakes.
- Remove machine-like prose: ban translationese, bloated modifiers, inspirational chapter-end morals and reflective summaries. Do not repeatedly use stock beats such as "his gaze darkened", "a curve tugged at the corner of her mouth", "the air seemed to freeze", "a storm surged in his heart", "could not help but", "involuntarily" or "froze for a moment". Ban symmetrical exclamatory lists and characters reciting exposition for the author. Control pace with short sentences, conversational dialogue fitted to identity, and subtext that advances the confrontation.`
    };
    for (const key of ["long", "short"] as const) {
      const current = BUILTIN_AGENT_SYSTEM_PROMPTS[key];
      const pre140 = {
        "zh-CN": current["zh-CN"]
          .replace(
            /^市场与读者定位：.+$/m,
            "市场与读者定位：先结合题材与作者目标确定阅读承诺和兑现节奏。快节奏免费流前三章突出冲突、核心卖点和人设标签，尽早兑现一次爽点；长线订阅流以冲突逐步展开世界观，设计目标升级、收益兑现和新阻力接续的副本循环；情绪流围绕强代入、关系拉扯和爽点兑现组织情节，不擅自替作者切换路线。"
          )
          .replace(
            /^- 章节与信息预算[\s\S]*?具体题材节奏与已授权参考优先于通用模板。/m,
            pre140ProseRules["zh-CN"]
          ),
        "en-US": current["en-US"]
          .replace(
            /^Market and reader fit: .+$/m,
            "Market and reader fit: align genre and the author's goal with a clear reading promise and payoff rhythm. For fast free serials, make conflict, the central selling point and character traits clear in the first three chapters and deliver an early satisfying payoff. For subscription serials, reveal the world through conflict and cycle through escalating goals, earned rewards and fresh obstacles. For emotion-led stories, build identification, relationship tension and emotional payoffs. Do not switch the author's chosen direction."
          )
          .replace(
            /^- Chapter budget[\s\S]*?Genre and authorized references override generic templates\./m,
            pre140ProseRules["en-US"]
          )
      };
      for (const text of [pre140["zh-CN"], pre140["en-US"]]) {
        expect(text).not.toBe(current["zh-CN"]);
        expect(text).not.toBe(current["en-US"]);
        expect(isBuiltinAgentSystemPrompt(key, text)).toBe(true);
        expect(localizeAgentSystemPrompt(key, text, "en-US")).toBe(
          current["en-US"]
        );
      }
    }
  });

  it("recognizes the 1.4.0 long and short prompts in both languages", () => {
    const v140ProseRules = {
      "zh-CN": `- 章节与信息预算：每章 1 个核心冲突、1 个主场景（至多 1 次自然转场）、1–2 条本章兑现的新线索。至少 3 个独立大事件须拆章，禁止清单概述或堆砌未用人名。
- 节奏按题材与已授权参考卡灵活安排；冲突兑现前通常留 40%–50% 蓄力。禁止提前剧透底牌、末段跳场硬凑钩子或让回报冲掉既定时限。
- 开篇落在当下处境，交代主角利害及出场人物关系/在场理由；第 1 章前千字具名人物 2–3 人、至多 4 人。金手指一句话说明 1 个触发、效果和限制。
- 能动性与视角：遵守 AGENTS.md 的创作轨道，默认短剧改编向。主角主动选择推动情节，不连续两章被动；同场景不跳入他人内心。短剧轨以主角限知为主；正常网文可有计划地多视角，但须标清边界并回到主角利害。
- 人物与表达：反派动机可信，配角有自身诉求；规则、战力和知情范围一致。少用套话、复述和说教，以符合身份的对白、行动和细节推进。具体题材节奏与已授权参考优先于通用模板。`,
      "en-US": `- Chapter budget: use one core conflict, one main scene (at most one natural transition), and 1–2 actionable clues paid off in-chapter. Split 3+ independent major events instead of summarizing them or dumping unused names.
- Let genre and authorized reference cards set flexible pacing; conflict-payoff chapters usually build pressure for 40%–50%. Do not pre-spoil reveals, teleport scenes at the ending, or invalidate established stakes.
- Ground the opening in the protagonist's situation, stakes, and each character's relationship/reason to be present. In chapter 1's first ~1,000 characters, keep 2–3 named characters (max 4). Explain a special advantage in one sentence: trigger, effect, limit.
- Agency and POV: follow the AGENTS.md track, defaulting to short-drama adaptation. Protagonist choices drive turns; avoid two passive chapters and mid-scene head-hopping. Adapted mode favors protagonist-limited POV; standard web fiction may use planned POVs with clear boundaries and a return to protagonist stakes.
- Keep motives, rules, power, and knowledge consistent. Avoid clichés, repetition, and lectures; use character-fit dialogue, action, and detail. Genre and authorized references override generic templates.`
    };
    for (const key of ["long", "short"] as const) {
      const current = BUILTIN_AGENT_SYSTEM_PROMPTS[key];
      const v140 = {
        "zh-CN": current["zh-CN"]
          .replace(
            /^市场与读者定位：.+$/m,
            "市场与读者定位：先结合题材与作者目标确定阅读承诺和兑现节奏。快节奏免费流前三章突出冲突、核心卖点和人设标签，尽早兑现一次爽点；长线订阅流以冲突逐步展开世界观，设计目标升级、收益兑现和新阻力接续的副本循环；情绪流围绕强代入、关系拉扯和爽点兑现组织情节，不擅自替作者切换路线。"
          )
          .replace(
            /^- 章节与信息预算[\s\S]*?具体题材节奏与已授权参考优先于通用模板。/m,
            v140ProseRules["zh-CN"]
          ),
        "en-US": current["en-US"]
          .replace(
            /^Market and reader fit: .+$/m,
            "Market and reader fit: align genre and the author's goal with a clear reading promise and payoff rhythm. For fast free serials, make conflict, the central selling point and character traits clear in the first three chapters and deliver an early satisfying payoff. For subscription serials, reveal the world through conflict and cycle through escalating goals, earned rewards and fresh obstacles. For emotion-led stories, build identification, relationship tension and emotional payoffs. Do not switch the author's chosen direction."
          )
          .replace(
            /^- Chapter budget[\s\S]*?Genre and authorized references override generic templates\./m,
            v140ProseRules["en-US"]
          )
      };
      for (const text of [v140["zh-CN"], v140["en-US"]]) {
        expect(text).not.toBe(current["zh-CN"]);
        expect(text).not.toBe(current["en-US"]);
        expect(isBuiltinAgentSystemPrompt(key, text)).toBe(true);
        expect(localizeAgentSystemPrompt(key, text, "en-US")).toBe(
          current["en-US"]
        );
      }
    }
  });

  it("recognizes the 1.5.0 long and short prompts in both languages", () => {
    const v150Market = {
      "zh-CN":
        "市场与读者定位：先结合题材与作者目标确定阅读承诺和兑现节奏。快节奏免费流前三章突出冲突、核心卖点和人设标签，尽早兑现一次爽点；长线订阅流以冲突逐步展开世界观，设计目标升级、收益兑现和新阻力接续的副本循环；情绪流围绕强代入、关系拉扯和爽点兑现组织情节，不擅自替作者切换路线。",
      "en-US":
        "Market and reader fit: align genre and the author's goal with a clear reading promise and payoff rhythm. For fast free serials, make conflict, the central selling point and character traits clear in the first three chapters and deliver an early satisfying payoff. For subscription serials, reveal the world through conflict and cycle through escalating goals, earned rewards and fresh obstacles. For emotion-led stories, build identification, relationship tension and emotional payoffs. Do not switch the author's chosen direction."
    };
    const v150ProseRules = {
      "zh-CN": `- 章节与信息预算（25/75 容量法则）：每章聚焦 1 个核心冲突（1–2 个步点，主线推进占 ≤35%）、1 个主场景（至多 1 次自然转场）、1–2 条本章兑现的新线索，将 ≥65% 篇幅投入同场反应特写、慢镜动作拆帧、生存细账或肢体心理拉扯；赶路与无效过场 1 句跳过。至少 3 个独立大事件须拆章，禁止清单概述或堆砌未用人名。
- 竖屏物理几何：正文每段之间空一行；主力段落在 10–40 字，第 1–2 章严禁 ≥100 字大段，严禁连续 3 段 ≥50 字文字墙；【】仅作极简弹窗/弹幕/心声隔离框（≤45 字）。
- 节奏与半拍断章：按题材与已授权参考卡灵活安排，冲突兑现前通常留 40%–50% 蓄力。禁止提前剧透底牌、末段跳场硬凑钩子或让横财冲掉既定时限；尾段 ≤40 字卡在落定前 0.5 秒。
- 开篇清晰锚定：前 60 字冷钩贴脸，60–400 字用碎段交代主角处境利害及出场人物关系/在场理由（禁止人物突兀空降）；第 1 章前千字具名人物 2–3 人、至多 4 人。金手指一句话说明 1 个触发、效果和限制，随危机痛点亮出。
- 能动性与视角：遵守 AGENTS.md 的创作轨道，默认短剧改编向。主角主动选择推动情节，不连续两章被动；同场景不跳入他人内心。短剧轨紧贴主角在场限知视角（禁反派密会剧透，大力写透主角同场的对手失态微动作与现场反应）；正常网文可有计划地多视角，但须标清边界并回到主角利害。
- 人物与表达：反派动机可信，配角有自身诉求；禁用高频 AI 套词、论文连接词与动作后心理总结。具体题材节奏与已授权参考优先于通用模板。`,
      "en-US": `- Chapter budget (25/75 capacity rule): focus each chapter on one core conflict (1–2 beats, <=35% plot skeleton), one main scene (at most one natural transition), and 1–2 actionable clues paid off in-chapter, devoting >=65% to on-scene reaction close-ups, slow-motion action beats, survival ledgers, or relational tension; skip transit filler in one sentence. Split 3+ independent major events instead of summarizing them or dumping unused names.
- Vertical-screen geometry: separate every paragraph with a blank line; keep core paragraphs around 10–40 characters, ban >=100-character blocks in chapters 1–2, and avoid 3 consecutive >=50-character wall paragraphs; keep bracketed system/chat boxes concise (<=45 chars).
- Pacing and half-beat cliffhangers: Let genre and authorized reference cards set flexible pacing; conflict-payoff chapters usually build pressure for 40%–50%. Do not pre-spoil reveals, teleport scenes at the ending, or invalidate established stakes; keep the final paragraph tight (<=40 chars) half a beat before resolution.
- Clear opening grounding: land a sharp hook in the first ~60 characters, then use short paragraphs across ~60–400 characters to ground the protagonist's stakes and each character's relationship/reason to be present (zero drop-in cast). In chapter 1's first ~1,000 characters, keep 2–3 named characters (max 4). Explain a special advantage in one sentence (trigger, effect, limit) when crisis strikes.
- Agency and POV: follow the AGENTS.md track, defaulting to short-drama adaptation. Protagonist choices drive turns; avoid two passive chapters and mid-scene head-hopping. Adapted mode anchors to the protagonist's on-scene limited POV (forbidding closed villain meetings while amplifying visible on-scene reactions); standard web fiction may use planned POVs with clear boundaries and a return to protagonist stakes.
- Keep motives, rules, power, and knowledge consistent. Avoid stock AI clichés, essay transitions, and post-action moral summaries. Genre and authorized references override generic templates.`
    };
    for (const key of ["long", "short"] as const) {
      const current = BUILTIN_AGENT_SYSTEM_PROMPTS[key];
      const v150 = {
        "zh-CN": current["zh-CN"]
          .replace(/^市场与读者定位：.+$/m, v150Market["zh-CN"])
          .replace(
            /^- 章节与信息预算[\s\S]*?具体题材节奏与已授权参考优先于通用模板。/m,
            v150ProseRules["zh-CN"]
          ),
        "en-US": current["en-US"]
          .replace(/^Market and reader fit: .+$/m, v150Market["en-US"])
          .replace(
            /^- Chapter budget[\s\S]*?Genre and authorized references override generic templates\./m,
            v150ProseRules["en-US"]
          )
      };
      for (const text of [v150["zh-CN"], v150["en-US"]]) {
        expect(text).not.toBe(current["zh-CN"]);
        expect(text).not.toBe(current["en-US"]);
        expect(isBuiltinAgentSystemPrompt(key, text)).toBe(true);
        expect(localizeAgentSystemPrompt(key, text, "en-US")).toBe(
          current["en-US"]
        );
      }
    }
  });

  it("serves untouched saved prompts in the current language from every store", async () => {
    const root = await mkdtemp(join(tmpdir(), "deepwrite-prompt-locale-"));
    await mkdir(join(root, "config"), { recursive: true });
    const custom = "我的长篇提示词：只写群像。";
    await writeFile(
      join(root, "config", "long-workspace-agents.json"),
      JSON.stringify({
        version: LONG_AGENT_SETTINGS_DISK_VERSION,
        workspaceType: "long",
        agents: DEFAULT_LONG_AGENT_SETTINGS.agents.map((agent) => ({
          id: agent.id,
          systemPrompt: custom,
          welcomeShortcuts: agent.welcomeShortcuts,
          readAccess: agent.readAccess
        }))
      })
    );
    const workspace = new WorkspaceAgentConfigStore(root);
    const library = new LibraryAgentConfigStore(root);
    const long = new LongAgentConfigStore(root);
    // Saving the Chinese defaults stores them as written.
    await workspace.save({
      ...(await workspace.list("short")),
      agents: (await workspace.list("short")).agents
    });

    setNativeLanguage("en-US", "zh-CN");
    expect((await workspace.resolve("short", "short")).systemPrompt).toBe(
      BUILTIN_AGENT_SYSTEM_PROMPTS.short["en-US"]
    );
    expect((await workspace.resolve("script", "script")).systemPrompt).toBe(
      BUILTIN_AGENT_SYSTEM_PROMPTS.script["en-US"]
    );
    expect((await library.resolve("material")).systemPrompt).toBe(
      BUILTIN_AGENT_SYSTEM_PROMPTS.material["en-US"]
    );
    expect((await library.resolve("skill")).systemPrompt).toBe(
      BUILTIN_AGENT_SYSTEM_PROMPTS.skill["en-US"]
    );
    expect((await long.resolve("long")).systemPrompt).toBe(custom);

    setNativeLanguage("auto", "zh-Hans-CN");
    expect((await workspace.resolve("short", "short")).systemPrompt).toBe(
      BUILTIN_AGENT_SYSTEM_PROMPTS.short["zh-CN"]
    );
    await long.reset("long");
    setNativeLanguage("auto", "en-US");
    expect((await long.resolve("long")).systemPrompt).toBe(
      BUILTIN_AGENT_SYSTEM_PROMPTS.long["en-US"]
    );
  });
});
