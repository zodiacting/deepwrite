import {
  ContinuityStateDraftSchema,
  type ContinuityStateDraft,
  type ContinuityStateTaskInput
} from "@maomaoxiezuo/contracts/renderer";

export interface ContinuityStateDraftCoordinatorOptions {
  debounceMs?: number;
  extract(input: ContinuityStateTaskInput, signal: AbortSignal): Promise<ContinuityStateDraft | undefined>;
  onDraft(draft: ContinuityStateDraft): void;
  setTimer?(callback: () => void, delayMs: number): ReturnType<typeof setTimeout>;
  clearTimer?(timer: ReturnType<typeof setTimeout>): void;
}

interface ScheduledExtraction {
  controller: AbortController;
  timer?: ReturnType<typeof setTimeout>;
}

export function isCurrentContinuityStateDraft(
  input: ContinuityStateTaskInput,
  candidate: unknown
): candidate is ContinuityStateDraft {
  const parsed = ContinuityStateDraftSchema.safeParse(candidate);
  if (!parsed.success) return false;
  const draft = parsed.data;
  return (
    draft.workspaceType === input.workspaceType &&
    draft.workspaceId === input.workspaceId &&
    draft.sectionId === input.sectionId &&
    draft.sourceRevision === input.sourceRevision &&
    draft.sectionTitle === input.sectionTitle &&
    draft.foreshadowing.length === input.foreshadowing.length &&
    new Set(draft.foreshadowing.map(b=>b.beatId)).size === input.foreshadowing.length &&
    input.foreshadowing.every(b=>draft.foreshadowing.some(d=>d.beatId===b.beatId)) &&
    draft.foreshadowing.every(
      ({ status, quote }) =>
        (status === "missed" && quote.length === 0) ||
        (status === "committed" && quote.length > 0 && input.body.includes(quote))
    )
  );
}

/** Debounces per saved chapter/episode and discards obsolete async results. */
export function createContinuityStateDraftCoordinator(
  options: ContinuityStateDraftCoordinatorOptions
) {
  const debounceMs = options.debounceMs ?? 18_000;
  const setTimer = options.setTimer ?? setTimeout;
  const clearTimer = options.clearTimer ?? clearTimeout;
  const scheduled = new Map<string, ScheduledExtraction>();

  let disposed = false;

  function cancel(key: string): void {
    const current = scheduled.get(key);
    if (!current) return;
    if (current.timer !== undefined) clearTimer(current.timer);
    current.controller.abort();
    scheduled.delete(key);
  }

  function schedule(input: ContinuityStateTaskInput, immediate = false): void {
    if (disposed) return;
    const key = `${input.workspaceType}\u0000${input.workspaceId}\u0000${input.sectionId}`;
    cancel(key);
    const next: ScheduledExtraction = { controller: new AbortController() };
    scheduled.set(key, next);
    next.timer = setTimer(() => {
      delete next.timer;
      void options.extract(input,next.controller.signal).then(
        (candidate) => {
          if (
            disposed ||
            scheduled.get(key) !== next ||
            !isCurrentContinuityStateDraft(input, candidate)
          )
            return;
          options.onDraft(ContinuityStateDraftSchema.parse(candidate));
        },
        () => {
          // Background extraction is intentionally silent; the editor remains usable.
        }
      ).finally(()=>{ if (scheduled.get(key)===next) scheduled.delete(key); });
    }, immediate ? 0 : debounceMs);
  }

  function invalidate(input: Pick<ContinuityStateTaskInput, "workspaceType" | "workspaceId" | "sectionId">): void {
    cancel(`${input.workspaceType}\u0000${input.workspaceId}\u0000${input.sectionId}`);
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    for (const key of scheduled.keys()) cancel(key);
  }

  return { schedule, invalidate, dispose };
}
