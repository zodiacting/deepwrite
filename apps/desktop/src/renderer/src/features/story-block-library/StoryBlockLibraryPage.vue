<script setup lang="ts">
import { ref, watch } from "vue";
import type {
  MaomaoxiezuoApi,
  StoryBlock,
  StoryBlockCreateManualBlockInput,
  StoryBlockCreatePackFromSourceInput,
  StoryBlockPackSummary
} from "@maomaoxiezuo/contracts/renderer";
import PresetConfirmationDialog from "../../extras/analysis-ui/PresetConfirmationDialog.vue";
import StoryBlockImportDialog from "./StoryBlockImportDialog.vue";
import StoryBlockInspector from "./StoryBlockInspector.vue";
import StoryBlockManualDialog from "./StoryBlockManualDialog.vue";
import StoryBlockModal from "./StoryBlockModal.vue";
import OfficialReferenceLibrary from "./OfficialReferenceLibrary.vue";
import StoryBlockPackList from "./StoryBlockPackList.vue";
import StoryBlockTimeline from "./StoryBlockTimeline.vue";
import { readList, t } from "./storyBlockPresentation";
import { useStoryBlockLibrary } from "./useStoryBlockLibrary";
import "./story-block-library.css";

const props = defineProps<{
  api?: MaomaoxiezuoApi | undefined;
  initialPack?: { packId: string; token: number } | undefined;
}>();
const emit = defineEmits<{
  fusePack: [
    input: {
      packId: string;
      packRevision: number;
      packTitle: string;
      blockCount: number;
      blockIds?: string[];
    }
  ];
  adaptPack: [pack: StoryBlockPackSummary];
  decompose: [];
  fuseOfficialBlock: [
    block: import("@maomaoxiezuo/contracts/renderer").PlotFusionBlock
  ];
  adaptOfficialBlock: [
    block: import("@maomaoxiezuo/contracts/renderer").PlotFusionBlock
  ];
}>();
const api = props.api?.storyBlockLibrary;
const state = useStoryBlockLibrary(api);
const {
  packs,
  pack,
  packId,
  summary,
  block,
  blockId,
  blocks,
  selectedIds,
  read,
  query,
  tag,
  character,
  tags,
  characters,
  visibleBlocks,
  loading,
  reading,
  pending
} = state;
const mode = ref<"local" | "official">("local");
const dialog = ref<"create" | "meta" | "import">();
const removal = ref<{ kind: "pack" | "block"; id: string; title: string }>();
const meta = ref({ title: "", author: "", genre: "", tags: "" });
watch(
  () => props.initialPack,
  (launch) => {
    mode.value = "local";
    dialog.value = undefined;
    removal.value = undefined;
    void state.load(launch?.packId);
  },
  { immediate: true }
);
function editPack() {
  const current = pack.value;
  if (!current) return;
  meta.value = {
    title: current.title,
    author: current.author ?? "",
    genre: current.genre ?? "",
    tags: current.tags.join(", ")
  };
  dialog.value = "meta";
}
async function saveMeta() {
  if (!meta.value.title.trim()) return;
  if (
    await state.updateMeta({ ...meta.value, tags: readList(meta.value.tags) })
  )
    dialog.value = undefined;
}
async function create(
  input: Omit<StoryBlockCreateManualBlockInput, "packId" | "expectedRevision">
) {
  if (
    await state.createBlock({
      ...input,
      ...(blockId.value ? { insertAfterBlockId: blockId.value } : {})
    })
  )
    dialog.value = undefined;
}
async function importPack(input: StoryBlockCreatePackFromSourceInput) {
  if (await state.importPack(input)) dialog.value = undefined;
}
function requestRemoveBlock(item: StoryBlock) {
  removal.value = { kind: "block", id: item.blockId, title: item.title };
}
function confirmRemoval() {
  const target = removal.value;
  removal.value = undefined;
  if (!target) return;
  if (target.kind === "block") void state.removeBlock(target.id);
  else if (target.id === packId.value) void state.removePack();
}
</script>

