<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type {
  FusionCase,
  FusionCaseCatalog
} from "@maomaoxiezuo/contracts/renderer";
import { sourceT as t } from "../i18n/fusionSources";
import { lineT } from "../i18n/fusionLineup";
import {
  caseHighlight,
  blendFocus,
  sourceShelf,
  shelfBooks,
  episodeSelection,
  episodeTerms,
  sourceRoute,
  pickedEpisode,
  matchesEpisode,
  matchingSettings,
  type Episode,
  bookSelection
} from "../utils/fusionCases";
import type { Highlight } from "../utils/smartFusion";
import { smartPickLimit as fusionPickLimit } from "../utils/smartFusion";
import { fusionBookLimit } from "../utils/longFusionTrial";
import PopupSelect from "./PopupSelect.vue";
import AppIcon from "./AppIcon.vue";
import FusionEpisodeSteps from "./FusionEpisodeSteps.vue";
const props = defineProps<{
  rows: Highlight[];
  locked: boolean;
  bookCount: number;
  catalog?: FusionCaseCatalog;
}>();
const emit = defineEmits<{
  choose: [row: Highlight];
  remove: [row: Highlight];
  review: [];
  arrange: [id: string];
  proof: [id: string];
  change: [];
}>();
const entries = computed(() => (props.catalog ?? sourceShelf).cases);
const stage = ref(""),
  view = ref(props.catalog ? "" : "scenes"),
  page = ref(0),
  size = 8;
const byId = computed(() => new Map(entries.value.map((c) => [c.id, c])));
const prior = (entry: FusionCase) =>
  byId.value.get(entry.origin?.echo?.prior ?? "");
const phases = computed(() =>
  ["", "early", "middle", "late"].map((value) => ({
    value,
    label: t(
      value === "early" || value === "middle" || value === "late"
        ? value
        : "phases"
    )
  }))
);
const grouped = computed(() => !props.catalog && view.value === "scenes");
const views = computed(() => [
  ...(props.catalog ? [] : [{ value: "scenes", label: t("groups") }]),
  { value: "", label: t(props.catalog ? "all" : "singles") },
  { value: "close", label: t("close") },
  { value: "chapter", label: t("chapter") },
  { value: "echo", label: t("echo") }
]);
const term = ref(""),
  genre = ref(""),
  kind = ref(""),
  groupKind = ref(""),
  active = ref("");
const groupOptions = computed(() => [
  { value: "", label: t("groupKinds") },
  { value: "settings", label: t("withSettings") },
  ...(["sequence", "thread", "relationship"] as const).map((value) => ({
    value,
    label: t(value)
  }))
]);
const category = (e: Episode) =>
  e.people ? "relationship" : e.thread ? "thread" : "sequence";
