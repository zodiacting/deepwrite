<script setup lang="ts">
import type {
  TransformationResult,
  TransformationSection,
  TransformationUnit,
  TransformationUnitRecord
} from "@maomaoxiezuo/contracts/renderer";
import { transformationT as t } from "./labels";

type TransformationReviewResult = Extract<
  TransformationResult,
  { kind: "review" }
>;
type ReviewEntry = {
  unit: TransformationUnit;
  result: TransformationReviewResult;
};

const props = defineProps<{
  reviewComplete: boolean;
  reviewIssueCount: number;
  reviewResults: readonly ReviewEntry[];
  drafts: readonly TransformationUnit[];
  sections: readonly TransformationSection[];
  records: Readonly<Record<string, TransformationUnitRecord>>;
}>();
const emit = defineEmits<{ openUnit: [unitId: string] }>();

function sectionLabel(sectionId: string | undefined, index: number): string {
  const section = props.sections.find(({ id }) => id === sectionId);
  return section?.title || sectionId || String(index + 1);
}

function draftBody(unitId: string): string | undefined {
  const result = props.records[unitId]?.result;
  return result?.kind === "draft" ? result.body : undefined;
}
</script>

<template>
  <section class="analysis-card transformation-card">
    <h2>{{ t("outcomes") }}</h2>
    <p class="transformation-note">{{ t("humanGate") }}</p>
    <p v-if="!reviewComplete" class="transformation-muted">
      {{ t("qaPending") }}
    </p>
    <p v-else-if="reviewIssueCount === 0" class="transformation-muted">
      {{ t("noIssues") }}
    </p>
    <div v-if="reviewResults.length" class="transformation-list">
      <article
        v-for="({ unit, result }, reviewIndex) in reviewResults"
        :key="unit.id"
        class="transformation-row"
      >
        <h3>
          {{
            t("qaSection", {
              section: sectionLabel(unit.sectionId, reviewIndex)
            })
          }}
        </h3>
        <p class="transformation-readable">{{ result.summary }}</p>
        <p v-if="!result.issues.length" class="transformation-muted">
          {{ t("noSectionIssues") }}
        </p>
        <ul v-else class="transformation-issues">
          <li
            v-for="(issue, index) in result.issues"
            :key="`${unit.id}:${index}`"
          >
            <strong>{{ t("issue") }}：</strong>{{ issue.description }}
            <p>
              <strong>{{ t("suggestion") }}：</strong>{{ issue.suggestion }}
            </p>
          </li>
        </ul>
      </article>
    </div>
    <div v-if="drafts.length" class="transformation-list">
      <details
        v-for="(unit, index) in drafts"
        :key="unit.id"
        class="transformation-row"
      >
        <summary>
          {{ t("section", { order: index + 1 }) }} · {{ unit.sectionId }}
        </summary>
        <button type="button" @click="emit('openUnit', unit.id)">
          {{ t("viewUnit") }}
        </button>
        <pre
          v-if="draftBody(unit.id) !== undefined"
          class="transformation-unit-body transformation-readable"
          >{{ draftBody(unit.id) }}</pre>
      </details>
    </div>
  </section>
</template>
