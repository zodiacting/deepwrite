import { createScopedTranslator } from "../i18n";
import type { IconName } from "../types/workspace";
import type {
  MoreFeatureId,
  MoreFeaturesSettings
} from "@maomaoxiezuo/contracts";
import { MoreFeaturesSettingsSchema } from "@maomaoxiezuo/contracts/renderer";

const t = createScopedTranslator("components.sidebarMoreFeatures");
const identityT = createScopedTranslator("extras.bookIdentity");
const decompositionT = createScopedTranslator("extras.longBookDecomposition");
const packT = createScopedTranslator("extras.longMaterialPack");
const fanqieT = createScopedTranslator("extras.fanqieDownload");
export const moreFeatures: Array<{
  id: MoreFeatureId;
  label: string;
  description: string;
  icon: IconName;
}> = [
  {
    id: "chat-assistant",
    get label() {
      return t("chat");
    },
    get description() {
      return t("openStandaloneChatAssistant");
    },
    icon: "message"
  },
  {
    id: "skill-marketplace",
    get label() {
      return t("skillMarketplace");
    },
    get description() {
      return t("discoverInstallAndPublishWritingSkills");
    },
    icon: "globe"
  },
  {
    id: "short-book-analysis",
    get label() {
      return t("shortStoryAnalysis");
    },
    get description() {
      return t("analyzeFullWorksCombiningUpTo10Books");
    },
    icon: "book"
  },
  {
    id: "long-book-analysis",
    get label() {
      return t("novelAnalysis");
    },
    get description() {
      return t("extractNovelPlotCharactersAndStyleInBatches");
    },
    icon: "book"
  },
  {
    id: "device-sync",
    get label() {
      return t("deviceSync");
    },
    get description() {
      return t("continueWritingUsingYourOwnCloudDrive");
    },
    icon: "archive"
  },
  {
    id: "long-book-decomposition",
    get label() {
      return decompositionT("title");
    },
    get description() {
      return decompositionT("description");
    },
    icon: "book"
  },
  {
    id: "long-material-pack",
    get label() {
      return packT("title");
    },
    get description() {
      return packT("sidebarDescription");
    },
    icon: "library"
  },
  {
    id: "revision-analysis",
    get label() {
      return t("revisionAnalysis");
    },
    get description() {
      return t("learnReusableSkillsFromManuscriptRevisions");
    },
    icon: "file"
  },
  {
    id: "style-comparison",
    get label() {
      return t("styleComparison");
    },
    get description() {
      return t("compareTheStyleAndSimilarityOfTwoTexts");
    },
    icon: "file"
  },
  {
    id: "book-identity",
    get label() {
      return identityT("title");
    },
    get description() {
      return identityT("description");
    },
    icon: "image"
  },
  {
    id: "cloud-backup",
    get label() {
      return t("cloudBackup");
    },
    get description() {
      return t("backUpTheWorkspaceAndReferences");
    },
    icon: "archive"
  },
  {
    id: "zhuque-detection",
    get label() {
      return t("aITextDetection");
    },
    get description() {
      return t("detectAIGeneratedText");
    },
    icon: "globe"
  },
  {
    id: "fanqie-download",
    get label() {
      return fanqieT("title");
    },
    get description() {
      return fanqieT("sidebarDescription");
    },
    icon: "download"
  }
];

const featureById = new Map(
  moreFeatures.map((feature) => [feature.id, feature])
);

export function configuredMoreFeatures(settings: MoreFeaturesSettings) {
  return MoreFeaturesSettingsSchema.parse(settings).flatMap((preference) => {
    if (
      typeof document !== "undefined" &&
      document.documentElement.dataset.writing === "web" &&
      ["fanqie-download", "cloud-backup", "device-sync"].includes(preference.id)
    )
      return [];
    const feature = featureById.get(preference.id);
    return feature ? [{ ...preference, feature }] : [];
  });
}
