<script setup lang="ts">
import { computed, ref, shallowRef, onMounted, watch } from "vue";
import {
  OfficialFusionCatalogSchema,
  type OfficialFusionCatalog,
  type MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts/renderer";
import FusionRhythms from "./FusionRhythms.vue";
import FusionStories from "./FusionStories.vue";
import { storyT as s } from "../i18n/fusionStories";
import { locale } from "../i18n";
import { factoryT as t } from "../i18n/fusionFactory";
import type { IncubatorSeed } from "../composables/fusionIncubatorContext";
import ready from "../../../../../../resources/creative-library/ready.json";
const props = defineProps<{
  api?: MaomaoxiezuoApi;
  catalog?: OfficialFusionCatalog;
  locked?: boolean;
}>();
const emit = defineEmits<{
  use: [seed: IncubatorSeed];
  proof: [card: string];
  change: [];
}>();
const bundled = OfficialFusionCatalogSchema.parse(ready);
const remote = shallowRef<OfficialFusionCatalog>();
const catalog = computed(() => props.catalog ?? remote.value ?? bundled);
const selectedStory = ref("");
const patterns = ref(false),
  remix = ref(false);
watch([patterns, remix], () => emit("change"));
const index = ref(0),
  genre = ref(""),
  limit = ref(12),
  touched = ref(false);
const lang = computed(() => (locale.value === "en-US" ? "en" : "zh"));
const slot = (id: string) => /^auto-b(\d+)-d\d+-t\d+$/u.exec(id)?.[1] ?? "";
const phases = [0, 1, 2] as const;
const following = [0, 1, 2, 3, 4, 5, 6] as const;
const cards = computed(() =>
  catalog.value.cards
    .filter((c) => slot(c.id))
    .map((c) => ({
      id: c.id,
      evidence: c.signal
        ? t("cue", {
            phase: t(`phase${phases[c.signal.phase]!}`),
            gap: c.signal.gap,
            count: c.signal.support,
            follow: t(`follow${following[c.signal.follow]!}`)
          })
        : "",
      next: c.signal?.follow ? t(`write${following[c.signal.follow]!}`) : "",

      source: t("source", { n: slot(c.id) }),
      ...c[lang.value]
    }))
);
const genres = computed(() => [
  ...new Set([
    ...allPairs.value.map((p) => p.a.genres),
    ...cards.value.map((c) => c.genres)
  ])
]);
const matches = computed(() =>
  cards.value.filter((c) => !genre.value || c.genres === genre.value)
);
const allPairs = computed(() => {
  const lookup = new Map(cards.value.map((c) => [c.id, c]));
  return catalog.value.pairs.flatMap((p) => {
    const a = lookup.get(p.ids[0]),
      b = lookup.get(p.ids[1]);
    if (!a || !b || a.source === b.source) return [];
    return [{ a, b, hook: p[lang.value], next: b.next || a.next }];
  });
});
const pairs = computed(() =>
  allPairs.value.filter((p) => !genre.value || genre.value === p.a.genres)
);
const current = computed(() => pairs.value[index.value]);
watch(current, () => emit("change"));
watch([catalog, lang], () => {
  if (!catalog.value.cards.length) patterns.value = false;
  remix.value = false;
  genre.value = "";
});
watch([genre, catalog, lang], () => {
  index.value = 0;
  limit.value = 12;
});
function turn(delta: number) {
  index.value = (index.value + delta + pairs.value.length) % pairs.value.length;
}
const response = (rule: string) =>
  rule.split(lang.value === "zh" ? "」，" : ": ").at(-1);
function usePair() {
  const p = current.value;
  if (!p || props.locked) return;
  const title =
    p.a.title.split(" · ")[0]! +
    " · " +
    (p.b.title.split(" · ")[1] ?? p.b.title);
  emit("use", {
    title,
    genre: p.a.genres,
    hook: p.hook,
    elements:
      `${t("from")}：${p.a.title.split(" · ")[0]}\n${t("turn")}：${response(p.b.rule)}\n${p.a.craft}\n${p.next}`.trim()
  });
}
onMounted(async () => {
  if (props.catalog || !props.api?.fusionLibrary?.getOfficialCatalog) return;
  try {
    const result = OfficialFusionCatalogSchema.parse(
      await props.api.fusionLibrary.getOfficialCatalog("ready")
    );
    if (
      touched.value ||
      !/^1\.\d{1,14}\.\d{1,6}$/u.test(result.version) ||
      !result.cards.every((c) => slot(c.id) && c.signal) ||
      (!result.pairs.length &&
        !result.stories?.length &&
        !result.rhythms?.length) ||
      result.pairs.some((p) => slot(p.ids[0]) === slot(p.ids[1]))
    )
      return;
    const parts = result.version.split(".").map(Number),
      base = bundled.version.split(".").map(Number);
    const diff = parts.findIndex((part, i) => part !== base[i]);
    if (diff >= 0 && parts[diff]! > base[diff]!)
      remote.value = {
        ...result,
        rhythms: result.rhythms ?? bundled.rhythms,
        stories: result.stories?.some((story) => story.route)
          ? result.stories
          : bundled.stories
      };
  } catch {
    /* A library ships with the client and works offline. */
  }
});
</script>
<template>
  <section
    class="fr-shelf"
    @click.capture="touched = true"
    @keydown.capture="touched = true"
  >
    <div v-if="catalog.stories || catalog.rhythms" class="fr-row fr-switch">
      <button
        :disabled="locked"
        v-if="catalog.stories"
        :aria-pressed="!patterns && !remix"
        @click="
          patterns = false;
          remix = false;
        "
      >
        {{ s("plans") }}
      </button>
      <button
        v-if="catalog.rhythms"
        :disabled="locked"
        :aria-pressed="remix || (!catalog.stories && !patterns)"
        @click="
          remix = true;
          patterns = false;
        "
      >
        {{ s("remix") }}
      </button>
      <button
        :disabled="locked"
        v-if="catalog.cards.length"
        :aria-pressed="patterns"
        @click="
          patterns = true;
          remix = false;
        "
      >
        {{ s("more") }}
      </button>
      <span v-if="catalog.rhythms && (remix || !catalog.stories)">{{
        s("indexed", { n: catalog.rhythms.length })
      }}</span
      ><span v-else-if="catalog.stories">{{
        s("count", { count: catalog.stories.length })
      }}</span>
      <small v-if="!props.catalog">{{
        t(
          remote?.stories && remote.stories !== bundled.stories
            ? "remote"
            : "bundle"
        )
      }}</small>
    </div>
    <FusionRhythms
      v-if="catalog.rhythms && !patterns && (remix || !catalog.stories)"
      :rhythms="catalog.rhythms"
      :stories="catalog.stories"
      :initial="selectedStory"
      :locked="locked"
      @use="emit('use', $event)"
    />
    <FusionStories
      v-else-if="catalog.stories && !patterns"
      :stories="catalog.stories"
      @select-story="selectedStory = $event"
      :local="!!props.catalog"
      :locked="locked"
      @use="emit('use', $event)"
      @proof="emit('proof', $event)"
      @change="emit('change')"
    />
    <template v-else>
      <div class="fr-row">
        <h3>{{ t("heading") }}</h3>
        <span>{{
          t("totals", { cards: cards.length, pairs: catalog.pairs.length })
        }}</span
        ><small v-if="!props.catalog">{{
          t(remote ? "remote" : "bundle")
        }}</small>
      </div>
      <div class="fr-row fr-filters">
        <button
          v-for="item in ['', ...genres]"
          :key="item"
          :disabled="locked"
          :aria-pressed="genre === item"
          @click="genre = item"
        >
          {{ item || t("all") }}
        </button>
      </div>
      <template v-if="current">
        <div class="fr-scene">
          <div class="fr-row">
            <b>{{ current.a.genres }} · {{ t("opening") }}</b
            ><span>{{ index + 1 }} / {{ pairs.length }}</span>
          </div>
          <p>{{ current.hook }}</p>
          <div v-if="current.next" class="fr-next">
            <b>{{ t("continue") }}</b> · {{ current.next }}
          </div>
          <div class="fr-row">
            <button
              class="fr-primary primary"
              :disabled="locked"
              @click="usePair"
            >
              {{ t(props.catalog ? "try" : "use") }}</button
            ><button :disabled="locked || pairs.length < 2" @click="turn(1)">
              {{ t("next") }}</button
            ><button :disabled="locked || pairs.length < 2" @click="turn(-1)">
              {{ t("previous") }}
            </button>
          </div>
        </div>
        <div class="fr-split">
          <div v-for="(c, i) in [current.a, current.b]" :key="c.id">
            <small>{{ c.source }} · {{ t(i ? "turn" : "from") }}</small>
            <strong>{{ c.title.split(" · ")[i] ?? c.title }}</strong>
            <span>{{ i ? response(c.rule) : c.craft }}</span>
            <small>{{ c.evidence }}</small>
            <button v-if="props.catalog" @click="emit('proof', c.id)">
              {{ t("proof") }}
            </button>
          </div>
        </div>
      </template>
      <p v-else>{{ t(catalog.pairs.length ? "empty" : "noPair") }}</p>
      <small>{{ t("hint") }}</small>
      <details>
        <summary>{{ t("mechanism") }} · {{ matches.length }}</summary>
        <div v-for="c in matches.slice(0, limit)" :key="c.id" class="fr-card">
          <strong>{{ c.title }}</strong
          ><small>{{ c.source }} · {{ c.genres }} · {{ c.craft }}</small>
          <div>{{ c.rule }}</div>
          <p>{{ t("individual") }} · {{ c.example }}</p>
          <div class="fr-row">
            <button
              :disabled="locked"
              @click="
                emit('use', {
                  title: c.title,
                  genre: c.genres,
                  hook: c.example,
                  elements: [c.rule, c.craft, c.next].join('\n')
                })
              "
            >
              {{ t(props.catalog ? "try" : "cardUse") }}</button
            ><button v-if="props.catalog" @click="emit('proof', c.id)">
              {{ t("proof") }}
            </button>
          </div>
        </div>
        <button v-if="matches.length > limit" @click="limit += 12">
          {{ t("more") }}
        </button>
      </details>
    </template>
  </section>
</template>
<style src="./FusionReadyShelf.css"></style>
