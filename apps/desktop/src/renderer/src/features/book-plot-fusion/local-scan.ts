export const FUSION_LOCAL_SCAN_MIN_HAN_CHARACTERS = 14;

export interface FusionLocalScanSource {
  sourceId: string;
  bookTitle: string;
  chapterLabel: string;
  text: string;
  characterNames: readonly string[];
}

export interface FusionLocalScanSourceHit {
  sourceId: string;
  bookTitle: string;
  chapterLabel: string;
}

export interface FusionLocalScanMatch {
  start: number;
  end: number;
  text: string;
  sourceId: string;
  bookTitle: string;
  chapterLabel: string;
  sources: FusionLocalScanSourceHit[];
}

export interface FusionLocalNameMatch {
  start: number;
  end: number;
  text: string;
  sourceNames: readonly string[];
}

export interface FusionLocalScanResult {
  overlapMatches: readonly FusionLocalScanMatch[];
  nameMatches: readonly FusionLocalNameMatch[];
  truncated: boolean;
}

interface HanUnit {
  value: string;
  start: number;
  end: number;
}

type WindowLocations = number | number[];

interface SourceIndex {
  sourceUnits: readonly HanUnit[][];
  stride: number;
  sourceWindows: ReadonlyMap<string, WindowLocations>;
}

interface RawOverlapMatch {
  sourceIndex: number;
  draftStart: number;
  draftEnd: number;
  sourceStart: number;
  sourceEnd: number;
}

const MAX_OVERLAP_CANDIDATES = 50_000;
const MAX_VISIBLE_MATCHES = 500;
const HAN_CHARACTER = /\p{Script=Han}/u;
const sourceIndexCache = new WeakMap<
  readonly FusionLocalScanSource[],
  SourceIndex
>();

function hanUnits(text: string): HanUnit[] {
  const result: HanUnit[] = [];
  let offset = 0;
  for (const value of text) {
    const end = offset + value.length;
    if (HAN_CHARACTER.test(value)) result.push({ value, start: offset, end });
    offset = end;
  }
  return result;
}

function buildSourceIndex(
  sources: readonly FusionLocalScanSource[]
): SourceIndex {
  const sourceUnits = sources.map((source) => hanUnits(source.text));
  const stride =
    sourceUnits.reduce((max, units) => Math.max(max, units.length), 0) + 1;
  const sourceWindows = new Map<string, WindowLocations>();
  const windowSize = FUSION_LOCAL_SCAN_MIN_HAN_CHARACTERS;

  for (const [sourceIndex, units] of sourceUnits.entries()) {
    for (
      let unitIndex = 0;
      unitIndex <= units.length - windowSize;
      unitIndex++
    ) {
      const first = units[unitIndex]!;
      const last = units[unitIndex + windowSize - 1]!;
      // Keep punctuation and spacing inside the window: a hit is an exact
      // continuous source fragment containing the required number of Han chars.
      const key = sources[sourceIndex]!.text.slice(first.start, last.end);
      const location = sourceIndex * stride + unitIndex;
      if (!sourceWindows.has(key)) {
        sourceWindows.set(key, location);
        continue;
      }
      const previous = sourceWindows.get(key)!;
      const lastLocation = Array.isArray(previous)
        ? previous.at(-1)!
        : previous;
      // One representative per source is enough: repeated copies inside a
      // single source must not create a draft×source Cartesian explosion.
      if (Math.floor(lastLocation / stride) === sourceIndex) continue;
      if (Array.isArray(previous)) previous.push(location);
      else sourceWindows.set(key, [previous, location]);
    }
  }
  return { sourceUnits, stride, sourceWindows };
}

function getSourceIndex(
  sources: readonly FusionLocalScanSource[]
): SourceIndex {
  const cached = sourceIndexCache.get(sources);
  if (cached) return cached;
  const index = buildSourceIndex(sources);
  sourceIndexCache.set(sources, index);
  return index;
}

function findNameOccurrences(
  text: string,
  name: string,
  limit: number
): { occurrences: [number, number][]; truncated: boolean } {
  const occurrences: [number, number][] = [];
  let from = 0;
  while (from <= text.length - name.length) {
    const start = text.indexOf(name, from);
    if (start < 0) break;
    if (occurrences.length >= limit) return { occurrences, truncated: true };
    occurrences.push([start, start + name.length]);
    from = start + Math.max(1, name.length);
  }
  return { occurrences, truncated: false };
}

function appendWindowLocations(
  target: RawOverlapMatch[],
  draftUnits: readonly HanUnit[],
  sourceIndex: SourceIndex,
  draftIndex: number,
  packedLocations: WindowLocations,
  maximum: number
): boolean {
  const draftFirst = draftUnits[draftIndex]!;
  const draftLast =
    draftUnits[draftIndex + FUSION_LOCAL_SCAN_MIN_HAN_CHARACTERS - 1]!;
  const locations = Array.isArray(packedLocations)
    ? packedLocations
    : [packedLocations];
  for (const packed of locations) {
    if (target.length >= maximum) return false;
    const sourceNumber = Math.floor(packed / sourceIndex.stride);
    const sourceUnitIndex = packed - sourceNumber * sourceIndex.stride;
    const units = sourceIndex.sourceUnits[sourceNumber];
    if (!units) continue;
    const sourceFirst = units[sourceUnitIndex];
    const sourceLast =
      units[sourceUnitIndex + FUSION_LOCAL_SCAN_MIN_HAN_CHARACTERS - 1];
    if (!sourceFirst || !sourceLast) continue;
    target.push({
      sourceIndex: sourceNumber,
      draftStart: draftFirst.start,
      draftEnd: draftLast.end,
      sourceStart: sourceFirst.start,
      sourceEnd: sourceLast.end
    });
  }
  return true;
}

