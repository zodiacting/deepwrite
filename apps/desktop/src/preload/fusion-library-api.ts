import {
  FUSION_LIBRARY_IPC_CHANNELS,
  FUSION_DESK_CHANNEL,
  DeskRequestSchema,
  DeskResponseSchema,
  type DeskRequest,
  FusionProgressSchema,
  FusionProgressRequestSchema,
  FusionIdeaShelfSchema,
  FusionIdeaChangeSchema,
  FusionIdeaResultSchema,
  FusionLibraryRemoveSchema,
  FusionLibrarySaveResultSchema,
  FusionLibrarySaveSchema,
  FusionLibrarySnapshotSchema,
  FusionCaseCatalogSchema,
  OfficialFusionCatalogSchema,
  type FusionLibraryApi
} from "@maomaoxiezuo/contracts";
import { ipcRenderer } from "electron";

export const fusionLibrary: FusionLibraryApi = {
  ...(import.meta.env.MODE === "fusion-desk"
    ? {
        async desk(raw: DeskRequest) {
          const request = DeskRequestSchema.parse(raw);
          return DeskResponseSchema.parse(
            await ipcRenderer.invoke(FUSION_DESK_CHANNEL, request)
          );
        }
      }
    : {}),
  async progress(raw) {
    const input = FusionProgressRequestSchema.parse(raw);
    return FusionProgressSchema.parse(
      await ipcRenderer.invoke(FUSION_LIBRARY_IPC_CHANNELS.progress, input)
    );
  },
  async getOfficialCases() {
    return FusionCaseCatalogSchema.parse(
      await ipcRenderer.invoke(FUSION_LIBRARY_IPC_CHANNELS.officialCases)
    );
  },
  async getOfficialCatalog(channel) {
    if (channel !== undefined && channel !== "ready")
      throw new Error("Invalid catalog channel");
    return OfficialFusionCatalogSchema.parse(
      await ipcRenderer.invoke(
        FUSION_LIBRARY_IPC_CHANNELS.officialCatalog,
        ...(channel ? [channel] : [])
      )
    );
  },
  async listIdeas() {
    return FusionIdeaShelfSchema.parse(
      await ipcRenderer.invoke(FUSION_LIBRARY_IPC_CHANNELS.listIdeas)
    );
  },
  async changeIdea(raw) {
    const input = FusionIdeaChangeSchema.parse(raw);
    return FusionIdeaResultSchema.parse(
      await ipcRenderer.invoke(FUSION_LIBRARY_IPC_CHANNELS.changeIdea, input)
    );
  },
  async list() {
    return FusionLibrarySnapshotSchema.parse(
      await ipcRenderer.invoke(FUSION_LIBRARY_IPC_CHANNELS.list)
    );
  },
  async save(raw) {
    const input = FusionLibrarySaveSchema.parse(raw);
    return FusionLibrarySaveResultSchema.parse(
      await ipcRenderer.invoke(FUSION_LIBRARY_IPC_CHANNELS.save, input)
    );
  },
  async remove(raw) {
    const input = FusionLibraryRemoveSchema.parse(raw);
    return FusionLibrarySnapshotSchema.parse(
      await ipcRenderer.invoke(FUSION_LIBRARY_IPC_CHANNELS.remove, input)
    );
  }
};
