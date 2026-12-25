import {
  adaptationPlanEvidence,
  adaptationTrialEvidence,
  scriptEpisodeOffset,
  sameAdaptationEvidence,
  type AdaptationCheckpoint,
  type AdaptationGuideBook
} from "@maomaoxiezuo/contracts/renderer";

export function scriptAdaptationGuideState(
  book: AdaptationGuideBook,
  checkpoint: AdaptationCheckpoint
) {
  const saved = book.draft.sections.filter(({ body }) => body.contentBytes > 0);
  const trial = adaptationTrialEvidence(book);
  const start = scriptEpisodeOffset(book.draft.sections);
  return {
    prepared: book.adaptationSource ? Boolean(book.adaptationSource.preparedAt) : book.documents.some(d=>d.id==="adaptation_progress"),
    hasPlan: book.documents.some(
      ({ id, contentBytes }) => id === "outline" && contentBytes > 0
    ),
    planConfirmed: sameAdaptationEvidence(
      checkpoint.plan?.evidence,
      adaptationPlanEvidence(book)
    ),
    planChanged: Boolean(
      checkpoint.plan &&
      !sameAdaptationEvidence(
        checkpoint.plan.evidence,
        adaptationPlanEvidence(book)
      )
    ),
    trialConfirmed: sameAdaptationEvidence(
      checkpoint.readThrough?.evidence,
      trial
    ),
    saved,
    trialCount: Object.keys(trial).length / 2,
    next: book.draft.sections.find(({ body }, i) => i >= start && !body.contentBytes),
    missingStates: saved.filter(
      ({ characterState }) => !characterState.contentBytes
    ).length
  };
}

export { appendAdaptationPrompt } from "./appendAdaptationPrompt";
