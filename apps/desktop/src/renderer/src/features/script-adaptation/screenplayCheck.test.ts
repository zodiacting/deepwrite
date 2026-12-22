import {
  FULL_EPISODE_SCREENPLAY_STYLE_ANCHOR,
  STUDIO_SCENE_EXAMPLES
} from "@maomaoxiezuo/contracts/renderer";
import { describe, expect, it } from "vitest";
import { checkScreenplay } from "./screenplayCheck";

describe("saved screenplay checks", () => {
  it("accepts the project screenplay format and counts visible units", () => {
    const result = checkScreenplay(`第一集
1-1 门口 夜 外
出场人物：林夏，周成
△林夏按住门。
周成：你来做什么？
（本集完）`);
    expect(result).toMatchObject({
      episode: 1,
      scenes: 1,
      locations: 1,
      characters: 2,
      dialogue: 1
    });
    expect(result.warnings).toEqual([]);
  });

  it("finds missing cast, scene continuity and playable action without judging taste", () => {
    const result = checkScreenplay(`第2集
2-2 屋内 日 内
林夏：等一下
2-4 屋外 夜 外
出场人物：周成
周成：
（本集完）`);
    expect(result.warnings.map(({ code }) => code)).toEqual(
      expect.arrayContaining([
        "sceneOrder",
        "castLine",
        "bodyLine",
        "noAction",
        "missingLine"
      ])
    );
  });
});

it.each(["第12集", "第十二集："])(
  "reads the studio layout %s with voice and action cues",
  (title) => {
    const report = checkScreenplay(`${title}
场12-1 日 内 站台/等候室
人物：林安（制服） 陈姐
△林安挡住售票窗。
字幕：两天前
短信：等我。
屏幕文字：未接来电
音效：列车进站。
陈姐（低声）：让一下。
林安Q版OS：她回来了。
林安（急）vo：等等！
旁白：那年她刚来。
场12-2夜 外 站台
人物：林安，陈姐
△林安回头。
第一季.完`);
    expect(report).toMatchObject({
      episode: 12,
      scenes: 2,
      dialogue: 4,
      characters: 2,
      locations: 2,
      format: "studio",
      warnings: []
    });
  }
);
it("flags mixed voices and out-of-scene voices while keeping the legacy end marker", () => {
  expect(
    checkScreenplay(
      "第一集\n1-1 桌边 夜 内\n出场人物：甲\n△甲起身。"
    ).warnings.map((w) => w.code)
  ).toEqual(["episodeEnd"]);
  expect(
    checkScreenplay(
      "第1集\n场1-1 日 内 店内\n人物：甲\n△甲起身。\n乙OSVO：站住。"
    ).warnings.map((w) => w.code)
  ).toEqual(["unknownSpeaker", "mixedVoice"]);
});

it.each(STUDIO_SCENE_EXAMPLES)(
  "accepts the shared $key reference scene",
  ({ body }) => {
    expect(checkScreenplay(body)).toMatchObject({
      format: "studio",
      scenes: 1,
      warnings: []
    });
  }
);

it("resolves recorded voices against the named cast without accepting absent speakers", () => {
  const report = checkScreenplay(`第1集
场1-1 夜 内 放映室
人物：小雨 阿青
△小雨打开投影。
录像里的阿青VO：回家了。
录像里的阿明VO：还早。
录像里的阿青：等等。`);
  expect(report.warnings.map((w) => w.line)).toEqual([6, 7]);
});

it("accepts the complete episode style anchor without mechanical warnings", () => {
  const report = checkScreenplay(
    FULL_EPISODE_SCREENPLAY_STYLE_ANCHOR.split("\n\n第1集")[1]!.replace(
      /^/,
      "第1集\n"
    )
  );
  expect(report).toMatchObject({
    format: "studio",
    episode: 1,
    scenes: 6,
    warnings: []
  });
});

it("emits non-blocking style hints for long dialogue runs and abstract action", () => {
  const report = checkScreenplay(`第1集
场1-1 日 内 客厅
人物：甲 乙
△气氛十分紧张。
甲：一句。
乙：二句。
甲：三句。
乙：四句。
甲：五句。
乙：六句。`);
  expect(report.warnings).toEqual([]);
  expect(report.styleHints.map(({ code }) => code)).toEqual([
    "abstractAction",
    "dialogueRun"
  ]);
});
