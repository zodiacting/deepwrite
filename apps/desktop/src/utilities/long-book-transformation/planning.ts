import type {
  TransformationDecision,
  TransformationJob,
  TransformationPlan,
  TransformationResult,
  TransformationUnit
} from "@maomaoxiezuo/contracts";

export const ordersIn = (
  orders: readonly number[],
  index: number,
  total: number
) =>
  orders.slice(
    Math.floor((orders.length * index) / total),
    Math.floor((orders.length * (index + 1)) / total)
  );

export function outputCharacterBudget(
  job: TransformationJob,
  unit: TransformationUnit,
  outputTokens: number
) {
  const modelLimit = Math.min(100_000, Math.max(1, outputTokens * 2));
  if (unit.phase !== "draft") return modelLimit;
  const section = job.plan?.sections.find(({ id }) => id === unit.sectionId);
  const limits = [modelLimit];
  if (section?.targetCharacters !== undefined)
    limits.push(section.targetCharacters);
  if (job.options.targetCharacters !== undefined) {
    const sections = job.plan?.sections ?? [];
    const specifiedTotal = sections.reduce(
      (sum, item) => sum + (item.targetCharacters ?? 0),
      0
    );
    const allocated =
      section?.targetCharacters !== undefined && specifiedTotal > 0
        ? Math.floor(
            (job.options.targetCharacters * section.targetCharacters) /
              specifiedTotal
          )
        : Math.floor(
            job.options.targetCharacters / Math.max(1, sections.length)
          );
    limits.push(Math.max(1, allocated));
  }
  return Math.max(1, Math.min(...limits));
}

export function planningSlots(
  job: TransformationJob,
  unit: TransformationUnit
) {
  const slots = job.planningSlots ?? [];
  return slots.flatMap((slot) => {
    const sourceOrders = slot.sourceOrders.filter((order) =>
      unit.sourceOrders.includes(order)
    );
    return sourceOrders.length
      ? [
          {
            id: slot.id,
            ...(job.options.targetCharacters === undefined
              ? {}
              : {
                  targetCharacters: Math.max(
                    1,
                    Math.floor(
                      job.options.targetCharacters / Math.max(1, slots.length)
                    )
                  )
                }),
            sourceOrders
          }
        ]
      : [];
  });
}

export function assignPlanningSlots(
  job: TransformationJob,
  decisions: readonly TransformationDecision[]
) {
  const retained = decisions
    .filter(({ action }) => action !== "delete")
    .map(({ chapterOrder }) => chapterOrder)
    .sort((a, b) => a - b);
  const retainedSet = new Set(retained);
  const parent = new Map(retained.map((order) => [order, order]));
  const find = (order: number): number => {
    const current = parent.get(order);
    if (current === undefined || current === order) return order;
    const root = find(current);
    parent.set(order, root);
    return root;
  };
  const union = (left: number, right: number) => {
    if (!retainedSet.has(left) || !retainedSet.has(right)) return;
    const a = find(left);
    const b = find(right);
    if (a !== b) parent.set(Math.max(a, b), Math.min(a, b));
  };
  for (const decision of decisions)
    if (decision.action === "merge" && decision.mergeIntoOrder !== undefined)
      union(decision.chapterOrder, decision.mergeIntoOrder);

  const groups = new Map<number, number[]>();
  for (const order of retained) {
    const root = find(order);
    groups.set(root, [...(groups.get(root) ?? []), order]);
  }
  const components = [...groups.values()].map((orders) =>
    orders.sort((a, b) => a - b)
  );
  components.sort((a, b) => a[0]! - b[0]!);
  const maxTargets = job.kind === "screenplay_adaptation" ? 100 : 10_000;
  const targetCount = Math.max(
    1,
    Math.min(job.options.targetUnits ?? 30, components.length, maxTargets)
  );
  if (!retained.length) return [];
  const slotOrders = Array.from({ length: targetCount }, () => [] as number[]);
  let slot = 0;
  let inSlot = 0;
  let remaining = retained.length;
  components.forEach((component, index) => {
    const slotsLeft = targetCount - slot;
    const targetWeight = Math.ceil(remaining / Math.max(1, slotsLeft));
    if (
      slot < targetCount - 1 &&
      inSlot > 0 &&
      inSlot + component.length > targetWeight &&
      components.length - index >= slotsLeft
    ) {
      slot += 1;
      inSlot = 0;
    }
    slotOrders[slot]!.push(...component);
    inSlot += component.length;
    remaining -= component.length;
  });
  return slotOrders.flatMap((sourceOrders, index) =>
    sourceOrders.length
      ? [
          {
            id: `section_${index + 1}`,
            sourceOrders: sourceOrders.sort((a, b) => a - b)
          }
        ]
      : []
  );
}

