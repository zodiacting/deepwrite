import type {
  PlotFusionMethod,
  PlotFusionRequest,
  PlotFusionResponse
} from "./plot-fusion-api";
import type { SessionPromptAcceptedPayload } from "../session/commands";
import type { ExtrasAgentId } from "./ids";
import type {
  ExtrasAgentSettingsInputOf,
  ExtrasAgentSettingsOf
} from "./profiles";
import type { ExtrasAgentRunRequest } from "./tasks";

/** Preload API for "更多功能" agents; runs are stopped with `session.abort`. */
export interface ExtrasAgentApi {
  run(request: ExtrasAgentRunRequest): Promise<SessionPromptAcceptedPayload>;
  profiles: {
    list<A extends ExtrasAgentId>(
      agentId: A
    ): Promise<ExtrasAgentSettingsOf<A>>;
    save<A extends ExtrasAgentId>(
      input: ExtrasAgentSettingsInputOf<A>
    ): Promise<ExtrasAgentSettingsOf<A>>;
    /** With previewOnly, returns built-in defaults without changing saved settings. */
    reset<A extends ExtrasAgentId>(
      agentId: A,
      profileId?: string,
      previewOnly?: boolean
    ): Promise<ExtrasAgentSettingsOf<A>>;
  };
}

/** Desktop session, source and slice operations. Agent runs still use ExtrasAgentApi. */
export type PlotFusionApi = {
  [K in PlotFusionMethod]: (
    ...args: K extends "listSessions" | "listSources" | "createSession"
      ? [input?: PlotFusionRequest<K>]
      : [input: PlotFusionRequest<K>]
  ) => Promise<PlotFusionResponse<K>>;
};
