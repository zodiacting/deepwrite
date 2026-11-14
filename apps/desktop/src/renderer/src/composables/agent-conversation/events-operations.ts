import type { SystemEventEnvelope } from "@maomaoxiezuo/contracts";
export interface EventsOperations {
  handleEvent(event: SystemEventEnvelope): void;
}
