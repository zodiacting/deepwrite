import { registerFeatureMessages } from "../../i18n";
import enUS from "./messages/en-US";
import zhCN from "./messages/zh-CN";

export const transformationT = registerFeatureMessages(
  "extras.longBookTransformation",
  { "zh-CN": zhCN, "en-US": enUS }
);

export const transformationActionOptions = () =>
  (["keep", "compress", "merge", "delete", "move"] as const).map((value) => ({
    value,
    label: transformationT(value)
  }));
