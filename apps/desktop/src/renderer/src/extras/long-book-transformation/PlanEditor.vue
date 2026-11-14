<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { createId } from "@maomaoxiezuo/shared";
import type {
  TransformationPlan,
  TransformationSection
} from "@maomaoxiezuo/contracts/renderer";
import { transformationT as t } from "./labels";
import DecisionEditor from "./DecisionEditor.vue";

const plan = defineModel<TransformationPlan | null>({ required: true });
const props = defineProps<{ disabled: boolean }>();
const value = computed(() => plan.value);
const sectionPage = ref(0);
const pageSize = 30;
const sectionPageCount = computed(() =>
  Math.max(1, Math.ceil((value.value?.sections.length ?? 0) / pageSize))
);
const visibleSections = computed(
  () =>
    value.value?.sections.slice(
      sectionPage.value * pageSize,
      (sectionPage.value + 1) * pageSize
    ) ?? []
);
watch(sectionPageCount, (count) => {
  sectionPage.value = Math.min(sectionPage.value, count - 1);
});
function addSection() {
  const current = plan.value;
  if (!current || props.disabled) return;
  const previous = current.sections.at(-1);
  const next: TransformationSection = {
    id: createId("transform_section"),
    title: "新单元",
    sourceOrders: previous?.sourceOrders ?? [1],
    summary: "待填写",
    goal: "待填写",
    conflict: "待填写",
    turn: "待填写",
    hook: "",
    scene: ""
  };
  current.sections.push(next);
}
function removeSection(index: number) {
  if (!plan.value || props.disabled || plan.value.sections.length < 2) return;
  plan.value.sections.splice(index, 1);
}
function moveSection(index: number, delta: -1 | 1) {
  const current = plan.value;
  const to = index + delta;
  if (!current || props.disabled || to < 0 || to >= current.sections.length)
    return;
  const [section] = current.sections.splice(index, 1);
  current.sections.splice(to, 0, section!);
}
function sourceOrders(value: TransformationSection, input: string) {
  value.sourceOrders = [
    ...new Set(
      input
        .split(/[，,\s]+/u)
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0 && n <= 10_000)
    )
  ];
}
</script>

