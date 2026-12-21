// Private reference indexes only. The public shelf continues to contain short
// evidence quotes, never the passage text or the source chapter.
import events from "./fusion-reference-events.json" with { type: "json" };

const divider =
  /^(?:[-—=＊*~～_·•]{3,}|…{3,}|(?:作者有话说|作者的话|本章完|未完待续|求月票|求推荐票|求收藏|求五星好评|书友群|本书来自|https?:\/\/))/u;
const shift =
  /^(?:与此同时|同一时间|同一时刻|另一(?:边|头|处)|镜头一转|画面一转|再说另一|且说|次日|翌日|隔日|第二天|第二日|几天后|数日后|当天晚上|当晚|那天夜里|这一夜|一夜无话|清晨|次晨|天亮后|正午|午后|傍晚|深夜|夜幕降临|[一二三四五六七八九十两半几数\d]+(?:个小时|时辰|天|日|个月|年)(?:之)?后)[，,。！!：:\s]|^(?:次日|翌日|第二天|第二日)(?:清晨|一早|早上|上午|晚上|傍晚)/u;
const place =
  /^[\p{Script=Han}]{1,13}(?:院|村|城|府|厅|店|殿|站|宫|楼|书房|办公室|会议室|病房|客厅|门口|广场|山脚|大街)(?:内|外|里|中)?[。:]$/u;
const turn =
  /^(?:突然|忽然|就在这时|正当|正在这时|过了|不久|片刻后|没过多久|此时|这时|转眼|直到|然而|不过|可就在|话音刚落|说完|等到|回到|走出|离开)/u;

function paragraphs(text) {
  let cursor = 0;
  const rows = [];
  for (const line of text.split("\n")) {
    const end = cursor + Array.from(line).length;
    const body = line.trim();
    if (body) rows.push({ body, start: cursor, end });
    cursor = end + 1;
  }
  return rows;
}

// For curated setup/payoff notes, keep a distinctive verbatim phrase on the
// relevant side of the anchor when present. This is evidence for context, not
// proof that a speaker, causal relationship or outcome has been identified.
function support(rows, note, anchor, limit, direction) {
  if (!note) return anchor;
  const phrases = new Set();
  for (const hit of note.matchAll(/(?=([\p{Script=Han}\d]{4}))/gu))
    phrases.add(hit[1]);
  let best = anchor,
    score = 0;
  for (let i = anchor; i !== limit + direction; i += direction) {
    const hits = [...phrases].filter((phrase) =>
      rows[i].body.includes(phrase)
    ).length;
    if (hits > score) {
      best = i;
      score = hits;
    }
  }
  return best;
}

// Snap to the most likely narrative break, not N lines around the evidence.
// This is a bounded reading selection, deliberately NOT a verified event.
function edge(rows, anchor, limit, direction, target) {
  const backwards = direction < 0;
  let choice = anchor,
    best = -Infinity;
  for (let i = anchor; ; i += direction) {
    const distance = backwards
      ? rows[anchor].start - rows[i].start
      : rows[i].end - rows[anchor].end;
    const next = rows[backwards ? i : i + 1]?.body ?? "";
    const prev = rows[backwards ? i - 1 : i]?.body ?? "";
    const atLimit = i === limit;
    const strong = atLimit || shift.test(next) || place.test(next);
    const bonus = strong ? 2 : turn.test(next) ? 0.65 : 0;
    const continuation =
      /[：，、；“]$/u.test(prev) || /^[”’的着了，。]/u.test(next);
    const score =
      bonus - Math.abs(distance - target) / target - (continuation ? 2 : 0);
    if (score > best) {
      choice = i;
      best = score;
    }
    if (strong || distance >= target * 1.65) break;
  }
  return choice;
}

export function scenePassage(text, anchor, scene, reviewed) {
  if (reviewed) {
    const { chapter, start, end } = reviewed;
    if (
      chapter !== scene[7] ||
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 0 ||
      start > anchor.startCodePoint ||
      end < anchor.endCodePoint ||
      end > Array.from(text).length
    )
      throw new Error("已核对的事件范围不包含对应章节的原始引文。");
    return { scope: "event", startCodePoint: start, endCodePoint: end };
  }
  const rows = paragraphs(text);
  const first = rows.findIndex(
    (p) => p.start <= anchor.startCodePoint && anchor.startCodePoint < p.end
  );
  const last = rows.findIndex(
    (p) => p.start < anchor.endCodePoint && anchor.endCodePoint <= p.end
  );
  if (
    first < 0 ||
    last < first ||
    rows.slice(first, last + 1).some((p) => divider.test(p.body))
  )
    return;
  let lo = first,
    hi = last;
  while (lo > 0 && !divider.test(rows[lo - 1].body)) lo--;
  while (hi + 1 < rows.length && !divider.test(rows[hi + 1].body)) hi++;
  const curated = scene.length === 13 && scene[10] === null;
  const setup = support(rows, curated && scene[11], first, lo, -1);
  const payoff = support(rows, curated && scene[12], last, hi, 1);
  const target = curated ? 840 : 540;
  const left = edge(rows, setup, lo, -1, target);
  const right = edge(rows, payoff, hi, 1, target);
  // Keep isolated or tiny selections classified as excerpts instead of
  // padding them with neighboring plot beats and calling them a scene.
  if (right - left < 2 || rows[right].end - rows[left].start < 240) return;
  return {
    scope: "context",
    startCodePoint: rows[left].start,
    endCodePoint: rows[right].end
  };
}

export function reviewedScenes(workId) {
  return new Map(Object.entries(events[workId] ?? {}));
}
