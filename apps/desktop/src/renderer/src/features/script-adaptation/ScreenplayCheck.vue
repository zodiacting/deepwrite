<script setup lang="ts">
import { onScopeDispose, ref, shallowRef, watch } from "vue";
import {
  scriptEpisodeOffset,
  type AdaptationGuideBook
} from "@maomaoxiezuo/contracts/renderer";
import { adaptationGuideT as t } from "./labels";
import { checkScreenplay } from "./screenplayCheck";

const props = defineProps<{
  book: AdaptationGuideBook;
  blocked: boolean;
  readBody: (book: AdaptationGuideBook, documentId: string) => Promise<string>;
}>();
const emit = defineEmits<{ document: [id: string]; prompt: [value: string] }>();
const reports = shallowRef<
  {
    id: string;
    title: string;
    check: ReturnType<typeof checkScreenplay>;
    gap: boolean;
  }[]
>([]);
const scanning = ref(false);
const failed = ref(false);
const processed = ref(0);
let generation = 0;
function reset() {
  generation++;
  reports.value = [];
  scanning.value = false;
  processed.value = 0;
  failed.value = false;
}
watch(
  () => [
    props.book.id,
    props.book.projectRevision,
    props.blocked,
    props.book.draft.sections
      .map((section) => section.body.contentStamp)
      .join("|")
  ],
  reset,
  {
    flush: "sync"
  }
);
onScopeDispose(reset);
async function scan() {
  if (props.blocked || scanning.value) return;
  reset();
  const token = generation;
  const book = props.book;
  const rows: typeof reports.value = [];
  let previous: number | undefined;
  let gap = false;
  scanning.value = true;
  try {
    const offset = scriptEpisodeOffset(book.draft.sections);
    for (const section of book.draft.sections.slice(offset)) {
      if (!section.body.contentBytes) {
        gap = true;
        continue;
      }
      const body = await props.readBody(book, section.body.id);
      if (token !== generation) return;
      const check = checkScreenplay(body);
      const skip = Boolean(
        previous && check.episode && previous + 1 !== check.episode
      );
      rows.push({
        id: section.body.id,
        title: section.title,
        check,
        gap: gap || skip
      });
      previous = check.episode || undefined;
      gap = false;
      processed.value++;
    }
    reports.value = rows;
  } catch {
    if (token === generation) failed.value = true;
  } finally {
    if (token === generation) scanning.value = false;
  }
}
</script>
<template>
  <details class="adaptation-check">
    <summary>{{ t("preflight") }}</summary>
    <p>{{ t("preflightHelp") }}</p>
    <button
      type="button"
      :disabled="blocked"
      @click="scanning ? reset() : scan()"
    >
      {{ scanning ? t("stopCheck", { count: processed }) : t("checkAction") }}
    </button>
    <button
      type="button"
      :disabled="blocked"
      @click="emit('prompt', t('auditPrompt'))"
    >
      {{ t("auditAction") }}
    </button>
    <p v-if="failed" role="alert">{{ t("readFailed") }}</p>
    <p v-if="reports.length" role="status">
      {{ t("checked", { count: reports.length }) }}
    </p>
    <div v-for="row in reports" :key="row.id" class="adaptation-check-row">
      <button type="button" @click="emit('document', row.id)">
        {{ row.title }}
      </button>
      {{
        t("inventory", {
          scenes: row.check.scenes,
          locations: row.check.locations,
          characters: row.check.characters,
          dialogue: row.check.dialogue
        })
      }}
      <p v-if="row.gap">{{ t("gap") }}</p>
      <p v-if="!row.check.warnings.length">{{ t("noWarning") }}</p>
      <ul v-else>
        <li v-for="(issue, i) in row.check.warnings.slice(0, 8)" :key="i">
          {{
            t("lineWarning", {
              line: issue.line,
              message: t(issue.code, { detail: issue.detail })
            })
          }}
        </li>
      </ul>
      <p v-if="row.check.warnings.length > 8">
        {{ t("moreWarnings", { count: row.check.warnings.length - 8 }) }}
      </p>
      <div v-if="row.check.styleHints.length" class="adaptation-check-hints">
        <p>{{ t("styleHintLabel") }}</p>
        <ul>
          <li v-for="(hint, i) in row.check.styleHints.slice(0, 6)" :key="i">
            {{ t("lineWarning", { line: hint.line, message: hint.detail }) }}
          </li>
        </ul>
      </div>
    </div>
  </details>
</template>
