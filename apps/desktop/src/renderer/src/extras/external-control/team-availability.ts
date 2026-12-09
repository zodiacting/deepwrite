import type { ExternalWindowTarget } from "@maomaoxiezuo/contracts";
import type { useSettingsStore } from "../../stores/settingsStore";

/** Workspace conversations now always run through one agent. */
export function externalTeamAvailable(
  _settings: ReturnType<typeof useSettingsStore>,
  _target: ExternalWindowTarget,
  _longAgentId: string | undefined
): boolean | undefined {
  return false;
}
