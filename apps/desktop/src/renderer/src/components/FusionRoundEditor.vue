<script setup lang="ts">
import { onMounted, ref } from "vue";
import { lineT as t } from "../i18n/fusionLineup";
import {
  accounts,
  invalidChapterField,
  validAccount,
  type ChapterBatch
} from "../utils/fusionChapters";
import type { LineupController } from "../composables/useFusionLineup";
const props = defineProps<{ batch: ChapterBatch; state: LineupController }>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();
const draft = ref({
  ...props.batch,
  chapters: props.batch.chapters.map((c) => ({ ...c })),
  ledger: { ...props.batch.ledger }
});

const fields = ["action", "result", "hook"] as const;
onMounted(() => dialog.value?.showModal());
// A native modal sits above the workspace toast host. Use the field's own
// non-layout message and reveal hidden invalid fields before focusing them.
function warn(name: string, message: string) {
  const field = dialog.value!.querySelector<
    HTMLTextAreaElement | HTMLButtonElement
  >(name ? `[name="revise-${name}"]` : 'button[type="submit"]')!;
  const panel = field.closest("details");
  if (panel) panel.open = true;
  field.focus();
  field.setCustomValidity(message);
  field.reportValidity();
  field.setCustomValidity("");
}
function save() {
  for (const key of accounts)
    if (!validAccount(draft.value.ledger[key]))
      return warn(key, t("describeAccount"));
  for (const c of draft.value.chapters) {
    const key = invalidChapterField(c);
    if (key)
      return warn(
        `${key}-${c.n}`,
        t(key === "action" ? "describeAction" : "describeResult", { n: c.n })
      );
  }
  const issue = props.state.revise(props.batch, draft.value);
  if (issue) warn("", issue);
  else dialog.value?.close();
}
</script>
<template>
  <dialog
    class="lu-round-edit transient-scrollbar"
    ref="dialog"
    :aria-label="t('changeRound')"
    @keydown.stop
    @close="emit('close')"
  >
    <form novalidate class="sf-stack" @submit.prevent="save">
      <strong
        >{{ t("changeRound") }} ·
        {{ t("roundAt", { n: batch.arc, p: batch.part }) }}</strong
      >
      <small>{{ t("changeRule", { n: batch.chapters.at(-1)!.n }) }}</small>
      <b>{{ t("ledger") }}</b>
      <div class="lu-fields">
        <label v-for="k in accounts" :key="k"
          >{{ t(k === "next" ? "currentProblem" : k)
          }}<textarea
            required
            :name="'revise-' + k"
            maxlength="180"
            rows="2"
            v-model="draft.ledger[k]"
          />
        </label>
      </div>
      <details v-for="c in draft.chapters" :key="c.n">
        <summary>{{ t("ch", { n: c.n }) }} · {{ c.action }}</summary>
        <label v-for="k in fields" :key="k"
          >{{
            t(
              k === "action"
                ? "editAction"
                : k === "result"
                  ? "editResult"
                  : "editHook"
            )
          }}
          <textarea
            :name="`revise-${k}-${c.n}`"
            :maxlength="k === 'action' ? 180 : 120"
            rows="2"
            v-model="c[k]"
          />
        </label>
      </details>
      <div class="choices">
        <button type="button" @click="dialog?.close()">
          {{ t("discardEdit") }}</button
        ><button class="primary" type="submit">{{ t("forkRound") }}</button>
      </div>
    </form>
  </dialog>
</template>
