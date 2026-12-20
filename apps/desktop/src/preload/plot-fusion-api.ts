import {
  CommandEnvelopeSchema,
  createEnvelope,
  PlotFusionResponses,
  type PlotFusionApi,
  type PlotFusionMethod,
  type PlotFusionRequest,
  type PlotFusionResponse
} from "@maomaoxiezuo/contracts";
import { browserId, invokeCommand } from "./invoke";

async function invoke<K extends PlotFusionMethod>(
  method: K,
  input: PlotFusionRequest<K>
): Promise<PlotFusionResponse<K>> {
  const id = browserId(`cmd_plot_fusion_${method}`);
  // The command union selects the matching PlotFusionRequests schema by type.
  const command = CommandEnvelopeSchema.parse(
    createEnvelope(`plotFusion.${method}`, input, { id, correlationId: id })
  );
  const payload = await invokeCommand<unknown>(command);
  return PlotFusionResponses[method].parse(payload) as PlotFusionResponse<K>;
}

export const plotFusion: PlotFusionApi = {
  listSessions: (input = {}) => invoke("listSessions", input),
  getSession: (input) => invoke("getSession", input),
  createSession: (input = {}) => invoke("createSession", input),
  updateSession: (input) => invoke("updateSession", input),
  deleteSession: (input) => invoke("deleteSession", input),
  rebuildContext: (input) => invoke("rebuildContext", input),
  listSources: (input = {}) => invoke("listSources", input),
  refreshReferenceCatalog: (input = {}) =>
    invoke("refreshReferenceCatalog", input),
  prefetchReferenceBlocks: (input) => invoke("prefetchReferenceBlocks", input),
  listChapters: (input) => invoke("listChapters", input),
  listDecompositionBlocks: (input) => invoke("listDecompositionBlocks", input),
  previewBlock: (input) => invoke("previewBlock", input),
  getSlices: (input) => invoke("getSlices", input),
  saveSlices: (input) => invoke("saveSlices", input)
};
