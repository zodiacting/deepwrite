import { splitProseBody } from "./prose-paragraphs";

type Fingerprint = { section: string; features: readonly string[] };

const fingerprints: readonly Fingerprint[] = [
  { section: "黄金三章 · golden-three-chapters.md", features: ["林折", "闭锁", "退租交接单", "八千违约"] },
  { section: "西幻、领主与游戏 · genre-fantasy-lord-game.md", features: ["青铜兵营", "物价十倍", "七日兽潮"] },
  { section: "女频言情 · genre-female-romance.md", features: ["三万八彩礼", "九十平婚前房", "每月三千分配账"] },
  { section: "历史、种田与年代 · genre-history-farming-era.md", features: ["水煮蛋", "县试二十天", "最后一个水煮蛋"] },
  { section: "悬疑与末世 · genre-suspense-apocalypse.md", features: ["红衣宿管", "监控空无一人", "天花板上的红衣宿管"] },
  { section: "都市、系统与高武 · genre-urban-system.md", features: ["沈清梨", "许肆", "树荫下看着凉快"] },
  { section: "废土科幻与手艺经营 · genre-wasteland-scifi-craft.md", features: ["99%良品率", "搓子弹", "辐射税"] },
  { section: "玄幻仙侠 · genre-xuanhuan-xianxia.md", features: ["地火房铜牌", "柴痕", "百年纯阳丹"] },
  { section: "古代种田 · exemplar-ancient-farming-famine.md", features: ["分家字据划锅、地、旧债", "试做的第一份仍留家用"] },
  { section: "末日求生 · exemplar-apocalypse-hoarding.md", features: ["暴雨中便利店像安全点", "主角留最后一次额度并改变去向"] },
  { section: "末世言情 · exemplar-apocalypse-romance.md", features: ["灾前回档让她拒绝重复旧选择", "女主返回背受伤者穿过浓烟"] },
  { section: "年代种田 · exemplar-era-farming.md", features: ["边关发配限时选户", "立约并盘家中口粮"] },
  { section: "女频古言 · exemplar-female-ancient-revenge.md", features: ["当票确认日期", "封店早于出票"] },
  { section: "都市言情 · exemplar-female-modern-romance.md", features: ["防窥玻璃", "车外拍摄说辞"] },
  { section: "女频玄幻仙侠 · exemplar-female-xuanhuan-xianxia.md", features: ["病兽进食习性", "守山人承担守门"] },
  { section: "奇案灵异 · exemplar-folklore-detective.md", features: ["异常体征与通报冲突", "旧伤或身份档记录复验"] },
  { section: "国运民俗 · exemplar-guoyun-folklore.md", features: ["主角按字数提交民俗限制，让参谋读出冲突", "国运连败压顶，旧方案失效"] },
  { section: "历史古代 · exemplar-history-prodigal.md", features: ["败家事由与官面追责重叠", "找到长辈也得背责的位置"] },
  { section: "玄学都市 · exemplar-metaphysics-urban.md", features: ["遗产争执与女主核权责", "盘点损坏旧物和实际收益"] },
  { section: "短篇情绪爆文 · exemplar-short-emotion-hook.md", features: ["急救室和另一场社交在电话里对照", "可查回执与关系物"] },
  { section: "悬疑脑洞 · exemplar-suspense-rules.md", features: ["讲解收益和保护条件的实际边界", "助听物与档案反证广播字幕"] },
  { section: "脑洞反差 · exemplar-urban-brainhole-light.md", features: ["恋综当公费出游", "首笔松弛积分"] },
  { section: "都市高武 · exemplar-urban-system.md", features: ["伴生能力不合条件只获补贴", "对手前两档资源对比"] },
  { section: "废土科幻 · exemplar-wasteland-craft.md", features: ["底舱工人见固定排风费", "六枚合格的虚构耗材"] },
  { section: "传统修仙 · exemplar-xianxia-classic-trials.md", features: ["签筒藏卡槽", "一赔十二", "死亡半区"] },
  { section: "修仙种田 · exemplar-xianxia-farming.md", features: ["三天内交齐灵田租", "半盘苗隔夜对照"] },
  { section: "修仙苟道 · exemplar-xianxia-goudao.md", features: ["盘灵田租耗和丹房缴费", "首批够卖的货验场"] },
  { section: "玄幻暗黑杀伐 · exemplar-xuanhuan-faceslap.md", features: ["荒野险情使收录机制迟于现实压力亮出", "短兵器和到账的能力完成首次可见破防"] }
];

export interface ProseSampleReuseHit {
  section: string;
  matches: { label: string; paragraph: number }[];
}

export function auditProseSampleReuse(text: string): ProseSampleReuseHit[] {
  const paragraphs = splitProseBody(text).paragraphs;
  return fingerprints.flatMap(({ section, features }) => {
    const matches = features.flatMap((label) => {
      const paragraph = paragraphs.findIndex((line) => line.includes(label));
      return paragraph < 0 ? [] : [{ label, paragraph: paragraph + 1 }];
    });
    return matches.length >= 2 ? [{ section, matches }] : [];
  });
}

export function formatProseSampleReuseLine(
  audit: readonly ProseSampleReuseHit[],
  english = false
): string | null {
  if (!audit.length) return null;
  const details = audit
    .map((hit) => {
      const matches = hit.matches
        .map(({ label, paragraph }) => `${label}(P${paragraph})`)
        .join("、");
      return english
        ? `"${hit.section}" (${hit.matches.length} hits: ${matches})`
        : `「${hit.section}」（命中 ${hit.matches.length} 项：${matches}）`;
    })
    .join(english ? "; " : "；");
  return english
    ? `[Sample Reuse Audit] Potential reuse of ${details} -> verify and route as P1 back to the planning stage to swap slots`
    : `【样本挪用机检】疑似复用${details}→ 请核对并按样本挪用 P1 路由回到规划阶段更换槽位`;
}
