<script setup lang="ts">
import { computed, ref, watch, nextTick } from "vue";
import type { FusionCase } from "@maomaoxiezuo/contracts/renderer";
import { lineT as t } from "../i18n/fusionLineup";
import {
  editions,
  entryTitle,
  entriesFor,
  maxUnits,
  parts,
  type BookPart,
  sourceRange
} from "../utils/fusionLineup";
import { matchesThread } from "../utils/fusionCases";
import { playbooks } from "../utils/fusionPlaybooks";
import PopupSelect from "./PopupSelect.vue";
const props = defineProps<{
  book: string;
  locked: boolean;
  full: boolean;
  initial: BookPart | "whole";
  position: number;
  entries: string[];
}>();
const emit = defineEmits<{
  pick: [entry: FusionCase, replace: boolean];
  close: [];
  jump: [index: number];
}>();
const book = ref(props.book),
  term = ref(""),
  query = ref(""),
  filter = ref<"only" | "all" | "unusedOnly">("only"),
  page = ref(0);
const choices = computed(() =>
  editions
    .filter((c) =>
      (c.title + c.genre)
        .toLowerCase()
        .includes(term.value.trim().toLowerCase())
    )
    .map((c) => ({ value: c.workId, label: c.title }))
);
const active = computed(
  () => choices.value.find((c) => c.value === book.value) ?? choices.value[0]
);
const panel = ref<HTMLElement>();
const stage = ref(props.initial),
  bit = ref(-1),
  section = ref("");
