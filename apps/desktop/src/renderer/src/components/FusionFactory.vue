<script setup lang="ts">
import {
  computed,
  nextTick,
  inject,
  ref,
  shallowRef,
  onBeforeUnmount
} from "vue";
import {
  createDefaultAppearanceSettings,
  OfficialFusionCatalogSchema,
  type MaomaoxiezuoApi,
  type FactoryResponse,
  type OfficialFusionCatalog
} from "@maomaoxiezuo/contracts/renderer";
import { applyAppearanceThemeToDocument } from "../composables/appearanceThemeRuntime";
import { factoryT as t } from "../i18n/fusionFactory";
import { uiMessage } from "../ui-feedback";

import WindowFrame from "./WindowFrame.vue";
import ToastHost from "./ToastHost.vue";
import { sourceT } from "../i18n/fusionSources";
import { storyT as s } from "../i18n/fusionStories";
import FusionStoryBatch from "./FusionStoryBatch.vue";
import FusionSourceShelf from "./FusionSourceShelf.vue";
const theme = createDefaultAppearanceSettings();
applyAppearanceThemeToDocument({
  ...theme,
  scheme: "light",
  theme: theme.light
});
document.title = t("title");
const api = inject<MaomaoxiezuoApi>("writingPlatform")!;
const request = api.fusionLibrary!.desk!;
const output = shallowRef<Extract<FactoryResponse, { type: "ready" }>>(),
  catalog = shallowRef<OfficialFusionCatalog>(),
  proof = shallowRef<Extract<FactoryResponse, { type: "proof" }>>();
const sourceBooks = computed(
  () => new Set(output.value?.shelf?.cases.map((c) => c.workId)).size
);
const analyzing = ref(false),
  limit = ref(0);
function display(result: Extract<FactoryResponse, { type: "ready" }>) {
  clearProof();
  catalog.value = result.catalogJson
    ? OfficialFusionCatalogSchema.parse(JSON.parse(result.catalogJson))
    : undefined;
  output.value = result;
}

function clearProof() {
  epoch++;
  proof.value = undefined;
}
const proofPanel = ref<HTMLElement>();
const running = ref(false),
  error = ref(false),
  done = ref(0),
  total = ref(0);
let timer: ReturnType<typeof setTimeout> | undefined,
  disposed = false,
  epoch = 0;
onBeforeUnmount(() => {
  disposed = true;
  epoch++;
  clearTimeout(timer);
});
async function scan(initial = true) {
  if (initial) {
    if (running.value || analyzing.value) return;
    limit.value = 0;
    running.value = true;
    epoch++;
    proof.value = undefined;
    output.value = undefined;
    catalog.value = undefined;
    done.value = total.value = 0;
    error.value = false;
  }
  try {
    const result = await request({ action: initial ? "produce" : "status" });
    if (disposed) return;
    if (result.type === "working") {
      done.value = result.done;
      total.value = result.total;
      timer = setTimeout(() => void scan(false), 350);
      return;
    }
    if (result.type !== "ready") throw new Error();
    display(result);
    limit.value = result.aiLimit ?? 0;
  } catch {
    error.value = true;
  }
  running.value = false;
}
async function inspect(card: string) {
  const token = ++epoch;
  proof.value = undefined;
  try {
    const result = await request({
      action: "proof",
      card,
      version: output.value!.version
    });
    if (result.type !== "proof") throw new Error();
    if (token === epoch) {
      proof.value = result;
      await nextTick();
      if (token === epoch)
        proofPanel.value?.scrollIntoView({ block: "nearest" });
    }
  } catch {
    if (token === epoch) uiMessage.error(t("proofFail"));
  }
}
void scan();
</script>
<template>
  <WindowFrame
    ><section class="fr-workbench">
      <header class="fr-row">
        <h1>{{ t("title") }}</h1>
        <small v-if="!limit">{{ t("local") }}</small
        ><button :disabled="running || analyzing" @click="scan()">
          {{ t("start") }}
        </button>
      </header>
      <div class="fr-page">
        <div class="fr-block" role="status">
          <template v-if="running"
            ><strong>{{ t("running", { done, total }) }}</strong
            ><progress :max="total || 1" :value="done" /><small>{{
              t("steps")
            }}</small></template
          >
          <span v-else-if="error">{{ t("failed") }}</span>
          <template v-else-if="output"
            ><div class="fr-row">
              <h3>
                {{
                  output.shelf || catalog
                    ? t(output.failed ? "partial" : "finished")
                    : s("noStory")
                }}
              </h3>
              <b>{{
                sourceT("coverage", {
                  books: output.scanned,
                  chapters: output.chapters,
                  points: output.shelf?.cases.length ?? 0
                })
              }}</b>
            </div>
            <p v-if="output.index">
              {{ sourceT("index", { ...output.index }) }}
            </p>
            <p v-if="output.index?.failed">
              {{ s("missing", { n: output.index.failed }) }}
            </p>
            <p
              v-if="
                output.failed ||
                output.duplicates ||
                sourceBooks !== output.scanned
              "
            >
              {{
                t("skipped", {
                  duplicates: output.duplicates,
                  failed: output.failed,
                  missing: output.scanned - output.duplicates - sourceBooks
                })
              }}
            </p>
            <small>{{
              t(
                output.failed || output.index?.failed || !output.shelf
                  ? "notSaved"
                  : "file"
              )
            }}</small></template
          >
        </div>
        <div v-if="output && (limit || output.excluded)" class="fr-block">
          <FusionStoryBatch
            :api="api"
            v-if="limit"
            :limit="limit"
            :version="output.version"
            @active="analyzing = $event"
            @update="display"
          />
          <small v-if="output?.excluded">{{
            s("excluded", { n: output.excluded })
          }}</small>
        </div>
        <FusionSourceShelf
          v-if="output?.shelf"
          :catalog="output.shelf"
          :rows="[]"
          :locked="false"
          :book-count="0"
          @proof="inspect"
          @change="clearProof"
        />
        <article ref="proofPanel" v-if="proof" class="fr-block fr-proof">
          <div class="fr-row">
            <h3>{{ t("trace") }}</h3>
            <button @click="clearProof">{{ t("close") }}</button>
          </div>
          <small>{{ proof.name }} · {{ proof.chapter }}</small>
          <p>
            {{ proof.before }}<mark>{{ proof.hit }}</mark
            >{{ proof.after }}
          </p>
        </article>
      </div>
    </section>
    <ToastHost
  /></WindowFrame>
</template>
<style src="./FusionReadyShelf.css"></style>
