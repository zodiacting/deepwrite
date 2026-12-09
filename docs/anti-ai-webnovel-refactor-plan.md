# 去 AI 味 + 防剧情同质化：网文多 Agent 改造执行方案

> 适用仓库：`/Users/pangda/Applications/maomaoxiezuo/deepwrite`  
> 推进方式：按 **Phase 1 → Phase 2 → Phase 3** 依次执行；每完成一个 Phase 运行该阶段验收命令，并开启独立只读复核（如 `codex exec review --uncommitted`），确认零可操作缺陷后再进入下一阶段。

## 全局约束（每个 Phase 均须遵守）

1. **基于当前工作树增量修改**：先运行 `git status -sb` 确认现有未提交改动基线，严禁 `git reset`、丢弃或覆盖已有本地改动。
2. **保留项目边界**：保留 `@maomaoxiezuo/*`、`window.maomaoxiezuo`、`MAOMAOXIEZUO_*` 约定；Core 是本地唯一写入者，Agent 仅生成提案；Renderer 不得直接引入 `electron`、`node:` 或 `@maomaoxiezuo/pi-runtime-adapter`。
3. **向后兼容**：保持 `ANTI_AI_MODE` 默认值 `"display"` 与现有 `"display" | "gate"` 回执行为不变；不对已有旧作品的自定义 `AGENTS.md` 做静默迁移或覆盖。
4. **验证纪律**：每个 Phase 完成后运行该阶段指定的 `vitest` 与 `tsc` 检查，全部通过后再交付，并附上测试输出摘要与改动文件清单。

---

## Phase 1（最高优先级）：打通“局部洗稿 Pass”闭环

在 `MAOMAOXIEZUO_ANTI_AI_MODE=fix` 模式下打通“局部洗稿 Pass”闭环，保持 `"display"` 和 `"gate"` 原有行为不变。

### 1. 目标闭环

主笔正文初稿 → `auditProseAiSignals()` + 几何信号（`measureProseGeometry()` / `auditProseFastGate()`）→ 若命中 `needsEdit` 段落或末段 → 派极轻上下文的局部洗稿 Pass → `validateProseLocalPolishPatch()` 强校验 → 再次 `auditProseAiSignals()` 复检（最多 2 轮：1 次初修 + 1 次复修）→ 达标后形成提案落盘；复检不达标则返回失败回执、不自动落盘。

### 2. 新增文件

1. `packages/contracts/src/prose-local-polish.ts`
   - 定义 Zod schema：`ProseLocalPolishRequestSchema`、`ProseLocalPolishPatchSchema`、`ProseLocalPolishResultSchema`（按需从 `packages/contracts/src/index.ts` 导出）。
2. `packages/pi-runtime-adapter/src/prose-local-polish.ts`
   - 复用 `filterProseAiSignalHits({ needsEditOnly: true })`（`prose-ai-receipt.ts`）与 `splitProseBody()`（`prose-paragraphs.ts`），从 `ProseAiSignalsReport` 提取：1-based 目标段号、原段落全文、命中原因、末段标记（`position: "ending"`）及不可变 token（数字、金额、日期、章节号、专名、引号、书名号、系统框、对白载体）。
   - 实现 `validateProseLocalPolishPatch()`，强制校验：
     - 非命中段落一字不动；段落数量与段间空行结构不变。
     - 每个 patch 的 `before` 必须与原文精确匹配，目标段号必须来自机检命中。
     - 数字/金额/日期/专名/引号/书名号/系统框/对白载体不增不减；单段字数变化默认控制在原文 ±20% 以内。
     - 禁止把对白改成旁白总结，禁止增删人物/动作/道具/新剧情。
     - 复检后 `needsEdit` 命中数必须下降，或仅剩 `displayOnly` 信号。
