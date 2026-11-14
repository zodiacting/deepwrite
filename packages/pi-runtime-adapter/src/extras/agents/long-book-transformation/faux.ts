import type {
  TransformationResolvedInput,
  TransformationResult
} from "@maomaoxiezuo/contracts";
export function transformationFauxResult(
  input: TransformationResolvedInput
): TransformationResult {
  const orders = input.sourceOrders.length ? input.sourceOrders : [1];
  const summary =
    "主角主动追查铜铃来历，与守门人交涉并选择承担代价，保留因果与人物成长。";
  switch (input.phase) {
    case "diagnose":
      return {
        kind: "diagnosis",
        summary,
        chapters: orders.map((chapterOrder) => ({
          chapterOrder,
          action: "keep",
          functions: ["main_plot"],
          reason: "推动主角目标并改变人物处境。",
          preservedInformation: "主角获得铜铃并决定追查。",
          risk: "保留伏笔与人物动机。"
        }))
      };
    case "structure":
      return {
        kind: "strategy",
        strategy: {
          premise: summary,
          theme: "选择与责任",
          protagonistArc: "从逃避到主动承担",
          ending: "主角查明铜铃来源并承担选择的结果。",
          rules: "保留主线因果，合并重复冲突；剧本以可见行动呈现。",
          characterMerges: [],
          arcs: [{ title: "追查与选择", summary, sourceOrders: orders }]
        }
      };
    case "plan": {
      const planningSlots = (
        JSON.parse(input.evidence) as {
          planningSlots?: Array<{
            id: string;
            sourceOrders: number[];
            targetCharacters?: number;
          }>;
        }
      ).planningSlots;
      return {
        kind: "plan",
        sections: (planningSlots?.length
          ? planningSlots
          : [
              {
                id: `section_${input.unitId.replaceAll(":", "_")}`,
                sourceOrders: orders
              }
            ]
        ).map((slot) => ({
          id: slot.id,
          title: "铜铃与守门人",
          sourceOrders: slot.sourceOrders,
          summary,
          goal: "查明铜铃来源",
          conflict: "守门人拒绝交代",
          turn: "主角以承诺换取线索",
          hook: "铜铃再次响起",
          scene: "夜，城门外",
          ...(slot.targetCharacters === undefined
            ? {}
            : { targetCharacters: slot.targetCharacters })
        }))
      };
    }
    case "draft":
      return {
        kind: "draft",
        sectionId: input.sectionId ?? "section_test",
        body:
          input.kind === "screenplay_adaptation"
            ? "1-1 城门外 夜 外\n\n风卷过石阶。主角握着铜铃，拦住守门人。\n\n主角：告诉我，它从哪里来？\n\n守门人看向他手心的血，终于让开半步。\n\n守门人：进去之后，别再说你后悔。\n\n主角跨过门槛。铜铃轻响。"
            : "风卷过石阶。他握着铜铃，拦在城门前。守门人盯着他掌心的血，半晌才挪开脚步。\n\n“进去之后，别再说你后悔。”\n\n他把铜铃攥紧，跨过门槛。身后的风声停了。",
        endState: "主角持铜铃进入城内，守门人知其身份；下一段接城内追查。"
      };
    case "review":
      return {
        kind: "review",
        summary:
          "已检查主线因果、人物状态和来源映射，连续阅读体验仍需作者判断。",
        issues: []
      };
  }
}
