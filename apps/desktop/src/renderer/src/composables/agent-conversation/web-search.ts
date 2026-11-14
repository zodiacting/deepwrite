import { createScopedTranslator } from "../../i18n";
import {
  isCloudWebSearchAvailable,
  type ModelApi
} from "@maomaoxiezuo/contracts/renderer";

const t = createScopedTranslator("workspace.webSearch");

export const WORKSPACE_WEB_SEARCH_DISABLED_REASON = t(
  "cloudWritingModelRequired"
);

export const WORKSPACE_WEB_SEARCH_AUTO_DISABLED_MESSAGE = t(
  "webAccessOffForLocalModel"
);

type WebSearchModel =
  | {
      provider: string;
      api: ModelApi;
    }
  | null
  | undefined;

export function isWorkspaceWebSearchAvailable(model: WebSearchModel): boolean {
  return isCloudWebSearchAvailable(model);
}

export function resolveWorkspaceWebSearchEnabled(
  model: WebSearchModel,
  requested: boolean | undefined
): boolean {
  return requested === true && isCloudWebSearchAvailable(model);
}

export function workspaceWebSearchAfterModelChange(
  model: WebSearchModel,
  currentlyEnabled: boolean
): { enabled: boolean; autoDisabled: boolean } {
  if (!currentlyEnabled) {
    return { enabled: false, autoDisabled: false };
  }
  if (isCloudWebSearchAvailable(model)) {
    return { enabled: true, autoDisabled: false };
  }
  return { enabled: false, autoDisabled: true };
}

export function workspaceWebSearchPromptFields(enabled: boolean): {
  webSearchEnabled?: true;
} {
  return enabled ? { webSearchEnabled: true } : {};
}
