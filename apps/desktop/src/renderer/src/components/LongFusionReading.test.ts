// @vitest-environment deepwrite-renderer
import { afterEach, expect, it, vi } from "vitest";
import { h, nextTick, reactive, ref } from "vue";
import { createPinia } from "pinia";
import {
  estimateConversationPromptTokens,
  type LongReadDocumentInput,
  type LongReadDocumentResult,
  type LongWorkspaceIndexResult
} from "@maomaoxiezuo/contracts/renderer";
import {
  deferred,
  index,
  summary
} from "../composables/useLongWorkspaceSessionCoordinator.test-support";
import { useLongWorkspaceStore } from "../stores/longWorkspaceStore";
import {
  fusionBodyLimit,
  fusionTrialPrompt,
  type FusionSource
} from "../utils/longFusionTrial";
import {
  fusionReadingPlan,
  readFusionPassage
} from "../utils/longFusionReading";
import {
  activate,
  renderBindings,
  type BindingNode
} from "./bookBindings.test-support";
import LongPlanningActions from "./LongPlanningActions.vue";

vi.mock("./PopupSelect.vue", () => ({
  default: {
    props: { multiple: Boolean, options: Array },
    template: `<button v-if="multiple" class="pick-source" @click="$emit('update:selectedValues',[options[0].value])"/>
    <button v-else class="pick-card" @click="$emit('update:modelValue',options[2].value)"/>`
  }
}));
const cleanup: Array<() => void> = [];
afterEach(() => {
  cleanup.splice(0).forEach((fn) => fn());
  vi.unstubAllGlobals();
});
const bookId = "longbook_reference";
const updatedAt = summary(bookId).updatedAt;
const source: FusionSource = {
  title: "旧账",
  bookId,
  updatedAt,
  focus: "",
  locked: false,
  card: {
    status: "ready",
    id: "chapter_3",
    title: "标题3",
    updatedAt,
    partial: false,
    excerpt: "章卡内容"
  }
};
function fixture(): LongWorkspaceIndexResult {
  const cards = [5, 4, 3, 2, 1].map((n) => ({
    id: `chapter_${n}`,
    title: `标题${n}`,
    volumeId: n > 2 ? "b" : "a",
    narrativeOrder: n > 2 ? n - 2 : n
  }));
  return {
    bookId,
    workspaceIndex: {
      bookId,
      updatedAt,
      plot: {
        volumes: [
          { id: "b", order: 2 },
          { id: "a", order: 1 }
        ],
        chapterCards: cards,
        narrativePlacements: [
          { id: "placement", chapterCardId: "chapter_5", status: "written" }
        ],
        foreshadowing: [
          {
            title: "隐藏线索",
            hiddenTruth: "不发送的真相",
            status: "open",
            beats: [
              { chapterCardId: "chapter_1", type: "plant" },
              { chapterCardId: "chapter_2", type: "reinforce" },
              { chapterCardId: "chapter_3", type: "misdirect" },
              { chapterCardId: "chapter_4", type: "payoff", status: "missed" },
              { placementId: "placement", type: "reveal" }
            ]
          }
        ]
      },
      chapters: cards.map(({ id }) => ({
        chapterCardId: id,
        bodyStatus: "written",
        card: { id: `file_${id}:card`, updatedAt },
        body: { id: `file_${id}:body`, updatedAt }
      }))
    }
  } as unknown as LongWorkspaceIndexResult;
}
function page(
  { fileId }: Pick<LongReadDocumentInput, "fileId">,
  content = "片段"
): LongReadDocumentResult {
  return {
    bookId,
    file: { id: fileId, updatedAt, path: "private.md" },
    offset: 0,
    totalCharacters: [...content].length,
    content,
    nextOffset: null
  } as LongReadDocumentResult;
}
it("ranks concrete plants and placement-based reveals across volumes ahead of reminders and missed beats", () => {
  const value = fixture();
  const plan = fusionReadingPlan(source, value);
  expect(plan.map((p) => [p.number, p.relation])).toEqual([
    [1, "before"],
    [3, "anchor"],
    [5, "after"]
  ]);
  value.workspaceIndex.plot.narrativePlacements[0]!.status = "missed";
  expect(fusionReadingPlan(source, value).at(-1)).toMatchObject({
    number: 4,
    relation: "next"
  });
  value.workspaceIndex.plot.foreshadowing[0]!.status = "abandoned";
  expect(fusionReadingPlan(source, value)[0]).toMatchObject({
    number: 2,
    relation: "previous"
  });
});
it("skips unrelated threads and empty manuscript files, never silently widens to the next written chapter", () => {
  const value = fixture();
  value.workspaceIndex.plot.foreshadowing[0]!.beats.splice(2, 1);
  for (const chapter of value.workspaceIndex.chapters) {
    if (["chapter_2", "chapter_3", "chapter_4"].includes(chapter.chapterCardId))
      chapter.bodyStatus = "empty";
  }
  expect(fusionReadingPlan(source, value)).toEqual([]);
});
it("rejects stale or mismatched books, cards and body identities", () => {
  const value = fixture();
  expect(() =>
    fusionReadingPlan(source, { ...value, bookId: "other" })
  ).toThrow();
  expect(() =>
    fusionReadingPlan({ ...source, updatedAt: "old" }, value)
  ).toThrow();
  value.workspaceIndex.chapters[2]!.card.updatedAt = "new";
  expect(() => fusionReadingPlan(source, value)).toThrow();
  value.workspaceIndex.chapters[2]!.card.updatedAt = updatedAt;
  value.workspaceIndex.chapters[2]!.body.id = "wrong-file";
  expect(() => fusionReadingPlan(source, value)).toThrow();
});
it("checks page boundaries in Unicode code points and limits each passage before projecting to the message", async () => {
  const target = fusionReadingPlan(source, fixture())[1]!;
  const content = "😀".repeat(fusionBodyLimit);
  const good = {
    ...page(target, content),
    nextOffset: fusionBodyLimit,
    totalCharacters: fusionBodyLimit + 1
  };
  const readDocument = vi.fn(async (): Promise<LongReadDocumentResult> => good);
  const passage = await readFusionPassage({ readDocument }, bookId, target);
  expect(passage).toMatchObject({ excerpt: content, partial: true });
  for (const corrupt of [
    { ...good, bookId: "other" },
    { ...good, offset: 1 },
    { ...good, nextOffset: null },
    { ...good, file: { ...good.file, updatedAt: "changed" } },
    { ...good, file: { ...good.file, id: "other" } },
    page(target, " "),
    page(target, content + "x")
  ]) {
    readDocument.mockResolvedValueOnce(corrupt);
    await expect(
      readFusionPassage({ readDocument }, bookId, target)
    ).rejects.toThrow();
  }
  if (source.card?.status !== "ready") throw new Error();
  const card = {
    ...source.card,
    passages: [{ ...passage, ...target, path: "secret.md" }]
  };
  const message = fusionTrialPrompt("test", true, [{ ...source, card }]);
  expect(message).toContain("None proves causality");
  expect(message).not.toMatch(/file_chapter_|secret.md|longbook_|2026-08/);
  card.passages[0]!.excerpt += "x";
  expect(() =>
    fusionTrialPrompt("test", true, [{ ...source, card }])
  ).toThrow();
});