3. `packages/pi-runtime-adapter/src/prose-local-polish-runner.ts`
   - 创建极轻量、无工具、无历史上下文的临时 Agent（低思考档位、有限输出），输出严格结构化 Patch（拒绝自由散文）。
   - **输入最小化**：只传命中段落（强上下文依赖时最多附前后各 1 句）、段号与命中原因、末段约束、以及 5~8 组内置无剧情“AI 味 → 人话”微对照卡；**严禁传入大纲、全书设定、章卡全文或外部样章**。
   - **幂等与防循环**：以 `textHash + baseRevision + targetParagraphs` 作为幂等键；每个版本最多 1 次初修 + 1 次复修；复用 `subagent-lifecycle.ts` 超时与中止机制。
4. 单元测试：
   - `packages/pi-runtime-adapter/src/prose-local-polish.test.ts`
   - `packages/pi-runtime-adapter/src/prose-local-polish-runner.test.ts`

### 3. 修改文件与接线点

1. `packages/pi-runtime-adapter/src/anti-ai-mode.ts`：保留枚举与默认 `"display"`，新增 `shouldRunLocalPolish(mode)`（仅 `"fix"` 返回 `true`）。
2. `packages/pi-runtime-adapter/src/prose-ai-signals.ts` & `prose-paragraphs.ts`：补充段落聚合与原始行/段位置映射辅助函数，确保替换后行号不漂移。
3. `packages/pi-runtime-adapter/src/run-tools.ts`、`team-dispatch-guard.ts`、`short-agent-tools/shared.ts`、`long-agent-tools/index.ts`：用当前模型运行时构造并注入 `localPolishRunner` 回调。
4. 正文落盘前接入（**仅作用于小说正文 draft body，跳过章卡、人物卡、连续性账本与剧本**）：
   - `packages/pi-runtime-adapter/src/long-agent-tools/tool-edit.ts`
   - `packages/pi-runtime-adapter/src/short-agent-tools/unified-proposal.ts`
   - `packages/pi-runtime-adapter/src/team-result-capture.ts`、`subagent-child.ts`、`team-result-store.ts`（**只在团队成果完整回收后执行一次**，不对分段续补的半成品提前洗稿）。
5. `packages/pi-runtime-adapter/src/subagent-runtime.test.ts`：补充“局部洗稿 Pass 不会触发递归派工”测试。

### 4. Phase 1 验收命令

```bash
pnpm exec vitest run \
  packages/pi-runtime-adapter/src/prose-ai-signals.test.ts \
  packages/pi-runtime-adapter/src/prose-ai-signals.rules.test.ts \
  packages/pi-runtime-adapter/src/prose-sample-reuse.test.ts \
  packages/pi-runtime-adapter/src/prose-local-polish.test.ts \
  packages/pi-runtime-adapter/src/prose-local-polish-runner.test.ts \
  packages/pi-runtime-adapter/src/subagent-runtime.test.ts \
  packages/pi-runtime-adapter/src/team-results.test.ts \
  packages/pi-runtime-adapter/src/team-results-runtime.test.ts

pnpm exec tsc --noEmit -p packages/contracts/tsconfig.json
pnpm exec tsc --noEmit -p packages/pi-runtime-adapter/tsconfig.json
pnpm exec vue-tsc --noEmit -p apps/desktop/tsconfig.web.json
```

必须验证：`display`/`gate` 不触发局部洗稿；`fix` 只改命中段且不破坏数字/专名/对白；复检不达标不落盘；不无限循环；续补半成品不提前洗稿。

---

## Phase 2：语剧分离 + 规则墙瘦身 + 无剧情微对照 + 审稿防反向污染

### 1. 新增文件

1. `packages/pi-runtime-adapter/src/writing-context-policy.ts`（及 `writing-context-policy.test.ts`）
   - 定义 `planning`、`drafting`、`review`、`local_polish`、`style_anchor` 五类角色上下文策略，显式控制各自是否允许读取：外部剧情样章、用户样章、题材卡、无剧情对照卡、本书 Style Anchor、前章尾段。
   - 硬规则：`planning` 严禁接触任何外部剧情样章（`isExemplarSkill()`、`references/samples/`）及用户样章正文；`drafting` 不读外部剧情样章，只读正文工艺卡 + 无剧情微对照卡 + 合法 Style Anchor。
