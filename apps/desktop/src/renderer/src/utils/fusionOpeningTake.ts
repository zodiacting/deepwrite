import { normalize } from "./fusionChain";
import type { ChapterBook } from "./fusionChapters";
import { nearCopy } from "./fusionContest";
import { literalInContext } from "./fusionInheritance";
import { openingDevice } from "./fusionLineup";
import { openingChoices, type LineupStory } from "./fusionLineupReview";
import { deviceAction } from "./fusionOpeningDevices";
import { openingPerson } from "./fusionOpeningPeople";
import {
  currentSample,
  openingText,
  proseRule,
  readSample,
  sampleRule
} from "./fusionOpeningSample";
import { keptTerms } from "./fusionSerial";

// This edits an unoutlined opening only. Even an inactive outline belongs to
// the existing draft; never silently detach it or discard a later volume.
export function canTryOpening(v: ChapterBook) {
  return (
    !!v.plan.opening &&
    v.start === 1 &&
    v.plan.units.length >= 3 &&
    !v.plan.volumes?.length &&
    !v.tracks.length
  );
}

// Keep the author's own words in the actions where they were first used.
// A later premise isn't an instruction to move it into the preview.
export function openingPins(v: ChapterBook) {
  return openingChoices(v.plan, v.story).flatMap(
    ({ unit, device, terms, check }) =>
      !device && !check && unit.n <= 2
        ? terms.map((value) => ({ n: unit.n, value }))
        : []
  );
}

export function openingTakeRules(en: boolean) {
  return [
    en
      ? "Replace the old opening, not the book. Write a fresh hook and after as ONE scene of Chinese prose showing the new first choice and its immediate consequence. Update synopsis to fit the new opening and the unchanged rest. No chapter list. The old hook and synopsis are drafts, not history. Put the first device's exact keep terms in the prose AND scene 1. Do not introduce later devices early."
      : "换这本书的开场，不是另写一本书。输入的 hook 和简介是可替换的旧稿，不是前情。按新行动重写 hook 和 after，连起来是第一场正文，处境、人物、办法和眼前的回报必须跟新写的第 1 段一致。第一段选的梗要把该段 keep 原样写进试读，也写进第 1 段 scene；后面的梗不抢演。同步调整 synopsis，保留整本书原来的看点，不列章纲。",
    en
      ? "What would the lead lose today? Make a believable, surprising choice. Show the first gain in hand, then someone with their own agenda acts differently. In scene 2 spend that gain to make a previously impossible move. Without it, the same win must fail. End the second payoff where fixed #3 can start. Do not resolve it. Check continuity silently."
      : "今天不出手，主角会失去什么？让主角选个出人意料又讲得通的办法。把好处写到手，写出一个有自己打算的人因此改做了什么。第 2 段 scene 必须靠上回这点变化办成原来办不到的事，拿掉上回所得就得换招。第 2 段 payoff 要够得着 fixed 第 3 段的处境，但别替它把事办完。自己连读核对，别输出分析。",
    proseRule(en),
    sampleRule(en)
  ];
}

// Check explicit directions only. Shared words don't establish causation.
function reversed(terms: string[], text: string) {
  return (
    [
      ["迟到三十年", "提前三十年"],
      ["提前三十年", "迟到三十年"]
    ] as const
  ).some(
    ([wanted, other]) =>
      terms.some((term) => term.includes(wanted)) &&
      literalInContext(text, other)
  );
}
export function checkOpeningTake(
  v: ChapterBook,
  story: LineupStory,
  after: unknown
) {
  const sample = readSample(v.plan, story, after);
  const old = currentSample(v.story);
  const head = normalize(story.hook);
  if (
    !sample ||
    head.length < 8 ||
    !/\p{L}/u.test(head) ||
    nearCopy(normalize(v.story.hook), head) ||
    nearCopy(
      normalize(openingText(v.story)),
      normalize(story.hook + sample.text)
    ) ||
    (old && nearCopy(normalize(old.text), normalize(sample.text))) ||
    nearCopy(normalize(story.synopsis), head) ||
    story.units
      .slice(0, 2)
      .some((u) =>
        [u.setup, u.scene, u.payoff].some((p) => nearCopy(head, normalize(p)))
      )
  )
    return "rewriteProse" as const;
  const text = openingText({ ...story, sample });
  const first = openingDevice(v.plan.book, v.plan.units[0]?.device);
  if (first && !deviceAction(text, first.terms))
    return "rewritePremise" as const;
  const terms = [
    ...keptTerms(v.plan),
    ...v.plan.settings.filter((s) => s.locked).map((s) => s.value),
    ...v.plan.units.flatMap(
      (u) => openingDevice(v.plan.book, u.device)?.terms ?? []
    )
  ];
  if (
    [
      text,
      story.synopsis,
      ...story.units.slice(0, 2).flatMap((u) => [u.setup, u.scene, u.payoff])
    ].some((p) => reversed(terms, p))
  )
    return "rewritePremise" as const;
  const person = openingPerson(v.plan, v.story);
  if (
    person &&
    [person.first, person.later].some(({ n }) => {
      const u = story.units[n - 1]!;
      return ![u.scene, u.payoff].some((p) => literalInContext(p, person.who));
    })
  )
    return "rewritePerson" as const;
  return sample;
}
