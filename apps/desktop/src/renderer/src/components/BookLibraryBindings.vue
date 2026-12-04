<script setup lang="ts">
import { createScopedTranslator } from "../i18n";
import { ref, watch } from "vue";
import type {
  LinkedMaterialIdsByKind,
  LinkedSkillIdsByKind
} from "@maomaoxiezuo/contracts";
import AppIcon from "./AppIcon.vue";
import PopupSelect from "./PopupSelect.vue";
import BookCloudSkillBindings from "./BookCloudSkillBindings.vue";
import { SKILL_KINDS } from "../composables/bookLibraryKinds";
import { useBookCloudSkills } from "../composables/useBookCloudSkills";
import {
  useBookLibrarySelection,
  type BookLibrarySelectionProps
} from "../composables/useBookLibrarySelection";

const t = createScopedTranslator("components.bookLibraryBindings");
const props = defineProps<
  BookLibrarySelectionProps & {
    defaultCloudSkills?: LinkedSkillIdsByKind | undefined;
    loading?: boolean;
    submitting?: boolean;
  }
>();
const emit = defineEmits<{
  change: [
    value: {
      linkedMaterialIdsByKind: LinkedMaterialIdsByKind;
      linkedSkillIdsByKind: LinkedSkillIdsByKind;
    }
  ];
}>();
const {
  MATERIAL_KINDS,
  materialBindingMode,
  selectedMaterialGroupId,
  selectedMaterialIds,
  availableMaterialGroups,
  selectedMaterialGroup,
  materialById,
  materialKindDescription,
  materialSelectOptions,
  materialGroupOptions,
  selectedMaterialLinks
} = useBookLibrarySelection(props);
const cloudSkillLinks = ref<LinkedSkillIdsByKind>(
  props.initialSkills ?? { general: [], plot: [], style: [], other: [] }
);
let cloudSkillsEdited = false;
const {
  options: cloudSkillOptions,
  loading: cloudSkillsLoading,
  loaded: cloudSkillsLoaded,
  initialSyncPending,
  refresh: refreshCloudSkills
} = useBookCloudSkills();
watch(
  cloudSkillsLoaded,
  () => {
    const defaults = props.defaultCloudSkills;
    if (!defaults || cloudSkillsEdited) return;
    const available = new Set(
      cloudSkillOptions.value.map(({ value }) => value)
    );
    const links = { ...defaults };
    for (const { id } of SKILL_KINDS) {
      links[id] = defaults[id].filter((reference) => available.has(reference));
    }
    cloudSkillLinks.value = links;
  },
  { once: true }
);
function changeCloudSkills(value: LinkedSkillIdsByKind): void {
  cloudSkillsEdited = true;
  cloudSkillLinks.value = value;
}
watch(
  () => props.initialSkills,
  (value) => {
    cloudSkillLinks.value = value ?? {
      general: [],
      plot: [],
      style: [],
      other: []
    };
  }
);
watch(
  () =>
    [
      selectedMaterialLinks(),
      cloudSkillLinks.value,
      initialSyncPending.value
    ] as const,
  ([linkedMaterialIdsByKind, linkedSkillIdsByKind, pending]) => {
    if (props.defaultCloudSkills && pending) return;
    emit("change", { linkedMaterialIdsByKind, linkedSkillIdsByKind });
  },
  { immediate: true, deep: true }
);
</script>
<template>
  <BookCloudSkillBindings
    :model-value="cloudSkillLinks"
    :options="cloudSkillOptions"
    :loading="cloudSkillsLoading"
    :disabled="submitting"
    @refresh="refreshCloudSkills"
    @update:model-value="changeCloudSkills"
  />

  <section
    class="create-short-binding-panel"
    aria-labelledby="create-short-material-heading"
  >
    <div class="create-short-binding-heading">
      <span class="create-short-binding-icon"
        ><AppIcon name="archive" :size="17"
      /></span>
      <div>
        <h3 id="create-short-material-heading">
          {{ t("linkMaterialLibraries") }}
        </h3>
        <p>
          {{ t("chooseMaterialLibrariesByPurposeYouCanAddMissing") }}
        </p>
      </div>
    </div>

    <div
      class="create-short-binding-modes"
      role="radiogroup"
      :aria-label="t('materialLibraryLinking')"
    >
      <label :class="{ 'is-selected': materialBindingMode === 'single' }">
        <input
          v-model="materialBindingMode"
          type="radio"
          value="single"
          :disabled="submitting"
        />
        {{ t("chooseByCategory") }}
      </label>
      <label
        :class="{ 'is-selected': materialBindingMode === 'group' }"
        :title="
          availableMaterialGroups.length ? '' : t('noMaterialGroupsAvailable')
        "
      >
        <input
          v-model="materialBindingMode"
          type="radio"
          value="group"
          :disabled="submitting || availableMaterialGroups.length === 0"
        />
        {{ t("selectGroup") }}
      </label>
    </div>

    <div v-if="materialBindingMode === 'single'" class="create-short-kind-grid">
      <label
        v-for="kind in MATERIAL_KINDS"
        :key="kind.id"
        class="create-short-kind-field"
      >
        <span>
          <strong>{{ kind.label }}</strong>
          <small>{{ materialKindDescription(kind) }}</small>
        </span>
        <PopupSelect
          :model-value="selectedMaterialIds[kind.id]"
          :options="materialSelectOptions(kind.id)"
          :accessible-label="kind.label"
          size="large"
          :disabled="loading || submitting"
          :menu-min-width="260"
          @update:model-value="selectedMaterialIds[kind.id] = String($event)"
        />
      </label>
    </div>
    <div v-else class="create-short-group-picker">
      <label class="create-short-book-field">
        <span>{{ t("materialGroup") }}</span>
        <PopupSelect
          :model-value="selectedMaterialGroupId"
          :options="materialGroupOptions"
          :accessible-label="t('materialGroup')"
          size="large"
          :disabled="loading || submitting"
          :menu-min-width="260"
          @update:model-value="selectedMaterialGroupId = String($event)"
        />
      </label>
      <div v-if="selectedMaterialGroup" class="create-short-group-members">
        <span v-for="kind in MATERIAL_KINDS" :key="kind.id">
          <small>{{ kind.label }}</small>
          <strong>
            {{
              materialById.get(selectedMaterialGroup.members[kind.id] ?? "")
                ?.title ?? t("notConfigured")
            }}
          </strong>
        </span>
      </div>
      <p v-else class="create-short-stable-hint">
        {{ t("selectingAGroupLinksAllConfiguredMaterialLibrariesIn") }}
      </p>
    </div>
  </section>
</template>
