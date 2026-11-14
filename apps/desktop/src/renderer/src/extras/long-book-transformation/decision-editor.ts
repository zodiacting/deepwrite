import type { TransformationDecision } from "@maomaoxiezuo/contracts/renderer";

export function setDecisionAction(
  decision: TransformationDecision,
  action: TransformationDecision["action"]
): void {
  decision.action = action;
  if (action !== "merge") delete decision.mergeIntoOrder;
}