async function mount() {
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("Document", class {});
  vi.stubGlobal("ShadowRoot", class {});
  const reference = fixture();
  const getWorkspaceIndex = vi.fn(async () => reference);
  const readDocument = vi.fn(async (input: LongReadDocumentInput) =>
    page(
      input,
      input.fileId.endsWith(":card")
        ? "章卡内容"
        : `原文${input.fileId.split("_")[2]![0]}`
    )
  );
  vi.stubGlobal("window", {
    maomaoxiezuo: { long: { getWorkspaceIndex, readDocument } }
  });
  const pinia = createPinia();
  const store = useLongWorkspaceStore(pinia);
  const book = summary(bookId);
  book.title = source.title;
  book.navigation.chapterCards = reference.workspaceIndex.plot.chapterCards.map(
    (c) => ({ ...c, bodyStatus: "written" })
  );
  book.navigation.volumes = reference.workspaceIndex.plot.volumes;
  store.longBooks = [book];
  const workspaceIndex = reactive(index("current"));
  const genre = ref("历史");
  const sent = vi.fn();
  const view = renderBindings(
    () =>
      h(LongPlanningActions, {
        workspaceIndex,
        currentGenre: genre.value,
        role: "planning",
        modelReady: true,
        disabled: false,
        canRun: true,
        onPrompt: sent
      }),
    {},
    pinia
  );
  cleanup.push(() => view.app.unmount());
  const find = (css: string) =>
    view.nodes().find((n) => n.props.class === css)!;
  const click = async (css: string) => {
    await activate(find(css));
    await nextTick();
  };
  const choose = async (id: string) => {
    await activate(view.nodes().find((n) => n.props["data-step"] === id)!);
    await nextTick();
  };
  const brief = async (text: string) => {
    const input = view.nodes().find((n) => n.tagName === "TEXTAREA")!;
    input.value = text;
    input.dispatchEvent(new Event("input"));
    await nextTick();
  };
  const check = async (input: BindingNode, checked = true) => {
    // This host records props but does not reflect DOM input values.
    if (input.props.value !== undefined)
      Object.assign(input, { value: input.props.value });
    Object.assign(input, { checked });
    input.dispatchEvent(new Event("change"));
    await nextTick();
  };
  const consent = () =>
    check(find("fusion-consent").children.find((n) => n.tagName === "INPUT")!);
  const range = (n: number, checked = false) =>
    check(
      view
        .nodes()
        .find(
          (node) => node.props.value === n && node.props.type === "checkbox"
        )!,
      checked
    );
  await choose("fusion");
  await brief("把反转变成新规则");
  await click("pick-source");
  await click("pick-card");
  return {
    click,
    find,
    brief,
    choose,
    consent,
    pitch: () => check(find("fanqie-pitch")),
    range,
    store,
    reference,
    getWorkspaceIndex,
    readDocument,
    workspaceIndex,
    genre,
    sent,
    text: () =>
      view
        .nodes()
        .map((n) => n.text)
        .join(" ")
  };
}

