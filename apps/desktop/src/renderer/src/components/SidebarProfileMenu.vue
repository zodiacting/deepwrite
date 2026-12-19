<script setup lang="ts">
import { formatError } from "../i18n/errors";
import { createScopedTranslator } from "../i18n";
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref
} from "vue";
import type { UpdateState } from "@maomaoxiezuo/contracts";
import AppIcon from "./AppIcon.vue";
import { useAnnouncedVersion } from "../composables/useAnnouncedVersion";
import { uiMessage } from "../ui-feedback";

const isWeb = document.documentElement.dataset.writing === "web";
const t = createScopedTranslator("components.sidebarProfileMenu");
const VersionUpdateDialog = defineAsyncComponent(
  () => import("./VersionUpdateDialog.vue")
);
const AnnouncementDialog = defineAsyncComponent(
  () => import("./AnnouncementDialog.vue")
);
const props = defineProps<{ marketplaceDisplayName?: string | undefined }>();
const emit = defineEmits<{ openSettings: []; openWebnovelOnboarding: [] }>();

const accountMenuRoot = ref<HTMLElement | null>(null);
const accountMenuOpen = ref(false);
const signingOut = ref(false);
const profileDialog = ref<"announcement" | "update" | null>(null);
const displayedUserName = computed(
  () => props.marketplaceDisplayName?.trim() || t("author")
);
const avatarInitial = computed(
  () => Array.from(displayedUserName.value.trim())[0] ?? t("a")
);
const updateState = ref<UpdateState>({
  status: "idle",
  currentVersion: "—",
  releaseNotes: [],
  mandatory: false,
  canDownload: false,
  canInstall: false
});
let unsubscribeUpdates: (() => void) | undefined;

const {
  announcedVersion,
  officialDocsUrl,
  hasVersionNotice,
  manualUpdateRequired,
  refreshAnnouncedVersion
} = useAnnouncedVersion(updateState);
const updateInstalling = computed(
  () => updateState.value.status === "installing"
);

function showUpdateError(state: UpdateState): void {
  if (state.status === "error") {
    uiMessage.error(state.message ?? t("updateFailedTryAgainLater"));
  }
}

function toggleAccountMenu(): void {
  accountMenuOpen.value = !accountMenuOpen.value;
}

function openAnnouncementDialog(): void {
  accountMenuOpen.value = false;
  profileDialog.value = "announcement";
}

function openWebnovelGuide(): void {
  accountMenuOpen.value = false;
  emit("openWebnovelOnboarding");
}

async function openUpdateDialog(): Promise<void> {
  void refreshAnnouncedVersion();
  accountMenuOpen.value = false;
  profileDialog.value = "update";
  if (!window.maomaoxiezuo?.updates) {
    updateState.value = {
      ...updateState.value,
      status: "unsupported",
      message: t("thisEnvironmentDoesNotSupportDesktopUpdateChecks")
    };
    return;
  }
  try {
    updateState.value = await window.maomaoxiezuo.updates.getState();
    if (
      !["downloading", "downloaded", "installing"].includes(
        updateState.value.status
      )
    ) {
      updateState.value = await window.maomaoxiezuo.updates.check();
    }
  } catch (error: unknown) {
    uiMessage.error(formatError(error, t("couldNotCheckForUpdates")));
  }
}

async function checkUpdate(): Promise<void> {
  void refreshAnnouncedVersion();
  try {
    updateState.value = await window.maomaoxiezuo!.updates.check();
  } catch (error: unknown) {
    uiMessage.error(formatError(error, t("couldNotCheckForUpdates")));
  }
}

async function downloadUpdate(): Promise<void> {
  if (manualUpdateRequired.value) return;
  try {
    const state = await window.maomaoxiezuo!.updates.download();
    updateState.value = state;
    if (profileDialog.value !== "update") showUpdateError(state);
  } catch (error: unknown) {
    uiMessage.error(formatError(error, t("couldNotDownloadUpdate")));
  }
}

async function installUpdate(): Promise<void> {
  if (manualUpdateRequired.value) return;
  try {
    await window.maomaoxiezuo!.updates.install();
  } catch (error: unknown) {
    if (updateState.value.status !== "error") {
      uiMessage.error(formatError(error, t("couldNotStartUpdateInstallation")));
    }
  }
}

function closeProfileDialog(): void {
  if (profileDialog.value === "update" && updateInstalling.value) return;
  const restoreFocus = profileDialog.value === "announcement";
  profileDialog.value = null;
  if (restoreFocus) {
    void nextTick(() => {
      accountMenuRoot.value
        ?.querySelector<HTMLButtonElement>("button")
        ?.focus();
    });
  }
}

