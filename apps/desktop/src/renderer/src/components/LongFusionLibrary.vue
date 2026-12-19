<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { createScopedTranslator, locale } from "../i18n";
import { useFusionLibraryStore } from "../stores/fusionLibraryStore";
import { useOfficialFusionCatalogStore } from "../stores/officialFusionCatalogStore";
import { useFusionLibraryShelf } from "../composables/useFusionLibraryShelf";
import {
  fusionNoteLimit,
  fusionPickLimit,
  matchesOfficialRule,
  officialGene,
  pickKey,
  type FusionPick,
  type NoteScope
} from "../utils/longFusionGenes";

const t = createScopedTranslator("components.longWorkspaceModule");
const props = defineProps<{ bookId: string; disabled: boolean }>();
const picks = defineModel<FusionPick[]>({ required: true });
const library = useFusionLibraryStore();
const officialCatalog = useOfficialFusionCatalogStore();
const expanded = ref(false);
const scope = ref<"official" | NoteScope>("official");
const sections = {
  official: "geneOfficial",
  personal: "genePersonal",
  book: "geneBook"
} as const;
const en = computed(() => locale.value === "en-US");
const pairIndex = ref(0);
const pair = computed(() => officialCatalog.catalog.pairs[pairIndex.value]);
const cards = computed(() =>
  officialCatalog.catalog.cards.map((gene) => ({
    pick: { type: "official", id: gene.id } as const,
    ...gene[en.value ? "en" : "zh"]
  }))
);
const catalogStatusKey = computed(() =>
  officialCatalog.status === "remote"
    ? "geneCatalogOnline"
    : officialCatalog.status === "loading"
      ? "geneCatalogLoading"
      : officialCatalog.status === "error"
        ? "geneCatalogFallback"
        : "geneCatalogBundled"
);
const notes = computed(() => {
  const type = scope.value;
  return type === "official"
    ? []
    : library.list(type, props.bookId).map((text) => ({ type, text }));
});
const drafts = ref({ book: "", personal: "" });
const draft = computed({
  get: () => (scope.value === "official" ? "" : drafts.value[scope.value]),
  set: (text: string) => {
    if (scope.value !== "official") drafts.value[scope.value] = text;
  }
});
const unchanged = computed(() =>
  matchesOfficialRule(draft.value, officialCatalog.catalog)
);
const duplicate = computed(() =>
  notes.value.some((p) => p.text === draft.value.trim())
);
const shelf = useFusionLibraryShelf({
  bookId: () => props.bookId,
  disabled: () => props.disabled,
  scope: () => scope.value,
  draft,
  languageIsEnglish: () => en.value,
  translate: (key) => t(key)
});
const shelfPending = shelf.pending;
function variant(text: string) {
  if (props.disabled || drafts.value.book.trim()) return;
  scope.value = "book";
  draft.value = text;
}
function addPair() {
  if (props.disabled || picks.value.length || !pair.value) return;
  picks.value = pair.value.ids.map((id) => ({ type: "official", id }));
  expanded.value = false;
}
function nextPair() {
  const count = officialCatalog.catalog.pairs.length;
  if (count > 1) pairIndex.value = (pairIndex.value + 1) % count;
}
const full = computed(() => picks.value.length >= fusionPickLimit);
function selectedShelf(pick: FusionPick) {
  return picks.value.find((p) => pickKey(p) === pickKey(pick))?.type;
}
function has(pick: FusionPick) {
  return selectedShelf(pick) === pick.type;
}
function toggle(pick: FusionPick) {
  if (props.disabled) return;
  if (has(pick))
    picks.value = picks.value.filter((p) => pickKey(p) !== pickKey(pick));
  else if (!full.value && !selectedShelf(pick))
    picks.value = [...picks.value, pick];
}
// The same account may have another guide open. Deletion invalidates that trial too.
onMounted(() => {
  void shelf.initialize();
  void officialCatalog.initialize();
});

watch(
  () =>
    picks.value.filter(
      (p) =>
        p.type === "official" ||
        library.list(p.type, props.bookId).includes(p.text)
    ),
  (valid) => {
    if (valid.length !== picks.value.length) picks.value = valid;
  },
  { immediate: true, flush: "sync" }
);
</script>

