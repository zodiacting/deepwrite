<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import type {
  StoryBlock,
  StoryBlockReadResult,
  StoryBlockSplitBlockInput,
  StoryBlockUpdateBlockInput
} from "@maomaoxiezuo/contracts/renderer";
import PopupSelect from "../../components/PopupSelect.vue";
import { paragraphs, readList, scopeLabel, t } from "./storyBlockPresentation";

const props = defineProps<{
  block: StoryBlock;
  result: StoryBlockReadResult | undefined;
  reading: boolean;
  disabled: boolean;
}>();
const emit = defineEmits<{
  update: [Omit<StoryBlockUpdateBlockInput, "packId" | "expectedRevision">];
  split: [Omit<StoryBlockSplitBlockInput, "packId" | "expectedRevision">];
  reload: [];
}>();
const { block } = props;
const draft = reactive({
  title: block.title,
  summary: block.summary,
  characters: block.meta.characters.join(", "),
  tags: block.meta.tags.join(", "),
  conflict: block.meta.conflict ?? "",
  hookOrPayoff: block.meta.hookOrPayoff ?? "",
  turnSummary: block.meta.turnSummary ?? ""
});
const chapterEdges = computed(() => {
  const chapters = new Map(
    props.result?.segments.map((segment) => [
      segment.chapterOrder,
      segment.chapterTitle
    ])
  );
  return [...chapters].slice(0, -1).map(([value, title]) => ({
    value,
    label: t("chapterOption", { order: value, title })
  }));
});
const edge = ref(0);
const excerpt = computed(() => {
  const ctx = props.result?.chapterContext;
  if (!ctx) return;
  const codePoints = Array.from(ctx.fullText);
  return {
    before: codePoints.slice(0, ctx.startCodePoint).join(""),
    selected: codePoints.slice(ctx.startCodePoint, ctx.endCodePoint).join(""),
    after: codePoints.slice(ctx.endCodePoint).join("")
  };
});
const singleChapter = computed(() => {
  const segments = props.result?.segments ?? [];
  if (new Set(segments.map(({ chapterId }) => chapterId)).size !== 1) return;
  return segments[0];
});
const parts = computed(() =>
  (props.result?.segments ?? []).flatMap((segment) =>
    paragraphs(segment.text).map((part) => ({
      ...part,
      start: segment.startCodePoint + part.start,
      end: segment.startCodePoint + part.end
    }))
  )
);
const lastContentOffset = computed(
  () => parts.value.filter((part) => part.text.trim()).at(-1)?.end ?? 0
);
function save(expandToFullChapter?: true) {
  if (!draft.title.trim() || !draft.summary.trim()) return;
  emit("update", {
    blockId: props.block.blockId,
    title: draft.title,
    summary: draft.summary,
    meta: {
      characters: readList(draft.characters),
      tags: readList(draft.tags),
      conflict: draft.conflict,
      hookOrPayoff: draft.hookOrPayoff,
      turnSummary: draft.turnSummary
    },
    ...(expandToFullChapter ? { expandToFullChapter } : {})
  });
}
function splitHere(offset: number) {
  const segment = singleChapter.value;
  if (!segment) return;
  emit("split", {
    blockId: props.block.blockId,
    split: {
      mode: "within_chapter",
      chapterId: segment.chapterId,
      splitCodePoint: offset
    }
  });
}
</script>

<template>
  <section class="sb-column sb-inspector" :aria-label="t('inspector')">
    <div class="sb-heading">
      <h2>{{ t("inspector") }}</h2>
      <span class="sb-muted">{{ scopeLabel(block.scopeKind) }}</span>
    </div>
    <form class="sb-form" @submit.prevent="save()">
      <label
        >{{ t("blockTitle")
        }}<input v-model="draft.title" required maxlength="300"
      /></label>
      <label
        >{{ t("summary")
        }}<textarea v-model="draft.summary" required maxlength="4000" />
      </label>
      <label
        >{{ t("characters")
        }}<input v-model="draft.characters" :placeholder="t('listHint')"
      /></label>
      <label
        >{{ t("conflict")
        }}<textarea v-model="draft.conflict" maxlength="2000" />
      </label>
      <label
        >{{ t("payoff")
        }}<textarea v-model="draft.hookOrPayoff" maxlength="2000" />
      </label>
      <label
        >{{ t("turnSummary")
        }}<textarea v-model="draft.turnSummary" maxlength="2000" />
      </label>
      <label
        >{{ t("tags")
        }}<input v-model="draft.tags" :placeholder="t('listHint')"
      /></label>
      <div class="sb-actions">
        <button
          class="sb-primary"
          type="submit"
          :disabled="disabled || !draft.title.trim() || !draft.summary.trim()"
        >
          {{ t("save") }}
        </button>
      </div>
    </form>
    <h3>{{ t("linkedText") }}</h3>
    <p v-if="reading" class="sb-muted">{{ t("loading") }}</p>
    <button v-else-if="!result" @click="emit('reload')">
      {{ t("refresh") }}
    </button>
    <template v-if="result">
      <template v-if="excerpt && (excerpt.before || excerpt.after)">
        <details open>
          <summary>{{ t("chapterContext") }}</summary>
          <div class="sb-prose">
            <span>{{ excerpt.before }}</span
            ><mark>{{ excerpt.selected }}</mark
            ><span>{{ excerpt.after }}</span>
          </div>
        </details>
        <div class="sb-actions">
          <button
            :disabled="disabled || !draft.title.trim() || !draft.summary.trim()"
            @click="save(true)"
          >
            {{ t("expand") }}
          </button>
        </div>
      </template>
      <template v-if="singleChapter">
        <h3>{{ singleChapter.chapterTitle }}</h3>
        <div v-for="part in parts" :key="part.start" class="sb-paragraph">
          <div class="sb-prose">{{ part.text }}</div>
          <button
            v-if="part.end < lastContentOffset && part.text.trim()"
            :disabled="disabled"
            @click="splitHere(part.end)"
          >
            {{ t("splitHere") }}
          </button>
        </div>
      </template>
      <template v-else>
        <div v-if="chapterEdges.length" class="sb-actions">
          <PopupSelect
            :model-value="edge"
            :accessible-label="t('splitAfter')"
            :placeholder="t('splitAfter')"
            :options="chapterEdges"
            @update:model-value="edge = Number($event)"
          />
          <button
            :disabled="disabled || !edge"
            @click="
              emit('split', {
                blockId: block.blockId,
                split: { mode: 'by_chapter', afterChapterOrder: edge }
              })
            "
          >
            {{ t("split") }}
          </button>
        </div>
        <section
          v-for="segment in result.segments"
          :key="`${segment.chapterId}:${segment.startCodePoint}`"
          class="sb-source-segment"
        >
          <h3>{{ segment.chapterTitle }}</h3>
          <div class="sb-prose">{{ segment.text }}</div>
        </section>
      </template>
    </template>
  </section>
</template>
