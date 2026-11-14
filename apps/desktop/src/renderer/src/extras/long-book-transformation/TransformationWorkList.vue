<script setup lang="ts">
import type {
  TransformationUnit,
  TransformationUnitRecord
} from "@maomaoxiezuo/contracts/renderer";
import { transformationT as t } from "./labels";

defineProps<{
  units: readonly TransformationUnit[];
  records: Readonly<Record<string, TransformationUnitRecord>>;
}>();
const emit = defineEmits<{
  openUnit: [unitId: string];
  keepUser: [unitId: string];
  regenerate: [unitId: string];
}>();

function statusLabel(value: string) {
  return t(
    value === "done"
      ? "statusCompleted"
      : value === "running"
        ? "statusRunning"
        : value === "failed"
          ? "statusFailed"
          : value === "conflict"
            ? "statusConflict"
            : "statusIdle"
  );
}
</script>

<template>
  <div class="transformation-list">
    <details v-for="unit in units" :key="unit.id" class="transformation-row">
      <summary>
        {{ unit.id }} · {{ statusLabel(unit.status)
        }}<span v-if="unit.error"> · {{ unit.error }}</span>
      </summary>
      <div class="transformation-actions">
        <button
          v-if="unit.status === 'done'"
          type="button"
          @click="emit('openUnit', unit.id)"
        >
          {{ t("viewUnit") }}
        </button>
        <button
          v-if="unit.status === 'conflict'"
          type="button"
          @click="emit('keepUser', unit.id)"
        >
          {{ t("keepUser") }}
        </button>
        <button
          v-if="unit.status === 'conflict'"
          type="button"
          @click="emit('regenerate', unit.id)"
        >
          {{ t("regenerate") }}
        </button>
      </div>
      <pre
        v-if="records[unit.id]?.result"
        class="transformation-unit-body transformation-readable"
        >{{ JSON.stringify(records[unit.id]?.result, null, 2) }}</pre>
    </details>
  </div>
</template>