<template>
  <section class="genes" :aria-label="t('geneLibrary')">
    <button
      type="button"
      class="library-toggle"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <strong>{{ t("geneLibrary") }}</strong>
      <span>{{
        expanded
          ? t("geneCollapse")
          : picks.length
            ? t("geneChange")
            : t("geneBrowse")
      }}</span>
    </button>
    <div v-if="picks.length" class="chosen">
      <small>{{
        t("geneSelected", { count: picks.length, limit: fusionPickLimit })
      }}</small>
      <button
        v-for="pick of picks"
        type="button"
        :key="pickKey(pick)"
        class="chip"
        :disabled="disabled"
        @click="toggle(pick)"
      >
        {{ t(sections[pick.type]) }} ·
        {{
          pick.type === "official"
            ? (officialGene(pick.id, en, officialCatalog.catalog)?.title ??
              pick.id)
            : pick.text
        }}
        ×
      </button>
    </div>
    <p v-else-if="!expanded">{{ t("geneStart") }}</p>
    <template v-if="expanded">
      <div class="choices">
        <button
          v-for="(label, key) in sections"
          type="button"
          :key="key"
          :data-shelf="key"
          :aria-pressed="scope === key"
          @click="scope = key"
        >
          {{ t(label) }}
        </button>
      </div>
      <template v-if="scope === 'official'">
        <p>{{ t("geneOrigin") }}</p>
        <div class="row catalog-status">
          <small>{{
            t(catalogStatusKey, { version: officialCatalog.version })
          }}</small>
          <button
            type="button"
            :disabled="officialCatalog.status === 'loading'"
            @click="officialCatalog.refresh"
          >
            {{ t("geneCatalogRefresh") }}
          </button>
        </div>
        <div v-if="!picks.length && pair" class="pair">
          <strong>{{
            pair.ids
              .map(
                (id) =>
                  officialGene(id, en, officialCatalog.catalog)?.title ?? id
              )
              .join(" ＋ ")
          }}</strong>
          <p>{{ en ? pair.en : pair.zh }}</p>
          <div class="choices">
            <button
              type="button"
              class="take-pair primary"
              :disabled="disabled"
              @click="addPair"
            >
              {{ t("geneUsePair") }}
            </button>
            <button
              type="button"
              class="next-pair"
              :disabled="officialCatalog.catalog.pairs.length < 2"
              @click="nextPair"
            >
              {{ t("geneNext") }}
            </button>
          </div>
        </div>
        <small v-else-if="!picks.length">{{ t("geneNoPairs") }}</small>
        <small>{{ t("geneLimit", { limit: fusionPickLimit }) }}</small>
        <article v-for="card of cards" :key="card.pick.id">
          <div class="row">
            <strong>{{ card.title }}</strong>
            <button
              type="button"
              :data-gene="card.pick.id"
              :aria-pressed="has(card.pick)"
              :disabled="disabled || (full && !has(card.pick))"
              @click="toggle(card.pick)"
            >
              {{ t(has(card.pick) ? "geneDrop" : "genePick") }}
            </button>
          </div>
          <p>{{ card.rule }}</p>
          <details>
            <summary>{{ card.genres }} · {{ t("geneDetails") }}</summary>
            <p>{{ card.craft }}</p>
            <p>{{ t("geneExample", { example: card.example }) }}</p>
            <button
              type="button"
              :disabled="disabled || !!drafts.book.trim()"
              @click="variant(card.rule)"
            >
              {{ t("geneAdapt") }}
            </button>
          </details>
        </article>
      </template>
      <template v-else>
        <small>{{
          t(scope === "book" ? "geneBookHint" : "genePersonalHint")
        }}</small>
        <div class="row">
          <small>{{ t("geneStorageHint") }}</small>
          <button
            type="button"
            :disabled="
              disabled || !library.ready || shelfPending || !notes.length
            "
            @click="shelf.exportShelf"
          >
            {{ t("geneExport") }}
          </button>
        </div>
        <textarea
          v-model="draft"
          rows="3"
          :maxlength="fusionNoteLimit"
          :disabled="disabled"
          :aria-label="t('geneDraft')"
          :placeholder="t('geneDraft')"
        />
        <div class="row">
          <small>{{
            unchanged
              ? t("geneUnchanged")
              : duplicate
                ? t("geneDuplicate")
                : t("geneTemporary")
          }}</small>
          <button
            class="save-gene primary"
            type="button"
            :disabled="
              disabled ||
              !library.ready ||
              shelfPending ||
              !draft.trim() ||
              duplicate ||
              unchanged
            "
            @click="shelf.save"
          >
            {{ t(scope === "book" ? "geneSaveBook" : "geneSavePersonal") }}
          </button>
        </div>
        <article v-for="pick in notes" :key="pick.text">
          <p>{{ pick.text }}</p>
          <div class="choices">
            <small v-if="!has(pick) && selectedShelf(pick)">{{
              t("genePickedElsewhere")
            }}</small>
            <button
              v-else
              type="button"
              class="pick-note"
              :disabled="disabled || (full && !has(pick))"
              :aria-pressed="has(pick)"
              @click="toggle(pick)"
            >
              {{ t(has(pick) ? "geneDrop" : "genePick") }}
            </button>
            <button
              type="button"
              class="remove-note"
              :disabled="disabled || !library.ready || shelfPending"
              @click="shelf.removeNote(pick.type, pick.text)"
            >
              {{ t("geneRemove") }}
            </button>
          </div>
        </article>
      </template>
    </template>
  </section>
</template>

<style scoped src="./LongFusionLibrary.css"></style>