function mergeOverlapWindows(matches: RawOverlapMatch[]): RawOverlapMatch[] {
  const sorted = matches.sort(
    (left, right) =>
      left.sourceIndex - right.sourceIndex ||
      left.draftStart - right.draftStart ||
      left.sourceStart - right.sourceStart
  );
  const merged: RawOverlapMatch[] = [];
  const latestByMapping = new Map<string, RawOverlapMatch>();
  for (const match of sorted) {
    const mappingKey = `${match.sourceIndex}:${match.draftStart - match.sourceStart}`;
    const previous = latestByMapping.get(mappingKey);
    if (
      previous &&
      match.draftStart <= previous.draftEnd &&
      match.sourceStart <= previous.sourceEnd
    ) {
      previous.draftEnd = Math.max(previous.draftEnd, match.draftEnd);
      previous.sourceEnd = Math.max(previous.sourceEnd, match.sourceEnd);
    } else {
      const next = { ...match };
      merged.push(next);
      latestByMapping.set(mappingKey, next);
    }
  }
  return merged.sort(
    (left, right) =>
      left.draftStart - right.draftStart || left.draftEnd - right.draftEnd
  );
}

export function scanFusionText(
  draft: string,
  sources: readonly FusionLocalScanSource[],
  manuallyBlockedNames: readonly string[] = []
): FusionLocalScanResult {
  if (!draft || !sources.length)
    return { overlapMatches: [], nameMatches: [], truncated: false };

  const index = getSourceIndex(sources);
  const draftUnits = hanUnits(draft);
  const rawMatches: RawOverlapMatch[] = [];
  let truncated = false;
  for (
    let draftIndex = 0;
    draftIndex <= draftUnits.length - FUSION_LOCAL_SCAN_MIN_HAN_CHARACTERS;
    draftIndex++
  ) {
    const first = draftUnits[draftIndex]!;
    const last =
      draftUnits[draftIndex + FUSION_LOCAL_SCAN_MIN_HAN_CHARACTERS - 1]!;
    const key = draft.slice(first.start, last.end);
    const locations = index.sourceWindows.get(key);
    if (locations !== undefined) {
      const complete = appendWindowLocations(
        rawMatches,
        draftUnits,
        index,
        draftIndex,
        locations,
        MAX_OVERLAP_CANDIDATES
      );
      if (!complete) {
        truncated = true;
        break;
      }
    }
  }

  const mergedWindows = mergeOverlapWindows(rawMatches);
  if (mergedWindows.length > MAX_VISIBLE_MATCHES) truncated = true;
  const overlapByRange = new Map<string, FusionLocalScanMatch>();
  for (const match of mergedWindows.slice(0, MAX_VISIBLE_MATCHES)) {
    const source = sources[match.sourceIndex]!;
    const key = `${match.draftStart}:${match.draftEnd}`;
    const sourceHit = {
      sourceId: source.sourceId,
      bookTitle: source.bookTitle,
      chapterLabel: source.chapterLabel
    };
    const existing = overlapByRange.get(key);
    if (existing) {
      if (
        !existing.sources.some(({ sourceId }) => sourceId === source.sourceId)
      )
        existing.sources = [...existing.sources, sourceHit];
    } else
      overlapByRange.set(key, {
        start: match.draftStart,
        end: match.draftEnd,
        text: draft.slice(match.draftStart, match.draftEnd),
        ...sourceHit,
        sources: [sourceHit]
      });
  }
  const overlapMatches = [...overlapByRange.values()].sort(
    (left, right) => left.start - right.start || left.end - right.end
  );

  const nameSources = new Map<string, Set<string>>();
  for (const source of sources) {
    for (const name of source.characterNames) {
      const clean = name.trim();
      if (clean.length < 2) continue;
      const found = nameSources.get(clean) ?? new Set<string>();
      found.add(source.bookTitle);
      nameSources.set(clean, found);
    }
  }
  for (const name of manuallyBlockedNames) {
    const clean = name.trim();
    if (clean.length >= 2) {
      const found = nameSources.get(clean) ?? new Set<string>();
      found.add("手动禁用词");
      nameSources.set(clean, found);
    }
  }

  const nameMatches: FusionLocalNameMatch[] = [];
  const nameEntries = [...nameSources];
  for (const [index, [name, sourceNames]] of nameEntries.entries()) {
    if (nameMatches.length >= MAX_VISIBLE_MATCHES) {
      truncated = index < nameEntries.length;
      break;
    }
    const found = findNameOccurrences(
      draft,
      name,
      MAX_VISIBLE_MATCHES - nameMatches.length
    );
    for (const [start, end] of found.occurrences)
      nameMatches.push({
        start,
        end,
        text: draft.slice(start, end),
        sourceNames: [...sourceNames]
      });
    if (found.truncated) {
      truncated = true;
      break;
    }
  }
  nameMatches.sort(
    (left, right) => left.start - right.start || right.end - left.end
  );

  return { overlapMatches, nameMatches, truncated };
}
