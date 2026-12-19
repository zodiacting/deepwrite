<script setup lang="ts">
import { computed, ref, watch, nextTick } from "vue";
import {
  createDefaultAppearanceSettings,
  type DeskBook
} from "@maomaoxiezuo/contracts/renderer";
import { applyAppearanceThemeToDocument } from "../composables/appearanceThemeRuntime";
import { useFusionDesk } from "../composables/useFusionDesk";
import { deskT as t } from "../i18n/fusionDesk";
import { suggested } from "../utils/fusionDesk";
import WindowFrame from "./WindowFrame.vue";
import FusionDeskBatch from "./FusionDeskBatch.vue";
import ToastHost from "./ToastHost.vue";
import MaomaoLogin from "../../pages/MaomaoLogin.vue";
const props = defineProps<{ signedIn: boolean }>();
const theme = createDefaultAppearanceSettings();
applyAppearanceThemeToDocument({
  ...theme,
  scheme: "light",
  theme: theme.light
});
const desk = useFusionDesk(props.signedIn);
const {
  books,
  book,
  ordinal,
  finding,
  select,
  content,
  error,
  locked,
  refresh,
  review,
  exportReview,
  status,
  consent,
  running
} = desk;
const login = ref(false),
  batch = ref(false),
  query = ref("");
const filters = [
  "all",
  "unread",
  "pending",
  "suggest",
  "chosen",
  "keep"
] as const;
const filter = ref<(typeof filters)[number]>("all");
const fields = [
  "event",
  "appeal",
  "setup",
  "payoff",
  "focus",
  "follow"
] as const;
const findings = computed(() => books.value.flatMap((b) => b.findings));
const kept = computed(
  () => findings.value.filter((f) => f.verdict === "keep").length
);
const visible = computed(() =>
  books.value.filter((b) => {
    if (!b.name.toLowerCase().includes(query.value.trim().toLowerCase()))
      return false;
    switch (filter.value) {
      case "all":
        return true;
      case "unread":
        return !b.completed;
      case "suggest":
        return suggested(b);
      case "chosen":
        return b.deep;
      default:
        return b.findings.some((f) => f.verdict === filter.value);
    }
  })
);
function choose(b: DeskBook) {
  const f = b.findings.find((f) =>
    filter.value === "suggest"
      ? f.follow && f.verdict !== "reject"
      : f.verdict === (filter.value === "keep" ? "keep" : "pending")
  );
  select(b.id, f?.ordinal, f?.origin);
}
const currentPage = computed(() => book.value?.pages[ordinal.value]);

function stage(i: number, b: DeskBook) {
  return t(
    i === 0
      ? "opening"
      : i === 1 && b.total > 2
        ? "middle"
        : i === 2 || b.total === 2
          ? "ending"
          : "more"
  );
}
const pieces = computed(() => {
  const f = finding.value,
    points = [...content.value];
  if (!f) return [content.value, "", ""];
  return [
    points.slice(0, f.start).join(""),
    points.slice(f.start, f.start + f.length).join(""),
    points.slice(f.start + f.length).join("")
  ];
});
const quote = ref<HTMLElement>(),
  reader = ref<HTMLElement>();
