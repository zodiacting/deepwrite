<script setup lang="ts">
import { ref } from "vue";
import {
  FUSION_IDEA_LIMITS,
  type FusionIdeaDraft,
  type FusionDecision
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { ideaFields } from "../utils/fusionIncubator";
import PopupSelect from "./PopupSelect.vue";
const t = createScopedTranslator("components.longWorkspaceModule");
const draft = defineModel<FusionIdeaDraft>({ required: true });
defineProps<{
  hasIdea: boolean;
  locked: boolean;
  reply: string;
  decisions: FusionDecision[];
}>();
const emit = defineEmits<{
  apply: [key: keyof FusionIdeaDraft, value: string];
}>();
const clipField = ref<keyof FusionIdeaDraft>("synopsis");
const clipFields = ideaFields
  .slice(2)
  .map((value) => ({ value, label: t(`incField_${value}`) }));
</script>
<template>
  <p>
    <strong>{{ t("incHint") }}</strong
    ><br />{{ t("geneStorageHint") }}
  </p>
  <details v-if="decisions.length">
    <summary>
      {{ t("memSummary", { count: decisions.length }) }}
    </summary>
    <div v-for="(row, i) of decisions" :key="i" class="output">
      {{ t(`mem_${row.status}`) }} · {{ row.topic }}：{{ row.text }}
    </div>
  </details>
  <details v-if="reply">
    <summary>{{ t("incReply") }}</summary>
    <div class="output">{{ reply }}</div>
    <div class="choices">
      <PopupSelect
        :options="clipFields"
        :model-value="clipField"
        :accessible-label="t('incField')"
        @update:model-value="clipField = $event as keyof FusionIdeaDraft"
      />
      <button :disabled="locked" @click="emit('apply', clipField, reply)">
        {{ t("incFill") }}
      </button>
    </div>
  </details>
  <div class="fields">
    <label class="short" v-for="key in ['title', 'genre'] as const" :key="key">
      <span
        >{{ t(`incField_${key}`) }}
        <small>{{
          t(key === "title" ? "incWorkingTitle" : "incGenreHint")
        }}</small></span
      >
      <input
        v-model="draft[key]"
        :name="key"
        :disabled="locked"
        :required="key === 'title'"
        :maxlength="FUSION_IDEA_LIMITS[key]"
        :placeholder="t(`incExample_${key}`)"
      />
    </label>
    <strong class="idea-group" role="status">{{
      t(hasIdea ? "incGroupReady" : "incGroup")
    }}</strong>
    <label v-for="key in ideaFields.slice(2)" :key="key">
      {{ t(`incField_${key}`) }}
      <textarea
        v-model="draft[key]"
        :name="key"
        :disabled="locked"
        :maxlength="FUSION_IDEA_LIMITS[key]"
        :rows="key === 'synopsis' || key === 'opening' || key === 'arc' ? 4 : 2"
        :placeholder="t(`incExample_${key}`)"
      />
    </label>
  </div>
</template>
