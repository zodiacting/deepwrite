import { t } from "../i18n";
import type { MaomaoxiezuoApi } from "@maomaoxiezuo/contracts";
import { useLazyModelFeature } from "./useLazyModelFeature";
export function useLazyRevisionAnalysis(options: {
  api: () => MaomaoxiezuoApi | undefined;
}) {
  return useLazyModelFeature(
    t("workspace.lazyRevisionAnalysis.revisionAnalysis"),
    async () => {
      const { useRevisionAnalysis } = await (
        await import("../extras/revision-analysis/loader")
      ).loadController();
      return useRevisionAnalysis(options);
    }
  );
}
