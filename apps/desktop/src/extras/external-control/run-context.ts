import type { GeneralSettings } from "@maomaoxiezuo/contracts";
import type { ExternalWindowRequest } from "@maomaoxiezuo/contracts";
import type { CoreRequest } from "./core-client";
import { ExternalControlError } from "./errors";

export interface RunContext {
  core: CoreRequest;
  activeRunCount(): number;
  activeResourceIds?(): ReadonlySet<string>;
  rendererReady(): boolean;
  generalSettings(): GeneralSettings;
  windowRequest(request: ExternalWindowRequest): Promise<unknown>;
}

export function assertNoActiveRun(
  context: RunContext,
  resourceIds: readonly string[]
): void {
  const active = context.activeResourceIds?.();
  if (
    context.activeRunCount() > 0 &&
    (!active || active.has("*") || resourceIds.some((id) => active.has(id)))
  ) {
    throw new ExternalControlError(
      "external.busy",
      "目标资源正在运行智能体，请等待对应运行结束后重试。"
    );
  }
}