2. `packages/pi-runtime-adapter/src/chapter-card-policy.ts`（及 `chapter-card-policy.test.ts`）
   - 保持章卡 Markdown 兼容，要求包含核心具体小节（至少覆盖：当前场景、主角当下目标、主角主动动作、具体阻滞、本章可见变化、结尾动作或台词；引导包含实物/账目/规则、已知与未知信息、对白意图、硬省略）。
   - 采用“抽象情绪词命中（如霸气震慑、眼神冰冷、内心震撼、升华主题、情绪拉满等）+ 具体载体缺失”组合判定，避免误伤正常辅助词；不通过时阻断章卡写入提案。
3. 无剧情微对照卡（**不要放进 `references/samples/`**，避免被样本挪用检测误判）：
   - `resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/references/anti-ai-contrastive-examples.md`
   - 若短篇共用，同步新增 `resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/references/anti-ai-contrastive-examples-short.md`
   - 内容包含 5~8 组无固定人名、无专属道具、无题材桥段的“AI 味 → 人话”句段对比（覆盖：抽象情绪→可见动作、旁白总结→当场反应、连续形容词→动作+物件、“他感到”→身体反应/选择、机械转折→口语衔接、结尾升华→行动/对白、情绪解释→潜台词/信息差、整齐句式→自然呼吸）。

### 2. 修改文件

1. **角色与技能分流**：
   - `packages/pi-runtime-adapter/src/workspace-skill-references.ts`：新增 `isContrastiveProseReference()`；改造 `selectRelevantSkillReferences()` 接收角色/策略参数，确保 `planning` 排除一切外部样章与用户样章，`drafting` 排除外部剧情样章。
   - `packages/pi-runtime-adapter/src/workspace-selected-skills.ts`：`outputKind === "planning"` 映射至 `planner`（不生成 `exemplarBlock`）；`writer` 预载无剧情对照卡；`planner`/`reviewer` 不预载。
   - `packages/pi-runtime-adapter/src/subagent-types.ts`、`subagent-runtime.ts`、`subagent-task-plan.ts`、`team-output-policy.ts`：`SubagentOutputKind` 新增 `planning` 与 `local_polish`，`planning` 使用结构化交付预算。
   - `packages/pi-runtime-adapter/src/writing-subagent-context.ts`、`long-subagent-requirements.ts`、`drafting-context-prefetch.ts`：按角色策略差异化注入上下文与预取内容。
   - `packages/pi-runtime-adapter/src/long-agent-tools/tool-create.ts`、`tool-edit.ts`、`schemas.ts`：创建/编辑 `chapter_card` 时执行 `chapter-card-policy` 校验并补充字段说明。
2. **开书规则墙瘦身与提示词重构**：
   - `apps/desktop/src/renderer/src/utils/webnovelOnboardingPrompts.ts`：重构 `genreStyleAnchorForBook()`，把字数、25/75 节奏、人物数等结构约束拆离主笔文风锚点，只保留极简题材/视角/节奏标识；更新 `chapter_card` 中英文提示词为具体字段要求。
   - `packages/contracts/src/long-workspace/ids.ts`、`packages/contracts/src/writing-context.ts`：精简新建作品默认 `AGENTS.md`（不改旧作品）。
   - `packages/pi-runtime-adapter/src/prompts-long-rules.ts`、`prompts-writing-rules.ts`：仅保留不可覆盖的工具/审批/语剧边界，去掉冗长写作规则墙。
3. **技能包清单与审稿防反向污染**：
   - `resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/SKILL.md` & `skill.publish.json`：注册无剧情微对照 reference。
   - `resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/agent-team.json` & `references/room-contract.md`：
     - 01/02 规划角色走 `planning`；03 主笔只消费章卡，删除“规划和正文都可参考样章”的表述。
     - **审稿防反向污染**：明确审稿 Prompt/Skill 禁止代写书面腔或文艺示范句，只允许指出哪一段出现播音腔/套话/抽象情绪直述并退回局部修改。