function openSettings(): void {
  accountMenuOpen.value = false;
  emit("openSettings");
}

async function signOut(): Promise<void> {
  if (signingOut.value) return;
  const auth = window.maomaoxiezuo?.maomaoAuth;
  if (!auth) {
    uiMessage.error(t("couldNotSignOut"));
    return;
  }
  signingOut.value = true;
  accountMenuOpen.value = false;
  try {
    const response = await auth.logout();
    if (!response.success)
      throw new Error(response.msg ?? t("couldNotSignOut"));
    window.location.reload();
  } catch (error: unknown) {
    uiMessage.error(formatError(error, t("couldNotSignOut")));
  } finally {
    signingOut.value = false;
  }
}

function handleDocumentPointerDown(event: PointerEvent): void {
  if (
    accountMenuOpen.value &&
    event.target instanceof Node &&
    !accountMenuRoot.value?.contains(event.target)
  ) {
    accountMenuOpen.value = false;
  }
}

function handleDocumentKeydown(event: KeyboardEvent): void {
  if (event.key !== "Escape") return;
  if (profileDialog.value) {
    closeProfileDialog();
    return;
  }
  accountMenuOpen.value = false;
}

onMounted(() => {
  document.addEventListener("pointerdown", handleDocumentPointerDown);
  document.addEventListener("keydown", handleDocumentKeydown);
  unsubscribeUpdates = window.maomaoxiezuo?.updates?.subscribe((state) => {
    updateState.value = state;
    if (profileDialog.value === "update") showUpdateError(state);
  });
});

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", handleDocumentPointerDown);
  document.removeEventListener("keydown", handleDocumentKeydown);
  unsubscribeUpdates?.();
});
</script>

<template>
  <footer class="sidebar-footer">
    <div class="account-controls">
      <div ref="accountMenuRoot" class="account-profile">
        <button
          class="account-row account-identity-button"
          type="button"
          aria-haspopup="menu"
          :aria-expanded="accountMenuOpen"
          aria-controls="account-menu"
          @click="toggleAccountMenu"
        >
          <span class="avatar account-avatar">
            {{ avatarInitial }}
            <span
              v-if="hasVersionNotice"
              class="version-notice-dot avatar-version-notice"
              role="img"
              :aria-label="t('updateNotification')"
            />
          </span>
          <span class="account-copy">
            <strong :title="displayedUserName">{{ displayedUserName }}</strong>
          </span>
        </button>

        <div
          v-if="accountMenuOpen"
          id="account-menu"
          class="account-menu"
          role="menu"
        >
          <button type="button" role="menuitem" @click="openSettings">
            <AppIcon name="settings" :size="16" />
            <span>{{ t("settings") }}</span>
          </button>
          <button type="button" role="menuitem" @click="openWebnovelGuide">
            <AppIcon name="sparkles" :size="16" />
            <span>{{ t("webnovelGuide") }}</span>
          </button>
          <button type="button" role="menuitem" @click="openAnnouncementDialog">
            <AppIcon name="bell" :size="16" />
            <span>{{ t("announcements") }}</span>
          </button>
          <button
            v-if="!isWeb"
            type="button"
            role="menuitem"
            @click="openUpdateDialog"
          >
            <AppIcon name="download" :size="16" />
            <span>{{ t("updates") }}</span>
            <span
              v-if="hasVersionNotice"
              class="version-notice-dot menu-version-notice"
              role="img"
              :aria-label="t('updateNotification')"
            />
          </button>
          <button
            type="button"
            role="menuitem"
            :disabled="signingOut"
            @click="signOut"
          >
            <AppIcon name="log-out" :size="16" />
            <span>{{ t(signingOut ? "signingOut" : "signOut") }}</span>
          </button>
        </div>
      </div>
    </div>
  </footer>
  <AnnouncementDialog
    v-if="profileDialog === 'announcement'"
    @close="closeProfileDialog"
  />
  <Teleport to="body">
    <VersionUpdateDialog
      v-if="profileDialog === 'update'"
      :update-state="updateState"
      :announced-version="announcedVersion"
      :official-docs-url="officialDocsUrl"
      :manual-update-required="manualUpdateRequired"
      @close="closeProfileDialog"
      @check="checkUpdate"
      @download="downloadUpdate"
      @install="installUpdate"
    />
  </Teleport>
</template>

<style scoped>
.account-avatar {
  position: relative;
}
.version-notice-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--danger, #dc3545);
  box-shadow: 0 0 0 2px var(--surface-raised);
}
.avatar-version-notice {
  position: absolute;
  top: 0;
  right: 0;
}
.account-menu button:has(.menu-version-notice) {
  grid-template-columns: 22px minmax(0, 1fr) 8px;
}
</style>