const bookId = computed(() => active.value?.value ?? "");
const profile = computed(() => playbooks[bookId.value]);
const themes = computed(() => profile.value?.threads ?? []);
function show(part: BookPart | "whole", onlyUnused = false) {
  term.value = query.value = section.value = "";
  book.value = props.book;
  stage.value = part;
  bit.value = -1;
  filter.value = onlyUnused ? "unusedOnly" : "only";
  page.value = 0;
  void nextTick(() => {
    panel.value?.focus?.({ preventScroll: true });
    panel.value?.scrollIntoView?.({ block: "start" });
  });
}
defineExpose({ show });
watch(
  bookId,
  () => {
    bit.value = -1;
    section.value = "";
    query.value = "";
    if (filter.value === "unusedOnly") filter.value = "only";
  },
  { flush: "sync" }
);
watch(
  stage,
  () => {
    section.value = "";
    bit.value = -1;
  },
  { flush: "sync" }
);
watch(section, () => (bit.value = -1), { flush: "sync" });
const scope = computed(() =>
  entriesFor(bookId.value)
    .filter((c) => stage.value === "whole" || c.origin?.stage === stage.value)
    .sort((a, b) => a.origin!.chapterIndex - b.origin!.chapterIndex)
);
const chapters = computed(() => [
  ...new Map(scope.value.map((c) => [c.origin!.chapterIndex, c])).values()
]);
const groups = computed(() => {
  const rows = chapters.value;
  return Array.from({ length: Math.ceil(rows.length / 30) }, (_, i) => {
    const group = rows.slice(i * 30, i * 30 + 30);
    const heading = (entry: FusionCase) =>
      entry.chapter.split(" ")[0] || entry.chapter;
    return {
      label: t("range", { a: heading(group[0]!), b: heading(group.at(-1)!) }),
      value: String(i),
      chapters: new Set(group.map((c) => c.origin!.chapterIndex))
    };
  });
});
const scoped = computed(() => {
  const group = groups.value.find((g) => g.value === section.value);
  return group
    ? scope.value.filter((c) => group.chapters.has(c.origin!.chapterIndex))
    : scope.value;
});
const candidates = computed(() =>
  filter.value === "unusedOnly"
    ? scoped.value.filter((c) => !c.origin?.automatic && at(c) < 0)
    : scoped.value
);
const counts = computed(() =>
  themes.value.map(
    (_, i) =>
      new Set(
        candidates.value
          .filter((c) => matchesThread(c, i))
          .map((c) => c.origin!.chapterIndex)
      ).size
  )
);
const list = computed(() => {
  const rows = candidates.value.filter(
    (c) =>
      (filter.value === "all" || !c.origin?.automatic) &&
      (bit.value < 0 || matchesThread(c, bit.value)) &&
      [
        c.chapter,
        c.event,
        c.quote,
        c.focus,
        c.origin?.keep,
        c.origin?.kind,
        c.appeal
      ]
        .join(" ")
        .includes(query.value.trim())
  );
  const theme = themes.value[bit.value];
  // Keep selected scenes first. For automatic matches prioritise short passages
  // that actually contain the topic over hits elsewhere in the chapter.
  if (!theme || filter.value !== "all") return rows;
  const rank = (c: FusionCase) =>
    !c.origin?.automatic
      ? 0
      : theme.terms.some((k) => c.quote.includes(k))
        ? 1
        : 2;
  return rows.sort((a, b) => rank(a) - rank(b));
});
function filterBy(i: number) {
  bit.value = i;
  if (
    filter.value === "only" &&
    i >= 0 &&
    !scoped.value.some((c) => !c.origin?.automatic && matchesThread(c, i))
  ) {
    filter.value = "all";
  }
}
function at(c: FusionCase) {
  return props.entries.indexOf(c.id);
}
watch(list, () => (page.value = 0), { flush: "sync" });
const size = 4;
</script>
<template>
  <div ref="panel" tabindex="-1" class="sf-stack sf-target lu-picker">
    <div class="choices">
      <strong>{{ t("shelf") }}</strong
      ><button :disabled="locked" @click="emit('close')">
        {{ t("close") }}
      </button>
    </div>
    <div class="choices">
      <input
        v-model="term"
        :disabled="locked"
        type="search"
        name="borrow-search"
        :placeholder="t('search')"
        :aria-label="t('search')"
      /><PopupSelect
        :disabled="locked || !active"
        :options="choices"
        :model-value="active?.value ?? ''"
        :accessible-label="t('pick')"
        @update:model-value="book = String($event)"
      />
    </div>
    <div class="choices lu-parts">
      <button
        v-for="part in ['whole', ...parts] as const"
        :key="part"
        :aria-pressed="stage === part"
        :disabled="locked"
        @click="stage = part"
      >
        {{ t(part) }}
      </button>
      <PopupSelect
        v-if="groups.length > 1"
        :disabled="locked"
        :options="[
          { value: '', label: t('intervals') },
          ...groups.map(({ value, label }) => ({ value, label }))
        ]"
        v-model="section"
        :accessible-label="t('ranges')"
      />
    </div>
    <small v-if="stage !== 'whole' && profile">{{
      profile.overview[parts.indexOf(stage)]
    }}</small>
    <div v-if="themes.length" class="choices lu-threads">
      <button :disabled="locked" :aria-pressed="bit < 0" @click="filterBy(-1)">
        {{ t("threads") }}
      </button>
      <button
        v-for="(theme, i) in themes"
        :key="theme.label"
        :disabled="locked || (!counts[i] && bit !== i)"
        :aria-pressed="bit === i"
        @click="filterBy(i)"
      >
        {{ t("hits", { name: theme.label, n: counts[i] ?? 0 }) }}
      </button>
    </div>
    <small v-if="themes[bit]"
      >{{ t("chapterHint") }}<br />{{ t("moveHint") }} ·
      {{ themes[bit]?.move }}</small
    >
    <div class="choices">
      <button
        v-for="v in ['only', 'unusedOnly', 'all'] as const"
        :key="v"
        :aria-pressed="filter === v"
        :disabled="locked"
        @click="filter = v"
      >
        {{ t(v) }}
      </button>
      <input
        v-model="query"
        type="search"
        name="arc-search"
        :disabled="locked"
        :placeholder="t('searchUnit')"
        :aria-label="t('searchUnit')"
      />
    </div>
    <small role="status"
      >{{ t("countCues", { n: list.length }) }} ·
      {{ t("playAfter", { n: position }) }}</small
    >
    <small v-if="full">{{ t("limit", { n: maxUnits }) }}</small>
    <small v-if="!list.length">{{ t("empty") }}</small>
    <div v-if="list.length > size" class="choices">
      <button :disabled="locked || !page" @click="page--">
        {{ t("back") }}</button
      >{{ page + 1 }} / {{ Math.ceil(list.length / size)
      }}<button
        :disabled="locked || (page + 1) * size >= list.length"
        @click="page++"
      >
        {{ t("more") }}
      </button>
    </div>
    <article
      v-for="entry in list.slice(page * size, page * size + size)"
      :key="entry.id"
    >
      <small
        >{{ sourceRange(entry) }} · {{ entryTitle(entry) }}
        <template v-if="entry.origin?.automatic"
          >· {{ t("auto") }}</template
        ></small
      >
      <div v-if="!entry.origin?.automatic">{{ entry.event }}</div>
      <div>
        {{ entry.focus
        }}<template
          v-if="!entry.origin?.automatic && !entry.focus.includes(entry.appeal)"
          >{{ entry.appeal }}</template
        >
      </div>
      <details>
        <summary>{{ t("source") }}</summary>
        <small>{{ entry.chapter }}</small>
        <blockquote>{{ entry.quote }}</blockquote>
      </details>
      <div class="choices">
        <button
          v-if="at(entry) >= 0"
          :disabled="locked"
          @click="emit('jump', at(entry))"
        >
          {{ t("planned", { n: at(entry) + 1 }) }} · {{ t("jump") }}
        </button>
        <button
          class="new"
          :disabled="locked || full"
          @click="emit('pick', entry, false)"
        >
          {{ t("insert") }}</button
        ><button :disabled="locked" @click="emit('pick', entry, true)">
          {{ t("replace") }}
        </button>
      </div>
    </article>
  </div>
</template>
