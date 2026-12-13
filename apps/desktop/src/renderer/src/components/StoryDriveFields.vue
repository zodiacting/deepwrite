<script setup lang="ts">
import { computed, watch } from "vue";
import { locale } from "../i18n";
import PopupSelect from "./PopupSelect.vue";
import {
  drives,
  experiences,
  tempos,
  tagGroups,
  type StoryChoice
} from "../utils/storyDrives";

const choice = defineModel<StoryChoice>({ required: true });
const en = computed(() => locale.value === "en-US");
const moods =
  "Achievement|Control|Intellect|Creation|Discovery|Emotion|Belonging|Catharsis|Comedy|Healing|Resonance|Awe|Mystery|Beauty".split(
    "|"
  );
const speeds = "Slow|Gradual|Brisk|Tight|Alternating".split("|");
const englishTags = [
  "Premise|Transmigration|Rebirth|Into a book|Alternate history|Time loop|Another world|Parallel worlds|Body swap|Past lives|No system|No special power|System|Talent|Invincible|Simulator",
  "Character|Cautious|Adventurous|Observant|Frank|Optimistic|Clumsy|Idealistic|Pragmatic|Altruistic|Loner|Behind the scenes|Learning|Ordinary",
  "Bonds|Ensemble|Mentorship|Fellow students|Family|Companions|Rivals|Childhood friends|Mutual crush|Reunion|Marriage first|No romance|Banter",
  "Atmosphere|Humor|Warmth|Relaxed|Passionate|Bleak|Romantic|Eerie|Epic|Everyday|Realistic|Dreamlike|Absurd|Nostalgic|Immersive|Restrained"
].map((group) => group.split("|"));
const driveOptions = computed(() => [
  { value: "", label: en.value ? "Free writing" : "自由创作" },
  {
    value: "auto",
    label: en.value ? "Recommend during planning" : "让 AI 在规划时推荐"
  },
  ...drives.map((d) => ({
    value: d.name,
    label: en.value ? `${d.en} · ${d.title}` : `${d.family} · ${d.name}`,
    description: d.question
  }))
]);
const moodOptions = computed(() => [
  { value: "", label: en.value ? "Open" : "自然发展" },
  ...experiences.map((m, i) => ({ value: m, label: en.value ? moods[i]! : m }))
]);
const tempoOptions = computed(() => [
  { value: "", label: en.value ? "Open" : "自然发展" },
  ...tempos.map((m, i) => ({ value: m, label: en.value ? speeds[i]! : m }))
]);
const secondaryOptions = computed(() => [
  { value: "", label: en.value ? "None" : "不指定" },
  ...drives
    .filter((d) => d.name !== choice.value.primary)
    .map((d) => ({ value: d.name, label: en.value ? d.title : d.name }))
]);
watch(
  () => choice.value.primary,
  (primary) => {
    if (!primary || primary === "auto" || primary === choice.value.secondary)
      choice.value.secondary = "";
  }
);
</script>
<template>
  <div class="story-options">
    <label>
      {{ en ? "Main drive" : "主驱动" }}
      <PopupSelect
        :model-value="choice.primary"
        :options="driveOptions"
        :accessible-label="en ? 'Main drive' : '主驱动'"
        @update:model-value="choice.primary = String($event)"
      />
    </label>
    <label>
      {{ en ? "Reading experience" : "阅读感受" }}
      <PopupSelect
        :model-value="choice.mood"
        :options="moodOptions"
        :accessible-label="en ? 'Reading experience' : '阅读感受'"
        @update:model-value="choice.mood = String($event)"
      />
    </label>
    <details>
      <summary>
        {{
          en
            ? "Secondary drive, pace and preferences"
            : "副驱动、节奏与创作偏好"
        }}
      </summary>
      <label v-if="choice.primary && choice.primary !== 'auto'">
        {{ en ? "Secondary drive" : "副驱动" }}
        <PopupSelect
          :model-value="choice.secondary"
          :options="secondaryOptions"
          :accessible-label="en ? 'Secondary drive' : '副驱动'"
          @update:model-value="choice.secondary = String($event)"
        />
      </label>
      <label>
        {{ en ? "Pace" : "节奏" }}
        <PopupSelect
          :model-value="choice.tempo"
          :options="tempoOptions"
          :accessible-label="en ? 'Pace' : '节奏'"
          @update:model-value="choice.tempo = String($event)"
        />
      </label>
      <details v-for="(group, i) in tagGroups" :key="group[0]">
        <summary>
          {{ en ? englishTags[i]?.[0] : group[0] }} ·
          {{ group.filter((tag) => choice.tags.includes(tag)).length }}
        </summary>
        <label v-for="(tag, j) in group.slice(1)" :key="tag" class="tag">
          <input v-model="choice.tags" type="checkbox" :value="tag" />
          {{ en ? englishTags[i]?.[j + 1] : tag }}
        </label>
      </details>
      <label>
        {{ en ? "Preferences" : "其他要求" }}
        <textarea v-model="choice.preferences" maxlength="400" rows="2" />
      </label>
      <label>
        {{ en ? "Avoid" : "希望避免的套路" }}
        <textarea v-model="choice.avoid" maxlength="400" rows="2" />
      </label>
    </details>
  </div>
</template>
<style scoped>
.story-options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
  gap: 10px;
  grid-column: 1/-1;
}
.story-options details {
  grid-column: 1/-1;
  margin-block: 6px;
}
.story-options summary {
  cursor: pointer;
}
.story-options label {
  display: grid;
  gap: 5px;
  margin-block: 6px;
  min-width: 0;
}
.story-options textarea {
  box-sizing: border-box;
  width: 100%;
  border: 1px solid currentColor;
  background: transparent;
  color: inherit;
  font: inherit;
  padding: 6px;
  border-radius: 6px;
}
.story-options .tag {
  display: inline-flex;
  align-items: center;
  margin-right: 12px;
}
</style>
