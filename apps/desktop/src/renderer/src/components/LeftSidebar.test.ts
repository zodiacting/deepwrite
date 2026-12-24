import { describe, expect, it } from "vitest";
import { expectSourceToContain } from "../../../test-utils/sourceText";
import moreFeaturesSource from "./sidebarMoreFeatures.ts?raw";
import sidebarSource from "./LeftSidebar.vue?raw";
import profileSource from "./SidebarProfileMenu.vue?raw";
import updateDialogSource from "./VersionUpdateDialog.vue?raw";
import shellSource from "../WorkspaceShell.vue?raw";
const source = `${sidebarSource}\n${profileSource}\n${updateDialogSource}\n${moreFeaturesSource}`;

describe("LeftSidebar account controls", () => {
  it("opens settings through the account menu", () => {
    expect(source).toContain('@click="toggleAccountMenu"');
    expect(source).toContain("openSettings");
    expect(source).toContain('@click="openSettings"');
    expect(source).not.toContain("@click=\"emit('openSettings')\"");
  });

  it("signs out through the cloud account and reloads into the login page", () => {
    expect(source).toContain('@click="signOut"');
    expect(source).toContain('t(signingOut ? "signingOut" : "signOut")');
    expect(source).toContain("auth.logout()");
    expect(source).toContain("if (!response.success)");
    expect(source).toContain("window.location.reload()");
    expect(source).toContain(
      'uiMessage.error(formatError(error, t("couldNotSignOut")))'
    );
  });

  it("offers settings and updates without author contact or local name editing", () => {
    expect(source).toContain("settings");
    expect(source).toContain('@click="openSettings"');
    expect(source).toContain("updates");
    expect(source).not.toContain("contactAuthor");
    expect(source).not.toContain("supportTheAuthor");
    expect(source).not.toContain('profileDialog.value = "contact"');
    expect(source).not.toContain('profileDialog.value = "support"');
    expect(source).not.toContain("<span>姓名</span>");
    expect(source).not.toContain("openNameDialog");
    expect(source).not.toContain("设置姓名");
  });

  it("does not expose author contact or local name persistence", () => {
    expect(source).not.toContain("USER_NAME_STORAGE_KEY");
    expect(source).not.toContain("saveUserName");
    expect(source).not.toContain("userNameDraft");
    expect(source).not.toContain("forFeedbackOrEarlyAccessToNewVersionsAdd");
    expect(source).not.toContain("deepseekwrite");
  });

  it("prefers the signed-in marketplace display name", () => {
    expect(source).toContain("marketplaceDisplayName?: string | undefined");
    expect(source).toContain("props.marketplaceDisplayName?.trim()");
    expectSourceToContain(source, "{{ displayedUserName }}");
  });

  it("keeps account actions on Maomao auth without upstream login or feedback", () => {
    expect(profileSource).toContain("window.maomaoxiezuo?.maomaoAuth");
    expect(profileSource).not.toContain("requireMarketplaceLogin");
    expect(profileSource).not.toContain("FeedbackDialog");
    expect(profileSource).not.toContain("marketplaceSignedIn");
  });

  it("shows a background-running marker for running analyses", () => {
    expect(source).toContain("revisionAnalysisRunning");
    expect(source).toContain("nav-background-status");
    expect(source).toContain("inBackground");
  });

  it("turns the top action into create-book instead of a new conversation", () => {
    expect(source).toContain("newBook");
    expect(source).toContain('id: "create-book"');
    expect(source).toContain("newBook");
    expect(source).toContain('emit("createBook")');
    expect(source).not.toContain('label: "新建对话"');
    expect(source).not.toContain("newConversation");
  });

  it("exposes novel import next to New book, independently of optional features", () => {
    const primary = sidebarSource.split('ref="sidebarScroll"')[0]!;
    expect(primary).toContain('data-nav-id="adaptation-import"');
    expect(primary).toContain('@click="openAdaptationImport"');
    expect(primary).toMatch(
      /function openAdaptationImport\(\): void \{\s*emit\("beforeNavigate"\);\s*emit\("openAdaptationImport"\);/u
    );
    expect(moreFeaturesSource).not.toContain('id: "adaptation-import"');
  });

  it("opens the story block library from primary navigation", () => {
    expect(sidebarSource).toContain('id: "story-block-library"');
    expect(sidebarSource).toContain('@click="activateNav(item.id)"');
    expect(moreFeaturesSource).not.toContain('id: "story-block-library"');
  });

  it("keeps the smart-fusion navigation item active while its workspace is open", () => {
    expect(shellSource).toContain("const isFusionSidebarActive = computed(");
    expect(shellSource).toContain("? 'smart-fusion'");
    expect(sidebarSource).toContain(
      "props.activePrimaryFeature === 'smart-fusion'"
    );
  });

  it("opens writing guide from the primary navigation", () => {
    expect(source).not.toContain('id: "agent-teams"');
    expect(source).toContain('id: "writing-guide"');
    expect(source).toContain('emit("openWebnovelOnboarding")');
    expect(source).toContain("props.activePrimaryFeature");
    expect(source).toContain("'is-active'");
    expect(source).toContain("'page'");
  });

  it("keeps the primary navigation focused and retains the profile tuner entry", () => {
    expect(source).not.toContain('id: "workflow-hub"');
    expect(source).not.toContain('t("workflowHub")');
    expect(profileSource).toContain('t("webnovelGuide")');
  });

  it("keeps decomposition as the adaptation entry without a separate transformation item", () => {
    expect(moreFeaturesSource).toContain('id: "long-book-decomposition"');
    expect(moreFeaturesSource).not.toContain('id: "long-book-transformation"');
    expect(sidebarSource).not.toContain("longBookTransformationRunning");
    expect(sidebarSource).not.toContain(
      'emit("openDialog", "long-book-transformation")'
    );
  });

  it("no longer offers the retired learning-imitation feature", () => {
    expect(moreFeaturesSource).not.toContain("短篇学习仿写");
    expect(moreFeaturesSource).not.toContain('"imitation"');
    expect(source).not.toContain("imitation");
    expect(source).toContain("feature.id === activeMoreFeature");
    expectSourceToContain(
      source,
      "feature.id === 'long-book-analysis' && props.longBookAnalysisRunning"
    );
  });

  it("includes marketplace features without the runtime settings entry", () => {
    expectSourceToContain(source, "marketplace");
    expect(source).toContain('emit("openMarketplace")');
    expectSourceToContain(source, "cloudBackup");
    expect(source).toContain('emit("openCloudBackup")');
    expectSourceToContain(source, "aITextDetection");
    expect(source).toContain('emit("openZhuqueDetection")');
    expectSourceToContain(source, "fanqie-download");
    expect(source).toContain('emit("openFanqieDownload")');
    expect(moreFeaturesSource).not.toContain('id: "runtime"');
    expect(moreFeaturesSource).not.toContain("运行设置");
    expect(source).not.toContain('{ id: "history", label: "版本历史"');
    expect(source).not.toContain('{ id: "search", label: "全局检索"');
    expect(source).not.toContain('{ id: "transfer", label: "导入与导出"');
    expect(source).toContain('@click="activateMoreFeature(feature.id)"');
  });

  it("shows and locks the update dialog while macOS hands off to the installer", () => {
    expectSourceToContain(
      source,
      'const updateInstalling = computed(() => updateState.value.status === "installing")'
    );
    expect(source).toContain("savingAndPreparingToInstall");
    expect(source).toContain(':disabled="updateInstalling"');
    expect(source).toContain("installing");
  });
});