<template>
  <div v-if="value" class="transformation-card">
    <p class="transformation-note">{{ t("planHint") }}</p>
    <section class="transformation-row">
      <h3>{{ t("strategy") }}</h3>
      <label class="transformation-field"
        ><span>{{ t("planSummary") }}</span
        ><textarea
          v-model="value.strategy.premise"
          rows="4"
          maxlength="4000"
          :disabled="disabled"
        />
      </label>
      <div class="transformation-grid">
        <label class="transformation-field"
          ><span>{{ t("theme") }}</span
          ><textarea
            v-model="value.strategy.theme"
            rows="3"
            :disabled="disabled"
          />
        </label>
        <label class="transformation-field"
          ><span>{{ t("protagonistArc") }}</span
          ><textarea
            v-model="value.strategy.protagonistArc"
            rows="3"
            :disabled="disabled"
          />
        </label>
        <label class="transformation-field"
          ><span>{{ t("ending") }}</span
          ><textarea
            v-model="value.strategy.ending"
            rows="3"
            :disabled="disabled"
          />
        </label>
        <label class="transformation-field"
          ><span>{{ t("rules") }}</span
          ><textarea
            v-model="value.strategy.rules"
            rows="3"
            :disabled="disabled"
          />
        </label>
      </div>
      <div class="transformation-row">
        <div class="transformation-heading">
          <h3>{{ t("arcs") }}</h3>
        </div>
        <div
          v-for="(arc, index) in value.strategy.arcs"
          :key="index"
          class="transformation-grid"
        >
          <label class="transformation-field"
            ><span>{{ t("sectionTitle") }}</span
            ><input v-model="arc.title" maxlength="256" :disabled="disabled"
          /></label>
          <label class="transformation-field"
            ><span>{{ t("sectionSummary") }}</span
            ><textarea v-model="arc.summary" rows="2" :disabled="disabled" />
          </label>
        </div>
      </div>
      <div class="transformation-row">
        <div class="transformation-heading">
          <h3>{{ t("characterMerges") }}</h3>
          <button
            type="button"
            :disabled="disabled || value.strategy.characterMerges.length >= 100"
            @click="
              value.strategy.characterMerges.push({
                sourceNames: [''],
                targetName: '',
                reason: ''
              })
            "
          >
            {{ t("addCharacterMerge") }}
          </button>
        </div>
        <div
          v-for="(merge, index) in value.strategy.characterMerges"
          :key="index"
          class="transformation-grid"
        >
          <label class="transformation-field"
            ><span>{{ t("mergeFrom") }}</span
            ><input
              :value="merge.sourceNames.join('、')"
              :disabled="disabled"
              @input="
                merge.sourceNames = ($event.target as HTMLInputElement).value
                  .split(/[，,、]/u)
                  .map((item) => item.trim())
                  .filter(Boolean)
              "
          /></label>
          <label class="transformation-field"
            ><span>{{ t("mergeInto") }}</span
            ><input v-model="merge.targetName" :disabled="disabled"
          /></label>
          <label class="transformation-field"
            ><span>{{ t("reason") }}</span
            ><textarea v-model="merge.reason" rows="2" :disabled="disabled" />
          </label>
          <button
            type="button"
            :disabled="disabled"
            @click="value.strategy.characterMerges.splice(index, 1)"
          >
            {{ t("remove") }}
          </button>
        </div>
      </div>
    </section>
    <DecisionEditor v-model="value.decisions" :disabled="disabled" />
    <section class="transformation-card">
      <div class="transformation-heading">
        <h3>{{ t("targetOutline") }} · {{ value.sections.length }}</h3>
        <button
          type="button"
          :disabled="disabled || value.sections.length >= 10000"
          @click="addSection"
        >
          {{ t("addSection") }}
        </button>
      </div>
      <article
        v-for="(section, visibleIndex) in visibleSections"
        :key="section.id"
        class="transformation-row"
      >
        <div class="transformation-heading">
          <strong>{{
            t("section", { order: sectionPage * pageSize + visibleIndex + 1 })
          }}</strong>
          <div class="transformation-actions">
            <button
              type="button"
              :aria-label="t('moveUp')"
              :disabled="
                disabled || sectionPage * pageSize + visibleIndex === 0
              "
              @click="moveSection(sectionPage * pageSize + visibleIndex, -1)"
            >
              ↑
            </button>
            <button
              type="button"
              :aria-label="t('moveDown')"
              :disabled="
                disabled ||
                sectionPage * pageSize + visibleIndex + 1 ===
                  value.sections.length
              "
              @click="moveSection(sectionPage * pageSize + visibleIndex, 1)"
            >
              ↓
            </button>
            <button
              type="button"
              :disabled="disabled || value.sections.length < 2"
              @click="removeSection(sectionPage * pageSize + visibleIndex)"
            >
              {{ t("removeSection") }}
            </button>
          </div>
        </div>
        <div class="transformation-grid">
          <label class="transformation-field"
            ><span>{{ t("sectionTitle") }}</span
            ><input
              v-model="section.title"
              maxlength="256"
              :disabled="disabled"
          /></label>
          <label class="transformation-field"
            ><span>{{ t("sourceOrders") }}</span
            ><input
              :value="section.sourceOrders.join('、')"
              :disabled="disabled"
              @input="
                sourceOrders(section, ($event.target as HTMLInputElement).value)
              "
          /></label>
          <label class="transformation-field"
            ><span>{{ t("targetWords") }}</span
            ><input
              v-model.number="section.targetCharacters"
              type="number"
              min="1"
              max="100000"
              :disabled="disabled"
          /></label>
        </div>
        <label class="transformation-field"
          ><span>{{ t("sectionSummary") }}</span
          ><textarea v-model="section.summary" rows="3" :disabled="disabled" />
        </label>
        <div class="transformation-grid">
          <label class="transformation-field"
            ><span>{{ t("sceneGoal") }}</span
            ><textarea v-model="section.goal" rows="2" :disabled="disabled" />
          </label>
          <label class="transformation-field"
            ><span>{{ t("conflict") }}</span
            ><textarea
              v-model="section.conflict"
              rows="2"
              :disabled="disabled"
            />
          </label>
          <label class="transformation-field"
            ><span>{{ t("turn") }}</span
            ><textarea v-model="section.turn" rows="2" :disabled="disabled" />
          </label>
          <label class="transformation-field"
            ><span>{{ t("hook") }}</span
            ><textarea v-model="section.hook" rows="2" :disabled="disabled" />
          </label>
        </div>
        <label class="transformation-field"
          ><span>{{ t("scene") }}</span
          ><textarea v-model="section.scene" rows="3" :disabled="disabled" />
        </label>
      </article>
      <div v-if="sectionPageCount > 1" class="transformation-pagination">
        <button
          type="button"
          :disabled="sectionPage === 0"
          @click="sectionPage--"
        >
          {{ t("previous") }}
        </button>
        <span>{{
          t("page", { current: sectionPage + 1, total: sectionPageCount })
        }}</span>
        <button
          type="button"
          :disabled="sectionPage + 1 >= sectionPageCount"
          @click="sectionPage++"
        >
          {{ t("next") }}
        </button>
      </div>
    </section>
  </div>
</template>