const options = (items: string[], all: string) => [
  { value: "", label: all },
  ...[...new Set(items.filter(Boolean))].map((value) => ({
    value,
    label: value
  }))
];
const genres = computed(() =>
  options(
    entries.value.map((c) => c.genre),
    t("genres")
  )
);
const kinds = computed(() =>
  options(
    entries.value.map((c) => c.origin?.kind ?? ""),
    t("kinds")
  )
);
const matches = computed(() => {
  const q = term.value.trim().toLowerCase();
  if (grouped.value)
    return shelfBooks.flatMap((book) => {
      if (genre.value && genre.value !== book.genre) return [];
      const id = book.workId;
      const query = book.title.toLowerCase().includes(q) ? "" : q;
      const episodes =
        sourceRoute(id)?.episodes.filter((e) => {
          const filter = groupKind.value;
          if (filter === "settings") {
            if (!matchingSettings(id, e, "", stage.value).length) return false;
          } else if (filter && category(e) !== filter) return false;
          return (
            matchesEpisode(e, query, stage.value) ||
            matchingSettings(id, e, query, stage.value).length > 0
          );
        }) ?? [];
      return episodes.length
        ? [
            {
              id,
              book,
              cases: [] as FusionCase[],
              episodes,
              count: episodes.length
            }
          ]
        : [];
    });
  const groups = new Map<string, FusionCase[]>();
  for (const c of entries.value) {
    if (
      (stage.value && stage.value !== c.origin?.stage) ||
      (view.value === "close" && c.origin?.automatic) ||
      (view.value === "chapter" && !c.origin?.automatic) ||
      (view.value === "echo" && !c.origin?.echo) ||
      (genre.value && genre.value !== c.genre) ||
      (kind.value && kind.value !== c.origin?.kind) ||
      (q &&
        ![
          c.title,
          c.chapter,
          c.quote,
          c.event,
          c.focus,
          c.origin?.keep ?? "",
          c.origin?.premise ?? "",
          prior(c)?.quote ?? "",
          prior(c)?.chapter ?? ""
        ].some((s) => s.toLowerCase().includes(q)))
    )
      continue;
    if (!groups.has(c.workId)) groups.set(c.workId, []);
    groups.get(c.workId)!.push(c);
  }
  return [...groups].map(([id, cases]) => ({
    id,
    book: cases[0]!,
    cases,
    episodes: [] as Episode[],
    count: cases.length
  }));
});
const current = computed(
  () => matches.value.find((b) => b.id === active.value) ?? matches.value[0]
);
defineExpose({ currentId: computed(() => current.value?.id) });
const pages = computed(() => Math.ceil((current.value?.count ?? 0) / size));
const visible = computed(
  () =>
    current.value?.cases.slice(page.value * size, (page.value + 1) * size) ?? []
);
const scenes = computed(
  () =>
    current.value?.episodes
      .slice(page.value * size, (page.value + 1) * size)
      .map((e) => {
        const id = current.value!.id;
        const terms = episodeTerms(id, e.to);
        const item = props.rows.find(
          (r) =>
            r.clip.page.book.key === `case:shelf:${id}` &&
            pickedEpisode(r)?.to === e.to
        );
        // Display exactly what the primary button will add. A search may
        // disambiguate a new timing choice, never change an existing pick.
        const preset =
          !item && terms.length > 1
            ? (matchingSettings(id, e, term.value, stage.value)[0] ?? terms[0])
            : undefined;
        const action = item?.locked
          ? t("locked")
          : item?.selected
            ? t("drop")
            : preset
              ? t("takePreset", { option: preset })
              : !item && terms.length
                ? t("justMove")
                : t("takeGroup");
        return { e, item, terms, preset, action };
      }) ?? []
);
const panel = ref<HTMLElement>();
watch(
  current,
  () => {
    page.value = 0;
  },
  { flush: "sync" }
);
watch(
  page,
  () => {
    if (panel.value) panel.value.scrollTop = 0;
    emit("change");
  },
  { flush: "post" }
);
// Repeated names in dialogue or action positions, not an asserted cast list.
const people = computed(() => {
  const count = new Map<string, Set<number>>();
  for (const c of current.value?.cases ?? []) {
    for (const m of c.quote.matchAll(
      /(?:^|[“”，。！：、？])([赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜谢邹苏潘范彭鲁马苗方任袁柳唐薛伍余顾孟黄萧尹姚邵汪江郭林徐高夏蔡田胡霍程陆荣丁叶梁杜阮白宋蒋贺傅裴罗卢钟崔莫齐段黎温乔洛燕楚姬云宁顾江邓熊谭易唐顾季许徐][\p{Script=Han}]{1,2}?)(?=说|道|笑|问|看|听|一[愣听看]|心|眼|不|还|就|却|也|把|将|是|想|要|点|摇|对|给|在|走|没|跟|被|只|和|的|有|去|来|从|让|[，！？。])/gu
    )) {
      const name = m[1]!;
      if (
        /^(?:于是|只要|当年|原来|可是|他们|如果|刚才|今天|现在|如此|不过|还是|没有|自己|什么|然后|只是|这位|因为|所以|虽然|其实|明明)$|[的是有要把让了们没又也想刚后才最还都去来就]$/u.test(
          name
        )
      )
        continue;
      if (!count.has(name)) count.set(name, new Set());
      count.get(name)!.add(c.origin!.chapterIndex);
    }
  }
  return [...count]
    .filter(([, v]) => v.size >= 3)
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 5)
    .map(([name]) => name);
});
watch(
  current,
  () => {
    if (panel.value) panel.value.scrollTop = 0;
    emit("change");
  },
  { flush: "post" }
);
const selected = computed(() => props.rows.filter((r) => r.selected));
const counts = computed(() => {
  const map = new Map<string, number>();
  for (const row of selected.value) {
    const book = row.clip.page.book;
    if (book.kind !== "case" || book.channel !== "shelf") continue;
    const id = book.entry.workId;
    map.set(id, (map.get(id) ?? 0) + 1);
  }
  return map;
});
const keys = computed(
  () => new Set(selected.value.map((r) => r.clip.page.book.key))
);
const profile = computed(() =>
  current.value && !props.catalog ? bookSelection(current.value.id) : undefined
);
const combination = computed(() =>
  props.rows.find(
    (r) =>
      r.bundle &&
      !pickedEpisode(r) &&
      r.clip.page.book.key === profile.value?.clip.page.book.key
  )
);
const included = (c: FusionCase) =>
  combination.value?.selected &&
  combination.value.bundle?.some((p) => p.page.chapterId === c.id);