<template>
  <div class="sb-library">
    <div class="sb-content" :inert="!!dialog || !!removal">
      <header class="sb-library-header">
        <h1>{{ t("title") }}</h1>
        <nav class="sb-library-tabs" :aria-label="t('librarySources')">
          <button
            type="button"
            :aria-pressed="mode === 'local'"
            @click="mode = 'local'"
          >
            {{ t("myStoryBlocks") }}
          </button>
          <button
            type="button"
            :aria-pressed="mode === 'official'"
            @click="mode = 'official'"
          >
            {{ t("officialReferenceLibrary") }}
          </button>
        </nav>
        <div v-if="mode === 'local' && pack" class="sb-actions">
          <button
            class="sb-primary"
            :disabled="pending || loading"
            @click="
              emit('fusePack', {
                packId: pack.packId,
                packRevision: pack.revision,
                packTitle: pack.title,
                blockCount: selectedIds.length || pack.blocks.length,
                ...(selectedIds.length ? { blockIds: selectedIds } : {})
              })
            "
          >
            {{
              selectedIds.length
                ? t("fuseSelected", { count: selectedIds.length })
                : t("fuse")
            }}
          </button>
          <button
            :disabled="
              !summary ||
              (summary.blockCount === 0 && !summary.supplementaryLongBookId) ||
              pending ||
              loading
            "
            @click="summary && emit('adaptPack', summary)"
          >
            {{ t("adapt") }}
          </button>
        </div>
      </header>
      <p v-if="mode === 'local' && !api" class="sb-unavailable">
        {{ t("unavailable") }}
      </p>
      <OfficialReferenceLibrary
        v-else-if="mode === 'official'"
        :api="props.api?.bookPlotFusion"
        @fuse="emit('fuseOfficialBlock', $event)"
        @adapt-script="emit('adaptOfficialBlock', $event)"
      />
      <div v-else-if="api" class="sb-grid">
        <StoryBlockPackList
          :packs="packs"
          :selected="packId"
          :disabled="pending"
          @select="state.select"
          @refresh="state.load()"
          @decompose="emit('decompose')"
          @import="dialog = 'import'"
        >
          <div v-if="pack" class="sb-actions">
            <button :disabled="pending || loading" @click="editPack">
              {{ t("editPack") }}
            </button>
            <button
              :disabled="pending || loading"
              @click="
                removal = { kind: 'pack', id: pack.packId, title: pack.title }
              "
            >
              {{ t("deletePack") }}
            </button>
          </div>
        </StoryBlockPackList>
        <StoryBlockTimeline
          v-if="pack"
          v-model:query="query"
          v-model:tag="tag"
          v-model:character="character"
          :blocks="visibleBlocks"
          :total="blocks.length"
          :block-id="blockId"
          :selected-ids="selectedIds"
          :tags="tags"
          :characters="characters"
          :disabled="pending || loading"
          @inspect="state.inspect"
          @toggle="state.toggle"
          @move="state.move"
          @remove="requestRemoveBlock"
          @merge="state.merge"
          @create="dialog = 'create'"
        />
        <p v-else class="sb-column sb-muted">
          {{ t(loading ? "loading" : "choosePack") }}
        </p>
        <StoryBlockInspector
          v-if="block"
          :key="`${packId}:${blockId}:${block.revision}`"
          :block="block"
          :result="read"
          :reading="reading"
          :disabled="pending || loading"
          @update="state.updateBlock"
          @split="state.split"
          @reload="state.inspect(blockId)"
        />
      </div>
    </div>
    <StoryBlockManualDialog
      v-if="dialog === 'create' && api && pack"
      :api="api"
      :pack="pack"
      :busy="pending"
      @close="dialog = undefined"
      @create="create"
    />
    <StoryBlockImportDialog
      v-if="dialog === 'import' && props.api"
      :api="props.api"
      :busy="pending"
      @close="dialog = undefined"
      @import="importPack"
    />
    <StoryBlockModal
      v-if="dialog === 'meta'"
      :title="t('editPack')"
      :busy="pending"
      @close="dialog = undefined"
    >
      <form class="sb-form" @submit.prevent="saveMeta">
        <label
          >{{ t("bookTitle")
          }}<input v-model="meta.title" required maxlength="300"
        /></label>
        <label
          >{{ t("author") }}<input v-model="meta.author" maxlength="300"
        /></label>
        <label
          >{{ t("genre") }}<input v-model="meta.genre" maxlength="200"
        /></label>
        <label
          >{{ t("tags")
          }}<input v-model="meta.tags" :placeholder="t('listHint')"
        /></label>
        <div class="sb-actions">
          <button type="button" :disabled="pending" @click="dialog = undefined">
            {{ t("cancel") }}
          </button>
          <button
            class="sb-primary"
            type="submit"
            :disabled="pending || !meta.title.trim()"
          >
            {{ t("save") }}
          </button>
        </div>
      </form>
    </StoryBlockModal>
    <PresetConfirmationDialog
      v-if="removal"
      :title="t(removal.kind === 'pack' ? 'deletePack' : 'delete')"
      :description="
        t(
          removal.kind === 'pack' ? 'confirmDeletePack' : 'confirmDeleteBlock',
          { title: removal.title }
        )
      "
      :cancel-label="t('cancel')"
      :confirm-label="t('delete')"
      @cancel="removal = undefined"
      @confirm="confirmRemoval"
    />
  </div>
</template>