it("previews an adjustable range via the index alone, reuses checked pages, and sends no prose by default", async () => {
  const m = await mount();
  expect(m.getWorkspaceIndex).not.toHaveBeenCalled();
  await m.click("range-toggle");
  expect(m.getWorkspaceIndex).toHaveBeenCalledWith({ bookId });
  expect(m.readDocument).toHaveBeenCalledTimes(1);
  expect(m.text()).toContain("隐藏线索");
  expect(m.text()).toContain("3600 字");
  await m.range(5);
  expect(m.text()).toContain("2400 字");
  await m.click("read-prose");
  expect(m.readDocument.mock.calls.slice(1)).toEqual(
    [1, 3].map((n) => [
      {
        bookId,
        fileId: `file_chapter_${n}:body`,
        offset: 0,
        maxCharacters: fusionBodyLimit
      }
    ])
  );
  expect(m.text()).toContain("原文1");
  expect(m.text()).not.toContain("原文5");
  expect(m.sent).not.toHaveBeenCalled();
  await m.click("guide-start");
  expect(m.sent.mock.calls[0]![0].value).not.toMatch(/原文[135]|openings/);
  await m.range(5, true);
  await m.click("read-prose");
  expect(m.readDocument).toHaveBeenCalledTimes(4);
  await m.range(1);
  await m.click("attach-prose");
  expect(m.find("guide-start").props.disabled).toBe(true);
  await m.click("guide-start");
  expect(m.sent).toHaveBeenCalledTimes(1);
  await m.consent();
  await m.brief("改成喜剧");
  expect(m.find("guide-start").props.disabled).toBe(true);
  await m.consent();
  await m.pitch();
  expect(m.find("guide-start").props.disabled).toBe(true);
  await m.consent();
  m.genre.value = "市井探案";
  await nextTick();
  expect(m.find("guide-start").props.disabled).toBe(true);
  await m.consent();
  const estimate = m.find("fusion-cost").text;
  await m.click("guide-start");
  const { value, role } = m.sent.mock.calls[1]![0];
  expect(role).toBe("planning");
  expect(estimate).toContain(
    `${estimateConversationPromptTokens({ message: value })} token`
  );
  expect(value).toContain("番茄长篇选题试推");
  expect(value).toContain('"市井探案"');
  expect(value).not.toContain('"历史"');
  expect(value).toContain("原文3");
  expect(value).toContain("原文5");
  expect(value).toContain("区分片段证据、推断和缺失");
  expect(value).not.toMatch(
    /原文1|隐藏线索|不发送的真相|private.md|chapter_|longbook_/
  );
  expect(m.find("guide-start").props.disabled).toBe(true);
});
it("does not carry permission across tasks; removing an attachment restores card-only dispatch", async () => {
  const m = await mount();
  await m.click("range-toggle");
  await m.click("read-prose");
  await m.click("attach-prose");
  await m.consent();
  await m.choose("idea");
  await m.choose("fusion");
  await m.click("guide-start");
  expect(m.sent).not.toHaveBeenCalled();
  await m.click("attach-prose");
  expect(m.text()).not.toContain("原文3");
  await m.click("guide-start");
  expect(m.sent.mock.calls[0]![0].value).not.toMatch(/原文3|openings/);
});
it("ignores a late index after cancellation and a late page after switching books, without scheduling more reads", async () => {
  const m = await mount();
  const waiting = deferred<LongWorkspaceIndexResult>();
  m.getWorkspaceIndex.mockReturnValueOnce(waiting.promise);
  const loading = m.click("range-toggle");
  await m.click("range-toggle");
  waiting.resolve(m.reference);
  await loading;
  expect(m.find("read-prose")).toBeUndefined();
  await m.click("range-toggle");
  const first = deferred<LongReadDocumentResult>();
  m.readDocument.mockReturnValueOnce(first.promise);
  const reading = m.click("read-prose");
  m.workspaceIndex.bookId = "other";
  await nextTick();
  first.resolve(page({ fileId: "file_chapter_1:body" }, "过期正文"));
  await reading;
  expect(m.readDocument).toHaveBeenCalledTimes(2);
  expect(m.text()).not.toContain("过期正文");
  expect(m.find("attach-prose")).toBeUndefined();
});
it("discards the whole batch on a version mismatch and permits a fresh range", async () => {
  const m = await mount();
  await m.click("range-toggle");
  const changed = page({ fileId: "file_chapter_3:body" }, "过期正文");
  changed.file.updatedAt = "new";
  m.readDocument
    .mockResolvedValueOnce(page({ fileId: "file_chapter_1:body" }))
    .mockResolvedValueOnce(changed);
  await m.click("read-prose");
  expect(m.find("attach-prose")).toBeUndefined();
  expect(m.text()).not.toContain("过期正文");
  expect(m.readDocument).toHaveBeenCalledTimes(3);
  await m.click("range-toggle");
  await m.click("read-prose");
  await m.click("attach-prose");
  await m.consent();
  m.store.longBooks = [{ ...m.store.longBooks[0]!, updatedAt: "new" }];
  await nextTick();
  await m.click("guide-start");
  expect(m.sent).not.toHaveBeenCalled();
  expect(m.text()).not.toContain("原文3");
});
