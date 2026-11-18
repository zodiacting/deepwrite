import { expect, it } from "vitest";
import page from "./LongBookTransformationPage.vue?raw";
import outcome from "./TransformationOutcome.vue?raw";
import workList from "./TransformationWorkList.vue?raw";

it("keeps outcomes and work-unit actions in their focused child components", () => {
  expect(page).toContain("<TransformationOutcome");
  expect(page).toContain("<TransformationWorkList");
  expect(page).toContain('@open-unit="openUnit"');
  expect(page).toContain('@update:modelId="selectModel"');
  expect(page).toContain('@update:thinkingLevel="selectThinkingLevel"');
  expect(page).toContain("store.updateModel(modelId, thinkingLevel)");
  expect(page).toContain("@keep-user=");
  expect(page).toContain("@regenerate=");
  expect(outcome).toContain('t("humanGate")');
  expect(outcome).toContain('t("qaSection"');
  expect(outcome).toContain('class="transformation-issues"');
  expect(outcome).toContain(
    'class="transformation-unit-body transformation-readable"'
  );
  expect(workList).toContain("emit('openUnit', unit.id)");
  expect(workList).toContain("emit('keepUser', unit.id)");
  expect(workList).toContain("emit('regenerate', unit.id)");
});

it("shows the chosen model as a field in the page content before saved task details", () => {
  const headerActions = page.match(
    /<template #header-actions>[\s\S]*?<\/template>/u
  )?.[0];
  expect(headerActions).not.toContain("<AnalysisModelSettings");
  const modelCard = page.match(
    /<section\s+v-if="job"\s+class="analysis-card transformation-card transformation-model-card"[\s\S]*?<\/section>/u
  )?.[0];
  expect(modelCard).toContain("<AnalysisModelSettings");
  expect(modelCard).toContain("field");
  expect(modelCard).toContain("job?.modelId ?? store.modelId");
  expect(modelCard).toContain("job?.thinkingLevel ?? store.thinkingLevel");
  expect(page.indexOf(modelCard!)).toBeLessThan(
    page.indexOf('<template v-if="job">')
  );
});
