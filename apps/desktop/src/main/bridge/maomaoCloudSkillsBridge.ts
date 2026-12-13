import { ipcMain } from "electron";
import {
  CloudSkillCatalogSchema,
  CLOUD_WRITING_DEFAULTS_ID,
  CloudSkillDiscoverySchema,
  CloudSkillSelectionSchema
} from "@maomaoxiezuo/contracts";
import { maomaoCloudSkillService } from "../services/maomaoCloudSkillService";
import { selectInitialStyleAnchor } from "../services/initialStyleAnchor";
import {
  InitialStyleAnchorInputSchema,
  InitialStyleAnchorResultSchema
} from "@maomaoxiezuo/contracts";

function publicCatalog(
  catalog: import("@maomaoxiezuo/contracts").CloudSkillCatalog
) {
  const items = catalog.items.filter(
    (item) => item.skillId !== CLOUD_WRITING_DEFAULTS_ID
  );
  return CloudSkillCatalogSchema.parse({ ...catalog, items, skills: items });
}

export function initMaomaoCloudSkillsBridge(): void {
  ipcMain.handle(
    "maomaoCloudSkills:initialStyleAnchor",
    async (_event, raw: unknown) => {
      const input = InitialStyleAnchorInputSchema.parse(raw);
      // Initial prose is a dedicated product reference, explicitly required at
      // book creation. This does not select/bind any writing skill or expose it.
      const skillIds = [`maomao-webnovel-${input.workspaceType}-prose`];
      const prepared =
        await maomaoCloudSkillService.readRuntimeSkills(skillIds);
      return InitialStyleAnchorResultSchema.parse(
        selectInitialStyleAnchor(prepared.skills, {
          skillIds,
          query: input.query
        })
      );
    }
  );
  ipcMain.handle("maomaoCloudSkills:listCatalog", async () =>
    publicCatalog(await maomaoCloudSkillService.listCatalog())
  );
  ipcMain.handle("maomaoCloudSkills:syncCatalog", async () =>
    publicCatalog(await maomaoCloudSkillService.syncCatalog())
  );
  ipcMain.handle(
    "maomaoCloudSkills:loadRuntimeSkills",
    async (_event, input: unknown) =>
      CloudSkillDiscoverySchema.parse(
        await maomaoCloudSkillService.readRuntimeSkills(
          CloudSkillSelectionSchema.parse(input).skillIds
        )
      )
  );
}
