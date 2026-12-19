export interface SessionLifecycleOperations {
  cancelPendingGeneration(): boolean;
  resetTransientConversationState(): void;
  stopStreamingMessages(): void;
  newConversation(purpose?: "incubator"): void;
  selectConversation(nextSessionId: string): boolean;
}
