export default {
  title: "Novel adaptation",
  source: "Source: {title}",
  details: "Steps and instructions",
  summary: "{saved} episodes with saved text · {missing} missing end states",
  loading: "Checking saved adaptation progress…",
  sourceMissing: "The source novel is unavailable",
  sourceMissingHelp:
    "Your screenplay is preserved. Restore or open the novel before checking new source passages; summaries cannot establish unknown facts.",
  prepare: "Prepare source materials",
  prepareHelp:
    "Carry over characters, plot points, setups and chapter cards. Existing plans and edits are preserved. Source copies are not approved adaptation decisions.",
  progressError: "Progress cannot be read yet",
  progressErrorHelp:
    "Existing content is preserved. Check again, or open Adaptation progress to inspect an edited record.",
  review: "Review pending changes first",
  reviewHelp:
    "Chat text is not a saved episode. Expand the changes in the conversation and accept or reject them; compare the latest file if a conflict occurs.",
  question: "A decision needs your answer",
  questionHelp:
    "Answer the current questions above the composer so the writing room can continue with existing results.",
  running: "The writing room is working",
  runningHelp:
    "You can view saved materials. Use Stop in the composer if needed, then resume from the saved files.",
  dirty: "The editor has unsaved changes",
  dirtyHelp:
    "Save your edits before recording plan approval or a trial read-through. Your unsent composer draft is preserved.",
  model: "Choose an available model",
  modelHelp:
    "Choose an available model. If none is available, open model settings. Service or quota errors do not remove saved work.",
  team: "Check the writing room and team mode",
  teamHelp:
    "Enable or bind the Short Drama Writing Room, then choose team mode. Select skills as needed; valid bindings can be reused.",
  plan: "Confirm the plan for this scope",
  planHelp:
    "Set the format, audience and adaptation boundaries. Reuse existing plans and fill only the current episode’s gaps; a full season plan is optional.",
  planChanged: "The saved plan has changed",
  planChangedHelp:
    "Your earlier confirmation is preserved. Review changes to characters, plot or outline and confirm the affected scope again. Saved episodes remain available.",
  write: "Ready for the first trial episode",
  writeHelp:
    "Check the source for the agreed scope, write full action and dialogue, review independently, then submit changes for saving.",
  states: "Complete saved episode end states",
  statesHelp:
    "Keep the saved text. Check knowledge, relationships, props and unresolved setups, then save missing states before the next episode.",
  trial: "Read the trial episodes together",
  trialHelp:
    "Read and speak the first {count} episodes to assess voices, emotion, causality and transitions. Recheck after edits; automated review cannot replace your experience.",
  continue: "Continue from saved episodes",
  continueHelp:
    "Read the saved plan, preceding episode and end state before writing the next. Keep the established direction.",
  recover: "The turn stopped; resume from files",
  recoverHelp:
    "Check the conversation’s error details, resolve model, quota or file conflicts, then resume from saved work. Unaccepted drafts are not saved episodes.",
  openSource: "Open source",
  restoreSource: "Restore source",
  retry: "Check again",
  reviewAction: "View pending changes",
  questionAction: "View questions",
  configure: "Configure team",
  selectTeam: "Use team mode",
  selectModel: "Choose model",
  planAction: "Prepare planning request",
  writeAction: "Prepare first episode",
  continueAction: "Prepare continuation",
  statesAction: "Prepare end states",
  trialAction: "Read trial text",
  promptHint:
    "Prepare fills the composer for you to edit and send. Existing drafts are preserved.",
  confirmed: "Current saved version confirmed",
  unconfirmed: "No author confirmation recorded",
  changed: "Documents changed. Check again before confirming.",
  saved: "Author confirmation saved in Adaptation progress.",
  failure: "The action did not finish. Existing content is preserved.",
  confirmPlan: "I confirm this scope’s plan",
  confirmTrial: "I read the trial; continue this direction",
  confirmHint:
    "Read the relevant saved files before confirming. Confirmation covers this version, not the entire season.",
  sourceStep: "1. Carry over sources",
  sourceStepHelp:
    "Check source mappings, character cards and adaptation progress. Source copies await adaptation decisions; original text is read from the linked novel.",
  planStep: "2. Plan and save",
  planStepHelp:
    "Agree on boundaries, character handling, plot, setups and episode mappings. Accept changes, inspect the saved files, then confirm this scope’s plan.",
  writeStep: "3. Write and review",
  writeStepHelp:
    "Check exact source passages and context. Writer 09 drafts; reviewer 17 independently reviews and rechecks the same version. Continue by complete scenes when capacity is limited.",
  saveStep: "4. Accept and check files",
  saveStepHelp:
    "Read and accept the changes. Each episode has separate text and end-state files. Chat replies and pending proposals are not saved work.",
  trialStep: "5. Read together and continue",
  trialStepHelp:
    "Try three episodes or a complete story segment. Read aloud and confirm the direction. Plan the next unit and write one episode at a time; reopen by reading saved files.",
  records: "Source mapping",
  progress: "Adaptation progress",
  outline: "Outline and episode map",
  characters: "Characters",
  plot: "Main plot",
  foreshadowing: "Setups by scene",
  episode: "{title}: text",
  state: "{title}: end state",
  documents: "View saved files",
  planStatus: "Plan confirmation: {status}",
  savedStatus: "Saved text does not imply final approval or a read-through.",
  noEpisodes: "No episode text has been saved yet.",
  sourceChanged:
    "The source changed after preparation. Compare affected content and approve synchronization; manual edits are never silently replaced.",
  recoveryTitle: "How to resume",
  recoveryHelp:
    "Pending changes: inspect and accept/reject. Model or quota: change the composer model or check settings. Missing source: restore the novel. File conflict: preserve edits and compare again. After reopening, prepare continuation to read saved files; no new decomposition is required.",
  skills:
    "Suggested manual selections: Writing Room, Story Development and Episodes, Screenplay and Dialogue, Independent Review. Reuse authorized bindings; skills are not selected automatically.",
  planPrompt:
    "Read adaptation progress, existing plans and relevant original passages. Confirm format, audience and trial scope with me; propose options for unspecified requirements and group major decisions. Stay faithful to characters, events and dialogue. Fill only this scope’s character, plot, setup and episode mappings; do not draft yet. Reuse approved plans and propose saves to native documents for my acceptance.",
  writePrompt:
    "Write the full first episode for the agreed scope. Check exact source passages, context and character knowledge; do not substitute summaries. Preserve effective lines, information, emotional actions and reactions. Follow the current Chinese AI-drama template with full action and dialogue. Reviewer 17 independently reviews and rechecks the same draft. Keep review and source notes separate. Propose saves to episode text and end state for my acceptance. Continue by complete scenes if capacity runs out.",
  continuePrompt:
    "Read adaptation progress, accepted settings, episode plan, saved episode text and end states. Continue from the last saved scope; finish incomplete scenes first and preserve accepted text. Fill only required gaps and ask about major changes. Keep exact source checks, complete writing, reviewer 17’s independent review and revision check, and proposal-based saving.",
  statesPrompt:
    "Preserve accepted episode text. Check each saved episode’s final knowledge, emotion, relationships, props and unresolved setups, then propose missing end-state saves. Record only successfully saved work in adaptation progress. Do not rewrite the episode text."
};
