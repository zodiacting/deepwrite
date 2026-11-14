import {
  createDefaultGeneralSettings,
  type MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts";

export function createGeneralSettingsTestApi(): MaomaoxiezuoApi["generalSettings"] {
  return {
    async list() {
      return {
        persisted: false,
        settings: {
          ...createDefaultGeneralSettings(),
          permissionMode: "request-approval",
          autoApproveCrossStageOperations: false,
          autoSave: false
        }
      };
    },
    async save(settings) {
      return { persisted: true, settings };
    },
    async openNotificationSettings() {}
  };
}
