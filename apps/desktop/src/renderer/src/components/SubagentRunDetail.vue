<script setup lang="ts">
import { createScopedTranslator } from "../i18n";
import { formatModelProviderError } from "../i18n/errors";
import { computed } from "vue";
import { uiMessage } from "../ui-feedback";
import {
  subagentRunDetailId,
  type AgentSubagentRun
} from "../types/conversation";
import {
  subagentProcessingDisplayItems,
  subagentRetryStatus,
  type SubagentProcessingDisplayItem
} from "./subagentRunPresentation";
import ConversationRunClock from "./ConversationRunClock.vue";
import ConversationWorkGroup from "./ConversationWorkGroup.vue";
import StreamedContent from "./StreamedContent.vue";

const t = createScopedTranslator("components.subagentRunList");

const props = defineProps<{ run: AgentSubagentRun }>();

const fullOutput = computed(() =>
  props.run.resultSections
    ? (
        props.run.result?.completedSections ??
        Object.keys(props.run.resultSections)
      )
        .map((id) => props.run.resultSections![id] ?? "")
        .join("\n\n")
    : props.run.result
      ? (props.run.output ?? "")
      : ""
);
async function copyFullOutput() {
  try {
    await navigator.clipboard.writeText(fullOutput.value);
    uiMessage.success(t("resultCopied"));
  } catch {
    uiMessage.error(t("resultCopyFailed"));
  }
}
const errorMessage = computed(() => {
  const message =
    props.run.errorMessage ||
    (props.run.status === "error" ? props.run.summary : undefined);
  return message ? formatModelProviderError(message) : undefined;
});
const modelCalls = computed(() =>
  (props.run.modelCalls ?? []).map((call) => ({
    requestId: call.requestId,
    sequence: call.sequence,
    requestedProvider: call.requestedProvider,
    requestedModel: call.requestedModel,
    responseModel: call.responseModel,
    responseModelEvidence: call.responseModelEvidence,
    startedAt: call.startedAt,
    endedAt: call.endedAt,
    durationMs: call.durationMs,
    status: call.status
  }))
);
function exportModelCalls(): void {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(modelCalls.value, null, 2)], {
      type: "application/json"
    })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "model-calls.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

// Built once per change, reusing unchanged groups so a streaming child only
// re-renders the part that grew.
const items = computed<SubagentProcessingDisplayItem[]>((previous) =>
  subagentProcessingDisplayItems(props.run, previous)
);
</script>

<template>
  <div class="subagent-run-detail">
    <section class="subagent-run-handoff subagent-run-assigned-task">
      <strong>{{ t("taskAssignedByPrimaryAgent") }}</strong>
      <p>{{ run.task }}</p>
    </section>
    <details v-if="modelCalls.length" class="subagent-run-handoff model-calls">
      <summary>{{ t("modelCalls") }} ({{ modelCalls.length }})</summary>
      <p>{{ t("modelCallEvidence") }}</p>
      <button type="button" @click="exportModelCalls">
        {{ t("exportModelCalls") }}
      </button>
      <dl v-for="call in modelCalls" :key="call.requestId">
        <dt>{{ t("requestModel") }}</dt>
        <dd>{{ call.requestedProvider }} / {{ call.requestedModel }}</dd>
        <dt>{{ t("callStatus") }}</dt>
        <dd>{{ t(call.status) }}</dd>
        <dt>{{ t("callStarted") }}</dt>
        <dd>
          <time :datetime="call.startedAt">{{ call.startedAt }}</time>
        </dd>
        <dt>{{ t("callDuration") }}</dt>
        <dd>
          {{
            call.durationMs === undefined
              ? t("unknown")
              : `${call.durationMs} ms`
          }}
        </dd>
        <dt>{{ t("callIdentity") }}</dt>
        <dd>{{ call.requestId }}</dd>
      </dl>
    </details>
    <section
      v-if="run.draw?.role === 'candidate' && run.draw.variant"
      class="subagent-run-handoff subagent-run-assigned-task"
    >
      <strong>{{ t("drawVariant") }}</strong>
      <p>{{ run.draw.variant }}</p>
    </section>
    <section v-if="fullOutput" class="subagent-run-handoff team-result">
      <div class="team-result-heading">
        <strong>{{
          run.result?.complete ? t("completeResult") : t("partialResult")
        }}</strong
        ><button type="button" @click="copyFullOutput">
          {{ t("copyFullResult") }}
        </button>
      </div>
      <p v-if="run.result?.continuedFrom">
        {{ t("continuedResult", { id: run.result.continuedFrom }) }}
      </p>
      <p>{{ t("resultCharacters", { count: fullOutput.length }) }}</p>
      <p v-if="run.result?.missingSections.length">
        {{
          t("missingResultSections", {
            sections: run.result.missingSections.join("、")
          })
        }}
      </p>
      <details>
        <summary>{{ t("viewFullResult") }}</summary>
        <StreamedContent :content="fullOutput" format="markdown" />
      </details>
    </section>
    <ConversationRunClock v-slot="{ now }" :active="run.status === 'running'">
      <div v-if="subagentRetryStatus(run, now)" class="subagent-run-waiting">
        {{ subagentRetryStatus(run, now) }}
      </div>
    </ConversationRunClock>
    <div
      v-if="items.length"
      class="subagent-processing-list"
      :aria-label="t('subagentExecution')"
    >
      <template v-for="item in items" :key="item.id">
        <ConversationWorkGroup
          v-if="item.type === 'work-group'"
          :item="item"
          :streaming="run.status === 'running'"
          :detail-id-prefix="subagentRunDetailId(run)"
        />
        <div
          v-else-if="item.type === 'response'"
          class="processing-step processing-response subagent-processing-response"
        >
          <StreamedContent
            :content="item.content"
            format="markdown"
            :streaming="run.status === 'running'"
          />
        </div>
      </template>
    </div>
    <div v-else-if="run.status === 'running'" class="subagent-run-waiting">
      {{ t("startingIndependentContextAndReceivingEvents") }}
    </div>

    <section v-if="errorMessage" class="subagent-run-handoff is-error">
      <strong>{{ t("completionNotes") }}</strong>
      <p>{{ errorMessage }}</p>
    </section>
  </div>
</template>

<style scoped>
.team-result-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}
.team-result button {
  color: var(--text-primary);
  background: var(--surface-raised);
  border: 1px solid var(--theme-line);
  border-radius: 6px;
  padding: 5px 10px;
  cursor: pointer;
}
.team-result p {
  color: var(--text-tertiary);
  overflow-wrap: anywhere;
}
.team-result details > summary {
  cursor: pointer;
  color: var(--text-secondary);
}
.model-calls dl {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 6px 12px;
}
.model-calls dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.model-calls dt,
.model-calls p {
  color: var(--text-secondary);
}
</style>
