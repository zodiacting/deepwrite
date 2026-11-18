import {
  adaptationPlanEvidence,
  adaptationTrialEvidence,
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
  return {
    prepared: Boolean(book.adaptationSource?.preparedAt),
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
    next: book.draft.sections.find(({ body }) => !body.contentBytes),
    missingStates: saved.filter(
      ({ characterState }) => !characterState.contentBytes
    ).length
  };
}

/** Workflow shortcuts always preserve an unsent draft, and never send it. */
export function appendAdaptationPrompt(draft: string, prompt: string): string {
  if (!draft.trim()) return prompt;
  if (draft === prompt || draft.endsWith(`\n\n${prompt}`)) return draft;
  return `${draft}\n\n${prompt}`;
}
