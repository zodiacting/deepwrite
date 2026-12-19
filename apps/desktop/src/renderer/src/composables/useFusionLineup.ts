import { computed, onBeforeUnmount, reactive, ref, watch, type Ref } from "vue";
import { useFusionLineupDraft } from "./useFusionLineupDraft";
import {
  chapterBasis,
  readBatch,
  reviseRound,
  type ChapterBatch,
  type ChapterBook
} from "../utils/fusionChapters";
import type { useIncubatorChat } from "./useIncubatorChat";
import { parseObject, type Highlight } from "../utils/smartFusion";
import type { Clip } from "../utils/fusionEvidence";
import {
  firstBoard,
  proof,
  startLineup,
  type Lineup
} from "../utils/fusionLineup";
import {
  planKey,
  throughVolume,
  shortenFuture,
  reviseOpening,
  reviseSample,
  type OpeningFields,
  resumeBeforeEdit,
  continueLineup
} from "../utils/fusionContinuation";
import {
  applyRewrite,
  compareImported,
  type RewriteDelta
} from "../utils/fusionRewrite";
import { openingText } from "../utils/fusionOpeningSample";
import { readLineup, readableLineupReply } from "../utils/fusionLineupReview";
import { lineupRepairPrompt } from "../utils/fusionLineupDraft";
import {
  readCheckpoint,
  checkpoint,
  maxCheckpointBytes
} from "../utils/fusionCheckpoint";
import { conversationJsonChunks } from "../utils/conversation-export/json-chunks";
import { exportFusionChunks } from "../utils/fusionLibraryExport";
import { lineT } from "../i18n/fusionLineup";
import { sourceT } from "../i18n/fusionSources";
import { uiMessage } from "../ui-feedback";

type Version = ChapterBook & { model: string; delta?: RewriteDelta };
type BookSession = { plan: Lineup; versions: Version[]; index: number };
type RecoverySource = {
  active: BookSession;
  board: Lineup;
  key: string;
  raw: string;
};

