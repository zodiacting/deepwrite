<script setup lang="ts">
import { computed } from "vue";
import { LongRewriteBlockStatusSchema } from "@maomaoxiezuo/contracts/renderer";
import type { LongWorkspaceIndexSnapshot } from "@maomaoxiezuo/contracts/renderer";
import PopupSelect from "../../components/PopupSelect.vue";
import { createScopedTranslator } from "../../i18n";
import StoryBlockModal from "../story-block-library/StoryBlockModal.vue";
import { scopeLabel } from "../story-block-library/storyBlockPresentation";
import { useLongRewriteSource } from "./useLongRewriteSource";
import type { LongRewriteSourceProps } from "./useLongRewriteSource";
import "./long-rewrite-source.css";

const t = createScopedTranslator("components.longWorkspaceModule");
const props = defineProps<LongRewriteSourceProps>();
const emit = defineEmits<{
  rewriteSourceUpdated: [index: LongWorkspaceIndexSnapshot];
  workflowPrompt: [
    payload: {
      prompt: string;
      role: "planning" | "drafting";
      sendImmediately: boolean;
    }
  ];
}>();
const {
  source,
  expanded,
  loading,
  selected,
  preview,
  previewId,
  query,
  filter,
  modal,
  pickedPack,
  mutating,
  packs,
  chosen,
  visibleBlocks,
  usedCount,
  total,
  statusFor,
  noteFor,
  toggle,
  readBlock,
  closePreview,
  choosePack,
  bind,
  unbind,
  updateBlock
} = useLongRewriteSource(props, (index) => emit("rewriteSourceUpdated", index));

const statuses = computed(() => [
  { value: "pending", label: t("rewriteSourcePending") },
  { value: "used", label: t("rewriteSourceUsed") },
  { value: "skipped", label: t("rewriteSourceSkipped") }
]);
const filters = computed(() => [
  { value: "all", label: t("rewriteSourceAll") },
  ...statuses.value
]);
const packOptions = computed(() =>
  packs.value
    .filter(({ blockCount }) => blockCount > 0)
    .map(({ packId, title }) => ({ value: packId, label: title }))
);
function setFilter(value: string | number) {
  const status = LongRewriteBlockStatusSchema.safeParse(value);
  filter.value = status.success ? status.data : "all";
}
function setStatus(blockId: string, value: string | number) {
  const status = LongRewriteBlockStatusSchema.safeParse(value);
  if (status.success && status.data !== statusFor(blockId))
    void updateBlock(blockId, { status: status.data });
}
async function saveNote(blockId: string, event: Event) {
  const input = event.target as HTMLInputElement;
  if (input.value === noteFor(blockId)) return;
  if (!(await updateBlock(blockId, { note: input.value })))
    input.value = noteFor(blockId);
}
function prompt(role: "planning" | "drafting") {
  if (!chosen.value.length) return;
  const entries = chosen.value.map(
    ({ blockId, title, chapterLabel, summary }) =>
      t("rewriteSourcePromptBlock", {
        blockId,
        title,
        chapterLabel,
        summary,
        note: noteFor(blockId)
      })
  );
  const instruction = t(
    role === "planning"
      ? "rewriteSourcePlanningInstruction"
      : "rewriteSourceDraftingInstruction"
  );
  emit("workflowPrompt", {
    role,
    sendImmediately: false,
    prompt: [instruction, ...entries].join("\n\n")
  });
}
</script>