4. 同步更新受影响的既有测试断言（`webnovelStarterSteps.test.ts`、`webnovelGenreSuites.test.ts`、`writing-context-anchors.test.ts`、`bookAgentsMd.test.ts`、`applyCreateBookWebnovelSetup.test.ts`、`workspace-skill-references.test.ts`、`workspace-selected-skills.test.ts`、`writing-workflow-fastpath.test.ts`、`maomaoCloudWebnovelPackages.test.ts`）。

### 3. Phase 2 验收命令

```bash
pnpm exec vitest run \
  packages/contracts/src/writing-context.test.ts \
  packages/contracts/src/writing-context-anchors.test.ts \
  packages/pi-runtime-adapter/src/writing-context-policy.test.ts \
  packages/pi-runtime-adapter/src/chapter-card-policy.test.ts \
  packages/pi-runtime-adapter/src/workspace-skill-references.test.ts \
  packages/pi-runtime-adapter/src/workspace-selected-skills.test.ts \
  packages/pi-runtime-adapter/src/writing-workflow-fastpath.test.ts \
  apps/desktop/src/renderer/src/utils/bookAgentsMd.test.ts \
  apps/desktop/src/renderer/src/utils/webnovelStarterSteps.test.ts \
  apps/desktop/src/renderer/src/utils/webnovelGenreSuites.test.ts \
  apps/desktop/src/renderer/src/composables/applyCreateBookWebnovelSetup.test.ts \
  apps/desktop/src/main/services/maomaoCloudWebnovelPackages.test.ts

node tools/cloud-writing-suite-validation.mjs
pnpm exec tsc --noEmit -p packages/contracts/tsconfig.json
pnpm exec tsc --noEmit -p packages/pi-runtime-adapter/tsconfig.json
pnpm exec vue-tsc --noEmit -p apps/desktop/tsconfig.web.json
```

---

## Phase 3：第 2 章起启用“本书第 1 章自锚点”闭环

基于现有 `writer-style-exemplar.ts` 与 `writing-context-anchors.ts`，落地“第 1 章洗净定稿后自动提取本书 Style Anchor，第 2 章起自动自举”闭环。

### 1. Style Anchor 优先级（必须严格遵守）

1. 用户显式上传参考样章 / 用户自定义 `AGENTS.md` Style Anchor（`author_prose` / `fingerprint` / 显式锚点，**永不自动覆盖**）
2. 本书第 1 章洗净定稿自动提取的自举锚点（`book_chapter_1`）
3. 初始题材预设（`initial_preset`）
4. 通用无剧情微对照卡

### 2. 修改文件

1. `packages/contracts/src/writing-context-anchors.ts`（及 `writing-context-anchors.test.ts`）
   - 为 Style Anchor 增加来源标记（区分 `none`、`initial_preset`、`book_chapter_1`、`author_prose`、`fingerprint`）。
   - 新增 `extractBookChapterStyleAnchorExcerpt()`：从第 1 章正文中确定性抽取约 500–800 字高水准片段（优先按段落边界截取、不切半句；避开系统框、纯水字数段及命中 AI 信号的段落）。
2. `apps/desktop/src/renderer/src/utils/bookAgentsMd.ts`（及 `bookAgentsMd.test.ts`）
   - `BookStyleAnchorKind` 增加 `book_chapter`。
   - 新增 `saveDerivedBookStyleAnchor()`，复用 `mergeBookAgentsMd()` 与 `upsertStyleAnchorInAgentsMd()` 走 Core 原子写入，**仅在同时满足以下条件时触发**：
     - 第 1 章正文已实际接受并落盘；
     - 已通过最终 `auditProseAiSignals()` 机检；
     - 当前没有用户自定义 Style Anchor；
     - 当前锚点来源为 `none` 或 `initial_preset`。
3. 落盘后触发接线：
   - `apps/desktop/src/renderer/src/composables/useProposalCoordinator.ts`（短篇正文提案接受后触发首章检查）
   - `apps/desktop/src/renderer/src/composables/useLongWorkspaceProposals.ts`（长篇第 1 章正文提案接受后触发首章检查）
   - `apps/desktop/src/renderer/src/composables/webnovelPolishExecution.ts`（复用已有保存流程，不把自动自举暴露为普通手动覆盖按钮）
