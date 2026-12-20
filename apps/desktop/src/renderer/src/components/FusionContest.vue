<script setup lang="ts">
import { computed } from "vue";
import type {
  ContestAction,
  ContestBoard
} from "../composables/useFusionContest";
import { sourceT } from "../i18n/fusionSources";
import { steps } from "../utils/fusionSerial";
const props = defineProps<{
  board: ContestBoard;
  locked: boolean;
  drift: boolean;
}>();
const emit = defineEmits<{ compete: [action: ContestAction] }>();
const winner = computed(() => props.board.decision?.winner);
const why = computed(
  () =>
    props.board.decision?.votes.filter((v) => v.path === winner.value).at(-1)
      ?.why
);
const active = computed(() =>
  props.board.routes.find((r) => r.path === props.board.active)
);
const ordered = computed(() =>
  [...props.board.routes].sort(
    (a, b) => Number(b.path === winner.value) - Number(a.path === winner.value)
  )
);
const axes = { first: "click", next: "stay", later: "series" } as const;
</script>
<template>
  <section class="sf-race sf-stack">
    <div v-if="winner && board.decision" class="choices">
      <strong class="sf-tone"
        >{{ sourceT(drift || board.revised ? "provisional" : "pickWinner") }} ·
        {{ sourceT(winner) }}</strong
      >
      <span v-if="board.decision.split">{{ sourceT("split") }}</span>
      <span
        v-for="vote in board.decision.votes.filter((v) => v.path === winner)"
        v-else
        :key="vote.criterion"
        >{{ sourceT(vote.criterion) }}</span
      >
    </div>
    <strong v-else-if="!active">{{
      sourceT(board.judging ? "comparing" : "waitingDecision")
    }}</strong>
    <div v-if="active">
      <b v-if="winner !== active.path"
        >{{ sourceT("chosen") }} · {{ sourceT(active.path) }} · </b
      >{{ active.premise }}
    </div>
    <small v-if="why && winner === active?.path && !drift && !board.revised"
      ><b>{{ sourceT("whyWinner") }} · </b>{{ why }}</small
    >
    <small v-if="board.revised">{{ sourceT("revisedRoute") }}</small>
    <details
      :open="!active && !board.judging"
      :key="(winner ?? 'unranked') + board.active"
    >
      <summary>{{ sourceT(board.decision ? "reasons" : "shortlist") }}</summary>
      <div class="sf-stack">
        <small v-if="board.decision">{{ sourceT("rules") }}</small>
        <template v-if="board.decision">
          <div
            v-for="v in board.decision.votes"
            :key="v.criterion"
            class="sf-ballot"
          >
            <strong>{{ sourceT(v.criterion) }} · {{ sourceT(v.path) }}</strong>
            <div>「{{ v.quote }}」{{ v.why }}</div>
          </div>
        </template>
        <div v-else class="choices">
          <button
            class="new"
            :disabled="locked"
            @click="emit('compete', 'judge')"
          >
            {{ sourceT("judgeAgain") }}
          </button>
          <small>{{ sourceT("requestCost", { n: board.cost.judge }) }}</small>
        </div>
        <div class="sf-routes">
          <article
            v-for="r in ordered"
            :key="r.path"
            :class="{ picked: r.path === board.active }"
          >
            <strong class="sf-tone"
              >{{ sourceT(r.path)
              }}<template v-if="r.path === board.active">
                · {{ sourceT("chosen") }}</template
              ></strong
            >
            <b>{{ r.premise }}</b>
            <template v-if="r.path !== board.active">
              <button
                class="new"
                :disabled="locked"
                @click="emit('compete', r.path)"
              >
                {{
                  sourceT(
                    board.saved.includes(r.path)
                      ? "switchRoute"
                      : "developRoute",
                    { path: sourceT(r.path) }
                  )
                }}
              </button>
              <small v-if="!board.saved.includes(r.path)">{{
                sourceT("requestCost", { n: board.cost[r.path] })
              }}</small>
            </template>
            <div v-for="k in steps" :key="k">
              <small>{{ sourceT(axes[k]) }} · </small>{{ r[k] }}
            </div>
            <div v-if="board.decision">
              <strong>{{ sourceT("risk") }} · </strong
              >{{ board.decision.risks[r.path] }}
            </div>
            <details>
              <summary>{{ sourceT("moves") }}</summary>
              <div v-for="(move, i) in r.moves" :key="i">
                #{{ i + 1 }} · {{ move }}
              </div>
            </details>
          </article>
        </div>
      </div>
    </details>
  </section>
</template>
