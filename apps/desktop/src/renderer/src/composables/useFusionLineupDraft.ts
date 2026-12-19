import { computed, ref, watch, type Ref } from "vue";
import { estimateConversationPromptTokens } from "@maomaoxiezuo/contracts/renderer";
import {
  chapterJob,
  trackFor,
  type ChapterBook
} from "../utils/fusionChapters";
import { samplePrompt } from "../utils/fusionOpeningSample";
import { transferMenu } from "../utils/fusionTransfer";
import type { RecallChoice } from "../utils/fusionRecall";
import { continuationJob, priorRounds } from "../utils/fusionContinuation";
import type { Lineup } from "../utils/fusionLineup";
import { lineupSeed, lineupPrompt } from "../utils/fusionLineupDraft";
import { rewriteJob, type RewriteChoice } from "../utils/fusionRewrite";
import { reviewLineup } from "../utils/fusionLineupReview";
import {
  volumeMenu,
  volumePlan,
  type VolumeChoice
} from "../utils/fusionVolumes";

const price = (prompt: () => string | undefined) =>
  computed(() => {
    const message = prompt();
    return message ? estimateConversationPromptTokens({ message }) : 0;
  });
// All previews, transfers and prices derive from the same version and language.
export function useFusionLineupDraft(
  plan: Readonly<Ref<Lineup | undefined>>,
  version: Readonly<Ref<ChapterBook | undefined>>,
  en: Readonly<Ref<boolean>>
) {
  const review = computed(() =>
    version.value
      ? reviewLineup(version.value.plan, version.value.story)
      : undefined
  );
  const message = computed(() =>
    plan.value ? lineupPrompt(plan.value, en.value) : ""
  );
  const continuation = computed(() =>
    version.value && plan.value && !review.value?.issues.length
      ? continuationJob(version.value, plan.value, en.value)
      : undefined
  );
  const rewrite = ref<RewriteChoice>();
  const revision = computed(() =>
    version.value && rewrite.value
      ? rewriteJob(version.value, rewrite.value, en.value)
      : undefined
  );
  const revisionCost = price(() => revision.value?.prompt);
  const choices = ref<VolumeChoice>({});
  watch(
    version,
    () => {
      choices.value = {};
      rewrite.value = undefined;
    },
    { flush: "sync" }
  );
  const menu = computed(() =>
    version.value && !review.value?.issues.length
      ? volumeMenu(version.value)
      : undefined
  );
  const volume = computed(() =>
    version.value
      ? volumePlan(version.value, menu.value, choices.value)
      : undefined
  );
  const nextJob = computed(() =>
    version.value && volume.value
      ? continuationJob(version.value, volume.value.plan, en.value)
      : undefined
  );
  const volumeCost = price(() => nextJob.value?.prompt);
  const continuationCost = price(() => continuation.value?.prompt);
  const cost = price(() => message.value);
  const usable = computed(
    () => !!plan.value?.loop.trim() && !!plan.value.units.length
  );
  const incomplete = computed(
    () => plan.value?.settings.find((s) => s.locked && !s.value.trim())?.kind
  );
  const local = computed(() =>
    plan.value && usable.value ? lineupSeed(plan.value, en.value) : undefined
  );
  const track = computed(() =>
    version.value ? trackFor(version.value) : undefined
  );
  // One send, one active track. A version, starting point or accepted batch
  // change resets the selection; an error or stop leaves it available to edit.
  const recallChoice = ref<RecallChoice>("auto");
  watch(
    [version, track, () => track.value?.batches.length],
    () => {
      recallChoice.value = "auto";
    },
    { flush: "sync" }
  );
  const job = computed(() =>
    version.value && !review.value?.issues.length
      ? chapterJob(version.value, en.value, recallChoice.value)
      : undefined
  );
  const sampleJob = computed(() => {
    const v = version.value;
    if (
      !v?.plan.opening ||
      v.start !== 1 ||
      rewrite.value ||
      track.value?.batches.length ||
      review.value?.issues.length
    )
      return;
    return { prompt: samplePrompt(v.plan, v.story, en.value) };
  });
  const sampleCost = price(() => sampleJob.value?.prompt);
  const chapterCost = price(() => job.value?.prompt);
  const handoff = computed(() =>
    version.value && review.value
      ? transferMenu(version.value, review.value, en.value)
      : undefined
  );
  const ranges = computed(() => handoff.value?.parts ?? []);
  const rangeIndex = ref<number>();
  watch(
    [version, track, () => track.value?.batches.length, en],
    () => {
      rangeIndex.value = undefined;
    },
    { flush: "sync" }
  );
  const range = computed(
    () => ranges.value[rangeIndex.value ?? -1] ?? ranges.value.at(-1)
  );
  const draft = computed(() =>
    version.value ? (range.value?.seed ?? handoff.value?.single) : local.value
  );
  const earlierCount = computed(() =>
    version.value && !review.value?.issues.length
      ? priorRounds(version.value)?.at(-1)?.chapters.at(-1)?.n
      : undefined
  );
  return {
    review,
    message,
    continuation,
    choices,
    menu,
    volume,
    nextJob,
    volumeCost,
    continuationCost,
    cost,
    usable,
    incomplete,
    local,
    track,
    job,
    recallChoice,
    chapterCost,
    sampleJob,
    sampleCost,
    ranges,
    rangeIndex,
    range,
    draft,
    earlierCount,
    rewrite,
    revision,
    revisionCost
  };
}
