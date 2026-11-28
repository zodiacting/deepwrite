<script setup lang="ts">
import { createScopedTranslator } from "../../i18n";
import { getErrorPayload } from "../../i18n/errors";
import { uiMessage } from "../../ui-feedback";
import FanqieBookPanel from "./FanqieBookPanel.vue";
import FanqieLibraryPanel from "./FanqieLibraryPanel.vue";
import FanqieSearchPanel from "./FanqieSearchPanel.vue";
import FanqieTaskBar from "./FanqieTaskBar.vue";
import { useFanqieDownload } from "./useFanqieDownload";
import "./fanqie-download.css";
import "./fanqie-catalog.css";
import type {
  FanqieLibraryBook,
  FanqieSearchCandidate
} from "@maomaoxiezuo/contracts/renderer";

const t = createScopedTranslator("extras.fanqieDownload");
const store = useFanqieDownload();

function messageOf(error: unknown): string {
  return (
    getErrorPayload(error)?.message ??
    (error instanceof Error ? error.message : String(error))
  );
}

async function handleSearch(query: string): Promise<void> {
  try {
    await store.search(query);
  } catch (error) {
    uiMessage.error(t("searchFailed", { message: messageOf(error) }));
  }
}

async function handleChoose(candidate: FanqieSearchCandidate): Promise<void> {
  try {
    await store.openBook(candidate);
  } catch (error) {
    uiMessage.error(t("loadFailed", { message: messageOf(error) }));
  }
}

async function handleStart(): Promise<void> {
  if (store.selectedCount.value === 0) {
    uiMessage.warning(t("selectAtLeastOne"));
    return;
  }
  try {
    await store.startDownload();
  } catch (error) {
    uiMessage.error(t("downloadFailed", { message: messageOf(error) }));
  }
}

async function handleCancel(): Promise<void> {
  try {
    await store.cancel();
  } catch (error) {
    uiMessage.error(t("downloadFailed", { message: messageOf(error) }));
  }
}

async function handleOpen(bookId?: string): Promise<void> {
  try {
    await store.openFolder(bookId);
  } catch (error) {
    uiMessage.error(t("openFailed", { message: messageOf(error) }));
  }
}

async function handleRemove(book: FanqieLibraryBook): Promise<void> {
  if (!window.confirm(t("deleteConfirm", { title: book.title }))) return;
  try {
    await store.removeBook(book);
    uiMessage.success(t("deleteDone"));
  } catch (error) {
    uiMessage.error(t("deleteFailed", { message: messageOf(error) }));
  }
}

async function handleLogin(): Promise<void> {
  try {
    await store.loginToFanqie();
    uiMessage.info(store.login.value?.hint ?? t("loginHint"));
  } catch (error) {
    uiMessage.error(t("loginFailed", { message: messageOf(error) }));
  }
}

async function handleLogout(): Promise<void> {
  try {
    await store.logout();
    uiMessage.success(t("logoutDone"));
  } catch (error) {
    uiMessage.error(t("loginFailed", { message: messageOf(error) }));
  }
}
</script>

<template>
  <section class="fanqie-page" :aria-label="t('title')">
    <header class="fanqie-header">
      <div>
        <h1>{{ t("title") }}</h1>
        <p class="fanqie-muted">{{ t("lede") }}</p>
      </div>
      <div class="fanqie-login">
        <span
          class="fanqie-login-badge"
          :class="{ online: store.login.value?.loggedIn }"
        >
          {{ store.login.value?.loggedIn ? t("loggedIn") : t("notLoggedIn") }}
        </span>
        <button
          v-if="!store.login.value?.loggedIn"
          class="fanqie-primary"
          type="button"
          :disabled="store.loggingIn.value || !store.available.value"
          @click="handleLogin"
        >
          {{ store.loggingIn.value ? t("loggingIn") : t("login") }}
        </button>
        <button
          v-else
          class="fanqie-secondary"
          type="button"
          @click="handleLogout"
        >
          {{ t("logout") }}
        </button>
      </div>
    </header>

    <p class="fanqie-notice">{{ t("researchNotice") }}</p>
    <p v-if="!store.available.value" class="fanqie-notice fanqie-notice-error">
      {{ t("unavailable") }}
    </p>

    <FanqieSearchPanel
      v-if="!store.book.value"
      :candidates="store.candidates.value"
      :searching="store.searching.value"
      :searched="store.searched.value"
      :disabled="!store.available.value"
      @search="handleSearch"
      @choose="handleChoose"
    />
    <FanqieBookPanel
      v-else
      :book="store.book.value"
      :selected="store.selected.value"
      :starting="store.starting.value || store.loadingBook.value"
      :running="store.running.value"
      @update:selected="store.setSelection"
      @start="handleStart"
      @back="store.closeBook"
    />

    <FanqieTaskBar
      v-if="store.task.value"
      :task="store.task.value"
      :progress-percent="store.progressPercent.value"
      :logged-in="Boolean(store.login.value?.loggedIn)"
      @cancel="handleCancel"
      @open-folder="handleOpen"
      @login="handleLogin"
      @retry="handleStart"
    />

    <FanqieLibraryPanel
      :books="store.library.value"
      :root-dir="store.rootDir.value"
      @open="(book) => handleOpen(book.bookId)"
      @remove="handleRemove"
      @open-root="handleOpen()"
    />
  </section>
</template>