function locate() {
  if (reader.value)
    reader.value.scrollTop = quote.value
      ? Math.max(0, quote.value.offsetTop - reader.value.clientHeight / 3)
      : 0;
}
watch([content, finding], () => nextTick(locate));
watch([batch, login], () => {
  consent.value = false;
  void nextTick(locate);
});
</script>
<template>
  <WindowFrame>
    <template v-if="login"
      ><MaomaoLogin /><button class="desk-return" @click="login = false">
        {{ t("offline") }}
      </button></template
    >
    <section v-else class="fusion-desk">
      <header class="fd-row fd-top">
        <h1>{{ t("title") }}</h1>
        <span class="fd-tag">{{ t("private") }}</span
        ><span class="fd-space" />
        <button :disabled="locked" @click="refresh">{{ t("refresh") }}</button
        ><button :disabled="locked || !kept" @click="exportReview">
          {{ t("export") }}</button
        ><button class="fd-primary" :disabled="running" @click="batch = !batch">
          {{ t(batch ? "back" : "batch") }}
        </button>
      </header>
      <div class="fd-row fd-summary">
        <strong>{{
          t("openingCount", {
            count: books.filter((b) => b.completed).length,
            total: books.length
          })
        }}</strong
        ><span>{{
          t("pendingCount", {
            count: findings.filter((f) => f.verdict === "pending").length
          })
        }}</span
        ><span>{{
          t("deepCount", { count: books.filter((b) => b.deep).length })
        }}</span
        ><span>{{ t("kept", { count: kept }) }}</span
        ><span v-if="status" role="status">{{ status }}</span>
      </div>
      <div class="fd-body">
        <aside class="fd-shelf">
          <input
            v-model="query"
            type="search"
            :placeholder="t('search')"
            :aria-label="t('search')"
          />
          <nav class="fd-row">
            <button
              v-for="key in filters"
              :key="key"
              :aria-pressed="filter === key"
              @click="filter = key"
            >
              {{ t(key) }}
            </button>
          </nav>
          <div class="fd-list">
            <small v-if="!visible.length">{{ t("empty") }}</small>
            <button
              v-for="b in visible"
              :key="b.id"
              :aria-current="book?.id === b.id"
              @click="choose(b)"
            >
              <strong>{{ b.name.replace(/\.txt$/iu, "") }}</strong
              ><small
                >{{
                  b.completed ? t("state", { count: b.completed }) : t("unread")
                }}
                <b v-if="b.findings.some((f) => f.verdict === 'pending')">{{
                  t("pending")
                }}</b>
                <span v-if="b.deep || suggested(b)">{{
                  t(b.deep ? "chosen" : "suggest")
                }}</span></small
              >
            </button>
          </div>
        </aside>
        <template v-if="book && currentPage">
          <article class="fd-reader">
            <h2>{{ book.name.replace(/\.txt$/iu, "") }}</h2>
            <small
              >{{ t("chapters", { count: book.chapters }) }} ·
              {{
                t("coverage", {
                  done: book.completed,
                  max: book.pages.length,
                  total: book.total
                })
              }}</small
            >
            <div
              class="fd-row fd-tabs"
              v-if="book.findings.length || book.completed > 1"
            >
              <button
                v-for="f in book.findings"
                :key="`${f.origin}:${f.ordinal}`"
                :aria-pressed="f === finding"
                @click="select(book.id, f.ordinal, f.origin)"
              >
                {{
                  f.origin === "note"
                    ? t("note")
                    : `${t("model")} ${f.ordinal + 1}`
                }}
                · {{ t(f.verdict) }}
              </button>
              <button
                v-for="i in book.completed"
                v-show="
                  !book.findings.some(
                    (f) => f.origin === 'model' && f.ordinal === i - 1
                  )
                "
                :key="i"
                :aria-pressed="ordinal === i - 1 && !finding"
                @click="select(book.id, i - 1, 'model')"
              >
                {{ i }} · {{ t("noFinding") }}
              </button>
            </div>
            <div class="fd-row">
              <strong>{{ t("passage") }} · {{ stage(ordinal, book) }}</strong
              ><button v-if="finding" @click="locate">
                {{ t("evidence") }}
              </button>
            </div>
            <small
              >{{ currentPage.chapter }} ·
              {{
                t("range", {
                  from: currentPage.offset + 1,
                  to: currentPage.offset + currentPage.length
                })
              }}</small
            >
            <div :key="book.id + ordinal" ref="reader" class="fd-text">
              <template v-if="content"
                >{{ pieces[0]
                }}<mark v-if="finding" ref="quote">{{ pieces[1] }}</mark
                >{{ pieces[2] }}</template
              ><template v-else>{{ t(error ? "stale" : "read") }}</template>
            </div>
          </article>
          <section v-if="!batch" class="fd-panel">
            <div class="fd-row">
              <h2>{{ finding ? t(finding.kind) : t("noFinding") }}</h2>
              <span class="fd-space" /><button
                :disabled="
                  locked ||
                  !content ||
                  (book.completed === book.pages.length && !book.deep)
                "
                :aria-pressed="book.deep"
                @click="review()"
              >
                {{ t(book.deep ? "remove" : "add") }}
              </button>
            </div>
            <template v-if="finding && content">
              <dl>
                <template v-for="key in fields" :key="key"
                  ><template v-if="finding[key]"
                    ><dt>{{ t(key) }}</dt>
                    <dd :class="{ 'fd-focus': key === 'focus' }">
                      {{ finding[key] }}
                    </dd></template
                  ></template
                >
              </dl>
              <div class="fd-row">
                <button
                  v-if="finding.verdict !== 'keep'"
                  class="fd-primary"
                  :disabled="locked"
                  @click="review('keep')"
                >
                  {{ t("save") }}</button
                ><button
                  v-if="finding.verdict !== 'reject'"
                  :disabled="locked"
                  @click="review('reject')"
                >
                  {{ t("discard") }}</button
                ><button
                  v-if="finding.verdict !== 'pending'"
                  :disabled="locked"
                  @click="review('pending')"
                >
                  {{ t("restore") }}
                </button>
              </div>
              <small>{{ t("rights") }}</small></template
            >
            <p v-else-if="!finding">
              {{ t(ordinal < book.completed ? "emptyFinding" : "unseen") }}
            </p>
          </section>
          <FusionDeskBatch
            v-else
            :desk="desk"
            :signed-in="signedIn"
            @login="login = true"
          />
        </template>
      </div>
    </section>
    <ToastHost />
  </WindowFrame>
</template>
<style src="./FusionDesk.css"></style>
