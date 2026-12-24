import { getActiveLocale } from "../i18n";
const genreEnglish: Readonly<Record<string,string>> = {"都市逆袭":"Urban comeback","甜宠":"Sweet romance","古装权谋":"Court intrigue","重生穿越":"Rebirth / time travel","家庭伦理":"Family drama","复仇爽剧":"Revenge","玄幻修仙":"Cultivation fantasy","末日生存":"Survival","系统脑洞":"System fantasy","喜剧":"Comedy","灵异志怪": "Folklore", "无限流": "Infinite worlds", "青春校园": "Campus", "体育竞技": "Sports", "职业行业": "Professions", "娱乐文娱": "Entertainment", "轻小说": "Light novel", "都市异能": "Urban powers", "家庭婚恋": "Family", "日常治愈": "Cozy fiction", "冒险探索": "Adventure", "神话传说": "Mythology"};
import { t } from "../i18n";
import type { TranslationKey } from "../i18n/messages";

// These keys are persisted contract values, not translated UI text.
const genreKeys: Readonly<Record<string, TranslationKey>> = {
  世情: "components.catalogLabels.socialFiction",
  追妻: "components.catalogLabels.romanticReconciliation",
  科幻: "components.catalogLabels.scienceFiction",
  悬疑: "components.catalogLabels.mystery",
  其他: "components.catalogLabels.other",
  玄幻: "components.catalogLabels.easternFantasy",
  奇幻: "components.catalogLabels.fantasy",
  武侠: "components.catalogLabels.martialArts",
  仙侠: "components.catalogLabels.cultivationFantasy",
  都市: "components.catalogLabels.urban",
  现实: "components.catalogLabels.realism",
  历史: "components.catalogLabels.historical",
  军事: "components.catalogLabels.military",
  言情: "components.catalogLabels.romance",
  末世: "components.catalogLabels.apocalypse",
  游戏: "components.catalogLabels.gaming",
  古言: "components.catalogLabels.ancientRomance",
  年代: "components.catalogLabels.periodFiction",
  种田: "components.catalogLabels.farmingFiction",
  快穿: "components.catalogLabels.quickTransmigration"
};
const formatKeys: Readonly<Record<string, TranslationKey>> = {
  正文: "components.catalogLabels.manuscript",
  设定: "components.catalogLabels.setting",
  技能: "components.catalogLabels.skill",
  素材: "components.catalogLabels.material",
  账本: "components.catalogLabels.ledger"
};
const fontKeys: Readonly<Record<string, TranslationKey>> = {
  system: "components.catalogLabels.fontSystem",
  sans: "components.catalogLabels.fontSans",
  song: "components.catalogLabels.fontSong",
  kai: "components.catalogLabels.fontKai",
  fangsong: "components.catalogLabels.fontFangsong",
  yuan: "components.catalogLabels.fontYuan"
};

export function genreLabel(value: string): string {
  const key = genreKeys[value];
  return key ? t(key) : getActiveLocale()==="en-US" ? genreEnglish[value] ?? value : value;
}

export function documentFormatLabel(value: string | undefined): string {
  const key = value && formatKeys[value];
  return key ? t(key) : (value ?? "");
}

export function builtinFontLabel(value: string, fallback: string): string {
  const key = fontKeys[value];
  return key ? t(key) : fallback;
}