// The catalogue entries are immutable. Copy only editable state, never the shelf.
function copyPlan(p: Lineup): Lineup {
  return {
    ...p,
    units: p.units.map((unit) => ({ ...unit })),
    settings: p.settings.map((setting) => ({ ...setting }))
  };
}
export function useFusionLineup(ctx: {
  runtime: ReturnType<typeof useIncubatorChat>;
  en: Readonly<Ref<boolean>>;
  selected: Readonly<Ref<Highlight[]>>;
  problem: Ref<string>;
  verify: (clips: Clip[]) => Promise<boolean>;
  sendChecked: (
    message: string,
    points: Highlight[],
    valid: () => boolean
  ) => Promise<boolean | undefined>;
}) {
  const { runtime, en, problem } = ctx;
  const { chat, reply, models } = runtime;
  // Editing a new opening must not replace a full-book board or its drafts.
  const sessionKey = (book: string, opening = false) =>
    opening ? `opening:${book}` : book;
  // Selecting a result never changes the next prompt or erases other local edits.
  const books = reactive(new Map<string, BookSession>());
  const bookId = ref("");
  const session = computed(() => books.get(bookId.value));
  const plan = computed(() => session.value?.plan);
  const counts = computed(() =>
    Object.fromEntries([...books].map(([id, b]) => [id, b.versions.length]))
  );
  const index = computed(() => session.value?.index ?? -1);
  const versions = computed(() => session.value?.versions ?? []);
  const version = computed(() => versions.value[index.value]);
  const changed = computed(
    () =>
      !!(
        version.value &&
        plan.value &&
        planKey(firstBoard(version.value.plan)) !== planKey(plan.value)
      )
  );
  const working = ref(false);
  const recovery = ref("");
  const recoverySource = ref<RecoverySource>();
  const {
    review,
    message,
    continuation,
    choices,
    menu,
    volume,
    nextJob,
    volumeCost,
    continuationCost,
    cost,
    usable,
    incomplete,
    local,
    track,
    job,
    recallChoice,
    chapterCost,
    ranges,
    rangeIndex,
    range,
    draft,
    earlierCount,
    rewrite,
    revision,
    revisionCost,
    sampleJob,
    sampleCost
  } = useFusionLineupDraft(plan, version, en);
  const canWrite = computed(
    () =>
      usable.value &&
      !incomplete.value &&
      plan.value!.units.length >= 2 &&
      models.value.some((m) => m.value === chat.selectedModelId.value)
  );
  const expanding = ref(false);
  const rewriting = ref(false);
  const sampling = ref(false);
  let epoch = 0;
  function open(book: string, opening = false) {
    if (working.value || runtime.busy.value) return false;
    const id = sessionKey(book, opening);
    if (!books.has(id))
      books.set(id, {
        plan: startLineup(book, ctx.selected.value, opening),
        versions: [],
        index: -1
      });
    bookId.value = id;
    return true;
  }
  function selectVersion(n: number) {
    if (working.value || runtime.busy.value || !session.value?.versions[n])
      return;
    session.value.index = n;
    problem.value = "";
    recovery.value = "";
    recoverySource.value = undefined;
  }
  function restorePlan() {
    if (
      working.value ||
      runtime.busy.value ||
      !session.value ||
      !version.value ||
      !changed.value
    )
      return;
    if (window.confirm(lineT("replacePlan", { n: index.value + 1 })))
      session.value.plan = copyPlan(firstBoard(version.value.plan));
  }
  // An obsolete in-flight reply is unsafe; an already completed version is not.
  watch(
    [plan, en, chat.selectedModelId],
    () => {
      epoch++;
      if (plan.value) {
        problem.value = "";
        recovery.value = "";
        recoverySource.value = undefined;
      }
    },
    { deep: true, flush: "sync" }
  );
  function abort() {
    if (chat.canStop.value)
      void chat
        .stopGeneration()
        .catch(() => uiMessage.warning(sourceT("abortFailed")));
  }
  function stop() {
    epoch++;
    abort();
  }
  onBeforeUnmount(() => {
    epoch++;
  });
  function rememberRecovery(active: BookSession, board: Lineup, raw: string) {
    recoverySource.value = {
      active,
      board: copyPlan(board),
      key: planKey(firstBoard(board)),
      raw
    };
    recovery.value = readableLineupReply(raw);
  }
  const repairable = computed(() => {
    const source = recoverySource.value;
    return !!(
      source &&
      source.active === session.value &&
      plan.value &&
      planKey(firstBoard(plan.value)) === source.key &&
      !working.value &&
      !runtime.busy.value
    );
  });
  async function generate(
    action:
      | "write"
      | "expand"
      | "append"
      | "volume"
      | "rewrite"
      | "sample"
      | "repair" = "write"
  ) {
    const extend = action === "volume";
    const expand = action === "expand";
    const source = action === "repair" ? recoverySource.value : undefined;
    if (action === "repair" && !repairable.value) return;
    const addition = extend
      ? nextJob.value
      : action === "append"
        ? continuation.value
        : undefined;
    if ((action === "append" || extend) && !addition) return;
    const active = session.value;
    const v = version.value;
    const pending = expand ? job.value : undefined;
    const trial = action === "sample" ? sampleJob.value : undefined;
    if (action === "sample" && (!v || !trial || changed.value)) return;
    const patch = action === "rewrite" ? revision.value : undefined;
    if (
      action === "rewrite" &&
      (!patch ||
        !v ||
        patch.blocked ||
        patch.copied ||
        (patch.opening && changed.value))
    )
      return;
    const model = models.value.find(
      (m) => m.value === chat.selectedModelId.value
    )?.label;
    if (!active || !model || working.value || runtime.busy.value) return;
    if (extend && (!v || !volume.value)) return;
    if (expand && (!v || !pending)) return;
    if (
      !source &&
      !trial &&
      !patch &&
      !extend &&
      !expand &&
      (!canWrite.value || !local.value)
    )
      return;
    const board = source
      ? copyPlan(source.board)
      : extend
        ? copyPlan(volume.value!.plan)
        : expand || patch || trial
          ? v!.plan
          : copyPlan(active.plan);
    expanding.value = expand;
    rewriting.value = !!patch;
    sampling.value = !!trial;
    const priorReply = reply.value;

    const turn = ++epoch,
      points = proof(board);
    const current = () =>
      turn === epoch &&
      (!source ||
        (active === session.value &&
          !!plan.value &&
          planKey(firstBoard(plan.value)) === source.key)) &&
      (!trial ||
        (version.value === v &&
          active === session.value &&
          sampleJob.value === trial)) &&
      (!patch || (version.value === v && revision.value === patch)) &&
      (!addition ||
        (version.value === v &&
          (extend ? nextJob.value : continuation.value) === addition)) &&
      (!expand || (version.value === v && job.value === pending));
    problem.value = "";
    if (!source) {
      recovery.value = "";
      recoverySource.value = undefined;
    }
    working.value = true;
    try {
      if (
        !(await ctx.sendChecked(
          trial?.prompt ??
            patch?.prompt ??
            pending?.prompt ??
            addition?.prompt ??
            (source
              ? lineupRepairPrompt(board, source.raw, en.value)
              : message.value),
          points,
          current
        ))
      )
        return;
      if (!current()) {
        abort();
        return;
      }
      await runtime.waitForReply();
      const received = reply.value;
      if (!received || received === priorReply) return;
      const raw = received.content;
      if (!current()) {
        if (active === session.value && raw.trim()) {
          problem.value = lineT("staleReply");
          rememberRecovery(active, board, raw);
        }
        return;
      }
      if (chat.conversationError.value || received.status !== "completed") {
        if (raw.trim()) rememberRecovery(active, board, raw);
        return;
      }
      const verified = await ctx.verify(points.map((p) => p.clip));
      if (!verified) {
        rememberRecovery(active, board, raw);
        return;
      }
      if (!current()) {
        if (active === session.value) {
          problem.value = lineT("staleReply");
          rememberRecovery(active, board, raw);
        }
        return;
      }
      if (trial && v) {
        if (received === priorReply || received !== reply.value) return;
        const issue = branchSample(
          active,
          v,
          parseObject(raw)?.after,
          model,
          false
        );
        if (issue) problem.value = issue;
        return;
      }
      if (pending && v) {
        const result = readBatch(raw, pending, v, model);
        if (typeof result === "string") {
          uiMessage.warning(lineT(result));
          return;
        }
        if (result.absent.length) {
          uiMessage.warning(
            lineT("batchMissing", { terms: result.absent.join("、") })
          );
          return;
        }
        const run = track.value;
        v.finishNow = false;
        v.more = false;
        v.nextNote = "";
        if (run) run.batches.push(result);
        else
          v.tracks.push({
            basis: chapterBasis(v.story),
            start: v.start,
            batches: [result]
          });
        return;
      }
      if (patch && v) {
        if (received === priorReply || received !== reply.value) return;
        const next = applyRewrite(raw, v, patch, model);
        if ("error" in next) {
          uiMessage.warning(
            next.error === "rewriteIssue"
              ? lineT(next.issue.key, next.issue.params)
              : next.error === "rewriteSame" || next.error === "rewriteBlocked"
                ? lineT(next.error, { n: next.n })
                : lineT(next.error)
          );
          return;
        }
        const delta = {
          from: active.index,
          before: patch.arcs.map((n) => ({ ...v.story.units[n - 1]! })),
          ...(patch.opening ? { priorOpening: openingText(v.story) } : {}),
          through: patch.through
        };
        active.versions.push({ ...next, delta });
        active.index = active.versions.length - 1;
        uiMessage.success(lineT("newBranch", { n: active.versions.length }));
        return;
      }
      if (addition && v) {
        const next = continueLineup(raw, v, board, model);
        if ("error" in next) {
          uiMessage.warning(lineT(next.error));
          return;
        }
        active.versions.push(next);
        active.index = active.versions.length - 1;
        uiMessage.success(lineT("newBranch", { n: active.versions.length }));
        return;
      }
      const result = readLineup(raw, board);
      if ("error" in result) {
        problem.value = lineT(result.error);
        rememberRecovery(active, board, raw);
      } else {
        recoverySource.value = undefined;
        active.versions.push({
          plan: board,
          story: result,
          model,
          tracks: [],
          start: 1
        });
        active.index = active.versions.length - 1;
      }
    } catch {
      const sameSession =
        active === session.value &&
        planKey(firstBoard(active.plan)) === planKey(firstBoard(board));
      if (current() || sameSession) {
        problem.value = lineT("failed");
        if (reply.value !== priorReply && reply.value?.content.trim())
          rememberRecovery(active, board, reply.value.content);
      }
    } finally {
      sampling.value = false;
      rewriting.value = false;
      expanding.value = false;
      working.value = false;
    }
  }
  const filing = ref(false);
  async function progressFile(file?: File) {
    if (working.value || runtime.busy.value) return;
    working.value = filing.value = true;
    const turn = epoch;
    let loaded: Version | undefined;
    try {
      if (file) {
        if (file.size > maxCheckpointBytes) throw Error("oversize");
        loaded = readCheckpoint(await file.text(), lineT("fromFile"));
      }
      const current = loaded ?? version.value;
      if (
        !current ||
        (!file && review.value?.issues.length) ||
        turn !== epoch ||
        !(await ctx.verify(proof(current.plan).map((p) => p.clip))) ||
        turn !== epoch
      )
        return;
      if (loaded) {
        const id = sessionKey(loaded.plan.book, loaded.plan.opening);
        if (!books.has(id))
          books.set(id, {
            plan: copyPlan(firstBoard(loaded.plan)),
            versions: [],
            index: -1
          });
        const active = books.get(id)!;
        const delta = compareImported(
          active.versions[active.index],
          loaded,
          active.index
        );
        active.versions.push(delta ? { ...loaded, delta } : loaded);
        active.index = active.versions.length - 1;
        bookId.value = id;
        return loaded.plan.book;
      }
      const api = window.maomaoxiezuo?.conversationExport;
      if (!api) throw Error("unavailable");
      const data = checkpoint(current);
      if (
        new TextEncoder().encode(JSON.stringify(data)).byteLength >
        maxCheckpointBytes
      )
        throw Error("oversize");
      const result = await exportFusionChunks(
        api,
        conversationJsonChunks(data),
        lineT("fileName")
      );
      if (result) uiMessage.success(lineT("fileSaved"));
    } catch {
      if (turn === epoch)
        uiMessage.error(lineT(file ? "fileInvalid" : "fileFailed"));
    } finally {
      working.value = filing.value = false;
    }
  }
  function branch(number?: number | "choices") {
    const v = version.value,
      active = session.value;
    if (
      !v ||
      !active ||
      working.value ||
      runtime.busy.value ||
      review.value?.issues.length
    )
      return;
    const model = lineT("handEdited");
    const result =
      number === "choices"
        ? shortenFuture(v, model)
        : number === undefined
          ? resumeBeforeEdit(v, model)
          : throughVolume(v, number, model);
    if ("error" in result) {
      uiMessage.warning(lineT(result.error));
      return;
    }
    active.versions.push(result);
    selectVersion(active.versions.length - 1);
    uiMessage.success(lineT("newBranch", { n: active.versions.length }));
  }
  function revise(base: ChapterBatch, draft: ChapterBatch) {
    const v = version.value,
      active = session.value;
    if (
      !v ||
      !active ||
      working.value ||
      runtime.busy.value ||
      review.value?.issues.length
    )
      return lineT("batchInvalid");
    const model = lineT("handEdited");
    const next = reviseRound(v, base, draft, model);
    if (typeof next === "string") return lineT(next);
    if ("absent" in next)
      return lineT("batchMissing", { terms: next.absent.join("、") });
    active.versions.push({ ...next, plan: copyPlan(next.plan), model });
    selectVersion(active.versions.length - 1);
    uiMessage.success(lineT("newBranch", { n: active.versions.length }));
    return "";
  }
  function branchSample(
    active: BookSession,
    base: ChapterBook,
    text: unknown,
    model: string,
    manual: boolean
  ) {
    const result = reviseSample(base, text, model, manual);
    if (!result) return sourceT(manual ? "sampleInvalid" : "sampleFailed");
    if ("error" in result) return lineT("cannotAppend");
    active.versions.push(result);
    active.index = active.versions.length - 1;
    problem.value = "";
    uiMessage.success(lineT("newBranch", { n: active.versions.length }));
    return "";
  }
  function editSample(base: ChapterBook, text: string) {
    const active = session.value;
    if (
      !active ||
      base !== version.value ||
      working.value ||
      runtime.busy.value ||
      rewrite.value ||
      review.value?.issues.length
    )
      return lineT("cannotAppend");
    return branchSample(active, base, text, lineT("handEdited"), true);
  }
  function editOpening(base: ChapterBook, edit: OpeningFields) {
    const active = session.value;
    if (
      !active ||
      base !== version.value ||
      working.value ||
      runtime.busy.value
    )
      return lineT("cannotAppend");
    const result = reviseOpening(base, edit, lineT("handEdited"));
    if ("error" in result)
      return result.error === "rewriteIssue"
        ? lineT(result.issue.key, result.issue.params)
        : lineT(result.error);
    active.versions.push(result);
    selectVersion(active.versions.length - 1);
    uiMessage.success(lineT("newBranch", { n: active.versions.length }));
    return "";
  }
  async function transfer(planOnly = false) {
    const board = planOnly ? plan.value : (version.value?.plan ?? plan.value);
    const target = planOnly ? local : draft;
    if (!board || working.value || runtime.busy.value || !target.value) return;
    const snapshot = target.value,
      turn = epoch;
    working.value = true;
    try {
      if (
        (await ctx.verify(proof(board).map((p) => p.clip))) &&
        turn === epoch &&
        target.value === snapshot
      )
        return snapshot;
    } finally {
      working.value = false;
    }
  }
  return reactive({
    plan,
    review,
    recovery,
    repairable,
    counts,
    versions,
    version,
    index,
    changed,
    selectVersion,
    restorePlan,
    local,
    working,
    open,
    canWrite,
    // Never use a partial export, a trial, or a stale version as a whole book.
    canStartBook: computed(
      () =>
        !!(
          version.value?.plan.opening &&
          version.value.start === 1 &&
          !changed.value &&
          !rewrite.value &&
          !review.value?.issues.length &&
          !range.value &&
          draft.value?.hook &&
          draft.value.arc
        )
    ),
    incomplete,
    draft,
    progressFile,
    editOpening,
    editSample,
    sampling,
    sampleCost,
    sampleNow: () => generate("sample"),
    revise,
    branch,
    earlierCount,
    filing,
    cost,
    track,
    job,
    recallChoice,
    chapterCost,
    ranges,
    rangeIndex,
    range,
    expanding,
    rewriting,
    rewrite,
    revision,
    revisionCost,
    rewriteNow: () => generate("rewrite"),
    write: () => generate(),
    continuation,
    continuationCost,
    menu,
    volume,
    choices,
    volumeCost,
    nextVolume: () => generate("volume"),
    append: () => generate("append"),
    expand: () => generate("expand"),
    repair: () => generate("repair"),
    stop,
    transfer
  });
}
export type LineupController = ReturnType<typeof useFusionLineup>;