4. 第 2 章起运行时加载：
   - `packages/pi-runtime-adapter/src/writer-style-exemplar.ts`：拆分“用户样章加载”与“无剧情对照加载”；当无用户显式样章覆盖且当前处于第 2 章及以后时，优先读取本书 `book_chapter_1` Style Anchor（高于通用模板，只作表达风格、不作剧情事实）。
   - `packages/pi-runtime-adapter/src/drafting-context-prefetch.ts`：第 2 章起自动预取本书自举锚点 + 无剧情微对照，不读取外部题材剧情样章。
5. 文档同步（如准备进入打包发布）：
   - 按 `AGENTS.md` 约定在 `MIGRATION_PLAN.md` 登记本轮改造，并在 `docs/网文创作团队与技能包.md` 补充语剧分离与自举锚点说明；若即将打包，同步更新 `docs/migration/web-migration-checklist.md`。

### 3. Phase 3 验收命令

```bash
pnpm exec vitest run \
  packages/contracts/src/writing-context-anchors.test.ts \
  packages/pi-runtime-adapter/src/writer-style-exemplar.test.ts \
  packages/pi-runtime-adapter/src/workspace-selected-skills.test.ts \
  apps/desktop/src/renderer/src/utils/bookAgentsMd.test.ts

pnpm exec tsc --noEmit -p packages/contracts/tsconfig.json
pnpm exec tsc --noEmit -p packages/pi-runtime-adapter/tsconfig.json
pnpm exec vue-tsc --noEmit -p apps/desktop/tsconfig.web.json
```

必须验证：第 1 章未接受/未过机检不写入；500–800 字按段落边界截取且避开系统框；用户自定义 Anchor 永不被第 1 章覆盖；第 2 章起自动命中本书第 1 章自举锚点。

## 执行记录（2026-12-09）

- 基线：main 领先 origin/main 6 个提交；根目录和桌面 package.json 的原有版本改动保留。本轮不打包、不发布、不修改云端配置。
- 复用：已有 Zod、Pi Agent/lifecycle、段落机检、团队成果回收、Core 提案及 AGENTS.md 合并机制；不新增依赖。官方资料检索返回 HTTP 403，以锁定依赖的本地 API 为实施依据。
- Phase 1：178 项指定测试通过；Contracts/Adapter tsc 与 Vue vue-tsc 通过；独立只读复核通过。局部修订仅接受已审查等义词表内的表层替换，未知语义改写、无法恢复分段的历史成果和无法保持结构的几何告警失败关闭。作者仍须审阅提案；不会自动保存正文。
- 回滚：按本轮任务涉及文件的差异逐项撤销；不得重置整个工作树或覆盖原有版本改动。主观文风和连续阅读效果保留作者体验验收。
- Phase 2：365 项指定测试通过；三项类型检查、suite-validation 与 Renderer 边界检查通过；独立复核通过。角色隔离同时覆盖运行时历史、压缩恢复、工具结果与旧式未标记 Anchor；云端仅修改维护源文件，未发布。

### 最终验收与交付记录

| 阶段 | 指定 Vitest | 类型 / 其他检查 | 独立只读复核 |
| --- | --- | --- | --- |
| Phase 1 | 8 文件、178 项通过 | Contracts/Adapter tsc、Vue vue-tsc 通过 | 通过 |
| Phase 2 | 最终回归 12 文件、378 项通过（含 Phase 3 新增锚点回归） | suite-validation、Contracts/Adapter tsc、Vue vue-tsc 通过 | 通过 |
| Phase 3 | 4 文件、64 项通过 | Contracts/Adapter tsc、Vue vue-tsc；另加 Core CAS 2 文件、20 项通过 | 通过 |