const collision = computed(() =>
  profile.value?.bundle?.some((p) =>
    selected.value.some(
      (r) => !r.bundle && r.clip.page.chapterId === p.page.chapterId
    )
  )
);
function toggleProfile() {
  if (!profile.value || props.locked || combination.value?.locked) return;
  if (combination.value?.selected) emit("remove", combination.value);
  else if (!full.value && !bookFull.value && !collision.value)
    emit("choose", combination.value ?? { ...profile.value });
}
const existing = (entry: FusionCase) =>
  props.rows.find(
    (r) =>
      r.clip.page.book.kind === "case" &&
      r.clip.page.book.channel === "shelf" &&
      !r.bundle &&
      r.clip.page.chapterId === entry.id
  );
const picked = (entry: FusionCase) => existing(entry)?.selected;
const full = computed(() => selected.value.length >= fusionPickLimit);
const bookFull = computed(
  () =>
    props.bookCount >= fusionBookLimit &&
    !current.value?.cases.some((c) => existing(c)) &&
    !props.rows.some(
      (r) => r.clip.page.book.key === `case:shelf:${current.value?.id}`
    )
);
function toggle(c: FusionCase) {
  if (props.locked || props.catalog) return;
  const prev = existing(c);
  if (prev?.selected) {
    if (!prev.locked) emit("remove", prev);
    return;
  }
  if (full.value || bookFull.value) return;
  const row = prev ?? caseHighlight(c, "shelf", sourceShelf.version);
  emit("choose", row);
}
function toggleEpisode(e: Episode, row?: Highlight, setting?: string) {
  if (!current.value || props.locked || props.catalog || row?.locked) return;
  if (row?.selected) return emit("remove", row);
  if (full.value || bookFull.value) return;
  const pick = row ?? episodeSelection(current.value.id, e.to);
  if (!pick) return;
  if (!row && setting) pick.keep = setting;
  emit("choose", pick);
}
function caption(r: Highlight) {
  return (
    pickedEpisode(r)?.label ?? (r.bundle ? t("overview") : r.clip.page.chapter)
  );
}
function reset() {
  term.value = genre.value = kind.value = groupKind.value = stage.value = "";
  if (!grouped.value) view.value = "";
}
</script>
<template>
  <section class="fs-source">
    <div class="fs-controls">
      <strong>{{
        t(grouped ? "groupTotal" : "total", {
          books: matches.length,
          points: matches.reduce((n, b) => n + b.count, 0)
        })
      }}</strong>
      <input
        name="source-search"
        v-model="term"
        type="search"
        :placeholder="t(grouped ? 'groupSearch' : 'search')"
        :aria-label="t(grouped ? 'groupSearch' : 'search')"
      />
      <PopupSelect
        v-model="genre"
        :options="genres"
        :accessible-label="t('genres')"
      />
      <PopupSelect
        v-if="grouped"
        v-model="groupKind"
        :options="groupOptions"
        :accessible-label="t('groupKinds')"
      />
      <PopupSelect
        v-else
        v-model="kind"
        :options="kinds"
        :accessible-label="t('kinds')"
      />
      <PopupSelect
        v-model="stage"
        :options="phases"
        :accessible-label="t('phases')"
      />

      <button
        v-if="term || stage || genre || (grouped ? groupKind : kind || view)"
        @click="reset"
      >
        {{ t("reset") }}
      </button>
    </div>
    <div class="fs-line fs-modes" role="group" :aria-label="t('all')">
      <button
        v-for="mode in views"
        :key="mode.value"
        :aria-pressed="mode.value === view"
        @click="view = mode.value"
      >
        {{ mode.label }}
      </button>
    </div>
    <div v-if="current" class="fs-grid">
      <div
        class="fs-books transient-scrollbar"
        :aria-label="t('title')"
        role="group"
      >
        <button
          v-for="b in matches"
          :key="b.id"
          :aria-current="b.id === current.id"
          @click="active = b.id"
        >
          <span>{{ b.book.title }}</span>
          <small
            >{{ b.book.genre }} ·
            {{ grouped ? t("groupCount", { n: b.count }) : b.count }}
            <b v-if="counts.has(b.id)">{{
              t("selected", { n: counts.get(b.id)! })
            }}</b></small
          >
        </button>
      </div>
      <div ref="panel" class="fs-points transient-scrollbar">
        <div class="fs-line">
          <h3>《{{ current.book.title }}》</h3>
          <button
            class="new"
            v-if="!catalog"
            :disabled="locked"
            @click="emit('arrange', current.id)"
          >
            {{ t("arrange") }}
          </button>
        </div>
        <small v-if="current.book.origin">{{
          t("info", { n: current.book.origin.chapters })
        }}</small>
        <div
          class="fs-combo"
          v-if="profile?.bundle"
          :class="{ compact: grouped }"
        >
          <div class="fs-line">
            <button
              :class="combination?.selected ? 'new' : 'primary'"
              :aria-pressed="!!combination?.selected"
              :disabled="
                locked ||
                combination?.locked ||
                (!combination?.selected && (bookFull || full || collision))
              "
              @click="toggleProfile"
            >
              {{ t(combination?.selected ? "unpick" : "work") }}
            </button>
            <small v-if="!grouped || collision">{{
              collision
                ? t("selectHint")
                : t("overviewNote", { n: profile.bundle.length })
            }}</small>
          </div>
          <div
            v-if="profile.keep && (!grouped || combination?.selected)"
            class="fs-craft"
          >
            <b>{{ t("keep") }}</b> {{ combination?.keep ?? profile.keep }}
          </div>
          <details>
            <summary>{{ t("peek") }}</summary>
            <div v-for="p in profile.bundle" :key="p.page.chapterId">
              <small>{{ p.page.chapter }}</small>
              <blockquote>{{ p.text }}</blockquote>
            </div>
            <div class="fs-abstract">{{ profile.focus }}</div>
          </details>
        </div>
        <div class="fs-line fs-names" v-if="people.length && !term">
          <small>{{ t("people") }}</small
          ><button v-for="name in people" :key="name" @click="term = name">
            {{ name }}
          </button>
        </div>
        <div class="fs-line fs-page" v-if="pages > 1">
          <button v-if="page > 1" @click="page = 0">{{ t("first") }}</button>
          <button :disabled="!page" @click="page--">{{ t("prev") }}</button>
          <small>{{ t("page", { n: page + 1, total: pages }) }}</small>
          <input
            v-if="pages > 8"
            class="fs-jump"
            type="range"
            :value="page"
            min="0"
            :max="pages - 1"
            :aria-label="t('jump')"
            @input="page = Number(($event.target as HTMLInputElement).value)"
          />
          <button :disabled="page + 1 >= pages" @click="page++">
            {{ t("next") }}
          </button>
          <button :disabled="page === pages - 1" @click="page = pages - 1">
            {{ t("last") }}
          </button>
        </div>
        <article
          v-for="{ e, item, terms, preset, action } in scenes"
          :key="`${current.id}:${e.to}`"
          class="fs-sequence"
          :class="{ picked: item?.selected }"
        >
          <div class="fs-line">
            <b>{{ t(category(e)) }}</b>
            <small>{{ t("beatCount", { n: e.steps.length }) }}</small>
          </div>
          <strong>{{ e.label }}</strong>
          <ol class="fs-events">
            <li v-for="s in e.steps" :key="s.n">
              <small :title="s.chapter">{{ s.chapter.split(" ")[0] }}</small>
              <span>{{ s.event }}</span>
              <small v-if="s.skipped" class="fs-skip">{{
                lineT("threadGap", { n: s.skipped })
              }}</small>
            </li>
          </ol>
          <small v-if="item && (terms.length || item.keep)" class="fs-term">
            {{ t("suggestedSetting") }} · {{ item.keep || t("justMove") }}
          </small>
          <div v-else-if="terms.length" class="fs-term fs-line">
            <small>{{ t(preset ? "chooseTiming" : "pickWithSetting") }}</small>
            <button
              v-for="option in terms"
              :key="option"
              type="button"
              :aria-label="t('pickSetting', { label: e.label, option })"
              :disabled="locked || full || bookFull"
              @click="toggleEpisode(e, undefined, option)"
            >
              {{ option }}
            </button>
          </div>
          <button
            class="new fs-pick-group"
            :aria-label="`${action} · ${e.label}`"
            :aria-pressed="!!item?.selected"
            :disabled="
              locked || item?.locked || (!item?.selected && (full || bookFull))
            "
            @click="toggleEpisode(e, item, preset)"
          >
            <AppIcon
              v-if="!item?.locked"
              :name="item?.selected ? 'minus' : 'plus'"
              :size="15"
            />
            {{ action }}
          </button>
          <details>
            <summary>{{ t("groupProof") }}</summary>
            <FusionEpisodeSteps :episode="e" show-quotes />
          </details>
        </article>
        <article
          v-for="c in visible"
          :key="c.id"
          :class="{ picked: picked(c) }"
        >
          <div class="fs-line">
            <b v-if="c.origin">{{ t(c.origin.stage) }} · {{ c.origin.kind }}</b
            ><small>{{ c.chapter }}</small>
          </div>
          <strong
            ><small v-if="c.origin?.automatic">{{ t("tags") }} · </small
            >{{ c.event }}</strong
          >
          <div class="fs-earlier" v-if="c.origin?.echo && prior(c)">
            <small
              >{{ t("cue", { word: c.origin.echo.anchor }) }} ·
              {{ prior(c)!.chapter }} ·
              {{
                t("range", {
                  start: prior(c)!.start + 1,
                  end: prior(c)!.start + [...prior(c)!.quote].length
                })
              }}</small
            >
            <blockquote>{{ prior(c)!.quote }}</blockquote>
            <button v-if="catalog" @click="emit('proof', c.origin.echo.prior)">
              {{ t("verify") }}
            </button>
          </div>
          <blockquote>{{ c.quote }}</blockquote>
          <small
            >{{ t("source") }} ·
            {{
              t("range", {
                start: c.start + 1,
                end: c.start + [...c.quote].length
              })
            }}</small
          >
          <div v-if="existing(c)?.keep ?? c.origin?.keep" class="fs-craft">
            <b>{{ t(c.origin?.automatic ? "keepAuto" : "keep") }}</b>
            {{ existing(c)?.keep ?? c.origin?.keep }}
          </div>
          <small v-else>{{ t("noTerms") }}</small>
          <div class="fs-craft">
            <b>{{ t(c.origin?.automatic ? "auto" : "focus") }}</b> {{ c.focus }}
          </div>
          <small v-if="!c.origin?.automatic && !c.focus.includes(c.appeal)"
            >{{ t("why") }} · {{ c.appeal }}</small
          >
          <details v-if="c.origin?.automatic">
            <summary>{{ t("idea") }}</summary>
            {{ c.appeal }}
          </details>
          <button v-if="catalog" @click="emit('proof', c.id)">
            {{ t("verify") }}
          </button>
          <button
            v-else
            class="new"
            :aria-pressed="!!picked(c)"
            :disabled="
              locked ||
              included(c) ||
              existing(c)?.locked ||
              (!picked(c) && (full || bookFull))
            "
            @click="toggle(c)"
          >
            {{
              t(
                included(c)
                  ? "part"
                  : existing(c)?.locked
                    ? "locked"
                    : picked(c)
                      ? "drop"
                      : "add"
              )
            }}
          </button>
        </article>
      </div>
    </div>
    <div v-else>
      {{ t(entries.length ? "empty" : "missing") }}
    </div>
    <div v-if="!catalog" class="fs-basket">
      <div class="fs-line">
        <strong aria-live="polite">{{
          t("basket", {
            n: selected.length,
            max: fusionPickLimit,
            books: keys.size
          })
        }}</strong>
        <small v-if="full || bookFull || keys.size < 2">{{
          t(full ? "full" : bookFull ? "bookFull" : "need")
        }}</small>
        <button
          class="primary"
          :disabled="locked || !selected.length"
          @click="emit('review')"
        >
          {{ t("review") }}
        </button>
      </div>
      <div class="fs-picks" v-if="selected.length">
        <button
          v-for="r in selected"
          :key="
            r.clip.page.book.key +
            (r.bundle ? ':bundle:' : ':') +
            r.clip.page.chapterId +
            ':' +
            r.clip.start
          "
          :title="blendFocus(r)"
          :disabled="locked || r.locked"
          :aria-label="`${t('drop')} · ${r.clip.page.book.title} · ${caption(r)}`"
          @click="emit('remove', r)"
        >
          <span>{{
            pickedEpisode(r)
              ? `${caption(r)} · ${r.clip.page.book.title}`
              : `${r.clip.page.book.title} · ${caption(r)}`
          }}</span>
          {{ r.locked ? t("locked") : "×" }}
        </button>
      </div>
    </div>
  </section>
</template>
<style src="./fusion-source-shelf.css"></style>
