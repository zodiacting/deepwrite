/** Main-resolved authority for one persisted transformation work item. */
export interface TransformationRunScope {
  jobId: string;
  unitId: string;
  attemptId: string;
  inputRevision: string;
  planVersion: number;
  workspaceDirectory: string;
}