- 定向 ESLint、Renderer 边界及 git diff --check 通过。pnpm 命令增加 `--config.verify-deps-before-run=false` 使用现有已安装依赖，未重装依赖。
- 旧未标记来源的样章/Anchor 一律按作者内容保护，不自动自举替换；新初始预设以来源标记和原文版本检测识别。人工手感和连读未由自动测试替代。本轮没有真实模型计费调用、桌面启动或云端发布。
- 并行团队/UI 调整的文件保留，不计入下面清单。`applyCreateBookWebnovelSetup.ts` / 对应测试及迁移账本存在双方改动；本轮仅增加初始锚点来源与调整对应断言，不覆盖并行功能。

### 本轮文件清单（相对仓库根目录）

- `MIGRATION_PLAN.md`
- `apps/desktop/src/main/services/maomaoCloudWebnovelPackages.test.ts`
- `apps/desktop/src/renderer/src/composables/applyCreateBookWebnovelSetup.test.ts`
- `apps/desktop/src/renderer/src/composables/applyCreateBookWebnovelSetup.ts`
- `apps/desktop/src/renderer/src/composables/useLazyLongWorkspaceProposals.ts`
- `apps/desktop/src/renderer/src/composables/useLongWorkspaceProposals.ts`
- `apps/desktop/src/renderer/src/composables/useProposalCoordinator.ts`
- `apps/desktop/src/renderer/src/composables/webnovelPolishExecution.ts`
- `apps/desktop/src/renderer/src/utils/bookAgentsMd.test.ts`
- `apps/desktop/src/renderer/src/utils/bookAgentsMd.ts`
- `apps/desktop/src/renderer/src/utils/derivedBookStyleAnchor.ts`
- `apps/desktop/src/renderer/src/utils/webnovelOnboardingPrompts.ts`
- `apps/desktop/src/renderer/src/utils/webnovelWorkflowHubText.ts`
- `apps/desktop/src/utilities/folder-catalog-store.ts`
- `apps/desktop/src/utilities/folder-catalog-store/writing-context.ts`
- `apps/desktop/src/utilities/folder-catalog-writing-context.test.ts`
- `apps/desktop/src/utilities/long-project-store.creation-and-migration.test.ts`
- `apps/desktop/src/utilities/long-project-store.ts`
- `apps/desktop/src/utilities/long-project-store/documents.ts`
- `apps/desktop/src/utilities/long-workspace-service.ts`
- `docs/anti-ai-webnovel-refactor-plan.md`
- `docs/migration/web-migration-checklist.md`
- `packages/contracts/package.json`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/long-workspace-api.ts`
- `packages/contracts/src/long-workspace/ids.ts`
- `packages/contracts/src/prose-local-polish.ts`
- `packages/contracts/src/prose-quality/anti-ai-mode.ts`
- `packages/contracts/src/prose-quality/prose-ai-patterns.ts`
- `packages/contracts/src/prose-quality/prose-ai-receipt.ts`
- `packages/contracts/src/prose-quality/prose-ai-shape-signals.ts`
- `packages/contracts/src/prose-quality/prose-ai-signals.ts`
- `packages/contracts/src/prose-quality/prose-genre-tier.ts`
- `packages/contracts/src/prose-quality/prose-geometry.ts`
- `packages/contracts/src/prose-quality/prose-paragraphs.ts`
- `packages/contracts/src/renderer.ts`
- `packages/contracts/src/writing-context-anchors.test.ts`
- `packages/contracts/src/writing-context-anchors.ts`
- `packages/contracts/src/writing-context-style-excerpt.ts`
- `packages/contracts/src/writing-context.ts`
- `packages/pi-runtime-adapter/src/anti-ai-mode.ts`
- `packages/pi-runtime-adapter/src/chapter-card-policy.test.ts`
- `packages/pi-runtime-adapter/src/chapter-card-policy.ts`
- `packages/pi-runtime-adapter/src/drafting-context-prefetch.ts`
- `packages/pi-runtime-adapter/src/long-agent-tools/schemas.ts`
- `packages/pi-runtime-adapter/src/long-agent-tools/tool-create.ts`
- `packages/pi-runtime-adapter/src/long-agent-tools/tool-edit.ts`
- `packages/pi-runtime-adapter/src/long-subagent-requirements.ts`
- `packages/pi-runtime-adapter/src/material-query-runtime.ts`
- `packages/pi-runtime-adapter/src/prompts-long-rules.ts`
- `packages/pi-runtime-adapter/src/prompts-writing-rules.ts`
- `packages/pi-runtime-adapter/src/prose-ai-patterns.ts`
- `packages/pi-runtime-adapter/src/prose-ai-receipt.ts`
- `packages/pi-runtime-adapter/src/prose-ai-shape-signals.ts`
- `packages/pi-runtime-adapter/src/prose-ai-signals.ts`
- `packages/pi-runtime-adapter/src/prose-genre-tier.ts`
- `packages/pi-runtime-adapter/src/prose-geometry.ts`
- `packages/pi-runtime-adapter/src/prose-local-polish-constraints.ts`
- `packages/pi-runtime-adapter/src/prose-local-polish-runner.test.ts`
- `packages/pi-runtime-adapter/src/prose-local-polish-runner.ts`
- `packages/pi-runtime-adapter/src/prose-local-polish.test.ts`
- `packages/pi-runtime-adapter/src/prose-local-polish.ts`
- `packages/pi-runtime-adapter/src/prose-paragraphs.ts`
- `packages/pi-runtime-adapter/src/run-tools.ts`
- `packages/pi-runtime-adapter/src/short-agent-tools/draft-section-creation.ts`
- `packages/pi-runtime-adapter/src/short-agent-tools/unified-create-tool.ts`
- `packages/pi-runtime-adapter/src/short-agent-tools/unified-edit-tool.ts`
- `packages/pi-runtime-adapter/src/short-agent-tools/unified-proposal.ts`
- `packages/pi-runtime-adapter/src/subagent-child.ts`
- `packages/pi-runtime-adapter/src/subagent-lifecycle.ts`
- `packages/pi-runtime-adapter/src/subagent-mode.ts`
- `packages/pi-runtime-adapter/src/subagent-runtime.test.ts`
- `packages/pi-runtime-adapter/src/subagent-runtime.ts`
- `packages/pi-runtime-adapter/src/subagent-task-plan.ts`
- `packages/pi-runtime-adapter/src/subagent-types.ts`
- `packages/pi-runtime-adapter/src/subagent-workspace-handoff.test-support.ts`
- `packages/pi-runtime-adapter/src/team-dispatch-guard.ts`
- `packages/pi-runtime-adapter/src/team-output-policy.ts`
- `packages/pi-runtime-adapter/src/team-result-resolve.ts`
- `packages/pi-runtime-adapter/src/team-result-store.ts`
- `packages/pi-runtime-adapter/src/team-results-runtime.test.ts`
- `packages/pi-runtime-adapter/src/workspace-run-plan.ts`
- `packages/pi-runtime-adapter/src/workspace-selected-skills.test.ts`
- `packages/pi-runtime-adapter/src/workspace-selected-skills.ts`
- `packages/pi-runtime-adapter/src/workspace-skill-references.test.ts`
- `packages/pi-runtime-adapter/src/workspace-skill-references.ts`
- `packages/pi-runtime-adapter/src/writer-style-exemplar.test.ts`
- `packages/pi-runtime-adapter/src/writer-style-exemplar.ts`
- `packages/pi-runtime-adapter/src/writing-context-policy.test.ts`
- `packages/pi-runtime-adapter/src/writing-context-policy.ts`
- `packages/pi-runtime-adapter/src/writing-context-tools.ts`
- `packages/pi-runtime-adapter/src/writing-subagent-context.ts`
- `packages/pi-runtime-adapter/src/writing-workflow-fastpath.test.ts`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/SKILL.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/references/anti-ai-contrastive-examples.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/skill.publish.json`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/agent-team.json`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/references/room-contract.md`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/SKILL.md`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/references/anti-ai-contrastive-examples-short.md`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/skill.publish.json`
