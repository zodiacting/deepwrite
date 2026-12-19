<script setup lang="ts">
import { computed } from "vue";
import type { DeskBook } from "@maomaoxiezuo/contracts/renderer";
import type { useFusionDesk } from "../composables/useFusionDesk";
import { deskT as t } from "../i18n/fusionDesk";
import { deskLimit } from "../utils/fusionDesk";
import PopupSelect from "./PopupSelect.vue";
const props = defineProps<{
  signedIn: boolean;
  desk: ReturnType<typeof useFusionDesk>;
}>();
const emit = defineEmits<{ login: [] }>();
const {
  book,
  ordinal,
  select,
  locked,
  deep,
  single,
  budget,
  consent,
  plan,
  models,
  chat,
  model,
  canRun,
  running,
  stopping,
  current,
  done,
  batchSize,
  start
} = props.desk;
function range(p: DeskBook["pages"][number]) {
  return t("range", { from: p.offset + 1, to: p.offset + p.length });
}
const chars = computed(() =>
  plan.value.reduce(
    (sum, item) => sum + item.book.pages[item.ordinal]!.length,
    0
  )
);
</script>
<template>
  <section class="fd-panel">
    <h2>{{ t("batch") }}</h2>
    <small>{{ t("scope") }}</small>
    <template v-if="!running">
      <div class="fd-row">
        <button :disabled="locked" :aria-pressed="!deep" @click="deep = false">
          {{ t("first") }}</button
        ><button :disabled="locked" :aria-pressed="deep" @click="deep = true">
          {{ t("deep") }}
        </button>
      </div>
      <label
        ><input v-model="single" type="checkbox" :disabled="locked" />{{
          t("single")
        }}</label
      >
      <label class="fd-row"
        >{{ t("budget")
        }}<input
          v-model.number="budget"
          type="number"
          min="1"
          :max="deskLimit"
          :disabled="locked"
      /></label>
      <PopupSelect
        v-if="signedIn"
        :options="models"
        :model-value="model"
        :accessible-label="t('choose')"
        :placeholder="t('choose')"
        :disabled="locked"
        @update:model-value="chat.selectModel(String($event))"
      />
      <small v-if="signedIn && !models.length">{{ t("noModel") }}</small>
      <strong>{{
        plan.length ? t("plan", { count: plan.length, chars }) : t("none")
      }}</strong>
      <template v-if="plan.length"
        ><small>{{ t("preview") }}</small>
        <div class="fd-plan">
          <button
            v-for="item in plan"
            :key="`${item.book.id}:${item.ordinal}`"
            :aria-current="
              item.book.id === book?.id && item.ordinal === ordinal
            "
            @click="select(item.book.id, item.ordinal)"
          >
            {{ item.book.name }} ·
            {{ item.book.pages[item.ordinal]!.chapter }} ·
            {{ range(item.book.pages[item.ordinal]!) }}
          </button>
        </div>
        <label v-if="signedIn"
          ><input
            v-model="consent"
            name="desk-consent"
            type="checkbox"
            :disabled="locked || !models.length"
          />{{ t("consent") }}</label
        ></template
      >
      <button
        v-if="signedIn"
        class="fd-primary"
        :disabled="!canRun"
        @click="start"
      >
        {{ t("start") }}
      </button>
      <button v-else class="fd-primary" @click="emit('login')">
        {{ t("login") }}
      </button>
    </template>
    <template v-else
      ><progress :value="done" :max="batchSize" /><strong role="status">{{
        t("running", {
          done,
          total: batchSize,
          name: current?.book.name ?? ""
        })
      }}</strong
      ><button :disabled="stopping" @click="stopping = true">
        {{ t(stopping ? "pausing" : "pause") }}
      </button></template
    >
  </section>
</template>
