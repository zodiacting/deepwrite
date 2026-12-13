# 去 AI 味 + 防剧情同质化：单智能体阶段改造与验收记录

> 2026-12-11 正文白话与样章隔离（本地源码，未发布）：长短篇正文首写、续写、重写默认用日常话讲清人物的念头、接话和因果，保留作者要求与本书人物差异。复用写前必读和现有分区，参考 [Gemini 提示设计](https://ai.google.dev/gemini-api/docs/prompting-strategies)。正文请求的作品规则和目录排序去掉样章，仅在工艺后单独提供真实片段；仍校验所选云端入口，默认不注入长篇市场、节奏和短篇结构手册，保留匹配的正文题材方法。无新模型调用、依赖、作品写入或自动二次润色。回滚仅撤本轮运行时增量。快照只验证输入；人工验收用同章卡、同样章、同模型整章对读，标记看不出谁在说话、需要回读的因果、人物口吻趋同、外书设定或换名桥段；有借剧情或读不顺的地方就不通过。

> 2026-12-11 后续实测：作者授权的完整云端同步已完成，10 包/135 文件认证回读一致，5 包追加版本；最新 Main PID 2078 已启动，两轮真实 Gemini 调用完成，初始真实片段与手选章节替换生效。首轮候选仍有事实漂移、律法幻觉、限知越界和套语，文学质量未达标。未改《穿宋》原稿、未发行安装器。详见 [本次最终验收](../MIGRATION_PLAN.md) 和 [完整实测交付](../../网文创作云端交付-20261211-真实文风锚点/实测说明.md)；此前“未发布/未重启”属于开发阶段记录。

> 当前以文末「2026-12-10 正文质量回归恢复」为准。旧配额、强制动作化与默认自动润色不再作为写稿要求；早期 Phase 仅保留为迁移历史。

> 2026-12-11 真实文风锚点任务契约：开书提供带书名、作者、章节出处的真实连续正文；复用固定云端正文来源鉴权与 AGENTS 标记块，独立于用户技能选择，只向界面投影选中的单个片段，Core CAS 保存，不增加依赖或离线缓存。写正文前必须实际读取，缺失/损坏/读取失败则停止；用户手选章节优先，不自动提升首章。不改既有正文或创作轨道、不部署云端或发布客户端。样本取自作者本地提供的十本小说；无匹配时要求真实样章或手选章节。官方 Electron/Zod 文档访问返回 403，沿用锁定版本和项目已有 API。验收以出处/哈希/真实加载、覆盖优先级、并发保护、失败门禁、定向回归/类型/边界为准；真实阅读效果留作者连读判断。回滚仅撤本任务增量，已保存片段仍兼容旧锚点块。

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
     - 数字/金额/日期/专名/引号/书名号/系统框/对白载体不增不减；单段字数允许原文的 60%–150%；保留段落结构和核心事实。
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

## Phase 3：人工选择单章或多章锚点（2026-12-09 修订）

目标：停止把 AI 首章自动升格为文风基准，降低续写自我强化。正文保存和提案验收不再写锚点；`saveDerivedBookStyleAnchor` 仅保留无写入的兼容返回。无人工选择时不生成章节锚点，已有手动/预设/旧版锚点不静默迁移。

### 实施契约与取舍

- 复用 Core AGENTS 写入、`expectedContent` 并发保护、现有章节读取、Vue 表单和 Zod，不新增依赖或 IPC。调研来源：[Vue 表单绑定](https://vuejs.org/guide/essentials/forms.html)、[Zod 对象校验](https://zod.dev/api)。独立存储锚点清单会引入双真相，故将选择元数据保存在既有风格块内。
- 长短篇正文编辑器顶部提供设为/取消锚点、章节多选、已选列表和清空。目录/小节页签显示风格锚点徽章。选择使用已保存正文，按书内真实章节 ID 和标题回读，不采用编辑器未保存文本。
- `book_chapters` 保存章节/小节 ID、正文文件 ID 和标题；摘要按章节均分既有 1,500 字预算，不截半句、不默默丢弃末章。单章缺失、无干净片段、超限或读取冲突时保持原锚点。
- S21 有限视角、S17 不强行升华说教仍为底线。S1/S3/S5/S8/S9 计数仅提示；保留具体套词证据，几何检查仅拦未空行或超过600字的极端未分段正文。同步修改共享内置提示、团队源和市场卡，避免旧规则回流。
- local-polish 从17组静态字符串替换改为事实 token 守恒；允许句式重排、连接词和口语改写，单段60%–150%。数字、引号原话、命名实体和可识别动作/道具受保护，两轮上限和提案接受机制不变。词法检查不能证明所有语义等价，作者仍需审阅差异。
- 本轮不发布云端技能、不打包、不调用真实模型改稿，不覆盖正在编辑的小说。云端正式生效需另行发布；正文质量、连读疲劳和是否想继续属于人工完整体验 Gate。
- 回滚：只撤销本轮文件差异，不重置已有工作树；新块仍是旧格式的标记段，清空/手动重设走原有入口，旧标记继续可读。

### 原文来源与注入边界

原仓库 0460d034 的 NOTICE 明确未接收原章；当前 samples 合集为结构抽象。随后在 `~/Downloads/小说前三章+高潮章节/` 找到2026-11-27的10部原文，含书名、作者和 book_id。选择《发配边关，罪妻开荒养出战神》（鎏漓）第003章两段和《天下道德倒退三百年，关我什么事》（星星子）第1章一段；后者公开页当前改名《我，最强毒士，女帝直呼活阎王》。片段共240字，保留原字词标点，仅去缩进，全文和片段 SHA-256 记录在两版 contrastive 卡中；正式脚本校验片段未被改写。仅03主笔预载，01/02/04与local-polish均不注入外部片段。禁止复用人名、道具、设定和剧情。

### 验收证据

结果见本文件后续实际验证记录。覆盖自动保存零写入、长短篇多选/取消/清空/错误保护、元数据往返、规则计数降级、样本哈希与角色隔离、局部重写及事实破坏拒收。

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


## 2026-12-09 本轮文件清单与验收记录

以下仅列本轮修改/新增；执行前已有的其他工作树变更未重置。正文规范源不会因为本地编辑而自动发布到云端。

### 交互入口

- 长篇：`LongWorkspaceEditor` 顶部的“章节风格锚点”栏；当前正文可设为/取消锚点，“选择 / 调整章节”展开多选，“清空锚点”移除当前风格块。目录和当前正文栏显示徽章。
- 短篇：`RightEditorPane` 顶部同一锚点栏；小节页签、目录与当前正文显示已选状态。
- 选择使用已保存正文；失效章节、无干净片段、读取不全、超限与CAS冲突均不覆盖既有锚点。选区文风锚点原入口继续可用，写入后同步更新章节徽章。

### 修改文件

- [`apps/desktop/src/renderer/src/components/BookChapterStyleAnchors.vue`](../apps/desktop/src/renderer/src/components/BookChapterStyleAnchors.vue)
- [`apps/desktop/src/renderer/src/components/BookChapterStyleAnchors.test.ts`](../apps/desktop/src/renderer/src/components/BookChapterStyleAnchors.test.ts)
- [`apps/desktop/src/renderer/src/components/RightEditorPane.vue`](../apps/desktop/src/renderer/src/components/RightEditorPane.vue)
- [`apps/desktop/src/renderer/src/components/LongWorkspaceEditor.vue`](../apps/desktop/src/renderer/src/components/LongWorkspaceEditor.vue)
- [`apps/desktop/src/renderer/src/components/TreeNodeItem.vue`](../apps/desktop/src/renderer/src/components/TreeNodeItem.vue)
- [`apps/desktop/src/renderer/src/composables/bookStyleAnchorState.ts`](../apps/desktop/src/renderer/src/composables/bookStyleAnchorState.ts)
- [`apps/desktop/src/renderer/src/composables/useLongWorkspaceProposals.ts`](../apps/desktop/src/renderer/src/composables/useLongWorkspaceProposals.ts)
- [`apps/desktop/src/renderer/src/composables/useProposalCoordinator.ts`](../apps/desktop/src/renderer/src/composables/useProposalCoordinator.ts)
- [`apps/desktop/src/renderer/src/utils/bookAgentsMd.ts`](../apps/desktop/src/renderer/src/utils/bookAgentsMd.ts)
- [`apps/desktop/src/renderer/src/utils/bookAgentsMd.test.ts`](../apps/desktop/src/renderer/src/utils/bookAgentsMd.test.ts)
- [`apps/desktop/src/renderer/src/utils/derivedBookStyleAnchor.ts`](../apps/desktop/src/renderer/src/utils/derivedBookStyleAnchor.ts)
- [`apps/desktop/src/renderer/src/utils/derivedBookStyleAnchor.test.ts`](../apps/desktop/src/renderer/src/utils/derivedBookStyleAnchor.test.ts)
- [`apps/desktop/src/renderer/src/i18n/messages/extras/en-US.ts`](../apps/desktop/src/renderer/src/i18n/messages/extras/en-US.ts)
- [`apps/desktop/src/renderer/src/i18n/messages/extras/zh-CN.ts`](../apps/desktop/src/renderer/src/i18n/messages/extras/zh-CN.ts)
- [`apps/desktop/src/renderer/src/i18n/messages/workspace/zh-CN-novels.ts`](../apps/desktop/src/renderer/src/i18n/messages/workspace/zh-CN-novels.ts)
- [`apps/desktop/src/renderer/src/styles.css`](../apps/desktop/src/renderer/src/styles.css)
- [`packages/contracts/src/agent-prompts/webnovel-craft.ts`](../packages/contracts/src/agent-prompts/webnovel-craft.ts)
- [`packages/contracts/src/prose-quality/prose-ai-signals.ts`](../packages/contracts/src/prose-quality/prose-ai-signals.ts)
- [`packages/contracts/src/prose-quality/prose-geometry.ts`](../packages/contracts/src/prose-quality/prose-geometry.ts)
- [`packages/contracts/src/writing-context-anchors.test.ts`](../packages/contracts/src/writing-context-anchors.test.ts)
- [`packages/contracts/src/writing-context-anchors.ts`](../packages/contracts/src/writing-context-anchors.ts)
- [`packages/contracts/src/writing-context-style-excerpt.ts`](../packages/contracts/src/writing-context-style-excerpt.ts)
- [`packages/pi-runtime-adapter/src/prose-ai-signals.rules.test.ts`](../packages/pi-runtime-adapter/src/prose-ai-signals.rules.test.ts)
- [`packages/pi-runtime-adapter/src/prose-ai-signals.test.ts`](../packages/pi-runtime-adapter/src/prose-ai-signals.test.ts)
- [`packages/pi-runtime-adapter/src/prose-local-polish-constraints.ts`](../packages/pi-runtime-adapter/src/prose-local-polish-constraints.ts)
- [`packages/pi-runtime-adapter/src/prose-local-polish-runner.test.ts`](../packages/pi-runtime-adapter/src/prose-local-polish-runner.test.ts)
- [`packages/pi-runtime-adapter/src/prose-local-polish-runner.ts`](../packages/pi-runtime-adapter/src/prose-local-polish-runner.ts)
- [`packages/pi-runtime-adapter/src/prose-local-polish.test.ts`](../packages/pi-runtime-adapter/src/prose-local-polish.test.ts)
- [`packages/pi-runtime-adapter/src/prose-local-polish.ts`](../packages/pi-runtime-adapter/src/prose-local-polish.ts)
- [`packages/pi-runtime-adapter/src/writer-style-exemplar.test.ts`](../packages/pi-runtime-adapter/src/writer-style-exemplar.test.ts)
- [`packages/pi-runtime-adapter/src/writer-style-exemplar.ts`](../packages/pi-runtime-adapter/src/writer-style-exemplar.ts)
- [`packages/pi-runtime-adapter/src/writing-context-policy.test.ts`](../packages/pi-runtime-adapter/src/writing-context-policy.test.ts)
- [`packages/pi-runtime-adapter/src/writing-context-policy.ts`](../packages/pi-runtime-adapter/src/writing-context-policy.ts)
- [`packages/pi-runtime-adapter/src/writing-workflow-fastpath.test.ts`](../packages/pi-runtime-adapter/src/writing-workflow-fastpath.test.ts)
- [`resources/cloud-writing/webnovel-long/maomao-webnovel-long-market/references/golden-three-chapters.md`](../resources/cloud-writing/webnovel-long/maomao-webnovel-long-market/references/golden-three-chapters.md)
- [`resources/cloud-writing/webnovel-long/maomao-webnovel-long-market/references/platform-fanqie.md`](../resources/cloud-writing/webnovel-long/maomao-webnovel-long-market/references/platform-fanqie.md)
- [`resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/references/anti-ai-contrastive-examples.md`](../resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/references/anti-ai-contrastive-examples.md)
- [`resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/references/anti-ai-review.md`](../resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/references/anti-ai-review.md)
- [`resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/references/anti-ai-slop.md`](../resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/references/anti-ai-slop.md)
- [`resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/SKILL.md`](../resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/SKILL.md)
- [`resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/agent-team.json`](../resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/agent-team.json)
- [`resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/references/anti-ai-contrastive-examples-short.md`](../resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/references/anti-ai-contrastive-examples-short.md)
- [`resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/references/anti-ai-review-short.md`](../resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/references/anti-ai-review-short.md)
- [`resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/references/anti-ai-slop-short.md`](../resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/references/anti-ai-slop-short.md)
- [`resources/cloud-writing/webnovel-short/maomao-webnovel-short-team/SKILL.md`](../resources/cloud-writing/webnovel-short/maomao-webnovel-short-team/SKILL.md)
- [`resources/cloud-writing/webnovel-short/maomao-webnovel-short-team/agent-team.json`](../resources/cloud-writing/webnovel-short/maomao-webnovel-short-team/agent-team.json)
- [`tools/cloud-writing-suite-validation.d.mts`](../tools/cloud-writing-suite-validation.d.mts)
- [`tools/cloud-writing-suite-validation.mjs`](../tools/cloud-writing-suite-validation.mjs)
- [`tools/cloud-writing-prose-guidance.test.mjs`](../tools/cloud-writing-prose-guidance.test.mjs)
- [`docs/anti-ai-webnovel-refactor-plan.md`](anti-ai-webnovel-refactor-plan.md)
- [`docs/网文创作团队与技能包.md`](网文创作团队与技能包.md)
- [`docs/migration/web-migration-checklist.md`](migration/web-migration-checklist.md)
- [`MIGRATION_PLAN.md`](../MIGRATION_PLAN.md)
- [`apps/desktop/src/renderer/src/utils/webnovelWorkflowHubText.ts`](../apps/desktop/src/renderer/src/utils/webnovelWorkflowHubText.ts)

### 实际验证（最终状态续记）

- 定向回归：最终汇总运行覆盖20个文件；包含新增的旧锚点清空与AGENTS并发修改拒绝测试，测试数量与最终结果见下方。
- `pnpm lint`：ESLint、Renderer边界、模板i18n均通过。
- `node tools/check-i18n.mjs`：通过；语义键与参数一致性也包含在定向i18n测试中，顺带修正既有导出成功提示的`format`参数不一致。
- `node tools/cloud-writing-suite-validation.mjs`：实际遍历3个网文套件、8个包，通过；旧脚本此前只导出函数，现支持直接执行并校验分层规范与真人短摘录哈希。短剧包不属于该网文校验器，未改变其校验政策。
- `git diff --check`：通过。最终类型、格式与全仓测试结果随后追加。
- 保留现有`thinkingLevel: off`，采用更明确的事实核对和局部重排指令；本轮未引入供应商相关思考档位配置，也未发起真实模型调用。
- 人工Gate：未声称真人连续写作、暗色主题实机或阅读节奏已验收；词法token守恒不能证明完整语义等价，仍由现有提案差异审阅防止未识别事实变化。


### 全仓运行的实际边界

`pnpm test` 已实际启动，约9分钟后因多处失败且仍在持续执行而停止（SIGINT，退出130）；不是全量通过。运行日志保存在 `/tmp/deepwrite-all-tests.log`。失败涉及现有 `App.agent-team.test.ts`、`app-architecture.test.ts`、`decompositionWorkspaceBridge.test.ts`、`long-book-transformation/service.test.ts`、`drafting-long-state.test.ts`、`conversationPersistence.test.ts` 等范围。部分旧规则断言和i18n参数不一致已在本轮相关回归中修复，其余不扩大为全仓修复任务。不能仅凭失败文件名断言所有问题的根因均在本轮之前；未运行一个干净基线去做完整归因。

`pnpm typecheck` 最终完整命令退出0（Renderer、Main、contracts、shared、pi-runtime-adapter五项均通过）；最后的UI同步调整另跑Renderer类型检查。`pnpm lint`退出0；标准i18n脚本及3套件8包校验通过。只格式化本轮文件，未覆盖用户原有其他变更。


### 最终交付结果

- 定向 Vitest：**20文件 / 466测试通过，退出0**，结果 `/tmp/deepwrite-delivery-tests.log`。
- `pnpm typecheck` 完整五项通过，退出0；最后UI改动的Renderer复核也通过，结果 `/tmp/deepwrite-typecheck-final2.log` 与 `/tmp/deepwrite-renderer-final2.log`。
- 最终 `pnpm lint`（ESLint、Renderer边界、i18n）、本轮文件Prettier检查、`git diff --check` 通过。结果 `/tmp/deepwrite-delivery-lint.log` 与 `/tmp/deepwrite-delivery-format.log`。
- 网文校验：3套件 / 8包通过；来源卡片最后补入公开章页链接后再执行校验。
- 三处原文使用仓库既有`parseChapterPage`解码当前公开章页后**逐字匹配**，不是仅核对书名：农门作品第003章两个片段、历史作品第一章一个片段。公开核验结果 `/tmp/deepwrite-public-excerpts-verification.json`。
- 全仓`pnpm test`不能报告通过：因已有多处失败且持续运行，约9分钟时停止，退出130。没有运行干净基线证明每个失败的来源，也没有修改无关功能来掩盖失败。按本任务允许的定向Vitest范围完成验收。
- 未提交Git、未打包、未发布云端技能、未改写作者小说正文；实际文学效果和连续操作体验保留人工Gate。


## 2026-12-09 六类残留复查（本轮扫描基线）

任务契约：只增量修复单智能体阶段约束、正文上下文与旧首章锚点提示，保留已有未提交改动、存储 ID、云端鉴权和提案审批；不发布，不静默重写旧书。客观验收用技能校验、i18n、Vitest、类型与 lint；连续写作手感由作者体验判断。回滚只撤回本轮增量，不 reset 工作树。

选型：复用 writingContextRole、现有工具规则、Core 锚点 CAS 写入、Vue computed 与既有测试，不新增依赖或数据格式。Vue 官方 computed 文档已联网核对：https://vuejs.org/guide/essentials/computed.html；外部上下文工程资料访问返回 403，不作为已验证依据。

扫描前命中清单（行号为修改前；包含需语义甄别的来源说明、协议 ID 与剧情样例，不能全文替换）：

| 技能文件 | 命中行 |
| --- | --- |
| `resources/cloud-writing/shortdrama/maomao-drama-market-radar/NOTICE.md` | 7 |
| `resources/cloud-writing/shortdrama/maomao-drama-quality-review/NOTICE.md` | 12 |
| `resources/cloud-writing/shortdrama/maomao-drama-quality-review/SKILL.md` | 22, 40, 52, 66, 73 |
| `resources/cloud-writing/shortdrama/maomao-drama-quality-review/references/acceptance-cases.md` | 75 |
| `resources/cloud-writing/shortdrama/maomao-drama-quality-review/references/review-repair.md` | 3, 11, 19 |
| `resources/cloud-writing/shortdrama/maomao-drama-screenplay/NOTICE.md` | 14 |
| `resources/cloud-writing/shortdrama/maomao-drama-screenplay/SKILL.md` | 52, 88 |
| `resources/cloud-writing/shortdrama/maomao-drama-screenplay/references/dialogue-craft.md` | 83, 149, 155 |
| `resources/cloud-writing/shortdrama/maomao-drama-screenplay/references/novel-to-screenplay.md` | 11 |
| `resources/cloud-writing/shortdrama/maomao-drama-story-design/NOTICE.md` | 14 |
| `resources/cloud-writing/shortdrama/maomao-drama-story-design/SKILL.md` | 68, 72, 75, 77 |
| `resources/cloud-writing/shortdrama/maomao-drama-story-design/references/adaptation-craft.md` | 3, 43 |
| `resources/cloud-writing/shortdrama/maomao-drama-story-design/references/episode-design.md` | 3, 28, 32, 34 |
| `resources/cloud-writing/shortdrama/maomao-drama-story-design/references/genre-cards/动作任务.md` | 12, 32 |
| `resources/cloud-writing/shortdrama/maomao-drama-story-design/references/genre-cards/古装权谋.md` | 28 |
| `resources/cloud-writing/shortdrama/maomao-drama-story-design/references/genre-cards/职场喜剧.md` | 28, 36 |
| `resources/cloud-writing/shortdrama/maomao-drama-story-design/references/genre-index.md` | 5 |
| `resources/cloud-writing/shortdrama/maomao-drama-story-design/references/stage-contract.md` | 5, 20 |
| `resources/cloud-writing/shortdrama/maomao-shortdrama-team/NOTICE.md` | 8, 12 |
| `resources/cloud-writing/shortdrama/maomao-shortdrama-team/SKILL.md` | 22, 38, 54, 68, 77 |
| `resources/cloud-writing/shortdrama/maomao-shortdrama-team/agent-team.json` | 19, 27, 28, 37, 46, 55, 64, 73, 82, 91, 100, 109, 118, 127, 136, 144, 145, 154, 162, 163 |
| `resources/cloud-writing/shortdrama/maomao-shortdrama-team/references/room-contract.md` | 1, 5, 17, 32 |
| `resources/cloud-writing/shortdrama/maomao-shortdrama-team/skill.publish.json` | 4, 5 |
| `resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/NOTICE.md` | 6 |
| `resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/SKILL.md` | 23 |
| `resources/cloud-writing/webnovel-short/maomao-webnovel-short-structure/references/genre-family-drama.md` | 11 |
| `resources/cloud-writing/webnovel-short/maomao-webnovel-short-structure/references/narrative-track-and-pov.md` | 31, 39 |
| `resources/cloud-writing/webnovel-short/maomao-webnovel-short-team/SKILL.md` | 8, 14, 30 |
| `resources/cloud-writing/webnovel-short/maomao-webnovel-short-team/agent-team.json` | 28, 46 |
| `resources/cloud-writing/webnovel-short/maomao-webnovel-short-team/references/room-contract.md` | 1, 7, 16, 40 |
| `resources/cloud-writing/webnovel-long/maomao-webnovel-long-market/references/genre-female-romance.md` | 44 |
| `resources/cloud-writing/webnovel-long/maomao-webnovel-long-market/references/genre-history-farming-era.md` | 37 |
| `resources/cloud-writing/webnovel-long/maomao-webnovel-long-market/references/genre-suspense-apocalypse.md` | 50 |
| `resources/cloud-writing/webnovel-long/maomao-webnovel-long-market/references/genre-urban-system.md` | 37 |
| `resources/cloud-writing/webnovel-long/maomao-webnovel-long-market/references/genre-wasteland-scifi-craft.md` | 60 |
| `resources/cloud-writing/webnovel-long/maomao-webnovel-long-market/references/genre-xuanhuan-xianxia.md` | 25 |
| `resources/cloud-writing/webnovel-long/maomao-webnovel-long-market/references/samples/long-market-samples.md` | 77, 218, 377, 401, 403, 404, 405, 414, 422, 423, 450, 563, 634, 642, 662, 664, 737, 801, 863 |
| `resources/cloud-writing/webnovel-long/maomao-webnovel-long-pacing/references/narrative-track-and-pov.md` | 37 |
| `resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/SKILL.md` | 24 |
| `resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/SKILL.md` | 8, 14, 30 |
| `resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/agent-team.json` | 19, 37, 46 |
| `resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/references/room-contract.md` | 1, 16, 45, 57, 84 |

运行时命中：prompts-writing-rules.ts 的 hasSubagents/spawn_subagent 和中英审稿只定位；prompts-writing.ts 传递 hasSubagents；prompts-long-rules.ts 中英约束不一致；prompts-long.ts 首轮人物 type_id 管理规则、后续轮世界观/人物目录无任务过滤。

前端命中：AgentTeamSettingsPanel 与 LongAgentTeamSettingsPanel 旧编辑器（活入口已移除），WebnovelOnboardingDialog 双语翻译的团队分工，webnovelOnboardingPrompts 的审稿不改写。useDualModelStageRouting 和 dualModelWorkflowPreferences 已为兼容 no-op；需验证旧配置不能改变当前模型。

旧锚点命中：bookAgentsMd 把 book_chapter_1 与手动 book_chapters 合并为 book_chapter；BookChapterStyleAnchors 和工作流面板缺少旧版提醒。derivedBookStyleAnchor 已停止自动保存，需补旧锚点替换/清除回归。


### 六类复查：修复与验收补充

- 技能资源：角色交接改为阶段上下文；审稿先定位、授权改稿后自行修订复核；仅审查时仍不擅自写入。保留真实剧情样例中的团队/工位、来源归属、历史协议 ID 和数据 schema。旧配置不恢复为活动团队。
- 双语运行时：移除 hasSubagents 推导的委派说明；长篇与短篇自检均允许授权修订；明确正文写作/润色且未要求结构改动时移除人物/世界观目录及管理说明，保留正文目录、字数要求、完整读取、当前章节定位、连续性和写入审批。结构修改请求与普通审查保留完整上下文。
- 前端：旧团队编辑器无写入/成员配置行为；移除开书死翻译；双模型兼容 no-op 及旧配置不能改变当前模型的回归通过。
- 旧锚点：book_chapter_1 单列 legacy_auto_chapter，编辑器和工作流总览显示“旧版自动首章锚点（建议重新手动选章）”。支持有空格的旧来源标记；不自动写入/迁移，手动替换或清除经原 CAS 写入；其他入口改锚点时同步消除旧提示。
- 来源完整性：短剧 adaptation-craft.md 的修改保留原始来源哈希，更新 adaptedSha256 和适配说明；ZIP 生成、解包、权限读取与共享正文规范回归通过。

定向检查：最终合并复跑 15 个测试文件、147 项全部通过，覆盖双语阶段分流、否定结构请求、旧锚点、前端退役配置及短剧/网文包加载。技能校验覆盖 4 套件、13 包，含兼容源；i18n 与 lint 通过。全量测试的最终结果另记下方，不能以定向通过代替全量通过。

修改前快照复现：使用扫描时复制的文件，在隔离临时目录复跑 App.general-settings、App.agent-team、drafting-context-prefetch、index.workspace-prompts、index.provider-streaming、maomaoCloudWritingPackages 六套件，复现 20 项失败（另 44 项通过）。其中旧短剧独立审稿断言已按当前阶段契约更新并复验通过；其余历史失败不得为通过而恢复旧架构。未将快照测试的全量运行或真实作者连续写作体验标为通过。

本轮相关文件（删除项为旧模板/样式；其余为增量修改，初始未提交工作保留）：

- `MIGRATION_PLAN.md`
- `apps/desktop/src/main/services/maomaoCloudWritingPackages.test.ts`
- `apps/desktop/src/renderer/src/components/AgentTeamSettingsPanel.css`
- `apps/desktop/src/renderer/src/components/AgentTeamSettingsPanel.template.html`
- `apps/desktop/src/renderer/src/components/AgentTeamSettingsPanel.test.ts`
- `apps/desktop/src/renderer/src/components/AgentTeamSettingsPanel.vue`
- `apps/desktop/src/renderer/src/components/BookChapterStyleAnchors.test.ts`
- `apps/desktop/src/renderer/src/components/BookChapterStyleAnchors.vue`
- `apps/desktop/src/renderer/src/components/LongAgentTeamSettingsPanel.css`
- `apps/desktop/src/renderer/src/components/LongAgentTeamSettingsPanel.template.html`
- `apps/desktop/src/renderer/src/components/LongAgentTeamSettingsPanel.vue`
- `apps/desktop/src/renderer/src/composables/bookStyleAnchorState.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/agentTeamSettingsPanel/en-US.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/agentTeamSettingsPanel/zh-CN.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/longAgentTeamSettingsPanel/en-US.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/longAgentTeamSettingsPanel/zh-CN.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/webnovelOnboardingDialog/en-US.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/webnovelOnboardingDialog/zh-CN.ts`
- `apps/desktop/src/renderer/src/i18n/messages/extras/en-US.ts`
- `apps/desktop/src/renderer/src/i18n/messages/extras/zh-CN.ts`
- `apps/desktop/src/renderer/src/utils/bookAgentsMd.test.ts`
- `apps/desktop/src/renderer/src/utils/bookAgentsMd.ts`
- `apps/desktop/src/renderer/src/utils/derivedBookStyleAnchor.test.ts`
- `apps/desktop/src/renderer/src/utils/webnovelOnboardingPrompts.ts`
- `apps/desktop/src/renderer/src/utils/webnovelWorkflowHubText.ts`
- `docs/anti-ai-webnovel-refactor-plan.md`
- `docs/migration/web-migration-checklist.md`
- `packages/contracts/src/writing-context-anchors.ts`
- `packages/pi-runtime-adapter/src/prompts-long-context.test.ts`
- `packages/pi-runtime-adapter/src/prompts-long-rules.ts`
- `packages/pi-runtime-adapter/src/prompts-long.ts`
- `packages/pi-runtime-adapter/src/prompts-system.ts`
- `packages/pi-runtime-adapter/src/prompts-writing-rules.ts`
- `packages/pi-runtime-adapter/src/prompts-writing.ts`
- `packages/pi-runtime-adapter/src/prompts.ts`
- `packages/pi-runtime-adapter/src/writing-context-policy.ts`
- `packages/pi-runtime-adapter/src/writing-workspace-directory.ts`
- `resources/cloud-writing/shortdrama/manifest.json`
- `resources/cloud-writing/shortdrama/maomao-drama-market-radar/NOTICE.md`
- `resources/cloud-writing/shortdrama/maomao-drama-market-radar/SKILL.md`
- `resources/cloud-writing/shortdrama/maomao-drama-quality-review/NOTICE.md`
- `resources/cloud-writing/shortdrama/maomao-drama-quality-review/SKILL.md`
- `resources/cloud-writing/shortdrama/maomao-drama-quality-review/references/acceptance-cases.md`
- `resources/cloud-writing/shortdrama/maomao-drama-screenplay/NOTICE.md`
- `resources/cloud-writing/shortdrama/maomao-drama-screenplay/SKILL.md`
- `resources/cloud-writing/shortdrama/maomao-drama-screenplay/references/examples/ch73-novel-to-screenplay.md`
- `resources/cloud-writing/shortdrama/maomao-drama-screenplay/references/novel-to-screenplay.md`
- `resources/cloud-writing/shortdrama/maomao-drama-story-design/NOTICE.md`
- `resources/cloud-writing/shortdrama/maomao-drama-story-design/SKILL.md`
- `resources/cloud-writing/shortdrama/maomao-drama-story-design/references/adaptation-craft.md`
- `resources/cloud-writing/shortdrama/maomao-drama-story-design/references/stage-contract.md`
- `resources/cloud-writing/shortdrama/maomao-shortdrama-team/NOTICE.md`
- `resources/cloud-writing/shortdrama/maomao-shortdrama-team/SKILL.md`
- `resources/cloud-writing/shortdrama/maomao-shortdrama-team/agent-team.json`
- `resources/cloud-writing/shortdrama/maomao-shortdrama-team/references/room-contract.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-pacing/SKILL.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-pacing/references/narrative-track-and-pov.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/SKILL.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/NOTICE.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/SKILL.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/agent-team.json`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/references/room-contract.md`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/NOTICE.md`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/SKILL.md`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-structure/references/narrative-track-and-pov.md`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-team/SKILL.md`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-team/agent-team.json`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-team/references/room-contract.md`
- `tools/cloud-writing-prose-guidance.test.mjs`
- `tools/cloud-writing-suite-validation.mjs`

### 修改前快照扩大复测：历史失败明细

35 个文件共 311 项：260 通过，51 失败。以下是 28 个含失败断言的文件；这是修改前快照证据，不代表最终版本尚存数量。

| 文件 | 失败数 | 失败用例 |
| --- | ---: | --- |
| `packages/contracts/src/long-workspace.test.ts` | 1 | ships a default AGENTS.md that explains the five long-form stages |
| `packages/pi-runtime-adapter/src/drafting-context-prefetch.test.ts` | 10 | preloads the active card and both chapter tails with exactly one index read；uses an index fallback when the active chapter is missing from the navigation；falls back to the first unwritten chapter when activeChapterCardId is unset, and honors explicit chapter hints；preloads bounded in-memory short/script tails (script=false)；preloads bounded in-memory short/script tails (script=true)；reads authoritative short/script tails through Core (script=false)；reads authoritative short/script tails through Core (script=true)；uses CJK-free English labels and enforces a hard cap even with large identifiers；refreshes the preview before every run without retaining an earlier system snapshot；drops mismatched Core replies and a tail whose version changed after probing |
| `packages/pi-runtime-adapter/src/drafting-long-state.integration.test.ts` | 1 | renders a bounded scene card through the Core bridge without granting full-read edit permission |
| `packages/pi-runtime-adapter/src/drafting-long-state.test.ts` | 2 | keeps base prefetch when workspace index throws；keeps base prefetch when workspace index minimal |
| `packages/pi-runtime-adapter/src/index.agent-context-and-tools.test.ts` | 1 | keeps short-form proposal tools available with legacy team definitions |
| `packages/pi-runtime-adapter/src/index.provider-model-routing.test.ts` | 1 | retains bounded long-form tools when legacy team definitions are supplied |
| `packages/pi-runtime-adapter/src/index.provider-streaming.test.ts` | 2 | includes the current work title and user request on each screenplay and short-story turn；keeps the first directory and refreshes the worldbuilding focus on later turns |
| `packages/pi-runtime-adapter/src/index.workspace-prompts.test.ts` | 2 | injects plot structure navigation and refreshes the plot position on every turn；injects design directories for the chapter writer and refreshes plot navigation later |
| `packages/pi-runtime-adapter/src/long-agent-tools.content-counts.test.ts` | 2 | reports each document for 'chapter_card' undefined；counts consecutive full writes, replacements and clears of 'chapter_one' 'card' |
| `packages/pi-runtime-adapter/src/long-agent-tools.creation-handoff.test.ts` | 2 | shares new 'chapter_card' with an already-running reader；shares secondary empty character and chapter documents without querying absent Core files |
| `packages/pi-runtime-adapter/src/long-agent-tools.mutations.test.ts` | 1 | carries initial content for every Markdown-backed create kind |
| `packages/pi-runtime-adapter/src/long-subagent-context.test.ts` | 2 | passes rules and a preceding member's new chapter to a standard member；passes rules and a preceding member's new chapter to a pure-read member |
| `packages/pi-runtime-adapter/src/run-lifecycle.cancellation.test.ts` | 1 | stops initialization while a child context query is unresponsive |
| `apps/desktop/src/utilities/agent-gemini-tool-schema.integration.test.ts` | 3 | sends portable tool schemas from the short App workflow and completes its turn；sends portable tool schemas from the script App workflow and completes its turn；reads the directory and then the selected section through the official Gemini OpenAI route |
| `apps/desktop/src/utilities/agent-long-team.integration.test.ts` | 1 | refreshes actual tools in an existing conversation and completes a delegated task with a saved legacy prompt |
| `apps/desktop/src/renderer/src/App.agent-team.test.ts` | 4 | opens agent-team management through the feature-host boundary；keeps agent-team persistence in the settings coordinator；retains controller state without retaining inactive feature DOM；loads and saves all workspace team settings through one catalog |
| `apps/desktop/src/renderer/src/App.general-settings.test.ts` | 1 | persists and applies the selected creative-workspace pane layout |
| `apps/desktop/src/renderer/src/App.library-agent.test.ts` | 1 | routes selected libraries into a bounded management context |
| `apps/desktop/src/renderer/src/App.performance.test.ts` | 2 | keeps the workspace shell below its orchestration budget；keeps high-frequency conversation refs below the three-pane boundary |
| `apps/desktop/src/main/ipc/session-prompt-ownership.test.ts` | 1 | passes Main's delivery preferences into the private Agent prompt |
| `apps/desktop/src/main/services/maomaoCloudWritingPackages.test.ts` | 1 | roundtrips every delivered ZIP through the real authorized runtime format |
| `apps/desktop/src/utilities/long-book-transformation/service.test.ts` | 1 | rejects late submissions after stop and refuses writes after the source fingerprint changes |
| `apps/desktop/src/renderer/src/components/AgentActivityFloatPanel.test.ts` | 1 | injects one workspace-level coordinator without changing IPC |
| `apps/desktop/src/renderer/src/utils/conversationPersistence.test.ts` | 1 | copies missing model selection and fills absent run-preference scopes |
| `apps/desktop/src/renderer/src/composables/decompositionWorkspaceBridge.test.ts` | 2 | 成果引用打开实际长篇文档或素材条目，目标入口打开所属作品；素材分组不存在或没有可打开的成员时提示，不选择目录或缺失素材库 |
| `apps/desktop/src/renderer/src/extras/analysis-ui/localization.test.ts` | 1 | localizes the commercial preset and preserves edited metadata |
| `apps/desktop/src/renderer/src/extras/revision-analysis/RevisionResultPanel.book-rules.test.ts` | 2 | defaults to the active book, distinguishes equal IDs by workspace type, and permits an empty description；falls back to the first book and disables saving for no books, empty title/body, or a pending save |
| `apps/desktop/src/renderer/src/extras/long-book-decomposition/engine-quota.test.ts` | 1 | 额度耗尽不等待卡住的任务读取，显示继续且丢弃迟到的运行快照 |

补充复扫又清理 6 处发布描述、参考卡标题与 JSON 深层提示中的派工/退回用语；新增防回流规则。最终对执行资源搜索总编、主笔、审稿编辑、团队成员、跨岗、派发、派工、退回局部修改、不代写、不自行改写、只标明、工位编号、spawn_subagent、你运行在pure-read，零命中（NOTICE 历史来源说明不作为执行指令）。

补充修改：`resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/skill.publish.json`。

### 正文阶段减负量化

直接调用当前规则渲染器测量字符数（非 token，也不代表文风质量提升；未计入另行省去的人物/世界观目录）：

| 语言 | 长篇完整 → 正文 | 短篇完整 → 正文 |
| --- | --- | --- |
| zh-CN | 3,632 → 2,637（−27%） | 2,524 → 1,808（−28%） |
| en-US | 8,800 → 6,288（−29%） | 6,293 → 4,422（−30%） |

长篇使用相同的 read/edit/create/load_skill/ask_user_question 工具名单；短篇使用相同条目式人物结构，仅切换 proseOnly。依旧保留正文读写、审批、定位和必要连续性约束。

### 完整测试结果与后续定向修正

`MAOMAOXIEZUO_TEST_MAX_WORKERS=4 pnpm test --reporter=json --outputFile=/tmp/deepwrite-full-final.json` 完整执行完毕：1,208 个文件，8,129 项测试，8,072 通过、56 失败、1 跳过，退出码 1。不能报告全量绿灯。该轮包含完整串行磁盘和规模项目。

50 项失败在修改前快照已复现；另两项为正文减负后仍要求完整目录/结构规则的断言，随后已更新为正文目录、正文读写与审批保留的验收，并定向通过。补齐默认长篇中英文档案的目录按需说明，避免它仍声称所有目录必已加载。剩余 4 项 I/O/超时失败另做单 worker 复测，下方记录结果。

补充修改文件：`packages/contracts/src/agent-prompts/long.ts`、`packages/pi-runtime-adapter/src/index.short-script-prompts.test.ts`、`packages/pi-runtime-adapter/src/index.workspace-prompts.test.ts`。提示词复测 14 项中 12 通过，剩余两项是修改前已复现的运行消息上下文断言。

完整测试失败清单（保留当时结果，不将后续修正倒写为原轮通过）：

| 文件 | 失败数 | 用例与归因 |
| --- | ---: | --- |
| `packages/contracts/src/long-workspace.test.ts` | 1 | ships a default AGENTS.md that explains the five long-form stages（修改前复现） |
| `packages/pi-runtime-adapter/src/drafting-context-prefetch.test.ts` | 10 | preloads the active card and both chapter tails with exactly one index read（修改前复现）；uses an index fallback when the active chapter is missing from the navigation（修改前复现）；falls back to the first unwritten chapter when activeChapterCardId is unset, and honors explicit chapter hints（修改前复现）；preloads bounded in-memory short/script tails (script=false)（修改前复现）；preloads bounded in-memory short/script tails (script=true)（修改前复现）；reads authoritative short/script tails through Core (script=false)（修改前复现）；reads authoritative short/script tails through Core (script=true)（修改前复现）；uses CJK-free English labels and enforces a hard cap even with large identifiers（修改前复现）；refreshes the preview before every run without retaining an earlier system snapshot（修改前复现）；drops mismatched Core replies and a tail whose version changed after probing（修改前复现） |
| `packages/pi-runtime-adapter/src/drafting-long-state.integration.test.ts` | 1 | renders a bounded scene card through the Core bridge without granting full-read edit permission（修改前复现） |
| `packages/pi-runtime-adapter/src/drafting-long-state.test.ts` | 2 | keeps base prefetch when workspace index throws（修改前复现）；keeps base prefetch when workspace index minimal（修改前复现） |
| `packages/pi-runtime-adapter/src/index.agent-context-and-tools.test.ts` | 1 | keeps short-form proposal tools available with legacy team definitions（修改前复现） |
| `packages/pi-runtime-adapter/src/index.provider-model-routing.test.ts` | 1 | retains bounded long-form tools when legacy team definitions are supplied（修改前复现） |
| `packages/pi-runtime-adapter/src/index.provider-streaming.test.ts` | 2 | includes the current work title and user request on each screenplay and short-story turn（修改前复现）；keeps the first directory and refreshes the worldbuilding focus on later turns（修改前复现） |
| `packages/pi-runtime-adapter/src/index.short-script-prompts.test.ts` | 1 | injects immutable screenplay rules only for script workspace runs（本轮后续修正通过） |
| `packages/pi-runtime-adapter/src/index.workspace-prompts.test.ts` | 3 | keeps the long chapter-writer runtime boundary limited to novel body（本轮后续修正通过）；injects plot structure navigation and refreshes the plot position on every turn（修改前复现）；injects design directories for the chapter writer and refreshes plot navigation later（修改前复现） |
| `packages/pi-runtime-adapter/src/long-agent-tools.content-counts.test.ts` | 2 | reports each document for 'chapter_card' undefined（修改前复现）；counts consecutive full writes, replacements and clears of 'chapter_one' 'card'（修改前复现） |
| `packages/pi-runtime-adapter/src/long-agent-tools.creation-handoff.test.ts` | 2 | shares new 'chapter_card' with an already-running reader（修改前复现）；shares secondary empty character and chapter documents without querying absent Core files（修改前复现） |
| `packages/pi-runtime-adapter/src/long-agent-tools.mutations.test.ts` | 1 | carries initial content for every Markdown-backed create kind（修改前复现） |
| `packages/pi-runtime-adapter/src/long-subagent-context.test.ts` | 2 | passes rules and a preceding member's new chapter to a standard member（修改前复现）；passes rules and a preceding member's new chapter to a pure-read member（修改前复现） |
| `packages/pi-runtime-adapter/src/run-lifecycle.cancellation.test.ts` | 1 | stops initialization while a child context query is unresponsive（修改前复现） |
| `apps/desktop/src/utilities/agent-gemini-tool-schema.integration.test.ts` | 3 | sends portable tool schemas from the short App workflow and completes its turn（修改前复现）；sends portable tool schemas from the script App workflow and completes its turn（修改前复现）；reads the directory and then the selected section through the official Gemini OpenAI route（修改前复现） |
| `apps/desktop/src/utilities/agent-long-team.integration.test.ts` | 1 | refreshes actual tools in an existing conversation and completes a delegated task with a saved legacy prompt（修改前复现） |
| `apps/desktop/src/utilities/script-adaptation-preparation.test.ts` | 1 | keeps an existing same-name character and stores the complete original in the source document（I/O或超时，单独复测） |
| `apps/desktop/src/extras/fanqie/service.test.ts` | 1 | resumes without downloading existing chapters twice（I/O或超时，单独复测） |
| `apps/desktop/src/renderer/src/App.agent-team.test.ts` | 4 | opens agent-team management through the feature-host boundary（修改前复现）；keeps agent-team persistence in the settings coordinator（修改前复现）；retains controller state without retaining inactive feature DOM（修改前复现）；loads and saves all workspace team settings through one catalog（修改前复现） |
| `apps/desktop/src/renderer/src/App.general-settings.test.ts` | 1 | persists and applies the selected creative-workspace pane layout（修改前复现） |
| `apps/desktop/src/renderer/src/App.library-agent.test.ts` | 1 | routes selected libraries into a bounded management context（修改前复现） |
| `apps/desktop/src/renderer/src/App.performance.test.ts` | 2 | keeps the workspace shell below its orchestration budget（修改前复现）；keeps high-frequency conversation refs below the three-pane boundary（修改前复现） |
| `apps/desktop/src/utilities/long-book-transformation/service.test.ts` | 2 | continues from the preceding saved section and reviews both neighboring sections（I/O或超时，单独复测）；rejects late submissions after stop and refuses writes after the source fingerprint changes（修改前复现） |
| `apps/desktop/src/utilities/long-book-decomposition/writing-source.test.ts` | 1 | 未完成任务不能通过用途更新推进、停止或重置拆书（I/O或超时，单独复测） |
| `apps/desktop/src/main/ipc/session-prompt-ownership.test.ts` | 1 | passes Main's delivery preferences into the private Agent prompt（修改前复现） |
| `apps/desktop/src/renderer/src/components/AgentActivityFloatPanel.test.ts` | 1 | injects one workspace-level coordinator without changing IPC（修改前复现） |
| `apps/desktop/src/renderer/src/utils/conversationPersistence.test.ts` | 1 | copies missing model selection and fills absent run-preference scopes（修改前复现） |
| `apps/desktop/src/renderer/src/composables/decompositionWorkspaceBridge.test.ts` | 2 | 成果引用打开实际长篇文档或素材条目，目标入口打开所属作品（修改前复现）；素材分组不存在或没有可打开的成员时提示，不选择目录或缺失素材库（修改前复现） |
| `apps/desktop/src/renderer/src/extras/analysis-ui/localization.test.ts` | 1 | localizes the commercial preset and preserves edited metadata（修改前复现） |
| `apps/desktop/src/renderer/src/extras/long-book-decomposition/engine-quota.test.ts` | 1 | 额度耗尽不等待卡住的任务读取，显示继续且丢弃迟到的运行快照（修改前复现） |
| `apps/desktop/src/renderer/src/extras/revision-analysis/RevisionResultPanel.book-rules.test.ts` | 2 | defaults to the active book, distinguishes equal IDs by workspace type, and permits an empty description（修改前复现）；falls back to the first book and disables saving for no books, empty title/body, or a pending save（修改前复现） |

### 最终交付状态

- 技能套件校验：4 套件、13 包（含兼容源）通过。`node tools/check-i18n.mjs`、完整 `pnpm typecheck`、完整 `pnpm lint`、`git diff --check` 通过。
- 最新定向合并复跑：15 文件、147 项全通过；正文精简相关两项旧断言已更新，通过提示词复测（14 项中 12 通过，其余 2 项属于修改前已复现的上下文消息失败）。
- 对全量中新出现的 I/O/超时作单 worker 复跑：4 文件、34 项全通过，包括改编准备、番茄下载、长篇转换与拆书源状态；未通过改产品代码掩盖间歇测试。
- 全量那一轮仍是 8,072 通过、56 失败、1 跳过。50 项已在修改前复现，2 项后续修正通过，4 项单独复跑通过。不能把这些复测合成为“全仓全绿”，也没有跳过或删除历史失败来改变总结果。
- 未发布、未覆盖旧书 AGENTS、未迁移真实作品。用户需连续试写/连读验收实际文风；本轮只对代码、资源、上下文和兼容行为给出自动验证结论。

长期回归风险：仓库已有全量失败仍待修复；串行 I/O 通过不能消除并行运行中的竞争/超时风险。本轮修改可按 Git 增量撤回；初始未提交修改和原文稿必须保留。


## 2026-12-09 中文网文 humanizer 增强

### 本轮契约与方案选择

目标：减少长短篇中文网文旁白中的重复点题、伪深刻和套话扎堆，保留人物口吻与连贯节奏。复用 contracts 规则引擎、旁白扫描器、局部润色事实校验和现有 Vitest，不新建工作流或依赖。

调研来源：[blader/humanizer 上游 SKILL.md](https://github.com/blader/humanizer/blob/main/SKILL.md)，本轮直接读取版本 4.0.0（MIT）。网页检索服务返回 403，公开原始文件可读取；采用结构性套话、weak alone 聚合、内部复核及保留真实口吻的思想，未复制实现。全套移植不适配本仓库：其合并拆分段落与补充细节策略不满足本地事实守恒契约；保持 immutableTokens、段数与既有字数浮动校验。

范围：中文网文词法、同段聚合、局部润色提示、四张工艺卡与章卡抽象词；不改 en-US、剧本、ANTI_AI_MODE 三态默认值，不动对照样本原文及 SHA-256 注释，不发布。S21、S17 保持底线；S8/S9 和只读/全章读数不参与聚合。

风险与取舍：词法不能裁定作者真实意图；舞台开腔限定句首停顿且首处豁免，普通抽象比喻保持弱提示。聚合需同段三个不同位置且至少两类局部表达，减少重叠匹配的假阳性。人工 Gate：作者连续阅读确认口吻与节奏；自动测试只确认规则及事实边界。回滚仅撤销本轮增量，不能 reset 或覆盖已有工作树。修改前二十份文件快照在 `/tmp/deepwrite-humanizer-baseline`，验收记录完成后续写。

### 规则明细与边界

- S3「抽象意象」：无形的枷锁/屏障/巨手、宛如一记重锤、掀起惊涛骇浪，单次仍为 advisory。
- S12「伪深刻套话」：成为/成了……的注脚、缩影、写照、铁证，以及某种难以言喻的，旁白定位修订。
- S19「舞台式开腔」：句首且带逗号/冒号的说白了、老实说、坦白讲、问题在于、真正……的是、换句话说、不可否认、毋庸置疑、归根结底；quota=1，避免把自然叙述中的词串当开场白。
- S17「旁白复述点题」：代价句、真正的较量/麻烦/危机/风暴才刚刚、答案不言而喻、谁也没想到……成了、这一刻……改变/改写/注定，全章定位；末两段为 ending，其余为 any。旧 TRAILING_SUMMARY 的末两段规则保留。
- S3「立虚靶反驳」：倒不是……只是、或许有人……但/可；无逗号时收紧到但是/可是或后接人称/指示词，避免误报“办法可行”“他很可怕”。仍为单项 advisory。
- S3「同段AI味扎堆」：仅收集非 displayOnly、scope=local 的 S1/S3/S5 advisory；同段三个不同起点、至少两类 label 才追加一条 needsEdit=true、mandatory=false 证据，不升级单项。重叠起点去重；S8/S9、句长过匀、全章比例及场景例外均排除。
- 局部润色请求携带聚合段的表达原因；系统提示隔离 targets 指令、保留口语与人物毛边、内部复核五类残留。immutableTokens 及其校验实现未修改；它仍是词法防线，并非任意语义事实的形式化证明，无法保证识别所有未收录动词和道具，作者接受提案前仍须审阅事实。
- 章卡新增五类抽象词，继续仅在 ABSTRACT 且无 CARRIER 时拦截，保留有实物/动作载体的正常规划。

### 本轮实际修改文件（相对仓库根目录）

- `packages/contracts/src/prose-quality/prose-ai-patterns.ts`
- `packages/contracts/src/prose-quality/prose-ai-signals.ts`
- `packages/contracts/src/agent-prompts/webnovel-craft.ts`
- `packages/pi-runtime-adapter/src/prose-local-polish-runner.ts`
- `packages/pi-runtime-adapter/src/prose-local-polish.ts`
- `packages/pi-runtime-adapter/src/chapter-card-policy.ts`
- `packages/pi-runtime-adapter/src/prose-ai-signals.rules.test.ts`
- `packages/pi-runtime-adapter/src/prose-local-polish.test.ts`
- `packages/pi-runtime-adapter/src/prose-local-polish-runner.test.ts`
- `packages/pi-runtime-adapter/src/chapter-card-policy.test.ts`
- `packages/contracts/src/agent-prompts/agent-prompts.test.ts`
- `docs/anti-ai-webnovel-refactor-plan.md`
- `docs/migration/web-migration-checklist.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/references/anti-ai-slop.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/references/anti-ai-review.md`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/references/anti-ai-slop-short.md`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/references/anti-ai-review-short.md`


### 最终验收结果

按用户指定顺序于 2026-12-09 执行，无需关闭依赖验证：

| 命令 | 实际结果 |
| --- | --- |
| `pnpm exec vitest run packages/pi-runtime-adapter/src/prose-ai-signals.test.ts packages/pi-runtime-adapter/src/prose-ai-signals.rules.test.ts packages/pi-runtime-adapter/src/prose-ai-examples.test.ts packages/pi-runtime-adapter/src/prose-local-polish.test.ts packages/pi-runtime-adapter/src/prose-local-polish-runner.test.ts packages/pi-runtime-adapter/src/chapter-card-policy.test.ts packages/contracts/src/agent-prompts/agent-prompts.test.ts` | 7 个文件、181 项测试通过，退出 0；最终运行约 2.11 秒 |
| `node tools/cloud-writing-suite-validation.mjs` | 4 suites、13 bundles（含兼容源）通过，退出 0 |
| `pnpm exec tsc --noEmit -p packages/contracts/tsconfig.json` | 通过，退出 0 |
| `pnpm exec tsc --noEmit -p packages/pi-runtime-adapter/tsconfig.json` | 通过，退出 0 |

附加核对：git diff --check 通过；中文工艺文件保留 S21/S17/电报体/建议，正向示例由上述测试逐条核验；两份对照文件与本轮开始快照逐字一致（含原文和校验注释），webnovel-craft.ts 的全部 en-US 字面量与快照一致。ANTI_AI_MODE、不可变词法规则及剧本接线未修改。首轮回归暴露短引用否定对举的兼容差异，已修正且原断言通过；未通过放宽旧测试来消除回归。未执行构建、发布或人工连续阅读验收。


## 2026-12-10 正文质量回归恢复

### 本轮契约与证据边界

用户反馈升级后正文从有因果、有人物态度的叙述，退化为逐动作描写和刻意表演，并授权完整恢复写作效果。目标是移除导致该方向漂移的默认约束，保留既有作品、模型选择、账号、技能授权、提案审批与单智能体工作流。不回滚作品、不恢复退休团队、不改服务器镜像。基于当前提交 773241cd 增量实施；开始前未提交的空回复修复不属于本轮，已备份至 `/tmp/maomao-prose-recovery-20261210/initial-worktree/`。

图一第四章和图二第八章不是受控对照，用户尚未提供原版本、原模型及同章完整正文，不能承诺逐字恢复，也不能由代码检查宣称文学效果已验收。旧版本源与发布记录证明：自动微修默认 display，但开书第5步另有模型执行的自动润色命令；S8/S9 已降级，快捷入口仍硬设 10–35 字及连续长段限制；S12/S6 强制情绪和台词动作化；正文规则过度限制读取人物档案。旧书本地规则没有自动迁移。

### 方案与范围

复用现有 contracts、系统提示词组装、Main 默认提示词指纹兼容、云端技能发布 API 和 COS 发布脚本，不增依赖。新增一个共享小说叙事优先规则用于长短篇及旧自定义档案，明确保护心理、必要叙述和原书声线；旧自动模板配额只作建议，作者明确要求继续遵守。更新开书/续写/手动润色/六类赛道预设和五个在用网文技能，撤下默认自动去AI味重写与强制动作化。读取必要人物资料按缺口开放，继续限制无关材料。剧本保持原格式边界。

参考：已检查旧 Git 源、现有去AI方案、技能源码和发布回执。尝试读取 OpenAI evaluation best practices（https://developers.openai.com/api/docs/guides/evaluation-best-practices）失败：检索返回403，直接连接TLS失败；未把外部记忆作为已验证结论。验收采用现有 Vitest、类型检查、云包校验和最终组装上下文检查；同章真实模型对照及作者连续阅读仍为人工质量 Gate。

### 回滚与交付

恢复本轮文件增量即可撤回本地实现；不 reset 当前仓库。云端每次发布前保存原 stable 版本与制品，发布后逐文件校验，回滚仅复位这五个技能的 stable 指针，保留历史和授权。客户端用更高版本号发布恢复版以确保已升级用户能收到更新；不得通过覆盖旧版本安装包冒充回退。最终版本、验证与发布证据在本节续记。


### 2026-12-10 已发布验收

- Windows 恢复版 `2.1.3` 已通过现有 COS 流程发布；隔离发布 worktree 为 `/Users/pangda/.codex/worktrees/prose-recovery/deepwrite`，以 `773241cd` 加本轮47个文件增量构建，没有夹带开始时未提交的空回复/诊断修复。原始源码目录已同步版本号与更新清单，其他工作保留。
- 最终定向回归12文件136项通过；完整类型检查通过，发布目录adapter类型检查复验通过，相关ESLint、Renderer边界、i18n及云包校验通过。云端真实认证制品经过实际客户端解析、引用解析、撤权拒绝和checksum损坏拒绝，1项集成测试通过。未运行全量测试或Windows实机安装。
- 初始基线已复现3项旧内置提示词合成夹具失败（并非真实2.1.2默认提示词）；新增真实发布版fixture通过升级且保留作者修改。相邻全链路测试仍有2项历史消息缓存失败，见原有记录；不能声称全仓全绿。
- 主模型仍采用当前会话选择与保存参数，没有自动换模型或调高思考档。历史记录中从供应商默认改成medium的行为为之前明确需求，本轮未擅自改变；也未恢复已退役的双模型或团队模式。
- 云端5包：长篇市场 `1.0.8→1.0.9`，长篇节奏/正文、短篇结构/正文 `1.0.9→1.0.10`。46份文件与认证下载逐文件一致；86个目录条目保留，历史352→357，原授权及其他技能不变。服务器发布状态、活动槽位与各服务启动时间不变。
- 安装包108318837字节，SHA-256 `5df0eae8b833af39867b59c106d2c5aa59b1d474e91751d9e7cab954ee3663d2`；源码指纹 `776e8003ed9fa221acaf5e74203385cc94ee855793809d9c120c4c099e96a8ea`。419项安装包内容、构建溯源和公网下载哈希通过，三份公网清单与本地逐字节一致。首屏应用JS 1184682 B，在1200000 B预算内。
- 持久回执和旧/新制品：`../../网文创作云端交付-20261210-写作恢复/`。人工Gate仍未完成：没有用户原始版本/模型/完整章卡，不能声称已经做了同输入真实模型盲测，也不保证逐字重现旧输出。受影响书应把作者满意的更新前章节设为现有文风锚点，避免把新生成的差稿继续当风格样本；不自动猜选或重写远端用户作品。


### 最终交付版本2.1.4

收尾发现开书界面摘要仍承诺“写完自动追读审稿润色”，虽不参与模型调用，但会误导用户；已改成“保留原书文风，按需审稿修改”，更新对应Vue断言和入口回归。2文件12项检查通过；其余逻辑继承2.1.3已通过的12文件136项回归，云端五包保持已验证版本，无重复发布。

Windows最终版本2.1.4已上传，三份公网清单与本地一致。包大小108318524字节，SHA-256 `79f8e1b402d09ed7efa96083905e131c077cac934c2aa78364661c340f378a3c`，源码指纹 `2df911f0b69c6df76742602d2d40b7ad9157668eb1c38c684f533eb6c817e8f3`，419项内容与构建溯源验证通过。最终安装包回执见 `../../网文创作云端交付-20261210-写作恢复/installer-verification.json`，先前2.1.3记录保留为中间交付历史，用户应安装2.1.4。

## 2026-12-10 开书与长线规划修正（本地实现完成，未发布）

任务契约：作者授权修复开书中强制金手指三项、章卡预写对白、长线规划缺口和榜单参考行为/说明不一致。目标是保留作者设定与正文发挥空间，让已确认计划进入现有全书主线、卷、剧情点、人物和章卡，而非只留聊天。范围为长篇开书入口、规划与正文上下文边界、对应云端资源源码、定向测试和 Web 迁移账本；不改真实作品、账号、模型或默认审批，不打包发布，不恢复多智能体或新增依赖。

方案与取舍：复用 AgentConversation、WebnovelWorkflowHub、long-workspace 的原生结构与提案通道。五步开书仍保留；框架阶段补轻量全书方向，第三步按作者确认归档原生对象；近期详细/远期粗略，按已保存正文进度建议第5章、第10章及后续阶段回看，不自动确认或覆写。章卡保留故事必要信息，默认描述对白目的及结果而非固定句子。特殊能力可没有、可无代价；一致性比固定数量重要。作者本轮选择保留原文辅助语感，要求隔离情节；因此正文可用短摘录，有作者样章时优先作者选择，规划和审稿不读取原文。

调研：已查当前 README、AGENTS、本文既有恢复记录、角色上下文策略、云端卡及现有回归。尝试读取 Vue computed、Vitest 官方文档返回403；不采用未经核验的新库，复用本仓库已经使用的 Vue/Vitest。读取以确认复用与定位冲突为限。

验收：无金手指/无代价/多能力前提不会被提示词强改；规划角色不读取文风样章，正文按授权读取作者锚点；开书/日常提示词与章卡六字段校验一致；原生主线/卷/章卡归档指令、长线入口与保存进度提醒有定向测试；类型/边界和云端资源校验通过。人工Gate：作者确认同一题材的开书选择、人物声线、连续阅读与规划是否有吸引力。失败时先修来源冲突，不靠放宽测试掩盖。已有工作树多项未提交改动保留；回滚仅撤销本轮增量，起点备份在 /tmp/maomao-opening-flow-20261210/before，另存 baseline.patch。


### 实际交付与验证

- 共享规则：`packages/contracts/src/agent-prompts/webnovel-craft.ts` 新增作者前提、故事章卡与滚动规划规则；开书、中英文日常提示词和运行时复用。移除固定能力/人物/字数比例要求。第三步先确认后将主线、卷、人物和剧情点原生归档，第四步再细化首章章卡。
- 长线入口：`LongPlanningActions.vue` 在长篇对话中显示已保存正文数，提供全书/本卷规划和近期回看动作；`WebnovelWorkflowHub.vue` 增加同源入口。提示词按需加载，未拉大首屏依赖。章数提示不冒充已审阅或已保存的规划状态。
- 修复执行角色：`AgentConversation.vue` → `LongWorkspaceModule.vue` → `WorkspaceShell.vue` → `useLongConversationCoordinator.ts` 传递明确职能；复用该职能既有会话或新建该职能会话，不复制跨职能历史，保留当前模型、思考、温度、联网和审批选择，忙碌/切书/预检时不发送。第五步进入正文角色，文风上下文不再被规划角色误滤。
- 参考隔离：`prose-voice-reference.ts` 从已授权正文卡提取最多三段原文，只保留语流片段及禁止挪用边界；自动预载和 `load_skill` 同样过滤，来源索引/分析不进入正文。作者样章或手选本书章节锚点优先并屏蔽通用摘录。完整外部剧情与旧20张执行卡继续隔离，新书不再默认选中该旧库，旧作品绑定不改。
- 云端源码：更新长篇市场开篇/能力规则、节奏/分卷资料与兼容团队说明；没有更改原文摘录或其hash。已更新两个现有权威文档和Web迁移账本，未新设任务目录或框架。

| 检查 | 结果 |
| --- | --- |
| 定向 Vitest | 18文件382项通过，含开书无金手指/无代价、多能力、章卡无对白、长线入口、明确角色路由、参数保持、忙碌防发、语流过滤及原生对象工具 |
| Renderer/Adapter/Contracts 类型 | `vue-tsc` 与两项 `tsc --noEmit` 通过 |
| 受影响 TS/Vue ESLint、Renderer边界、i18n、diff whitespace | 通过 |
| 云端源码校验 | 4 suites / 13 bundles（含兼容源）通过 |
| 生产构建 | `pnpm build`通过；应用JS 1,190,265 B，小于1,200,000 B预算；构建溯源stamp成功 |
| 隔离Electron会话冒烟 | 通过会话归档/删除跨Renderer、Preload、Main、Core与SQLite链路；不把此项声称为新开书全链路实测 |
| 真实Vue组件预览 | 原生长线组件展开和点击派发规划指令通过；浅色/深色及320px受限容器可读，无横向溢出（320/320）。应用整体有既有桌面最小宽度，本项只验组件可缩排。 |

本轮未启动真实模型连续开书、未修改已有作品、未发布云端技能或客户端安装包。用户需在后续真实创作中确认连续阅读、角色口吻与规划质量。自动检查不能证明无任何语义层面的样本挪用。源代码构建和远端技能版本各自独立；当前安装版不会因本地修改自动更新。

回滚：本轮开始时保留了原工作树差异，`/tmp/maomao-opening-flow-20261210/before` 保存原相关文件。按本轮文件逐项恢复；原未修改的Coordinator/Shell从原Git版本恢复；不得整仓reset。修改文件范围存于同目录changed.json。未进行云端发布，无远端回滚操作。

## 2026-12-10 正文反馈与上下文第二轮核查与修复（本地完成，未发布）

最初按用户要求只读核查并给出以下方案；随后用户明确回复“执行！”，据此完成下述本地增量修复。前序开书改动保持，未发布客户端或云端技能。

### 核查结果

1. 确认残留：`prose-ai-shape-signals.ts` 仍计算20/30/50（C档25/40/80）长度项。`prose-ai-signals.ts` 只在标题用 needsEdit 过滤，正文分组仍遍历 report.hits；`prose-geometry.ts` 会将短段比例、长段数、连续长段、对白比例等送入工具回执。最小复现产生19个S8/S9信号、0个needsEdit，回执仍出现S8/S9与短段比例。此结果只验证消息构造，不证明某本书退化的唯一因果。
2. 当前已不同于旧报告：`webnovel-craft.ts` 与 `anti-ai-slop.md` 已精简，写作版没有报告所称的大量十字短句示例。仍有规则重复注入及跨题材通用语流片段影响，不能按旧版本描述重新整体回滚。
3. 当前正文仍禁止 genre-*.md；纯正文固定上下文仍裁去人物/世界观目录，但保留读工具与部分预取。因此是发现性和上下文覆盖不足风险，不等于角色资料彻底无法读取。
4. ANTI_AI_MODE默认display，只有fix调用局部润色；不能据这些静态代码认定默认后台润色就是原因。medium是缺省策略，用户显式设置仍被保留。未做同章同模型对照，不能确认思考档位造成退化。
5. 用户贴出的502、流中断及无效模型输出日志没有提供足够证据定位本项目或当前模型网关，更不能据此认定与电报体同源。

### 建议次序与边界

A. 先修模型回执：统计保留在结构化诊断中；给模型的普通写作回执只保留写入结果、实际错误和明确必要提醒，不推送S8/S9、句段比例、长段连击与弱信号清单。display不再使用“需精修/超额/必改”表述。需要审稿时另取聚焦的原句证据，而非把正常长句判错。覆盖长篇、短篇、兼容交接、历史恢复；不是只改一个formatter的标题。

B. 收敛提示词：系统层一份叙事原则，题材卡只讲与当前题材相关的方法，审稿卡仅在审稿时出现。移除机械短句示范和重复负向规则；不将40–90字替换成新配额。保留作者明确要求、事实连续性、知识边界和提案安全约束。

C. 恢复有用上下文：允许正文读取经核对的纯方法型题材卡；不直接取消所有原文/剧情边界。当前场景人物、必要世界规则、前章结尾与作者样章按相关性和预算提供，避免整书灌入。通用原文语流摘录保留用户先前选择的能力，但取消跨题材无条件预载；优先作者样章，再考虑匹配题材/语气的短摘录，找不到适合的片段就不用。

D. 参数保持：默认思考暂不改变，不恢复退役团队和双模型，不改已有用户选择。隔离上述变量后再按同模型同输入比较medium/high，只有证据支持且用户决定后再变更缺省值。

E. 验收与交付：使用同一章卡、模型、参数、上下文事实和参考样章做旧/新对照及连续多章试写；程序验收回执无碎段诱导、所需事实可读、作者锚点优先、审批和文件事实保护未退化；作者盲读判断人物声线、叙述自然度、题材表现与连读吸引力。按小批增量可回退修改；客户端与受影响云端技能各自验证，实际发布另有明确记录。未获原始同章样本前，只能验证机制，不能声称复原旧稿效果。

外部资料尝试读取OpenAI eval与Anthropic context engineering官方页均返回403；本方案依赖当前源码、既有测试和上述最小复现，不把外部记忆当已验证依据。已向作者询问用于真实对照的书名/章节与满意旧稿，答案只影响真实模型验收，不阻塞方案审阅。


### 授权执行记录

目标与范围：切断普通写作回执对句段长度的持续负反馈，减少重复规则，恢复写作所需的题材方法及人物/世界观发现性。复用现有 contracts 格式化器、角色策略、技能授权与预载、上下文恢复和长篇目录，不增加依赖、IPC、存储格式或并行智能体。外部方案调研受上文 403 限制；没有引入未经验证的库或框架。保持模型、默认思考、作者既有配置和提案审批；不处理没有足够归因证据的网关 502，也不自动重写旧稿或部署。

实施内容：

- `prose-ai-signals.ts` 的普通 display 回执不再提供 AI 句式评分。显式 gate/fix 只提供需要核读的局部证据，S8/S9 和 advisory 不回流。`prose-geometry.ts` 给模型只保留非空字数/段数，取消句长段长、比例、连击及 PASS/ALERT；底层诊断和显式局部修订检测保留。兼容交接也使用同一格式，并移除按旧几何读数验收的提示。
- `prose-feedback-history.ts` 在恢复时去除旧 assistant 消息及 checkpoint 摘要中的完整机器回执行；保留作品事实、用户原话、引用与磁盘记录。小说 agent 缓存增加 `prose-feedback-v2`，避免复用修改前的内存上下文。
- 七张长篇题材卡新增标记明确的正文方法片段，正文预载及 `load_skill` 仅取该片段，不取卡内情节引擎；旧卡缺少片段时不加载正文。保留题材匹配标签与现有预算。工具中间预览也不得越过过滤边界。
- 通用原文短摘录按题材标签选择，作者样章优先；当前历史/古代种田摘录不会进入修仙或悬疑，无匹配就省略。原文及来源哈希未改，最多三段，来源解读和剧情分析不进入正文。
- 纯正文轮次保留最多 12 个人物和 16 个世界观条目的名称/ID，以及分类查询入口；提示或本书要求中出现的名称优先。正文不直接灌入完整设定，继续按需精读。
- 系统叙事原则去掉重复副本，纯正文不叠加章卡与长线规划整段规则。长短篇写作参考和对白卡改为简短正向方法，不提供机械短句示范；云端资源校验分别检查写作与审稿卡职责。

客观验收（2026-12-10）：17 个定向测试文件 / 467 项通过；覆盖十章旧回执恢复、十章新回执、显式修订过滤、题材卡工具与预览边界、原文题材匹配、作者样章优先、目录上限、系统规则去重、提案交接与局部润色。contracts 与 runtime-adapter TypeScript、任务相关 ESLint、Renderer 边界、本地化校验、云端 4 套件 / 13 包校验、完整生产构建及性能预算通过。未运行全量测试。

构建证据：首屏应用 JS 1,190,265 B / 1,200,000 B；含国际化 runtime 的 app-ready 1,238,091 B；双语数据 851,980 B；Renderer 生产文件 1,462 / 测试文件 553，均与前轮一致。没有发版、上传技能或替换当前运行进程。

人工 Gate 与局限：尚未获得作者指定的同章旧稿/满意样本，没有进行真实模型同章对照或连续十章写作。程序测试只能证明输入和回执机制正确，不能证明文风已恢复到旧版水平。已运行的会话/安装版也不能视为自动生效。

回滚：起点快照 `/tmp/maomao-prose-feedback-20261210/before/` 与 `baseline.patch` 保留；按该轮增量逐文件恢复并删除本轮新增纯工具/测试，不回滚前序开书工作、不 reset 整仓。无远端变更，因此无需远端回滚。测试与构建日志同目录保留。


## 2026-12-11 真实文风锚点实施与验收（本地未发布）

首次开书和实际发送复用独立的固定来源投影：十段作者提供的真实连续正文按题材选一段，展示书名/作者/章节与可展开原文，经 Core CAS 存为 `initial_excerpt`。后续作者手选章节或真实片段优先，发送前回读当前权威锚点。旧初始风格说明会替换为真实片段；统计指纹和自动首章不满足门禁。正文请求前强制读入，缺失/损坏/读取失败则停止，不能用五秒可选预览降级；整库不进入模型或工具，技能勾选与授权原有语义保留。

13 文件 / 205 项相关回归、完整类型、定向 ESLint、Renderer 边界、国际化、四套十三包源校验及生产构建/预算通过。测试包含真实 ZIP 管线、哈希/出处、并发与外部编辑、手选覆盖、Core 最新回读和实际运行内核模型前阻断/注入。Playwright 用真实组件/内存 API 完成查看原文→点击第二章替换，浅/深主题、窄窗口与大字号验证；无真实账号或书稿写入，探针已移除。不是全量测试或文学盲测，旧包测试的历史断言失败未纳入通过数。

长篇包源 1.8.3、短篇包源 1.7.4 尚未发布；旧 Main/Agent 未重启，当前安装实例不能视为已启用。本轮不改现有书稿或创作轨道。文件、回滚、日志和界面证据见 `MIGRATION_PLAN.md` 本次条目；作者连续阅读与匹配质量仍需人工判断。
