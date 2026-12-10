import {
  ProseLocalPolishPatchSchema,
  type ProseLocalPolishRequest,
  type ProseLocalPolishResult
} from "@maomaoxiezuo/contracts";
import { auditProseAiSignals } from "./prose-ai-signals";
import { filterProseAiSignalHits } from "./prose-ai-receipt";
import { nonWhitespaceLength, splitProseBody } from "./prose-paragraphs";
import { auditProseFastGate } from "./prose-geometry";
import {
  isSafeProseSurfaceRewrite,
  immutableTokens
} from "./prose-local-polish-constraints";
import type { ProseGenreTier } from "./prose-genre-tier";

export function buildProseLocalPolishRequest(
  text: string,
  tier?: ProseGenreTier
): ProseLocalPolishRequest | undefined {
  const { paragraphs } = splitProseBody(text);
  const report = auditProseAiSignals(text, tier);
  const hits = filterProseAiSignalHits(report, {
    needsEditOnly: true
  });
  const targets = new Map<number, ProseLocalPolishRequest["targets"][number]>();
  for (const hit of hits) {
    const before = paragraphs[hit.paragraph - 1];
    if (before === undefined) continue;
    const target = targets.get(hit.paragraph) ?? {
      paragraph: hit.paragraph,
      before,
      reasons: [],
      position:
        hit.position === "ending" || hit.paragraph === paragraphs.length
          ? "ending"
          : "any",
      immutableTokens: immutableTokens(before)
    };
    if (!target.reasons.includes(hit.label)) target.reasons.push(hit.label);
    if (hit.label === "同段AI味扎堆") {
      const labels = report.hits
        .filter(
          (evidence) =>
            evidence.paragraph === hit.paragraph &&
            evidence.scope === "local" &&
            ["S1", "S3", "S5"].includes(evidence.standard) &&
            !evidence.needsEdit &&
            evidence.label !== "句长过匀"
        )
        .map(({ label }) => label);
      for (const label of labels)
        if (!target.reasons.includes(label)) target.reasons.push(label);
    }
    targets.set(hit.paragraph, target);
  }
  return targets.size ? { targets: [...targets.values()] } : undefined;
}

export function validateProseLocalPolishPatch(
  text: string,
  rawPatch: unknown,
  tier?: ProseGenreTier
): ProseLocalPolishResult {
  const fail = (reason: string): ProseLocalPolishResult => ({
    ok: false,
    reason
  });
  const patch = ProseLocalPolishPatchSchema.safeParse(rawPatch);
  if (!patch.success) return fail("局部修改的返回格式无效。");
  const request = buildProseLocalPolishRequest(text, tier);
  const targets = new Map(
    request?.targets.map((target) => [target.paragraph, target])
  );
  const body = splitProseBody(text);
  const lines = text.split(/(\r\n|\r|\n)/u);
  const leadingRows = (
    text
      .slice(0, text.length - text.trimStart().length)
      .match(/\r\n|\r|\n/gu) ?? []
  ).length;
  for (const edit of patch.data.edits) {
    const target = targets.get(edit.paragraph);
    if (target?.before !== edit.before)
      return fail("局部修改的段号或原文与机检记录不符。");
    targets.delete(edit.paragraph);
    const ratio =
      nonWhitespaceLength(edit.after) / nonWhitespaceLength(edit.before);
    if (
      /[\r\n]/u.test(edit.after) ||
      ratio < 0.6 ||
      ratio > 1.5 ||
      !isSafeProseSurfaceRewrite(edit.before.trim(), edit.after.trim()) ||
      JSON.stringify(immutableTokens(edit.after)) !==
        JSON.stringify(target.immutableTokens)
    )
      return fail("局部修改改变了段落结构、受保护内容或字数超限。");
    const lineIndex =
      (leadingRows + body.paragraphLineIndices[edit.paragraph - 1]!) * 2;
    const original = lines[lineIndex]!;
    lines[lineIndex] = original.replace(original.trim(), () =>
      edit.after.trim()
    );
  }
  const next = lines.join("");
  const beforeCount = filterProseAiSignalHits(auditProseAiSignals(text, tier), {
    needsEditOnly: true
  }).length;
  const afterCount = filterProseAiSignalHits(auditProseAiSignals(next, tier), {
    needsEditOnly: true
  }).length;
  const beforeGate = auditProseFastGate(text, undefined, tier);
  const afterGate = auditProseFastGate(next, undefined, tier);
  if (
    splitProseBody(next).paragraphs.length !== body.paragraphs.length ||
    afterCount >= beforeCount ||
    afterGate?.alerts.some((alert) => !beforeGate?.alerts.includes(alert))
  )
    return fail("局部修改未通过复检。");
  return { ok: true, text: next };
}