<template>
  <section class="long-rewrite-source-drawer">
    <div class="long-rewrite-source-bar">
      <template v-if="source">
        <span>{{
          t("rewriteSourceBanner", {
            title: source.packTitle,
            used: usedCount,
            total: total ?? "…"
          })
        }}</span>
        <button type="button" :aria-expanded="expanded" @click="toggle">
          {{ expanded ? t("rewriteSourceCollapse") : t("rewriteSourceExpand") }}
        </button>
        <button
          type="button"
          :disabled="mutating || !storyBlockApi"
          @click="choosePack"
        >
          {{ t("rewriteSourceChange") }}
        </button>
        <button type="button" :disabled="mutating" @click="modal = 'unbind'">
          {{ t("rewriteSourceUnbind") }}
        </button>
      </template>
      <button
        v-else
        type="button"
        :disabled="mutating || !storyBlockApi"
        @click="choosePack"
      >
        {{ t("rewriteSourceBind") }}
      </button>
    </div>
    <div
      v-if="expanded && source"
      class="long-rewrite-source-list"
      :aria-busy="loading"
    >
      <div class="long-rewrite-source-actions">
        <PopupSelect
          :model-value="filter"
          :options="filters"
          :accessible-label="t('rewriteSourceFilter')"
          size="small"
          @change="setFilter"
        />
        <input
          v-model="query"
          type="search"
          :placeholder="t('rewriteSourceSearch')"
          :aria-label="t('rewriteSourceSearch')"
        />
      </div>
      <p v-if="loading" role="status">{{ t("rewriteSourceLoading") }}</p>
      <p v-else-if="!visibleBlocks.length">{{ t("rewriteSourceNoMatches") }}</p>
      <article
        v-for="block in visibleBlocks"
        :key="block.blockId"
        class="long-rewrite-source-item"
      >
        <input
          v-model="selected"
          type="checkbox"
          :value="block.blockId"
          :aria-label="t('rewriteSourceSelect', { title: block.title })"
        />
        <div class="long-rewrite-source-detail">
          <strong>{{ block.title }}</strong>
          <small
            >{{ block.chapterLabel }} · {{ scopeLabel(block.scopeKind) }}</small
          >
          <p>{{ block.summary }}</p>
          <input
            :value="noteFor(block.blockId)"
            :disabled="mutating"
            maxlength="1000"
            :placeholder="t('rewriteSourceNote')"
            :aria-label="t('rewriteSourceNote')"
            @change="saveNote(block.blockId, $event)"
          />
          <button type="button" @click="readBlock(block.blockId)">
            {{ t("rewriteSourceRead") }}
          </button>
        </div>
        <PopupSelect
          :model-value="statusFor(block.blockId)"
          :options="statuses"
          :disabled="mutating"
          :accessible-label="t('rewriteSourceStatus', { title: block.title })"
          size="small"
          @change="setStatus(block.blockId, $event)"
        />
      </article>
      <section
        v-if="previewId"
        class="long-rewrite-source-preview"
        :aria-busy="!preview"
      >
        <div class="long-rewrite-source-actions">
          <strong v-if="preview"
            >{{ preview.block.title }} ·
            {{ preview.block.chapterLabel }}</strong
          >
          <span v-else role="status">{{ t("rewriteSourceLoading") }}</span>
          <button type="button" @click="closePreview">
            {{ t("rewriteSourceClosePreview") }}
          </button>
        </div>
        <pre v-if="preview">{{ preview.text }}</pre>
      </section>
      <footer class="long-rewrite-source-actions">
        <button
          type="button"
          :disabled="!chosen.length"
          @click="prompt('planning')"
        >
          {{ t("rewriteSourcePlan") }}
        </button>
        <button
          type="button"
          :disabled="!chosen.length"
          @click="prompt('drafting')"
        >
          {{ t("rewriteSourceDraft") }}
        </button>
      </footer>
    </div>
    <StoryBlockModal
      v-if="modal"
      :title="
        t(
          modal === 'unbind'
            ? 'rewriteSourceUnbind'
            : source
              ? 'rewriteSourceChange'
              : 'rewriteSourceBind'
        )
      "
      :busy="mutating"
      @close="modal = undefined"
    >
      <p v-if="modal === 'unbind'">{{ t("rewriteSourceConfirmUnbind") }}</p>
      <PopupSelect
        v-else
        v-model="pickedPack"
        :options="packOptions"
        :accessible-label="t('rewriteSourceChoose')"
        :placeholder="t('rewriteSourceChoose')"
        :disabled="mutating"
        :menu-z-index="3100"
      />
      <div class="sb-actions">
        <button type="button" :disabled="mutating" @click="modal = undefined">
          {{ t("rewriteSourceCancel") }}
        </button>
        <button
          v-if="modal === 'unbind'"
          class="sb-primary"
          type="button"
          :disabled="mutating"
          @click="unbind"
        >
          {{ t("rewriteSourceUnbind") }}
        </button>
        <button
          v-else
          class="sb-primary"
          type="button"
          :disabled="
            mutating || !packOptions.some(({ value }) => value === pickedPack)
          "
          @click="bind"
        >
          {{ t("rewriteSourceConfirmBind") }}
        </button>
      </div>
    </StoryBlockModal>
  </section>
</template>
