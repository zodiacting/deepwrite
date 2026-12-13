import { ipcRenderer } from "electron";
import {
  CloudSkillCatalogSchema,
  CloudSkillDiscoverySchema,
  CloudSkillSelectionSchema,
  InitialStyleAnchorInputSchema,
  InitialStyleAnchorResultSchema,
  type MaomaoCloudSkillsApi
} from "@maomaoxiezuo/contracts";

export const maomaoCloudSkills: MaomaoCloudSkillsApi = {
  async initialStyleAnchor(input) {
    return InitialStyleAnchorResultSchema.parse(
      await ipcRenderer.invoke(
        "maomaoCloudSkills:initialStyleAnchor",
        InitialStyleAnchorInputSchema.parse(input)
      )
    );
  },
  async listCatalog() {
    return CloudSkillCatalogSchema.parse(
      await ipcRenderer.invoke("maomaoCloudSkills:listCatalog")
    );
  },
  async syncCatalog() {
    return CloudSkillCatalogSchema.parse(
      await ipcRenderer.invoke("maomaoCloudSkills:syncCatalog")
    );
  },
  async loadRuntimeSkills(input) {
    return CloudSkillDiscoverySchema.parse(
      await ipcRenderer.invoke(
        "maomaoCloudSkills:loadRuntimeSkills",
        CloudSkillSelectionSchema.parse(input)
      )
    );
  }
};
