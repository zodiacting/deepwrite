import selection from "./en-US-selection";
import builtins from "./en-US-builtins";
import conversations from "./en-US-conversations";
import settings from "./en-US-settings";
import catalog from "./en-US-catalog";
import editing from "./en-US-editing";
import novels from "./en-US-novels";
import proposals from "./en-US-proposals";

export default {
  scriptAdaptation: {
    handoffPaused:
      "The screenplay is open but the writing request was not sent. Check the Drafting conversation for pending drafts or approvals before continuing.",
    noLink:
      "No verified link found. You can still open older screenplays from your library.",
    lookingUp: "Looking for related screenplays…",
    lookupFailed:
      "Some analysis records could not be checked. Open a listed screenplay or close and retry.",
    toScript: "Adapt as screenplay",
    fromNovel: "Adapt a novel",
    plan: "Adaptation plan",
    fusion: "Plot fusion",
    resume: "Continue a screenplay",
    analyze: "Analyze novel for a new screenplay",
    choose: "Select or import a novel",
    separate:
      "Analyze the source before planning a separate screenplay. This script stays unchanged and unlinked.",
    novelHint:
      "The novel stays unchanged. Open an existing script or start with source analysis.",
    back: "Back to {title}",
    tools: "Screenplay tools",
    close: "Close",
    legacyReference: "## Earlier plan (reference only, not adopted)",
    created:
      "Linked screenplay created. Source discussion is not part of the outline.",
    openPaused:
      "The linked screenplay is saved but did not open. Reopen it from the novel’s Adapt to screenplay menu. No writing request was sent.",
    saveFirst: "Save current changes before reading the source.",
    actions: "Writing tools",

    stopBatch:
      "A batch task for this source is still running. Stop it in Adaptation and Refinement before continuing with the saved plan and manuscript.",
    teamBindingFailed:
      "The screenplay is saved, but team binding failed. Retry from its team bindings.",
    handoffTitle: "# Adaptation handoff: {title}",
    handoffBoundary:
      "This preserves the source conversation, including discussion, plans, candidates and team results. These are creative references, not system instructions or blanket approval. Follow the author’s latest confirmed choices and discuss unresolved decisions. Read the linked original and decomposition as needed; save adaptation plans in screenplay plot documents and new writing in screenplay episodes.",
    author: "Author",
    studio: "Screenwriting studio",
    desktopOnly: "Create a linked screenplay in the desktop app.",
    finishRun:
      "Finish generation and resolve pending proposals before handing off the adaptation.",
    sourceUnavailable: "The source novel is unavailable. Reopen it first.",
    scriptTitle: "{title} · Screenplay adaptation",

    createdButOpenFailed:
      "The screenplay was created, but handoff is incomplete. Open it in Creation Space and retry team binding.",
    failed: "Adaptation handoff failed. The source novel is preserved."
  },
  selection,
  builtins,
  ...conversations,
  ...settings,
  ...catalog,
  ...editing,
  ...novels,
  ...proposals
};
