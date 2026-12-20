export default {
  fpHistory: "Review coverage (last 20 passages per book)",
  fpNav: "Find ideas with AI",
  fpImport: "Choose TXT files (up to {count})",
  fpImportFailed:
    "Import incomplete. {count} slots left. Already imported books are in the analysis library.",
  fpTitle: "Start with the openings",
  fpWorkflow:
    "Process one passage per book in turn. Blend as soon as two books yield highlights.",
  fpEmpty:
    "Import TXT files or add saved analysis sources in Use my books. A folder represents one book. Pasted text, works in progress and curated cases are excluded.",
  fpScope:
    "Only the saved editions below. Up to 1,200 characters per passage; recognized front matter and fragments under 8 characters are skipped.",
  fpLoading: "Checking editions and progress…",
  fpReload: "Reload",
  fpCoverage: "{done} of {total} passages · {count} highlights",
  fpReset: "Clear progress",
  fpResetAsk:
    "Clear progress and discoveries for this edition of {book}? The manuscript and highlights already added to the blend stay intact.",
  fpOpening: "Openings only",
  fpContinue: "Opening → middle → ending → fill gaps",
  fpBudget: "Request limit (1–20)",
  fpPlan: "Review {count} passages · estimated input {tokens} tokens",
  fpConsent:
    "I have permission to send these passages to the selected model. Allow up to {count} requests this round, not a monetary cap.",
  fpStart: "Start round",
  fpPause: "Pause after passage",
  fpStopping: "Finishing passage…",
  fpPaused: "Paused. Saved {count} passages this round.",
  fpDone:
    "Finished {count} passages. Passages without reliable highlights count toward progress only.",
  fpStopped:
    "Interrupted. Saved {count} passages. Confirm a new round to retry.",
  fpFailed:
    "Stopped: request incomplete, unverified evidence or changed edition. Check model, source and progress.",
  fpInvalid: "Enter a whole number between 1 and 20.",
  fpNext: "No unread openings. Switch scope to continue from saved progress.",
  fpEnd: "Nothing left to read, or the 2,000-highlight limit was reached.",
  fpLifecycle:
    "Reading continues across tabs. Closing stops scheduling; sent requests may still incur charges. Reopen the same saved edition and confirm to resume.",
  fpActive: "Reading",
  fpFound: "Discovered highlights · {count}",
  fpPair: "Try this pairing",
  fpTakePair: "Add pair and review",
  fpComplement:
    "Two different types from separate books. Let the first choice cause the second consequence. You decide what to use.",
  fpParallel:
    "Similar appeals from two books. Try opposing choices in the same dilemma.",
  fpStakes: "Stakes",
  fpReversal: "Reversal",
  fpBond: "Relationship",
  fpGrowth: "Growth",
  fpMystery: "Mystery",
  fpEvidence: "Verify quote",
  fpMore: "Show more",

  sfCasePassage: "Excerpt with the supporting quotation highlighted",
  sfMySources: "Back to my books",
  sfMechanism: "Transferable idea:",
  sfCaseContext: "Review excerpt, setup and payoff",
  sfOfficial: "Curated cases",
  sfPreview: "Local reading samples",
  sfSeparation:
    "Combine these with your own books. Private material never enters the public library.",
  sfPreviewHint:
    "Local demonstration only. These are neither published novels nor approved public cases.",
  sfCasesUnavailable: "Online cases unavailable. Retry or use your own books.",
  sfNoCases: "No approved cases yet. Start with your own novels.",
  sfCurated:
    "Only excerpts cleared for public display are shown. Only the transferable idea is used in fusion.",
  sfSetup: "Setup:",
  sfPayoff: "Payoff:",
  sfChooseCase: "Choose a book and chapter",
  sfTakeCase: "Add highlight for review",
  sfCaseAdded: "Already added",
  sfCaseLimit: "Five-book limit reached",
  sfTitle: "Story fusion",
  sfIntro: "Import a novel or paste a passage to find ideas.",
  sfClose: "Close story fusion",
  sfRead: "Use my books",
  sfMix: "Review picks ({count})",
  sfChosen: "{books} books · {count} / {limit} highlights selected",
  sfSources: "Add a reference novel",
  sfTxt: "Import TXT",
  sfFolder: "Chapter folder",
  sfPaste: "Paste excerpt",
  sfLibrary: "Choose an import or a long-form project",
  sfImported: "Imported · {count} chapters",
  sfWorkspace: "Workspace · saved manuscript",
  sfImportHint:
    "A folder imports as one book. Only import material you have permission to process. Imports stay in the current workspace’s analysis library. Pasted excerpts are temporary.",
  sfBook: "Book or draft title",
  sfChapter: "Chapter title",
  sfPasteHint: "Paste the chapter text here (up to 12,000 characters).",
  sfPasted: "Pasted",
  sfAdd: "Add reference",
  sfListError:
    "Cannot read imported sources. Check the workspace or paste an excerpt.",
  sfReadError:
    "Cannot open this version. Check the file, workspace and chapter. Remove and reselect updated sources.",
  sfRepeated: "This manuscript is already included. Choose another book.",
  sfNoBody: "No saved manuscript chapters yet. Choose another novel.",
  sfConfirmRemove:
    "Remove this reference and its highlights? The original import or project will not be deleted.",
  sfRemoveBook: "Remove reference",
  sfFind: "Search by chapter or number (first 80 matches)",
  sfRange: "Characters {start}–{end}",
  sfPrev: "Previous",
  sfNext: "Next",
  sfOriginal: "Original text",
  sfSelect: "Select at least 8 characters above, or use the current page.",
  sfWholePage: "Use whole page",
  sfEmpty: "Which moment made you keep reading?",
  sfExample:
    "Why does someone defend an enemy in public? Why must a family give up the very thing it fought to win? Start with the passages where those choices happen, then ask what would force one person to face both.",
  sfPrivacy:
    "Reading and manual notes do not call a model. Manual notes last until you close this window. Reading rounds save progress by account and edition. Send the new story to the incubator to save and evaluate it.",
  sfExcerpt: "Current excerpt · {count} characters",
  sfManual: "Manual note",
  sfRecord: "Add manual note",
  sfConsent:
    "Allow sending the displayed excerpt to the selected model for analysis. No other chapters are included.",
  sfExtract: "Send excerpt and extract",
  sfMissing: "Read a source and record or extract a highlight first.",
  sfGenre: "Example: Historical politics",
  sfIntent: "Other requests (optional)",
  sfContext: "Read the source page",
  sfEvent: "What happened:",
  sfAppeal: "Why readers might continue:",
  sfFocus: "Idea to borrow",
  sfUnlock: "Unlock",
  sfLock: "Lock as essential",
  sfRemove: "Remove highlight",
  sfNeedTwo:
    "Select highlights from at least two books. Source titles, excerpts and analysis are not included.",
  sfSamePassage:
    "This case overlaps a passage from another source. Choose a different novel.",
  sfCheck:
    "Select distinct excerpts of at least 8 characters. Check for blank or repeated ideas and rewrite copied phrases.",
  sfBlendHint:
    "Only selected ideas, locks, genre and brief go into a fresh request. No source passages are attached.",
  sfGenerate: "Generate new story",
  sfWhy: "How the ideas work together",
  sfHandoff: "Open in incubator to save and evaluate →",
  sfDiscard:
    "Stop scheduling new passages, keep saved progress and discard temporary highlights, pasted excerpts and current results? Imported books and saved ideas stay intact.",
  sfStale:
    "The source or account changed. Check the version and reselect the sources.",
  sfInvalidQuote:
    "No unique verbatim evidence was verified. No highlight was added. Narrow the selection or record a manual note.",
  sfInvalidPitch:
    "Incomplete, malformed or copied output was rejected. Adjust the highlights and try again.",
  geneOrigin:
    "These are original writing exercises, not excerpts or analyses of published novels. For real source texts, open Story fusion in the sidebar.",
  incReplace: "Replace the unsaved text in this field with the selected reply?",
  incTitle: "Idea incubator",
  incubate: "Take this brief and selected ideas to the incubator →",
  incClose: "Close incubator",
  incNew: "New idea",
  incLoading: "Loading private ideas…",
  incRetry: "Reload private ideas",
  incOpenGenre: "Open genre",
  incTab_evaluate: "Reader test",
  readStage_click: "Click",
  readStage_stay: "Opening",
  readStage_next: "Next chapter",
  readStage_series: "Staying power",
  readStage_blind: "Guess genre",
  readQuestion_blind:
    "Without the title or genre, what kind of book does this read like?",
  readHint_blind:
    "Compare the reader's impression of the choices and rewards with what you intended.",
  readBlindNote:
    "Treat this as a blind read, not a request to switch genres. Address the mismatch while keeping the intended genre:",
  readBlindTarget: "Your intended genre: {genre} (local comparison only)",
  readBlindPrivacy:
    "A fresh chat with just the saved blurb, hook and opening. No title or genre field, sources, arc or decisions. In-text clues may remain.",
  readBlindEmpty: "Save a blurb, hook or opening before the blind read.",
  readStage_revise: "Revise",
  readQuestion_click: "Would you open this book based on its title and blurb?",
  readQuestion_stay: "Which opening line makes you want to read on?",
  readQuestion_next: "What do you need to find out after this chapter?",
  readQuestion_series: "What changes after the first payoff?",
  readQuestion_revise: "If you could change one thing, what would it be?",
  readHint_click:
    "Compare blurbs and hooks anonymously. Ask the model to check the title’s promise.",
  readHint_stay:
    "Compare saved openings. The model can draft a short reading sample and flag the emotion, conflict and chapter hook.",
  readHint_next:
    "Compare the first three chapters and relationships. Does one win cause the next problem?",
  readHint_series:
    "Compare arcs and conflict. Check escalation and fatigue against the intended length, not a fixed target.",
  readHint_revise:
    "Compare premises and ingredients. Try a new blurb for a weak spot, keeping the original intact.",
  readPrivacy:
    "Pick any step. Send only this version, relevant decisions and, for revision, the visible focus. The comparison stays local. Results last until this window closes and are not market data.",
  readOther: "Compare with another idea or version",
  readBlind: "Blind read",
  readPairHint:
    "Random order. Read before revealing the sources. Saved text only, no model call or edits.",
  readNeedPair:
    "Blind reading needs two different saved excerpts for this step. You can still review this version alone.",
  readPickA: "I prefer A",
  readPickB: "I prefer B",
  readPicked: "Your pick",
  readOpen: "Open this version",
  readReveal: "Reveal without choosing",
  readBack: "Back to reader test",
  readFocus:
    "Weak point (optional), e.g. let her solve the problem instead of relying on luck.",
  readStop: "Stop reading",
  readWorking: "Reading this version…",
  readRun: "Send for this step only",
  readResult: "Reading notes · suggestion only",
  readImprove: "Use these notes to revise (first 1,200 characters)",
  readReplace: "Replace the existing revision focus?",
  incTab_memory: "Decisions",
  memTake: "Review my messages",
  memFollow: "Continue discussion",
  memFollowHint:
    "Continue sends this trial’s context to the same model. Run a new trial above to start over. The decision review offers your messages only, never AI replies.",
  memOld: "Original field",
  memNew: "Proposed revision",
  memTitle: "Choices for “{title}”",
  memPrivacy:
    "Send only this version, its decisions, your selected messages and note to the chosen model when you click Review. No other chats or versions. Do not include source passages.",
  memChoose: "My recent messages · {selected} of {count} selected",
  memNote:
    "Add your choices, e.g. keep the heroine but make her native to this era. Park the rebirth idea.",
  memRange:
    "Select or add author notes, up to 6,000 characters in total. Remove guide prompts and excerpts.",
  memModel: "Review model",
  memRun: "Review with AI",
  memStop: "Stop review",
  memBadResult:
    "Invalid format or source. Nothing applied. Retry or add a decision manually.",
  memEmpty: "No new choices found. You can add one manually.",
  memStale:
    "The planning conversation changed. Reopen the incubator to check your messages.",
  mem_confirmed: "Confirmed",
  mem_rejected: "Rejected",
  mem_pending: "Open",
  mem_alternative: "Alternative",
  memQueue: "AI suggestions · {count} left to review",
  memQuote: "Message {n}: “{quote}”",
  memConflict: "Possible conflict: {text}",
  memPrevious: "Existing choice ({status}): {text}",
  memAccept: "Include in review",
  memResolve: "Acknowledge and include",
  memSkip: "Skip",
  memSummary: "Decisions for this version · {count}",
  memPromote: "Use this direction and review the premise",
  memLingering:
    "The draft still mentions “{text}”. Check for contradictions; trials also use the draft.",
  memGuide:
    "Confirm one direction per topic. Trials are told to respect vetoes and clarify open questions. The alternatives list is not sent.",
  memStatus: "Decision status",
  memTopic: "Topic, e.g. heroine’s origin",
  memText: "Choice or open question",
  memRemove: "Remove",
  memClash: "Conflicting choices. Change a status or remove a row.",
  memFork: "Also save this alternative as a branch",
  memUndoFork: "Cancel extra branch",
  memForkTitle: "Alternative branch · {text}",
  memForkHint:
    "The branch uses the original draft and swaps this topic’s active and alternative choices. Both share a parent. The current route stays latest. Identical versions are not duplicated.",
  memAdd: "＋ Add a decision",
  memRevert: "Keep original field",
  memInvalid:
    "Check the list: up to 48 unique choices, nonempty topics and text, one confirmation per topic.",
  memCancel: "Discard review",
  memSave: "Confirm and save new version",
  memSaveBoth: "Save current route and alternative branch",
  incTab_edit: "Idea",
  incTab_trial: "Explore with AI",
  incTab_use: "Use in a book",
  incField_title: "Working title",
  incField_genre: "Genre",
  incField_synopsis: "Blurb and premise",
  incField_hook: "Reader appeal and opening hook",
  incField_elements: "Ingredients and must-keep elements",
  incField_relationships: "Relationships",
  incField_conflict: "Central conflict",
  incField_opening: "Opening and chapter outline",
  incField_arc: "Long arc",
  incField_questions: "Open questions",
  incWorkingTitle: "Required · a nickname works",
  incGenreHint: "Optional to save · required for a new book",
  incGroup: "Ideas · complete any one field below",
  incGroupReady: "Idea supplied · other fields are optional",
  incNeedName: "Enter a working title",
  incNeedIdea: "Add one idea",
  incExample_title: "Example: The Tailor Shop",
  incExample_genre: "Example: Period life",
  incExample_synopsis:
    "Example: A sister supports the family by turning around a failing tailor shop.",
  incExample_hook:
    "Example: The first customer is an uncle here to collect a debt.",
  incExample_elements:
    "Example: Remaking clothes, sisters in business, tailoring skills.",
  incExample_relationships:
    "Example: One sister sews and the other keeps the books. Neither backs down.",
  incExample_conflict:
    "Example: Pay by month’s end or lose the shop to their uncle.",
  incExample_opening:
    "Example: Take over the shop, rush a job, earn the first payment.",
  incExample_arc:
    "Example: Mend clothes → open a shop → train apprentices → win a district contract.",
  incExample_questions:
    "Example: Why won’t the younger sister share the ledger?",
  incHint:
    "Save with a title and any one idea. Keep prefilled text or edit to save a new version.",
  incVersion: "Choose a starting version",
  incReply: "Review the latest planning reply",
  incField: "Choose a field",
  incFill: "Fill draft",
  incSave: "Save idea",
  incAppend: "Save new version",
  incDelete: "Delete idea",
  incDiscard: "Discard unsaved changes?",
  incConfirmDelete:
    "Delete all {count} versions of “{title}”? This cannot be undone. Books are not affected.",
  incSaved: "Saved to your private incubator.",
  incDeleted: "Deleted the idea and all its versions.",
  incConflict:
    "Versions changed. Nothing was overwritten. The list was refreshed. Check your draft before saving again.",
  incDuplicate: "This version already exists.",
  incFull: "Limit reached: 200 ideas or 100 versions per idea.",
  incInvalid: "Enter a title and at least one idea field within the limits.",
  incSaveError:
    "Could not save. Check your account and secure storage. Your draft is still here.",
  incAIHint:
    "Starting a trial sends this version and your note to the chosen model in read-only general chat. No book edits or automatic saves.",
  incSampleTitle: "Try chapter one",
  incSampleHint:
    "Send this saved story and your note to the selected model, not the source books. A sample is not a manuscript edit.",
  incSampleRun: "Write chapter one · 1 call",
  incSampleAdopt: "Use this sample",
  incSampleStart: "Save idea and try chapter one",
  incSampleRewrite: "Save and revise chapter one",
  incSampleReady: "Chapter one sample · editable, clear to remove",
  incSampleBack: "Back to the story",
  incSampleNote: "Optional: Start with the siblings arguing over the boat.",
  incSampleFeedback:
    "Answer the question or describe one change. This stays in the same conversation.",
  incSampleChange: "For example: Show trust through an action, not a speech.",
  incSampleSubmit: "Revise chapter one · 1 call",
  incSampleFormat:
    "Only a single chapter starting with Chapter 1 can be used. Reply below to clarify or revise.",
  incSampleSpace:
    "Your outline stays in place. There is room for {n} more characters in the sample.",
  incSampleLong:
    "This sample will not fit alongside your outline. Ask for a shorter version or keep the story without it.",
  incPreviousSample: "Compare the previous sample",
  incUsePrevious: "Use the previous sample",
  incBlendHeading: "Start from this story",
  incMode_develop: "Develop premise",
  incMode_remix: "Remix",
  incSectionCheck: "Check continuity",
  incSectionContinue: "Plan what follows",
  incSectionHelp:
    "Keep the supplied chapter numbers. Adopted notes append to Open questions; continuations append to Long arc. Neither replaces the outline.",
  incSectionSuggestion: "Section suggestion (unconfirmed)",
  readSectionQuestion:
    "Which choice in this group makes you want another chapter?",
  readSectionNext: "Read up to three chapters from the start of the selection.",
  readSectionStay:
    "Try 300–500 characters from the first selected chapter. Check the choice and its cost.",
  incMode_opening: "Opening chapters",
  incMode_arc: "Long arc",
  incConfirmPremise:
    "Add a premise or hook first. Starting selects this premise for this trial only.",
  incConfirmOpening:
    "Add the opening first. Starting selects these chapters for this trial only.",
  incDirection:
    "Optional direction. For example: make every misunderstanding force someone to switch sides.",
  incNoModel: "Set up a model first",
  incModel: "Trial model",
  incRun: "Send and explore",
  incStop: "Stop trial",
  incCandidate: "Candidate · not saved",
  incAdopt: "Use in “{field}” draft",
  incTooLong: "Too long for this field. Copy only the part you want.",
  incRunFailed: "Trial failed. Check the account, version and model.",
  incDraftReady: "Fusion plan ready, not sent yet",
  incDraftReview:
    "Check the title and story, then send to review the plot. Book edits require your approval.",
  incDraftModel:
    "Choose an available model below the draft, then review and send it.",
  incLaunchHeading: "Start a novel from version {n}",
  incLaunchHint:
    "Start now or try the first chapter. Creating the novel saves the idea and prepares an unsent planning draft. Review any changes before accepting them.",
  incLaunchSample: "The opening choice",
  incLaunchMaterial: "See relationships, story and borrowed elements",
  incLaunchCreate: "Save and create novel",
  incLaunchRetry: "Retry in the novel just created",
  incLaunchBack: "Back to the story",
  incNewBook: "Create a novel",
  incCurrent: "Current book · {title}",
  incChapters: "chapter cards",
  incStay: "Keep incubating",
  incUseHint:
    "Choose an existing novel or create one. A new planning chat opens with a draft ready to review. Nothing is sent automatically. Send it to discuss the premise, opening chapters and long-term arc. Only manual approval writes the proposal to the storyline.",
  incMissingGenre: "Save a genre before creating a novel.",
  incCreateHint:
    "Creates “{title}” ({genre}) and an unsent draft, not a saved plan.",
  incCreate: "Create novel and prepare draft",
  incStage: "Prepare planning draft",
  incStaged:
    "Draft ready. Check the book and model, then select Send to start planning.",
  incBlocked:
    "No draft was placed. Check the account and target, resolve pending work or unsent drafts, and retry.",
  incCreatedOnly:
    "Novel created, but the draft was not placed. Retry with the existing book.",
  novelWorkspace: "Novel workspace",
  fusionBrief: "Which ideas should come together?",
  fusionGenre: "Genre",
  fusionBookGenre:
    "Defaults to {genre}. For a new book, describe its direction below.",
  fusionOpenGenre:
    "Undecided. Describe the story you want for an editable genre suggestion.",
  fusionExample:
    "For example: Blend absurd comedy with political intrigue. Every blunder forces a rival to reveal their hand.",
  tryFusion: "Try fusion",
  fusionFanqie: "Pitch as a Fanqie serial",
  fusionFanqieHint:
    "See the title and blurb, then the opening chapters and long arc. Confirm the arc to review a storyline proposal. Only accepting the proposal changes the plan.",
  fusionPitchExample:
    "Describe a genre and conflict or pick two sources. For multiple genres, specify separate pitches or a crossover.",
  geneLibrary: "Writing examples and collections",
  geneBrowse: "Try a pair",
  geneCollapse: "Collapse",
  geneChange: "Edit selection",
  geneStart:
    "These are exercises and private notes. Use Story fusion in the sidebar for original passages.",
  geneSelected: "Selected {count} / {limit} · Click to remove",
  geneOfficial: "Original examples",
  geneCatalogOnline: "Online examples · v{version}",
  geneCatalogLoading: "Checking examples · current v{version}",
  geneCatalogFallback: "Online examples unavailable; using built-in v{version}",
  geneCatalogBundled: "Built-in examples · v{version}",
  geneCatalogRefresh: "Check for updates",
  geneNoPairs:
    "No sample pairs are available; choose mechanism cards directly.",
  genePersonal: "My collection",
  geneBook: "This book",
  geneUsePair: "Use both mechanisms",
  geneNext: "Another pair",
  geneLimit:
    "Pick up to {limit}. Trials use the rules and writing notes, not the examples.",
  geneDrop: "Deselect",
  genePick: "Use",
  geneDetails: "Tips and example",
  geneExample: "Example: {example}",
  geneAdapt: "Adapt for this book",
  geneBookHint:
    "Only listed in this book. Choose Use after saving to add it to a trial.",
  genePersonalHint:
    "Available across your books, but each idea must be selected for a trial.",
  geneDraft: "Describe a mechanism or variation in one sentence",
  geneUnchanged: "Change the original rule before saving.",
  geneDuplicate: "Already on this shelf.",
  genePickedElsewhere: "Already selected from the other shelf.",
  geneStorageHint:
    "Personal ideas are encrypted on this device; Web ideas stay in your signed-in private space.",
  geneLoadError:
    "Private ideas could not be unlocked. Check system secure storage and retry.",
  geneSaveError: "Could not save. Your idea is still in the editor.",
  geneRemoveError: "Could not remove this idea. Please retry.",
  geneExport: "Export this shelf",
  geneExported: "Private ideas exported.",
  geneExportError: "Export failed. Your collection is unchanged.",
  geneSelectionChanged:
    "A private idea changed in another window. Review your selection and retry.",
  geneTemporary: "Saved privately; not automatically synced or shared.",
  geneSaveBook: "Keep in this book",
  geneSavePersonal: "Keep in collection",
  geneRemove: "Remove from shelf",
  fusionBooks: "Reference novels",
  fusionAddBooks: "Choose up to {limit} other novels",
  fusionSelected: "Selected {count} of {limit} novels",
  fusionBookInfo: "{genre} · Chapter cards: {count}",
  fusionFindBook: "Search titles · first {count} results",
  fusionNoMatch: "No matches",
  fusionSendHint:
    "Add an idea or a card per book. Trials include titles, ideas and card previews (up to {limit} characters each). Prose needs separate approval.",
  fusionPlanRange: "Plan a closer read",
  fusionCloseRange: "Close reading preview",
  fusionLoadingRange: "Checking chapter index…",
  fusionRangeHint:
    "Reuse the card above. Choose chapter openings to check, up to {limit} characters each. A planned link does not prove a payoff.",
  fusionNoProse: "No saved prose in this range. You can still use the card.",
  fusionAnchor: "Selected chapter · Check the event",
  fusionBefore: "Same thread “{title}” · Trace the setup",
  fusionAfter: "Same thread “{title}” · Check consequences",
  fusionPrevious: "Previous chapter · Link unverified",
  fusionNext: "Next chapter · Link unverified",
  fusionRangeEstimate:
    "Up to {limit} characters of prose, roughly {tokens} tokens at full length in Chinese. Preview uses no model.",
  fusionConfirmRead: "Read selected openings ({count})",
  fusionReadingProse: "Reading selected openings…",
  fusionRangeError:
    "Could not verify chapters or versions for “{title}”. No prose added. Refresh the library and reselect.",
  fusionOnlyPreview: "Preview only · Not in the trial",
  fusionOpening: "Chapter opening",
  fusionFullChapter: "Full chapter",
  fusionAttachPassages: "Add to trial ({count})",
  fusionProseAdded: "Selected for this trial",
  fusionRemovePassages: "Remove from trial ({count})",
  fusionPromptEstimate:
    "About {tokens} tokens for this message, excluding history, system instructions and reply. Actual usage varies by model.",
  fusionAllowProse:
    "Include the passages above ({count}) in the planning message. Sent messages remain in the conversation.",
  fusionOpenings: "Preview opening cards ({count} left)",
  fusionFindByIntent: "Find cards by intent",
  fusionKeywords: "Keywords (up to {count}, separated by spaces)",
  fusionKeywordsHint: "Example: memory cost twist",
  fusionTooMany: "Use at most {count} keywords.",
  fusionFindScope:
    "Search selected plot notes for exact words. Up to 3 cards per book per batch. Only cards you choose enter the trial.",
  fusionSearch: "Find matches",
  fusionResetTerms: "Suggest from brief",
  fusionSearching: "Finding cards…",
  fusionFindFailed: "Search failed. Your selection is unchanged.",
  fusionRetryFind: "Retry search",
  fusionNoCards: "No matching cards in this batch.",
  fusionMatchWords: "Matches: {words}",
  fusionSwitchCard: "Replace preview",
  fusionInUse: "In use",
  fusionUseCard: "Use excerpt",
  fusionMoreCards: "Search next batch",
  fusionMatchChanged:
    "The match in {title} could not be verified. Search again. Your selection is unchanged.",
  fusionFocus: "Idea from {title}",
  fusionFocusHint: "Example: Each rescue erases a memory of the hero",
  fusionLock: "Keep this idea",
  fusionCardFor: "Chapter card from {title}",
  fusionCard: "Choose a card to draw from",
  fusionFindCard: "Find title or number · first {count} results",
  fusionDropCard: "Remove card",
  fusionReading: "Reading chapter card…",
  fusionReadError:
    "The card for {title} is empty or unavailable. Choose another or remove it and type an idea.",
  fusionRetry: "Retry reading {title}",
  fusionPartial: "Card excerpt · {title}",
  fusionPreview: "Chapter card · {title}",
  fusionStale:
    "This book changed or is unavailable. Remove it and select again.",
  fusionRemoveBook: "Remove {title} from references",
  fusionRemove: "Remove",
  fusionOptionalBrief: "Which ideas should come together? (optional)",
  expandSidebar: "Expand sidebar",
  theLatestWorkspaceIndexHasNotSyncedSendingTo:
    "The latest workspace index has not synced. Sending to the novel agent is paused.",
  syncAgain: "Sync again",
  resizeRightPane: "Resize right pane"
};
