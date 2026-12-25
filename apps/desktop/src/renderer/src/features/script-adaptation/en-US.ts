export default {
  original: "Original screenplay",
  planEpisodes: "Plan episodes",
  batchDrafting: "Set up a batch in Drafting",
  batchCount: "Episodes",
  batchStart: "Start batch",
  batchStop: "Stop after this turn",
  batchRunning: "Processing episode {episode} of {end}",
  batchHelp:
    "Each batch can contain 1–10 episodes; start another after this batch is saved. Each episode uses model quota, and the next starts only after you approve and save the current episode. Stop this turn in the composer.",
  batchStopped: "Batch stopped. Check this turn and its proposals.",
  batchEvidence:
    "Saved scope or approvals changed. Check the plan, order, pages and end states.",
  batchPages:
    "Check layout, numbering and end state for episode {episode} before resuming.",
  batchPause: "Paused. Review the episode result, finale or pending decisions.",
  batchDone:
    "Saved through episode {episode}. Read the batch before continuing.",
  batchPrompt:
    "Write episode {episode} only. Check the outline or fusion tree, handoff and production settings. Propose the full script only for this blank episode, appending it if needed. Change no other episodes. If outside the plan or finished, stop and end your reply with [OUT OF PLAN] or [FINISHED].",
  freePlan:
    "Plan episodes from this project's settings and available fusion tree, with a goal, conflict and handoff for each. Do not assume a source novel.",
  production: "Production settings",
  commercial: "Commercial",
  mode: "Production mode",
  strategy: "Adaptation scope",
  format: "Script layout",
  originalAuto: "Based on this work",
  auto: "Recommend from source",
  motion: "AI motion comic",
  narrated: "Narrated comic",
  live: "AI live-action drama",
  studio: "Studio",
  classic: "Classic",
  commercialHelp:
    "Keep the leads, story world, signature scenes and ending. Shorten subplots, combine minor roles, reorder events and heighten existing conflict.",
  saveSettings: "Apply to this book",
  settingsHelp:
    "Changes reset plan and trial confirmations. Existing pages stay intact.",
  studioExamplesHelp:
    "The writer receives all three rewritten examples for layout and pacing.",
  probeExample: "Probing after a revealing remark",
  memoryExample: "Returning from a VO flashback",
  subtextExample: "Closing with an unspoken response",
  classicExample:
    "第一集\n1-1 候车厅 日 内\n出场人物：甲，乙\n△甲收起车票。\n乙：不走了？\n（本集完）",

  title: "Novel adaptation",
  source: "Source: {title}",
  details: "Steps and instructions",
  summary: "{saved} episodes with saved text · {missing} missing end states",
  loading: "Checking saved adaptation progress…",
  sourceMissing: "The source novel is unavailable",
  sourceFreeform: "Original/fused screenplay · using this book’s existing plan",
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
    "Answer the current questions above the composer to continue from existing work.",
  running: "Adapting the novel",
  runningHelp:
    "You can view saved materials. Use Stop in the composer if needed, then resume from the saved files.",
  dirty: "The editor has unsaved changes",
  dirtyHelp:
    "Save your edits before recording plan approval or a trial read-through. Your unsent composer draft is preserved.",
  model: "Choose an available model",
  modelHelp:
    "Choose an available model. If none is available, open model settings. Service or quota errors do not remove saved work.",
  plan: "Confirm the plan for this scope",
  planHelp:
    "Set the format, audience and adaptation boundaries. Reuse existing plans and fill only the current episode’s gaps; a full season plan is optional.",
  planChanged: "The saved plan has changed",
  planChangedHelp:
    "Your earlier confirmation is preserved. Review changes to characters, plot or outline and confirm the affected scope again. Saved episodes remain available.",
  write: "Ready for the first trial episode",
  writeHelp:
    "Check the source for the agreed scope, write full action and dialogue, review the same draft, then submit changes for saving.",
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
  selectModel: "Choose model",
  planAction: "Plan current section",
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
    "Check the event list, character cards and adaptation progress. Refer to source text as needed.",
  planStep: "2. Plan and save",
  planStepHelp:
    "Agree on boundaries, character handling, plot, setups and episode mappings. Accept changes, inspect the saved files, then confirm this scope’s plan.",
  writeStep: "3. Write and review",
  writeStepHelp:
    "Refer to linked events or source passages as needed. Check viewpoint, visible action and continuity in the same draft after revisions.",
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
    "Pending changes: inspect and accept/reject. Model or quota: change the composer model or check settings. Unavailable source: open the story-block library or restore the linked novel. File conflict: preserve edits and compare again. After reopening, prepare continuation to read saved files; no new decomposition is required.",
  skills:
    "Suggested manual selections: Story Development and Episodes, Screenplay and Dialogue, Independent Review. Reuse authorized bindings; skills are not selected automatically.",
  wholeAction: "Plan a full-book comic drama",
  wholeHelp:
    "Review the request before sending. Full-book plans include seasons and scenes for the first three episodes.",
  wholePrompt:
    "Adapt the linked story-block events into a commercial comic drama. Read progress and linked materials, browse the event list and refer to source text as needed. Choose events to retain, merge, reorder or cut. Aim for strong pacing, frequent hooks, clear motives and coherent causality. Detail the first three episodes or current unit. List each episode’s core events and major trade-offs for quick review. Adjust transitions, supporting roles and dialogue for screen playability. Save to existing character, plot, setup and outline files. Do not draft yet.",
  wholeLongPrompt:
    "Adapt the linked novel into a commercial comic drama. Read progress and linked materials, browse long-book chapters and event references as needed. Choose events to retain, merge, reorder or cut. Aim for strong pacing, frequent hooks, clear motives and coherent causality. Detail the first three episodes or current unit. List each episode’s core events and major trade-offs for quick review. Adjust transitions, supporting roles and dialogue for screen playability. Save to existing character, plot, setup and outline files. Do not draft yet.",
  preflight: "Pre-production checks",
  preflightHelp:
    "Local format checks do not assess story, performance or pacing; style hints are review prompts, not quality judgments.",
  checkAction: "Check saved episodes",
  stopCheck: "Stop check ({count} read)",
  checked:
    "Checked {count} episodes. Select a title to open it. Line numbers include blank lines.",
  readFailed: "Read failed or the version changed. Refresh the work and retry.",
  inventory:
    "{scenes} scenes · {locations} locations · {characters} cast · {dialogue} dialogue lines",
  gap: "An earlier episode is empty or numbering skips. Check continuity.",
  noWarning: "No formatting issues found by these checks.",
  moreWarnings:
    "{count} more issues. Check again after fixing the earlier lines.",
  styleHintLabel: "Style hint: ",
  lineWarning: "Line {line} · {message}",
  episodeTitle: "Use 第1集 or 第一集 for Studio, 第一集 for Classic.",
  sceneHeading:
    "Include number, place, time and interior or exterior in the scene heading.",
  sceneOrder: "Check episode and scene order. Expected {detail}.",
  castLine: "Use 人物：甲 乙 for Studio or 出场人物：甲，乙 for Classic.",
  noScene: "No scene found.",
  noAction: "No △ action found in this scene. Check what can be shown.",
  unknownSpeaker:
    "{detail} is missing from the scene cast. Check the voice source.",
  mixedVoice: "OS and VO appear together.",
  missingLine: "Dialogue is missing after the speaker.",
  bodyLine: "Check action, dialogue or note formatting.",
  episodeEnd: "Only Classic needs a single final （本集完） line.",
  auditAction: "Prepare story and continuity review",
  auditPrompt:
    "Review only, without edits. Compare the approved story, selected event references, saved episodes and end states through the latest episode. Check choices, consequences, viewpoint shifts, who knows what, payoffs, prop locations, entrances, exits and playable action and speech. Prioritize issues by impact, with episode, scene, evidence, likely misunderstanding and minimal fix. At the finale check the main story, emotional promise and unresolved setups.",
  planPrompt:
    "Read adaptation progress and linked materials. Browse the event list and refer to source passages as needed. Choose events to retain, merge, reorder or cut. Plan clear motives, commercial pacing, the main story and setups. List each episode’s core events and main trade-offs for quick review. Do not draft yet. Reuse approved plans and propose saves to native documents for acceptance.",
  writePrompt:
    "Write the full first episode for the agreed scope. Read the event summary and needed references, then clarify character motives and knowledge. Follow the saved production mode and script layout. Strengthen playability through coherent transitions, consolidated roles and refined dialogue. Check choices, consequences, the opening problem, payoff and handoff after revisions. Keep review and source notes separate. Propose saves to episode text and end state for acceptance.",
  continuePrompt:
    "Read adaptation progress, accepted settings, episode plan, saved episode text and end states. Continue from the last saved scope; finish incomplete scenes first and preserve accepted text. Fill only required gaps and ask about major changes. Keep exact source checks, complete writing, scene checks for viewpoint, prior promises and new outcomes, and proposal-based saving.",
  statesPrompt:
    "Preserve accepted episode text. Check each saved episode’s final knowledge, emotion, relationships, props and unresolved setups, then propose missing end-state saves. Record only successfully saved work in adaptation progress. Do not rewrite the episode text."
};
