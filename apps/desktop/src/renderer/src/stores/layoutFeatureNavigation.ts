export type AppView = "workspace" | "settings";

export type WorkspaceMainView =
  | "story-block-library"
  | "conversation"
  | "directory"
  | "long-book-analysis"
  | "long-book-decomposition"
  | "long-book-transformation"
  | "long-material-pack"
  | "revision-analysis"
  | "short-book-analysis"
  | "style-comparison"
  | "book-identity"
  | "agent-team"
  | "marketplace"
  | "cloud-backup"
  | "device-sync"
  | "zhuque-detection"
  | "fanqie-download";

export type PrimaryFeature =
  | "story-block-library"
  | "directory"
  | "long-book-analysis"
  | "long-book-decomposition"
  | "long-book-transformation"
  | "long-material-pack"
  | "revision-analysis"
  | "short-book-analysis"
  | "style-comparison"
  | "book-identity"
  | "chat-assistant"
  | "agent-teams"
  | "skill-marketplace"
  | "cloud-backup"
  | "device-sync"
  | "zhuque-detection"
  | "fanqie-download";

export function primaryFeatureForView(
  view: WorkspaceMainView
): PrimaryFeature | undefined {
  switch (view) {
    case "agent-team":
      return "agent-teams";
    case "marketplace":
      return "skill-marketplace";
    case "device-sync":
    case "cloud-backup":
    case "zhuque-detection":
    case "fanqie-download":
    case "story-block-library":
    case "directory":
    case "long-book-analysis":
    case "long-book-decomposition":
    case "long-book-transformation":
    case "long-material-pack":
    case "revision-analysis":
    case "short-book-analysis":
    case "style-comparison":
    case "book-identity":
      return view;
    default:
      return undefined;
  }
}
