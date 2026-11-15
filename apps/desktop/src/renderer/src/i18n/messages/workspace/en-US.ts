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
    created:
      "Linked screenplay created. The current planning conversation is saved in Outline; continue with your screenwriting studio.",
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