export function mergePlanSections(
  sections: Extract<TransformationResult, { kind: "plan" }>["sections"]
) {
  const grouped = new Map<string, typeof sections>();
  for (const section of sections)
    grouped.set(section.id, [...(grouped.get(section.id) ?? []), section]);
  const joined = (values: string[], max: number) => {
    const unique = [...new Set(values.filter(Boolean))];
    return [...unique.join("\n")].slice(0, max).join("").trim();
  };
  return [...grouped.values()]
    .map((parts) => {
      const first = parts[0]!;
      return {
        ...first,
        sourceOrders: [
          ...new Set(parts.flatMap(({ sourceOrders }) => sourceOrders))
        ].sort((a, b) => a - b),
        summary: joined(
          parts.map(({ summary }) => summary),
          4_000
        ),
        goal: joined(
          parts.map(({ goal }) => goal),
          2_000
        ),
        conflict: joined(
          parts.map(({ conflict }) => conflict),
          2_000
        ),
        turn: joined(
          parts.map(({ turn }) => turn),
          2_000
        ),
        hook: joined(
          parts.map(({ hook }) => hook),
          2_000
        ),
        scene: joined(
          parts.map(({ scene }) => scene),
          4_000
        ),
        ...(first.targetCharacters === undefined
          ? {}
          : { targetCharacters: first.targetCharacters })
      };
    })
    .sort(
      (a, b) =>
        a.sourceOrders[0]! - b.sourceOrders[0]! || a.id.localeCompare(b.id)
    );
}

export function validatePlanningSlots(
  job: TransformationJob,
  plan: TransformationPlan
) {
  if (!job.planningSlots) return;
  const sections = new Map(
    plan.sections.map((section) => [section.id, section])
  );
  if (sections.size !== job.planningSlots.length)
    throw new Error("合并后的方案分节与稳定分节槽不一致。");
  for (const slot of job.planningSlots) {
    const section = sections.get(slot.id);
    if (
      !section ||
      section.sourceOrders
        .slice()
        .sort((a, b) => a - b)
        .join(",") !==
        slot.sourceOrders
          .slice()
          .sort((a, b) => a - b)
          .join(",")
    )
      throw new Error(`方案分节「${slot.id}」没有完整映射其保留来源章节。`);
  }
}

export function validateTransformationPlan(
  plan: TransformationPlan,
  sourceOrders: number[]
) {
  const source = new Set(sourceOrders);
  const decisions = new Map<number, TransformationDecision>(
    plan.decisions.map((decision) => [decision.chapterOrder, decision])
  );
  if (
    decisions.size !== source.size ||
    sourceOrders.some((order) => !decisions.has(order))
  )
    throw new Error("方案必须为每个来源章节给出唯一处理决定。");
  for (const decision of plan.decisions) {
    if (!source.has(decision.chapterOrder))
      throw new Error(`处理决定引用了不存在的第 ${decision.chapterOrder} 章。`);
    if (decision.action === "merge") {
      if (
        decision.mergeIntoOrder === undefined ||
        !source.has(decision.mergeIntoOrder) ||
        decision.mergeIntoOrder === decision.chapterOrder
      )
        throw new Error(`第 ${decision.chapterOrder} 章的合并目标无效。`);
      if (decisions.get(decision.mergeIntoOrder)?.action === "delete")
        throw new Error(
          `第 ${decision.chapterOrder} 章不能合并到已删除的章节。`
        );
    } else if (decision.mergeIntoOrder !== undefined) {
      throw new Error(
        `第 ${decision.chapterOrder} 章并非合并决定，却指定了合并目标。`
      );
    }
  }
  for (const arc of plan.strategy.arcs)
    if (
      arc.sourceOrders.some(
        (order) =>
          !source.has(order) || decisions.get(order)?.action === "delete"
      )
    )
      throw new Error(`剧情弧「${arc.title}」引用了不存在或已删除的来源章节。`);
  const mappings = new Map<number, string[]>();
  for (const section of plan.sections) {
    if (
      section.sourceOrders.some(
        (order) =>
          !source.has(order) || decisions.get(order)?.action === "delete"
      )
    )
      throw new Error(
        `目标单元「${section.title}」引用了不存在或已删除的来源章节。`
      );
    for (const order of section.sourceOrders)
      mappings.set(order, [...(mappings.get(order) ?? []), section.id]);
  }
  for (const decision of plan.decisions) {
    const mapped = mappings.get(decision.chapterOrder) ?? [];
    if (decision.action === "delete" && mapped.length)
      throw new Error(
        `第 ${decision.chapterOrder} 章已标记删除，不能再映射到目标单元。`
      );
    if (decision.action !== "delete" && !mapped.length)
      throw new Error(`第 ${decision.chapterOrder} 章没有映射到任何目标单元。`);
    if (
      decision.action === "merge" &&
      !plan.sections.some(
        ({ sourceOrders: mappedOrders }) =>
          mappedOrders.includes(decision.chapterOrder) &&
          mappedOrders.includes(decision.mergeIntoOrder!)
      )
    )
      throw new Error(
        `第 ${decision.chapterOrder} 章与合并目标必须进入同一个目标单元。`
      );
  }
}
