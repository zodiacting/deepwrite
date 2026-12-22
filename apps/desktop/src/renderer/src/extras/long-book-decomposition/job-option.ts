import type {
  CatalogSnapshot,
  LongBookSummary,
  LongBookDecompositionJob
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator, locale } from "../../i18n";

const t = createScopedTranslator("extras.longBookDecomposition");
/** Name the actual destination so two runs of the same source remain distinguishable. */
export function decompositionJobOption(
  job: LongBookDecompositionJob,
  books: readonly LongBookSummary[],
  catalog: CatalogSnapshot | null
) {
  const target = job.target;
  const title =
    (target?.kind === "long"
      ? books.find(({ id }) => id === target.bookId)?.title
      : target?.kind === "material-group"
        ? catalog?.materialGroups.find(({ id }) => id === target.groupId)?.title
        : undefined) ??
    (job.targetSelection?.action === "create"
      ? job.targetSelection.title.trim() || job.source.title
      : job.source.title);
  const date = new Date(job.createdAt).toLocaleString(locale.value, {
    dateStyle: "short",
    timeStyle: "short"
  });
  return {
    value: job.id,
    label: `${title} · ${date} · ${job.mode === "story-blocks" ? t("storyBlocks") : job.mode === "materials" ? t("materials") : job.writingIntent === "screenplay_adaptation" ? t("adaptation") : t("continuation")}`,
    description: `${job.source.title} · ${job.phase === "registry" ? t("registryPhase") : t(job.phase)}`
  };
}
