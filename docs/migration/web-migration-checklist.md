# 毛毛写作 (`maomaoxiezuo`) 云端 Web 化可行性方案与迁移核对清单

> **基线版本**：`v2.2.0`（长篇读者体验规划、章卡与审读。首稿自然口语与人设表达、长篇规划提醒和润色时保留作者语气；`apps/desktop` Electron 42 + Vue 3.5 + Vite 8 + ProseMirror + `@maomaoxiezuo/pi-runtime-adapter`）
> **文档定位**：本文件是毛毛写作从「本地优先桌面客户端」迁移为「纯云端 Web 应用」的唯一架构依据、接口级裁剪核对表与迁移前变更账本。在正式切换完成前，桌面端每次功能更新或版本发布（`pnpm release:win:full` 已内置基线校验门禁），均须同步更新本文档的基线版本号、量化指标与第 `0.4` 节变更登记表。

---

## 0. 已拍板产品边界、防漂移红线与迁移前变更登记

### 0.1 已确认的四大产品与架构决策

1. **纯云端 Web 交付，彻底告别客户端维护（不含番茄资料下载）**
   - 云端 Web 版**不迁移、不保留「番茄资料下载」（`fanqie.*`）**，也不再为此维护薄 Electron 插件壳；拆书与文风研究统一通过浏览器上传本地 `.txt` / `.md` / 章节文件夹 / `.zip` 完成。
2. **砍掉封面 AI 生图与语音输入**
   - **移除封面 AI 生图**：下线图片模型配置与用量（`imageModels.*` 全部 5 个接口、`ImageService`、设置页「图片模型」面板）以及封面出图队列（`bookIdentity.renderCover` / `cancelRender`）。「书名·简介·封面」模块仅保留纯文本的书名设计、简介设计、封面构思提示词生成及手动上传本地图片排版/采用（或按需简化为纯书名与简介）。
   - **移除语音输入**：下线语音模型配置、麦克风权限申请与语音转写（`voice.*` 全部 6 个接口、`VoiceService`、对话框语音按钮与设置页「语音模型」面板）。
3. **首期（V1）聚焦「个人独立云空间 + 多设备实时同步」**
   - 首期不开发复杂的团队成员 RBAC 权限、多人同章实时协同锁或跨成员共享素材库界面；每个毛毛账号登录后拥有严格按 `user_id` 隔离的个人云端创作空间，换电脑/换浏览器登录即刻同步。
   - **底层平滑预留**：PostgreSQL 核心表与腾讯云 COS 对象前缀在建表时预留可空的 `team_id` 与 `visibility ('private' | 'team')` 字段，二期开放团队共享素材库时无需推翻表结构。
4. **复用毛毛云端既有底座**
   - 继续沿用毛毛云端统一管理：**账号鉴权**（`maomaoAuth`）、**写作大模型网关**（`/api/desktop/writing/llm` 演进为 Web 同源接口）、**云端技能目录与运行时按需加载**（`maomaoCloudSkills`，纯内存不落盘）、**单智能体阶段工作流**（旧团队 ID 与配置仅保留兼容审计，不进入默认技能交付）与**云端联网搜索**（`web_search`）。

---

### 0.2 正式迁移前的 5 条日常开发红线（防清单失效）

若在云端 Web 正式上线前仍需继续发布桌面版本，所有新改动必须遵守以下约束（且每次发版须同步本文档基线）：

1. **禁止新增裸调 `window.maomaoxiezuo`**：新组件、Store 或 Composable 必须通过统一注入的 API 访问器调用，不得在业务文件里直接新增 `window.maomaoxiezuo.*` 硬编码访问。
2. **严守「零物理路径进 Renderer」边界**：继续执行 `apps/desktop/src/main/ipc/forbidden-commands.ts` 与 `tools/check-renderer-boundary.mjs`，新增能力一律使用业务 ID（`bookId`、`documentId`、`sessionId`）或临时令牌（`previewId`），禁止把本机磁盘路径暴露给前端状态。
3. **禁止在浏览器 Renderer 新增多步后台循环**：新的批量任务必须将阶段推进与中间产物持久化放在后端/Core 侧，不得再新增类似 `long-book-analysis/analysis-pipeline.ts` 那样仅靠前端内存数组保存中间笔记的长耗时流水线。
4. **禁止在已标记 `DELETE` 的模块上继续堆叠新特性**：`fanqie`、`imageModels`、`voice`、`deviceSync`、`cloudBackup`、`marketplace`、`externalControl` 均已列入云端下线范围，除紧急安全修复外不再扩写。
5. **不引入原生 C++ 编译依赖或本机 Shell 工具**：保持写作智能体零 Shell / 零本地脚本执行边界，不引入任何绑定特定操作系统二进制的 npm 包。

---

### 0.3 Phase 0 零破坏前置重构项（可在桌面端主干提前合入）

- [ ] **P0-1 抽取统一 `platformApi` 门面**：在 `apps/desktop/src/renderer/src/platform/` 下建立统一 `getPlatformApi()` / Vue `provide` 注入层，收敛当前 `56` 个生产文件（`151` 处；剔除待下线的 `SkillMarketplacePage.vue` 与 `CloudBackupPage.vue` 后实为 `54` 个文件 / `121` 处）对 `window.maomaoxiezuo` 的直接读取；桌面端默认绑定 Preload IPC，Web 端切换绑定 `HttpSsePlatformClient`。
- [ ] **P0-2 清理历史死依赖与停用页面残余**：从 `apps/desktop/package.json` 与 `pnpm-workspace.yaml` 移除全仓 `0` 引用的 `@office-ai/aioncli-core`（连带清除 `keytar`、`node-pty`、`tree-sitter-bash` 原生构建白名单），并移除早已停用的 `SkillMarketplacePage.vue` 前端残余引用。
- [ ] **P0-3 语言包与题材静态表按需异步加载（高优必做）**：改造 `apps/desktop/scripts/i18n-resources.ts` 与 `src/renderer/src/i18n/`，首屏仅加载当前激活语言（默认 `zh-CN`），将另一套语言包及 `src/renderer/src/utils/webnovelGenreSuites.ts` 的 `77` 个细分题材套件改为按需动态 `import()`。`v2.0.7` 首屏应用 JS 预算见第 `1.2` 节。

---

### 0.4 迁移前变更登记表（Pre-Migration Change Log）

> **维护规则**：每次桌面版本更新或发布前，必须同步将顶部「基线版本」更新为目标版本，并在此表追加一行记录该版本相对上一基线的契约、存储、Preload、Renderer 预算或智能体运行时变化（即使纯文案/技能微调也须登记版本基线，由 `pnpm release:win:full` 自动核验）。

| 日期 | 版本 / Commit | 改动模块与文件 | 契约 / 存储变更摘要 | 对 Web 迁移清单的影响与同步动作 |
| :--- | :--- | :--- | :--- | :--- |
| `2026-12-14` | `v2.2.0`（Windows x64 与长篇技能已发布） | 长篇向导、规划、章卡校验、预载、写作与审读，长篇工艺包 `1.8.6` | 长篇新建非空章卡或首次填入时增加「读者体验」Markdown 小节，旧卡可沿用。无新增 IPC、依赖、数据库字段或模型调用 | Worker 保留新旧卡差异、角色边界与同版预载。首屏实测见 1.2 |
| `2026-12-13` | `v2.1.9`（Windows x64 程序发布） | 长短篇正文提示、开书人设与文风试写、长篇规划提醒、空回复恢复 | 首稿从旁白到对白统一自然口语；保留作者原话、语气和剧情事实，正文减少重复规划提示；无新增 IPC、存储字段或依赖 | Web Worker 复用同一提示优先级、角色差异与恢复边界；文件数与协议计数沿用，首屏预算按本次生产构建实测更新。仅发布客户端，不同步云端技能。 |
| `2026-12-13` | `v2.1.8`（创作进度超时修正，工作树） | `pi-runtime-adapter` 共享运行内核与创作域回归 | 创作回合不再按累计墙钟时间截断；准备阶段仍受截止保护，活动运行以无进展空闲超时收束，保留模型请求重试、人工等待暂停和手动取消；无 IPC、存储或依赖变化 | Web Worker 复用相同的进度/空闲边界；§4.2 同步。持续创作超过十分钟的运行时回归通过后记录，不代表人工体验验收。 |
| `2026-12-12` | `v2.1.8`（Windows x64 与五个网文技能已发布） | `webnovel-craft`、`narrative-priority`、样章、试写、润色与长篇 1.8.5、短篇 1.7.6 技能源 | 小说人物经历、全篇口语和重复信息复核。按旧默认提示指纹升级，保留自定义内容，移除正文阶段重复注入的十章规划提醒。无新增 IPC、持久化字段或依赖 | Worker 复用 §4.2 的提示与阶段分离。§1.2 文件数、IPC 数无变动，首屏应用 JS 实测 1,197,591 B。 |
| `2026-12-12` | `v2.1.7`（Windows x64 发布） | 汇总下列 v2.1.6 发布后增量：长篇会话与规划提醒、开书方向、样章、模型目录与执行预算 | 新增 `maomaoCloudSkills.initialStyleAnchor`，兼容既有锚点块；沿用作品目录与会话存储。人工回答与审批期间暂停执行计时 | Web 保留鉴权后的单片段读取、手选优先、规划与正文分离及人工确认后入账；见 §1.2、§4。程序发布不更新云端技能。 |
| `2026-12-12` | `v2.1.6`（长篇规划节点强提醒，本地未发布） | `longWritingGuide`、`LongPlanningActions`、长篇提示词与开书规划建议 | 黄金三章后提醒规划十章；十章写完提醒复核/完成第一卷大纲；每卷动笔前提醒检查卷纲；第一卷结束前提醒全书大纲。提醒提供直达规划入口，正文可继续，无新增 IPC、存储字段或依赖 | Web Renderer 按已保存正文、章卡与纲要状态复用相同提示节点；指标不变。自动化验证未运行。人工体验仍需确认提醒时机和文案是否自然。 |
| `2026-12-12` | `v2.1.6`（样章短句可读性与文风试写，本地未发布） | `required-style-anchor`、`longWritingGuide` 与定向提示词测试 | 明确样章表达优先、自然完整短句/短段及易扫读因果；向导不得合并 A/B 或代替作者选风格；无新增 IPC、依赖、存储或 Renderer 模块 | Web Worker 沿用同一必读样章与比较式试写提示；§1.2 量化指标不变。定向测试 13 项通过；全量校验与人工连读待完成。 |
| `2026-12-12` | `v2.1.6`（开放式题材与驱动引擎，本地未发布） | 新书方向选择、旧书迁移预览、短篇/长篇写作技能 | 复用既有作品 AGENTS.md 与目录写入接口，无新增 IPC、依赖或存储字段；剧本题材合同保持独立 | 迁移需复用开放式方向配置与显式迁移预览；第 1.2 节指标不变。连续数字只作为需确定性复核的可选事实；未发布云端。 |
| `2026-12-12` | `v2.1.6`（网文实测，本地未发布） | 长篇向导、文风锚点、角色指令、运行计划、正文预载与账本工具 | 复用现有只读桥与提案审批，无新 IPC、依赖、文件或存储结构；云端重复配置已修复 | 见 §1.2、§4.2。恢复真实模型调用，两本测试书各一章入账；向导合并提案按目标章校验引文。 |
| `2026-12-11` | `v2.1.6`（长篇实例修复，本地未发布） | Main 云端模型目录与解析、设置、会话和向导 | 沿用原有目录消息、章卡读取和会话契约，无新增 IPC 或存储 | 见 §1.2、§4.2。桌面实测规划默认、空卡拦截、未入账推荐及缺模型禁发；云端 400，尚未验真实生成。 |
| `2026-12-11` | `v2.1.6`（单人长篇向导，本地未发布） | 长篇会话、工作模式、向导、任务协调器 | 复用角色历史与单次人工审批，无新增依赖、IPC、契约或存储 | 见 §1.2、§4.2。9 文件 91 项定向测试、类型、构建预算及隔离窗口 8 组布局通过；未验真实模型写作。 |
| `2026-12-11` | `v2.1.6`（正文白话，未发布） | pi-runtime-adapter 正文请求与回归 | 样章单独注入，正文默认不带规划手册；无新增 IPC、依赖或存储 | Worker 保留所选入口校验、作品事实与文风分区及手选覆盖；见 §4，§1.2 指标不变。 |
| `2026-12-11` | `v2.1.6`（真实初始文风锚点，云端已同步/实例实测） | contracts、Main/Preload、开书/发送、锚点界面与正文运行时 | 新增单片段 `initialStyleAnchor` 专用 RPC；兼容既有锚点块新增 `initial_excerpt` 出处，不迁移作品存储。初始片段独立于技能选择，手选章节优先，正文模型前必读；整库不进入工具/模型 | Web BFF 保留鉴权和单片段投影，Worker 保留必读/失败停止与 CAS。叶方法 282（独立 invoke 17），保留 200；Renderer 生产 1,464 / 测试 554；205 项定向回归、类型/边界/构建通过，实测预算见 1.2。完整云端 10 包/135 文件一致，5 包追加发布；最新 Main 已重启，隔离书两轮真实 Gemini 调用完成（56.7s/18.8s），初始/手选替换生效。候选事实与套话问题仍在，文学质量未达标；未发行安装器。 |
| `2026-12-11` | `v2.1.6`（长篇对话标签，本地未发布） | 长篇顶部标签、会话协调器、历史摘要/快照/journal | 规划/正文显式切换，保留独立空会话、草稿、历史与职能模型参数；无新增依赖、IPC、持久字段 | Web 复用现有 session 与 role，显式职能零消息记录也须保留；Renderer 新增 1 个组件，生产 1,463 / 测试 553；类型、定向及布局验证见 MIGRATION_PLAN。 |
| `2026-12-10` | `v2.1.6`（人工等待误超时修复，本地未发布） | 共享内核/RunLifecycle、Renderer 空闲守卫与 Main 脱敏诊断 | 提问与审批暂停执行预算，回答后恢复剩余时间；排队问题保持暂停，手动停止/准备超时保留；诊断仅哈希请求 ID | Web Worker 同源复用执行预算，前端等待卡片不因迟到事件重启空闲超时；无新依赖、IPC、存储或文件。8 文件 / 78 项及真实组件隔离卡片闭环通过；三项类型/Lint/边界与生产构建通过，当前开发实例已重启；真实模型验收见 MIGRATION_PLAN。 |
| `2026-12-10` | `v2.1.6`（技能挂载修复，本地未发布） | `workspace-selected-skills`、`writing-context-tools` | 技能加载比对忽略首尾空白，保留正文完整性校验；题材方法和语流摘录保留隐私标头 | Web Worker 复用相同预载与脱敏边界；无新 IPC、依赖、存储或 Renderer 文件。215 项定向回归通过，真实开发实例 6 次加载成功并进入模型请求。 |
| `2026-12-10` | `v2.1.6`（默认中文修复，本地未发布） | GeneralSettings 默认值、Renderer 语言启动兜底 | 新配置与设置读取失败时使用 `zh-CN`；保留显式英文/跟随系统选择 | Web 同样默认中文；无新增字段、IPC、依赖或文件，首屏预算沿用第 1.2 节最近构建实测。 |
| `2026-12-10` | `v2.1.6`（本次发布） | 右侧编辑器布局、章节锚点与保存隔离、开书/长篇规划入口、空回复恢复及写作提示词 | 延续作品级文风锚点与保存请求隔离；空回复只续接一次且不写入历史；无新增 IPC、依赖或作品存储字段；云端五个网文技能内容与已发布版本一致 | Web 复用动态编辑器布局、按作品锚点状态、请求序号隔离与空回复分类；生产构建与 COS 校验结果随本轮回执记录。 |
| `2026-12-10` | `v2.1.5`（开书故障修复，本地未发布） | `AgentConversation`、`LongWorkspaceModule`、长篇派发与共享历史选择器 | 空输入框快捷指令采用无草稿就绪条件；已有职能会话恢复返回可等待 Promise，确认目标后填入指令并发送 | 无新 IPC/依赖/存储或文件数变化；第 4.2 节同步派发语义。定向回归与静态边界验证见 `MIGRATION_PLAN.md`；未构建，1.2 节体积沿用最近发布实测，Windows 实机待验。 |
| `2026-12-13` | `v2.1.8`（开书步骤强引导，工作树） | 长篇规划向导、短篇五步开书导航 | 新规划/auto 会话突出第 1 项；五步可自由跳转与回看，提示从第 1 步开始；模型按新手节奏逐次解释/提问，遇到“不知道”提供可选起点与取舍，确认后再落盘 | 无 IPC、依赖、作品格式或存储字段变化；Web 迁移复用自由跳转、首步建议与新手分步引导语义。文件数/IPC 数不变，未重测生产首屏体积，沿用当前基线；定向 4 项开书步骤测试通过，类型检查与 ESLint 通过。 |
| `2026-12-10` | `v2.1.5`（右侧编辑器修复，本地未发布） | 短/长篇编辑器布局、章节锚点状态与选择器 | 动态头部自然占高、正文填充剩余高度；窄栏工具可横向滚动；保存失败/迟到请求隔离；阻断短篇锚点重载循环；标记按作品取值；未保存稿禁止抽取 | 无新 IPC、依赖或持久化字段；Web 沿用动态布局与请求隔离。文件数/IPC 数不变，未重测生产首屏体积，第 1.2 节保留最近发布实测。112 项定向回归、64 组浏览器布局及 Renderer 类型/Lint/边界/i18n 通过；证据见 MIGRATION_PLAN 本轮记录。 |
| `2026-12-10` | `v2.1.5`（本次发布） | 正文质量恢复、开书与长篇规划入口、写作/审稿角色上下文、云端长篇与短篇工艺技能 | 保留原书声线、心理与自然叙述；正文反馈与恢复过滤旧机器回执；规划/正文/审稿上下文按角色隔离；云端技能版本长篇 `1.8.2`、短篇 `1.7.3` | 无新增 IPC、依赖或作品存储格式；Web 迁移复用角色上下文及自然叙述规则。生产构建、性能预算、422 项包内容/来源及 COS 公网哈希校验通过；首屏应用 JS 1,190,563 B，严格首屏 179,485 B，app-ready JS 1,238,389 B。5 个云端包 46 文件与上次已发布制品逐字节一致；[客户端回执](../../../网文创作云端交付-20261210-v3/program-release-receipt.json)与[技能校验](../../../网文创作云端交付-20261210-v3/cloud-skills-verification.json)。Windows 实机与作者连续体验待验。 |
| `2026-12-10` | `v2.1.4`（正文反馈修复，本地未发布） | contracts 回执、角色上下文/恢复、题材方法与语流匹配 | display 停止句式评分；模型几何回执仅字数/段数；恢复过滤旧机器行并更新内存缓存键；正文仅加载标记题材方法、匹配原文及有界设定索引 | 无新 IPC/依赖/存储格式；Worker 同源复用筛选与恢复。17 文件 / 467 测试、类型/lint/云端校验/生产构建通过；第 1.2 节指标不变。未发布，文学效果待作者同章连读。 |
| `2026-12-10` | `v2.1.4`（开书修正，工作树） | 开书、角色分流、长线规划与参考 | 取消金手指/章卡配额；原生主线与卷规划入口、保存章数提醒；引导按规划/正文角色发送并保持模型；语流短摘录与作者样章优先 | 无新增IPC/存储字段或依赖；云端资源为待发布源码，实际客户端生效范围以构建/发布为准。第4.2节沿用相同角色边界。 |
| `2026-12-10` | `v2.1.4` | 恢复版收尾一致性 | 开书摘要不再承诺自动审稿润色，与已恢复的按需修订行为一致。 | 无协议、存储和云端技能变化；复用2.1.3质量修复和验证，重新构建及公网校验。 |
| `2026-12-10` | `v2.1.3` | 正文质量回归恢复 | 保留叙述、心理与原书文风；移除快捷入口和五个网文技能的强制碎句、动作化与默认自动润色，补齐旧默认提示词指纹。 | 无存储或 IPC 变化，不改授权和模型选择；旧书磁盘规则不变，运行时优先原书文风。 |
| `2026-12-09` | `v2.1.2`（客户端与云端技能发布） | 单模型全链路、标准思考默认、章节文风锚点、写作约束与阶段技能清理 | 复用当前会话模型及 AGENTS 风格块，退役隐式双模型路由；正文锚点由作者选择，不自动升格。无新 IPC、依赖或作品格式迁移 | Web 端同步当前模型语义、锚点交互及阶段技能；默认交付排除兼容团队，更新有差异的现有工艺技能，保留授权与历史。生产构建、418 项包内容及公网哈希校验通过，第 1.2 节已同步实测 |
| `2026-12-09` | `v2.1.1`（中文网文 humanizer 增强，未发布） | 共享旁白规则、同段表达聚合、局部润色、中文工艺卡及章卡词表 | 无新增 IPC、依赖、存储字段；S8/S9 继续只读，display/gate/fix 与事实守恒不变，英文和剧本不变 | Web 复用 contracts 机检与现有润色流程；文件/IPC 数不变，未构建故首屏体积沿用基线；验收见去 AI 味改造记录。 |
| `2026-12-09` | `v2.1.1`（六类单智能体残留复查，未发布） | cloud-writing 工艺/参考卡、双语 Prompt、旧团队兼容入口、正文上下文与锚点 UI | 同一智能体按阶段规划/写作/自检/修订；明确正文任务且无结构变更时精简非当前目录；旧 `book_chapter_1` 提示重新手动选章，沿用替换/清除 CAS。旧团队默认不打包，配置 ID 保留兼容。 | 无新增 IPC、依赖或存储字段；未重新构建测量首屏体积。Web 复用阶段筛选与锚点提示，回滚仅撤增量。完整扫描与校验见 `docs/anti-ai-webnovel-refactor-plan.md` 六类复查记录。 |
| `2026-12-09` | `v2.1.1`（正文去 AI 味四项重构，工作树） | 章节锚点UI/AGENTS契约、共享机检、局部润色、云端正文源 | 停止首章自动升格；单章/多章人工选择；S1/S3/S5/S8/S9改提示；局部改写60%–150%并保留事实token；03独占带来源的原文短摘录 | 无新IPC/依赖/作品迁移；`book_chapters`元数据在既有标记块内；生产Renderer1459、测试549；第4.2节Worker需沿用新词法校验和角色隔离；本轮不构建/发布，首屏体积未重测，人工连读待验 |
| `2026-12-09` | `v2.1.1`（默认标准思考，工作树） | Renderer 会话 `run-settings.ts` 与模型设置回归 | 首次加载、切换及无效配置回退默认优先 medium；已保存手动选择保留，按模型能力校验 | 无协议、IPC、存储格式或文件数量变化；6 文件/81 项定向回归、Renderer vue-tsc 及边界检查通过，Web 会话沿用相同默认策略，包体积沿用最近构建实测 |
| `2026-12-09` | `v2.1.1`（双模型全链路退役，工作树） | Shell、对话框、侧栏/个人菜单、作品引导、五步操作、润色、旧配置、旧团队快捷栏 | 创作使用当前会话模型，不再提供双模型或自动阶段路由；旧 enabled 归一为 false，槽位仅兼容读取。删除 1 个生产 Vue 文件，无新增协议/IPC/存储 key | 覆盖此前“可选阶段模型”中间决定。26 文件/277 项定向回归、三项类型检查及 Renderer 边界通过，局部 Pass 保留；第 1.2 节生产 Renderer 文件数 1458 → 1457，测试仍 547；本轮未构建，包体积沿用最近实测 |
| `2026-12-09` | `v2.1.1`（Windows COS 发布） | 开书对话框、开书后处理与预设说明 | 开书移除双模型摘要/编辑器与自动初始化，不读取模型列表、不改写全局阶段偏好；独立阶段模型与旧载荷兼容保留，无新 IPC 或存储字段 | Web 端开书沿用作品信息、素材/技能选择及当前会话模型；生产构建与性能预算通过，第 1.2 节已同步实测指标。无新增依赖、云端部署或作品迁移 |
| `2026-12-09` | `v2.1.0`（开书移除双模型，工作树） | `CreateBookDialog`、开书后处理、Shell 与开书文案 | 开书不再读取模型列表、配置双模型或改写全局模型偏好；继续使用既有会话模型选择，独立阶段模型设置保留。无 IPC/持久化格式变更 | Web 开书同样与模型配置解耦；4 文件/36 项回归与 Renderer 类型/边界检查通过。未构建，首屏体积沿用最近实测基线；文件数与 IPC 数不变 |
| `2026-12-09` | `v2.1.0`（Windows COS 发布） | 单智能体 UI 与阶段模型收口、去 AI 味三阶段改造、同源正文机检与文风锚点 | 复用现有命令，AGENTS 写入载荷增加可选 `expectedContent` 乐观并发保护；旧作品不迁移。完整正文局部修订最多两轮，提案接受后 Core 回读生成参考 | Web 端同步同源机检、章卡验证、文风锚点与并发保护；无新 Preload 方法。按字符串版本规则由 2.0.9 升至 2.1.0；生产构建通过，第 1.2 节已同步实测指标；补齐 Main/Preload 对 contracts 子路径的生产构建解析。云端技能注册表不在本次部署范围 |
| `2026-12-09` | `v2.0.9`（单智能体 UI 收口，工作树） | Shell、Composer、阶段路由、设置/开书/绑定/引导与外控桥 | 移除失效团队配置入口与模式切换；规划/正文按阶段选择，手动选择取消 pending 路由；旧持久化与抽卡解析保留，无新 IPC/存储字段 | Web 端沿用单智能体与阶段模型行为；局部润色 Pass 保留。25 文件/303 项定向回归、三项指定类型检查及 Renderer 边界通过。本轮未构建，首屏体积沿用最近实测值；文件/IPC 数无新增，版本不变 |
| `2026-12-01` | `v1.9.4` (`c5297416`) | 全仓审计建档 | 建立 `42` 命名空间 / `280` 方法与存储、运行时基线；锁定四大裁剪决策 | 初始基线生效 |
| `2026-12-02` | `v1.9.5` (`5187cea7` / `abf10943`) | `pi-runtime-adapter`（`subagent-timeout.ts`、`agent-turn-retry.ts`、`subagent-lifecycle.ts`、`subagent-task-plan.ts`） | 子智能体硬超时由 60 分钟收敛为 `10 分钟` + 单轮 `3 分钟` 无响应超时；超时失败最多重试 `1 次`；新增同批重复任务拦截 | 第 `4.2` 节 `Realtime Agent Worker` 与网关 SSE 超时对齐 `≥ 10 分钟`，沿用单轮空闲超时与重试封顶 |
| `2026-12-02` | `v1.9.6` (`0f8aa605` / `50758ca3`) | `pi-runtime-adapter/maomao-writing-fetch.ts`、`utilities/agent-fetch-dispatcher.ts`、`dualModelPresets.ts` | 向毛毛云端显式透传 `thinkingLevel: "off"`；新增规划/正文角色档位预设；重置 Node `undici` 全局 Dispatcher 关闭默认 `300s` `headersTimeout`/`bodyTimeout` | 第 `4.2` 节服务端 Worker 启动入口须同步调用 `configureAgentFetchDispatcher()` 防止长思考被 `undici` 300s 隐式断流 |
| `2026-12-02` | `v1.9.7` (`cbb6c121` / `3ec9836d`) | `docs/migration/web-migration-checklist.md` | 将云端 Web 化可行性方案与迁移核对清单正式入库归档 | 无协议或存储结构变化 |
| `2026-12-02` | `v1.9.8` (`7c530e2d` / `4bc4129b`) | `contracts/long-book-genres.ts`、`renderer/utils/webnovelGenreSuites.ts`、`utilities/long-project-store/commit-chapter-text-files-batch.ts`、`resources/cloud-writing/*` | 长篇题材扩充至 `15` 类，新增四大商业开篇引擎与 `28` 个细分题材套件并升级云端套件至 `1.6.0`；修复批量提交章节时落点/伏笔目标刷新 | 第 `0.3` 节 `P0-3` 将 `webnovelGenreSuites.ts` 纳入按需懒加载；第 `3.2` 节长篇账本行级事务对齐最新批量提交语义 |
| `2026-12-03` | `v1.9.9`～`v2.0.0` (`308b2961` / `01be5afa`) | `contracts/agent-prompts/webnovel-craft.ts`、`pi-runtime-adapter/workspace-skill-references.ts`、`resources/cloud-writing/*` | 升级番茄大白话文风降维规则与去 AI 味参考卡预载匹配权重；云端长短篇套件升至 `1.6.1`、拆书标杆库升至 `1.4.1`（运行时资源合计 `60 / 64` 项） | 第 `4.2` 节云端技能预载逻辑直接复用；后续新增云端参考卡须留意 `64` 项授权资源上限 |
| `2026-12-03` | `v2.0.1` (`1bb002e0` 及工作区源码) | `contracts/session/commands.ts`、`contracts/team-output.ts`、`main/ipc/session-commands.ts`、`utilities/conversation-storage/team-result-query.ts`、`pi-runtime-adapter`（`team-dispatch-guard.ts`、`team-result-resolve.ts`、`tool-thinking-gear.ts`、`create-team-content.ts`）、`renderer`（`teamDispatchOnly.ts`、`useDualModelStageRouting.ts`、`AgentTeamDualModelBar.vue`、`scriptAdaptationHandoffExecution.ts`） | `session.prompt` 新增 `teamDispatchOnly` 纯委派模式与错误码 `ipc.team_dispatch_unavailable`；写稿工具新增 `source_result_id` / `source_section_id`（含 `state_source_*`）成果逐字直写与 20 层续补链解析；`TeamResultMetadata` 新增 `expectedSections` / `sectionLengths`；新增工具回合自动降思考档（`tool-thinking-gear`）、双模型阶段与审稿岗分流路由及剧本改编交接执行器拆分；首屏应用 JS 升至 `1,199,568 B`（`99.96%`） | 已同步更新第 `0.3`、`1.2`、`2.3`、`3.2`、`4.2` 节：`session.prompt` Web 契约透传 `teamDispatchOnly`；`conversation_team_results` 补齐分段布局字段；服务端提案接受支持按 `source_result_id` 直写；`user_settings` 纳入 `dual_model_workflow` 跨端同步 |
| `2026-12-03` | `v2.0.1`（网文评审修正） | `writing-context-anchors.ts`、`workspace-skill-references.ts`、网文开书与日常提示词、云端网文参考卡和长篇编辑室 | 已保存作品按完整文风锚点的套件标识预载题材方法卡与标杆卡；长篇字数审查采用作品赛道预设 | 第 `4.2` 节 Web Worker 复用相同参考卡选择逻辑；第 `1.2` 节同步更新首屏实测体积 |
| `2026-12-03` | `v2.0.1`（题材套件路由修正） | `writing-context-anchors.ts`、`applyCreateBookWebnovelSetup.ts`、`workspace-skill-references.ts` | 作品 `AGENTS.md` 独立保存题材套件，兼容旧文风锚点并在更新文风时保留原套件；参考卡同分时优先使用已存套件和题材 | 第 `4.2` 节同步读取顺序与排序，首屏应用 JS 实测 `1,199,671 B` |
| `2026-12-03` | `v2.0.1`（开书界面） | `CreateBookDialog.vue` | 长篇和短篇开书时始终显示高级自定义选项 | Web 开书表单沿用常显分区 |
| `2026-12-03` | `v2.0.1`（长篇开书默认绑定） | `CreateBookDialog.vue`、`BookLibraryBindings.vue`、`BookAgentTeamBindings.vue`、`applyCreateBookWebnovelSetup.ts` | 预选当前云端目录可用的长篇技能和编辑室团队，保存表单最终选择 | Web 开书表单复用目录过滤与预选规则，通过现有创建接口保存引用 |
| `2026-12-03` | `v2.0.1`（正文指令识别） | `workspace-skill-references.ts` | 识别中英文直接写稿指令，章卡、大纲和显式禁止写正文的指令跳过去 AI 味参考卡的自动预载 | 第 `4.2` 节 Web Worker 复用正文指令识别规则 |
| `2026-12-04` | `v2.0.2` | `long-book-genres.ts`、`webnovel-genre-suites/`、`writer-style-exemplar.ts`、`maomaoCloudSkillService.ts`、`model-config-store.ts` | 长篇题材新增种田和快穿，细分题材套件扩至 `74` 个；写作运行时使用题材与文风参考；并发云端技能目录和解析请求合并；模型配置读取避免重复落盘 | 第 `4.2` 节 Worker 复用题材与参考选择规则，技能请求合并须按账号及会话授权隔离；第 `1.2` 节同步发布构建指标 |
| `2026-12-04` | `v2.0.2`（启动更新提示） | Main 启动入口、`startup-update.ts`、`update-service.ts`、原生语言文案、`SidebarProfileMenu.vue` | 安装版显示主窗口后在后台检查 COS，用户分别确认下载和重启安装 | 第 `2.1` 节将启动提示列入桌面专属更新流程，第 `1.2` 节同步首屏应用 JS 实测体积 |
| `2026-12-04` | `v2.0.2`（五步渐进开书） | `webnovelStarterSteps.ts`、`webnovelStarterPrompts.ts`、`AgentConversation.vue`、`resources/cloud-writing/webnovel-{long,short}/*` | 开书对话引导由 3 步拆细为 5 步（故事框架 → 核心人设 → 黄金三章并统一落盘 → 第 1 章章卡 → 第 1 章正文），强化 `ask_user_question` 选项卡片互动并聊完第 3 步后统一落盘；同步约束长/短篇云端团队立项不抢跑 | 无协议或存储变更；首屏应用 JS 保持 `1,199,791 B`（提示词正文仍在异步 chunk） |
| `2026-12-04` | `v2.0.2`（长篇写审提速） | `pi-runtime-adapter`（`subagent-child.ts`、`drafting-context-prefetch.ts`、`run-tools.ts`、`team-result-store.ts`、`team-output-policy.ts`、`team-dispatch-guard.ts`、`long-agent-tools/target.ts`） | 放开 `04` 审稿低思考快审封顶覆盖老双模型 `custom` 绑定；`draftingContextPreparation` 在未选中章节时自动回退至首个未写章卡/首空分节并支持按任务 `chapter_` ID 精准预载；`03` 返修任务自动直传最近初稿+审稿单并禁用广域 `search`；强化免二次终审与防扫库纪律；顺手修复缺省 `world_reveals` 占位 `file_` ID 校验 | 无契约/存储或前端首屏体积变化；第 `4.2` 节 Web Worker 直接复用同源 `pi-runtime-adapter` 提速逻辑 |
| `2026-12-04` | `v2.0.3` | `startup-update.ts`、网文开书与团队写审、更新发布脚本 | 将启动更新提示、五步开书、团队成果直写及长篇写审提速纳入已提交源码，Windows 发布前校验迁移基线 | 沿用第 `2.1` 节桌面更新边界与第 `4.2` 节写作运行时契约，第 `1.2` 节刷新文件计数，实测首屏应用 JS `1,199,791 B` |
| `2026-12-04` | `v2.0.4`（选项卡片交互优化） | `AgentUserInputCard.vue`、`AgentUserInputCard.css`、`agentUserInputCard/{zh-CN,en-US}.ts`、`ask-user-question-tool.ts`、`prompts-{writing,long}-rules.ts`、`webnovelStarterPrompts.ts` | 多题选项卡片支持顶部问题切换标签、已选摘要回显、「上一题」返回改选及全部完成后统一「确认提交」；单题仍保持一键直出；工具与提示词允许提供“需要微调”等选项并同时提醒下方自定义输入，用户选中“需要微调”后立即跟进后续选项卡片追问具体调整维度 | 无契约或存储变更；第 `1.2` 节同步双语 i18n 数据体积 `856,322 B` 与测试文件计数，首屏应用 JS 维持 `1,199,791 B` |
| `2026-12-05` | `v2.0.5`（Hajimi 工具调用恢复） | `pi-runtime-adapter/provider-runtime.ts`、`pi-runtime-adapter/tool-stream.ts` | Hajimi OpenAI-compatible 请求关闭并行工具调用；未命名的工具调用在 Agent 处理前转为不可执行的 `unknown_tool`，由既有工具错误结果回送模型，避免事件校验中止整轮 | 第 `4.2` 节 Realtime Agent Worker 复用同一供应商级参数与未命名工具恢复；无契约、存储、Preload、Renderer 首屏或 IPC 变化，第 `1.2` 节指标不变 |
| `2026-12-09` | `v2.0.9`（小说语剧分离与本书文风自举，工作树未发布） | `contracts/prose-quality`、局部修订 Runner、角色策略、章卡校验、正文接受协调器 | `fix` 两轮上限、完整团队回收、角色上下文隔离、首章机检后自举；用户 Anchor 永不自动覆盖。现有 AGENTS 写入增加可选 `expectedContent`，Core 原子事务 CAS | 第 `4.2` 节复用同源 Worker 规则；未增加 IPC/Preload 方法，Renderer 当前非测试文件 `1458`、测试 `547`（含并行任务）；首屏体积未重测，不将旧发布值当作本轮构建结果 |
| `2026-12-07` | `v2.0.6`（正文叙事质感与机检） | `prose-paragraphs.ts`、`prose-ai-signals.ts`、`prose-geometry.ts`、网文参考卡及编辑室 | 共享正文切片与 P1 起算段号；对白剥离后按硬套词族计数，PASS 显示 1–2 次提示；11 类软告警附计数和最多 3 个段号。保留无空格编号和内含英文句点的旧标题兼容，`连X都` 告警以对白边界断开。02 补主角内驱与群像设计，03 静默写前三问，04 第三道门禁做最小段落返修；技能内容版本保持 1.7.0 | 第 `4.2` 节 Worker 同源复用；契约、存储、Preload、Renderer 与 IPC 指标不变。验收覆盖信号单测、写作提案与团队交接回归、技能包及类型检查；按本次文件差异回滚，文学质感保留作者连读判断 |
| `2026-12-07` | `v2.0.6`（团队续补链完整性） | `team-result-resolve.ts`、`team-result-store.ts`、`subagent-lifecycle.ts` | 子任务按本批交付判定完成，自动拆批依赖正常接续。整链校验合并必交与历史缺项，缺项时报告部分成果并收起全文回执 | 第 `4.2` 节 Worker 同源校验，首屏与 IPC 指标不变 |
| `2026-12-07` | `v2.0.7`（启动更新提示修正） | `main/startup-update.ts`、`main/startup-update.test.ts` | 主窗口在检查或下载期间隐藏或最小化时，恢复显示后再提示。弹窗前重新核对版本和更新状态，下载与重启均需用户确认 | 沿用第 `2.1` 节桌面更新边界，首屏与 IPC 指标不变 |
| `2026-12-07` | `v2.0.7`（传统修仙题材套件） | `webnovel-genre-suites/xuanhuanXianxia.ts`、`workspace-skill-references.ts`、网文技能包 | 仙侠与玄幻可选传统修仙，套件增至 `75` 个。传统修仙和宗门争锋匹配玄幻仙侠方法卡及传统修仙执行卡。长短篇技能元数据 `1.7.1`，标杆库 `1.5.1`，合计 `64 / 64` 项运行时资源 | 第 `4.2` 节同步参考卡标签路由。第 `1.2` 节首屏应用 JS 实测 `1,199,791 B`。回滚按本次套件、匹配器和技能包差异操作，正文质感由作者连读确认 |
| `2026-12-07` | `v2.0.7`（玄幻脑洞与都市概念脑洞） | `webnovel-genre-suites/`、`workspace-skill-references.ts`、现有脑洞执行卡及两张长篇方法卡 | 玄幻、仙侠新增玄幻脑洞，都市、科幻新增概念规则方向，合计 `77` 个套件。长短篇技能沿用待发布的 `1.7.1`，标杆库沿用 `1.5.1`，资源合计 `64 / 64` | 第 `4.2` 节同步完整词路由，首屏应用 JS 实测 `1,199,791 B`。回滚可撤销本条对应的套件、词表和参考卡差异，正文质感由作者连读确认 |
| `2026-12-07` | `v2.0.7`（网文参考卡评审修复） | `workspace-skill-references.ts`、都市脑洞套件及相关参考卡 | 无套件作品按提示中的完整复合题材加权，悬疑规则与都市系统分流，恢复「奇趣」匹配。悬疑规则执行卡支持仅凭提示中的「规则怪谈」预载。传统修仙执行卡按作品档位区分 B 档长线和 A 档快打字数 | 第 `4.2` 节沿用同源路由，验收覆盖未保存套件的实际卡片匹配 |
| `2026-12-08` | `v2.0.7`（工作区修复） | `ConversationComposer.vue`、`AgentConversation.vue`、`pending-review.ts` | 未结算提案计数按每个文件的当前 lane 版本计算。发送拦截提示增加审阅跳转 | 无契约、存储、Preload、IPC 或生产文件数量变化；第 `1.2` 节更新首屏应用 JS 为 `1,199,918 B`，预算余量 `82 B`。沿用第 `2.3` 节提案审批语义 |
| `2026-12-08` | `v2.0.7`（长篇题材卡抽象化与样本合集） | `resources/cloud-writing/webnovel-{long,exemplars}/*`、`workspace-skill-references.ts`、`workspace-selected-skills.ts`、`maomaoCloudWebnovelPackages.test.ts` | 7 张长篇题材卡与黄金三章卡改为槽位写法，20 张执行卡拆出只读样本；团队 `01` 先问缺失前提，`04` 另查样本挪用。长篇升 `1.8.0`、执行卡升 `1.6.0`。样本各合并为 1 份只读合集，运行时资源长篇 28、执行卡 23；预载选卡显式排除 `references/samples/`，样本仅 `load_skill` 按需读取 | 第 `4.2` 节 Web 预载沿用同一排除规则；无契约、存储、IPC 或首屏体积变化。`1.8.0` / `1.6.0` 尚未发布云端 |
| `2026-12-08` | `v2.0.7`（去 AI 味第 1 批） | `agent-entry.ts`、正文机检与提案/团队回执、网文写审提示词、长短篇技能包及执行卡 | 默认只显示，新增 S 编号、配额、档位与段落证据；写审分卡，章卡补齐结构项。长篇 `1.8.0`、短篇 `1.7.1`、执行卡 `1.6.0` 版本不变，资源分别 `29 / 16 / 23`，未发布 | 第 `4.2` 节复用同源机检与角色预载；无 IPC、存储或 Renderer 文件数量变化。第 2 批在本条续记；回滚仅撤本批差异，效果以作者连读为准 |
| `2026-12-08` | `v2.0.7`（长篇短剧改编向反同质化） | 长篇题材套件、story-slots 契约、样本复用机检与团队提示 | 开书禁止盲抽，先确认 2–3 个作者核心槽位；第 3 步持久化 `maomao:story-slots` 七槽位契约，后续章节引用并轮换冲突载体/钩子。04 自动核对【样本挪用机检】回执；静态校验拦截题材卡样本泄漏。长篇 `1.8.0`（29 项）、执行卡 `1.6.0`（23 项）不变 | 改动文件位于按需加载的 lazy chunks，app-ready JS 影响 `0 B`；回滚逐项撤销本轮改动，作者连读体验仍需人工确认 |
| `2026-12-09` | `v2.0.8`（发版与外控桥按需加载） | `WorkspaceShell.vue`、`useExternalControlBridge.ts`、网文反同质化与去 AI 味、修改提案审批恢复及云端网文技能包 | 外部控制桥改为挂载后按需动态加载（仅在存在 `externalControl` 时注册并在卸载时清理），将首屏应用 JS 压降至 `1,190,206 B`（余量 `9,794 B`）；随 `v2.0.8` 一并打包发布长篇抽象化/反同质化、去 AI 味 S1–S22 写审分卡与修改提案审阅恢复，并同步发布云端网文技能包 | 第 `1.2` 节同步 `v2.0.8` 首屏应用 JS 实测值 `1,190,206 B`；`externalControl` 仍列第 `2.1` 节云端下线范围，按需加载不增加任何 Web 迁移负担 |
| `2026-12-09` | `v2.0.8`（工作树，未发布） | `main/ai-diagnostic-*`、`main/diagnostic-export*`、`preload/diagnostics-api.ts`、`contracts/diagnostics.ts`、常规设置页 | 新增 `system.exportDiagnostics` 命令与 `system.exportDiagnostics` Preload 方法；Main 记录脱敏 AI 运行元数据并按大小轮转，导出时重建安全字段 ZIP。Preload 叶节点由 `280` 增至 `281`，命令信封由 `239` 增至 `240`；生产构建应用 JS `1,191,159 B`、双语语言数据 `857,064 B`，仍低于预算 | Web 端将日志转为后端诊断事件与受控下载，不迁移本机路径、Electron 对话框或本地日志文件；当前桌面改动尚未发布 |
| `2026-12-09` | `v2.0.8`（创作域单智能体，工作树） | Main 创作路由、Renderer 日常运行设置、Pi 工作区计划/工具/共享内核、技能预载与上下文恢复 | 旧客户端团队参数不再开启派发，UI 默认单智能体并隐藏成员路由；目录/摘要定位后精读目标并用既有提案写入。没有新增协议、IPC、Preload 或存储字段。保留独立整书拆解和云端团队目录/绑定管理 | Realtime Worker 绝对时限 `10 分钟`、取消宽限 `5 秒`；模型慢失败阈值严格大于 `90 秒` 且在既有预算内至多重试一次。十九个定向测试文件、一百九十四项通过；类型检查、Renderer 边界与本地化检查通过。版本基线保持 `v2.0.8` |

| `2026-12-09` | `v2.0.9`（Windows COS 发布） | 创作域单智能体、AI 诊断导出、修改提案审阅、网文写作规则与模型兼容 | 汇总当前工作区改动并构建 Windows x64 NSIS；新增诊断导出沿用既有系统命令命名空间，叶节点方法为 `281`、命令信封为 `240`；创作域默认单智能体，保留提案审批及云端鉴权 | 生产构建、417 项包内容和公网 SHA-256 校验通过，已发布 `2.0.9`；第 `1.2` 节同步实测量化指标。Web 端复用单智能体运行边界，将诊断导出适配为后端事件与受控下载，不迁移本机路径和原生对话框。未改变存储格式或部署云端技能服务 |

| `2026-12-09` | `v2.1.2`（长篇预设职能隔离，工作树未发布） | `contracts/session`、会话摘要与 Preload/Main、Pi 长篇上下文/工具/章卡门禁、Renderer 长篇会话 | `session.prompt` 增加可选 `conversationRole`（`auto / planning / drafting / review`）；摘要持久化角色，旧记录按 `auto` 兼容；模型/思考/温度按本书及职能分域。规划、正文、审稿使用独立上下文与确定性写入限制；规划文本及交接校验黑话与 AI 总结腔 | 仍用现有命令信封与存储，无新增 IPC/Preload 方法；第 `2.3` 节与 `4.2` 节同步可选字段及 Worker 执行边界。云端鉴权保持既有链路。本轮验证结果见 `MIGRATION_PLAN.md`，不视为已发布或人工连续体验通过 |


| `2026-12-09` | `v2.1.2`（哈吉米空回复恢复，本地未发布） | `pi-runtime-adapter/agent-turn-retry.ts`、`empty-response-recovery.ts`、Main 脱敏诊断及导出 | 空回复在原有预算内只续接一次，临时提示不入历史，保留已完成工具；区分只有思考、无内容截断及内容过滤，导出保留四类失败标签 | 第 `4.2` 节 Worker 复用同一恢复与分类逻辑；不新增契约、IPC、Preload 或 Renderer 文件，第 `1.2` 节结构指标不变，更新本次完整构建的首屏实测值。源码修复不代表已发布；验证见 `MIGRATION_PLAN.md` |

---

## 1. 仓库现状量化基线与可行性总评

### 1.1 核心结论

**可行性评级：高（核心前端与智能体内核代码复用率 80%～85%，无音视频转码或原生客户端硬件锁死项）。**

支撑高可行性的四项代码事实：

1. **Renderer 天然具备纯 Web 基因**：`tools/check-renderer-boundary.mjs` 已在 CI 强制保证 `apps/desktop/src/renderer/` **零引入** `electron`、`node:*`、`sqlite` 或 `@maomaoxiezuo/pi-runtime-adapter`；正文编辑器基于 100% 浏览器原生 DOM 的 ProseMirror（含中文输入法合成保护与 Myers 块级偏移对齐）。
2. **业务数据天然以 ID 寻址**：`catalogIndexStore`、`longWorkspaceStore`、`conversationStore`、`layoutStore` 四个核心 Pinia Store **零本机路径泄漏**；长篇内部文档引用（如 `long/chapters/<hash32>/body.md`）已是可移植的虚拟相对键。
3. **无真实原生 C++ 运行包袱**：全仓无 `ffmpeg`、无本地浏览器爬虫侧车（砍掉番茄下载后）、无本地脚本执行（`tool-entry.ts` 仅 3 行空壳）；唯一使用的原生内置模块是 Node 24 自带的 `node:sqlite`（仅用于 `conversations.sqlite`），在服务端可直接由 PostgreSQL 替代。
4. **核心 AI 与商业规则已在毛毛云端闭环**：登录鉴权、写作模型目录与代理（生产态 `ModelConfigStore` 已强制仅允许 `maomao-writing` 云端模型）、云端技能包与原生团队配置均已走毛毛云端 API。

### 1.2 代码规模与边界量化基线（`v2.2.0` 发布工作树）

> 12 月 11 日白话正文增量只改既有运行时和测试，不改变 Renderer 首屏、文件数或 IPC 数。

| 审计项 | 精确基线数值 | 关键位置 |
| :--- | :--- | :--- |
| Preload 暴露顶层命名空间 | `42` 个（另有 `5` 个二级子命名空间） | `apps/desktop/src/preload/index.ts`、`packages/contracts/src/preload-api.ts` |
| Preload 暴露叶节点方法总数 | `282` 个（`276` 请求方法 + `6` 事件订阅方法） | `240` 个走 `deepwrite:command` 信封，`17` 个独立 `invoke`，`1` 个 `send`，`4` 个事件通道 |
| 锁定裁剪决策后需保留/适配方法数 | **`200` 个**（直接砍掉 **`82` 个**桌面专属/已裁减方法，瘦身 **29.1%**） | 详见第 `2.3` 节全量映射总表 |
| Renderer 生产文件总数 | `1,468` 个 `.ts`/`.vue`（另含 `556` 个测试文件；2026-12-12 发布工作树实测） | `apps/desktop/src/renderer/` |
| 直接访问 `window.maomaoxiezuo` 的生产文件 | `57` 个文件 / `154` 处引用（2026-12-12 发布工作树实测） | 其余核心协调器已支持 `api: () => MaomaoxiezuoApi` 注入 |
| 首屏应用 JS 包体积 / 预算上限 | `1,199,226 B` / `1,200,000 B`（2026-12-14 v2.2.0 发布构建实测，占用率 **`99.94%`**，余量 **`774 B`**） | `tools/check-renderer-build.mjs`（另含双语 i18n 数据 `854,232 B`） |
| 桌面端本地进程拓扑 | `1` Main + `3` UtilityProcess（`core`、`agent`、`tool`）+ `1` SQLite Worker 线程 | `apps/desktop/src/main/supervisor.ts`、`apps/desktop/electron.vite.config.ts` |

---

## 2. 全量接口与功能去留核对表

### 2.1 明确下线删除的功能与接口清单（共砍掉 12 个整块命名空间 + 10 个局部方法 = 82 个方法）

| 类别 | 命名空间 / 方法 | 方法数 | 涉及源码位置 | 下线依据与前端清理点 |
| :--- | :--- | :---: | :--- | :--- |
| **产品决策砍掉** | `fanqie.*` | 12 | `extras/fanqie/`、`renderer/src/extras/fanqie-download/`、`tools/fanqie-font-map/` | 已确认云端不要番茄资料下载；移除「更多功能」中的番茄入口卡片与路由视图 |
| **产品决策砍掉** | `imageModels.*` + `bookIdentity.renderCover` / `cancelRender` | 7 | `main/image/`、`preload/image-models-api.ts`、`useImageModelSettings.ts`、`useCoverRenderQueue.ts` | 已确认不需要封面 AI 生图；移除设置页「图片模型」面板与封面工作台 AI 出图按钮/队列 |
| **产品决策砍掉** | `voice.*` | 6 | `main/voice/`、`preload/voice-api.ts`、`useVoiceInput.ts`、`VoiceSettingsPanel.vue` | 已确认不需要语音输入；移除对话输入框麦克风按钮与设置页「语音模型」面板 |
| **已停用残余清理** | `marketplace.*` | 18 | `preload/marketplace-api.ts`、`SkillMarketplacePage.vue`、`contracts/src/marketplace*.ts` | 上游技能广场早已停用（统一用毛毛云端技能库），趁 Web 化彻底清除死代码 |
| **已停用本地团队写操作** | `agentTeams.create` / `rename` / `delete` / `save` / `saveBuiltins` / `download` / `install` | 7 | `preload/agent-teams-api.ts`、`main/agent-team-package-service.ts` | 云端团队模式下本地增删改与离线包导入导出早已禁用，仅保留 `list` / `setEnabled` / `setBookBinding` / `setMemberModel(s)` |
| **已停用非毛毛模型接口** | `models.refreshFree` / `setFreeModelEnabled` / `refreshOfficial` / `queryOfficialBalance` / `saveOfficialToken` / `clearOfficialToken` / `saveSiteOfficialToken` / `clearSiteOfficialToken` / `refreshSiteOfficial` / `querySiteOfficialQuota` / `mergeSiteOfficialQuota` / `setSiteOfficialModelEnabled` / `save` / `test` / `listRemote` | — | `preload/session-models-api.ts`、`preload/site-official-models-api.ts`、`main/deepwrite-*model-config.ts` | 生产环境 `assertCloudWritingModels` 已强制仅允许毛毛云端 writing 模型；Web 端精简为只读云端可用模型列表与容量解析（`list` / `resolveCapacity`），可按需保留 `models` 兼容空方法或一次性瘦身（下表先按兼容瘦身计） |
| **云端天然替代** | `deviceSync.*` | 1 | `extras/device-sync/`、`utilities/device-sync-*.ts` | Web 端天然跨设备实时在线读写，不再需要 WebDAV 双端同步与冲突合并向导 |
| **云端天然替代** | `cloudBackup.*` | 5 | `extras/cloud-backup/`、`CloudBackupPage.vue` | 退役机器码直传阿里云 OSS 机制；改为个人空间单书/全量 `.zip` 浏览器下载与老客户端上云导入 |
| **桌面壳专属** | `externalControl.*` | 3 | `extras/external-control/` | 本地 stdio + Unix Socket / Named Pipe 入站 MCP 服务，Web 端不适用 |
| **桌面壳专属** | `updates.*` | 5 | `main/startup-update.ts`、`main/update-service.ts`、`scripts/maomao-release/` | Web 端发版即全员生效，移除启动更新提示及客户端检查、下载和重启安装流程 |
| **桌面壳专属** | `storageSettings.*` + `workspaceDirectory.*` | 7 | `main/storage-settings-*.ts`、`main/workspace-directory-store.ts`、`StorageSettingsPanel.vue` | Web 端无本地 `userData` 与 `DeepWriteBooks` 路径管理，移除「设置 → 存储」面板 |
| **桌面壳专属** | `windowFrame.*` + `textContextMenu.*` + `generalSettings.openNotificationSettings` + `appAlerts.acknowledgeDesktop` + `conversationPersistence.onBeforeClose` | 7 | `main/window-frame.ts`、`main/text-context-menu.ts`、`WindowFrame.vue` | 无边框窗口按钮、Electron 原生右键菜单、系统设置跳转及窗口关闭阻塞刷盘在浏览器中移除（页面卸载刷盘改用 `visibilitychange` + `fetch keepalive`） |

---

### 2.2 保留功能但需改造端侧交互形态的 6 个专项点

1. **文件导入（替换 10 处 `dialog.showOpenDialog`）**
   - 涉及：短篇/长篇拆书源导入、长篇章节文件夹续写导入、旧版 WriteClaw `.zip` / Portable `.json` 导入、素材库外部 `.txt/.md/.docx/.pdf` 导入、资料包 `.zip` 导入、正文插图上传、自定义字体 `.ttf/.otf/.woff2` 上传、封面本地底图上传。
   - Web 做法：前端统一替换为 `<input type="file" multiple>`、文件夹 `<input webkitdirectory>` 与拖拽区；大文件（如几十 MB 的整书 TXT / ZIP）先直传或分片上传至服务端临时暂存对象，返回 `previewId` 后完全复用现有的两阶段校验与确认命令。
2. **文稿与资料导出（替换 6 处 `dialog.showSaveDialog`）**
   - 涉及：短篇/剧本导出（`.docx` / `.epub` / `.md` / `.txt`）、长篇导出（单文件 `.md`/`.txt` 或按卷章分文件夹）、素材资料包 `.zip`、会话记录 `.json`、封面 `.png`。
   - Web 做法：
     - 服务端流式生成并返回 `Content-Disposition: attachment` 触发浏览器下载；返回值由 `{ filePath }` 改为 `{ status: "saved", fileName }`。
     - **多文件导出统一打 ZIP**：长篇「按卷/章目录结构导出」与短篇「含本地插图的 Markdown 导出」在服务端用现有纯内存 `zip-writer.ts` 打包成单个 `.zip` 输出；长篇导出改为后端按 `bookId` 直接读库拼装，禁止前端再把整书所有章节字符串放在请求体上传。
     - **封面缩放脱离 Electron**：`extras/book-identity/cover-export.ts` 中的 `electron.nativeImage` 替换为服务端 `sharp` 或前端 `<canvas>`。
3. **3 个自定义资源协议切换 HTTPS / COS 签名 URL**
   - `deepwrite-book-image://asset/<projectType>/<projectId>/<filename>` → 后端鉴权跳转或短期签名 COS URL（正文 Markdown 源码仍存相对路径 `images/<filename>`，保持便携导入导出 100% 兼容）。
   - `maomaoxiezuo-cover://asset/...` → COS 签名 URL（配合腾讯云数据万象实时缩放参数替代本地 `.thumb.jpg` 物理冗余文件）。
   - `maomaoxiezuo-font://...` → 用户个人空间 COS 字体文件签名 URL（通过标准 `FontFace` API 动态注入文档）。
4. **腾讯朱雀 AI 检测页去 `<webview>` 化**
   - `ZhuqueDetectionPage.vue` 移除 Electron 专属 `<webview>` 标签，改为展示字数/分段概览 + **「一键复制待检正文并新窗口打开腾讯朱雀检测页」**。
5. **补齐轻量 URL 路由同步（`vue-router`）**
   - 当前应用无 `vue-router`，完全依赖 `layoutStore.ts` 内存字段。Web 端需映射核心 URL（如 `/workspace`、`/books/:bookId`、`/decomposition/:jobId`、`/analysis/:kind`、`/settings/:section`），使浏览器前进/后退、F5 刷新恢复当前作品章节、以及多标签页同时对照两本书正常工作。
6. **Web 鉴权会话安全改造**
   - 将桌面端写入本地 `maomao-auth.json` 的长期 `refreshToken` 改为由 Web BFF 下发 `HttpOnly; Secure; SameSite=Lax` Cookie 维护，前端仅在内存中持有短效 `accessToken`（或同源 Cookie + CSRF 防护），并完整保留 `maomao-authenticated-fetch.ts` 的单次并发续期与 401 重试语义。

---

### 2.3 `window.maomaoxiezuo` 全量 42 命名空间映射总表

动作标记说明：
- `DELETE`：Web 端直接移除
- `ADAPT`：保留业务能力，改造端侧上传/下载/URL/Cookie 交互
- `KEEP_RPC`：协议载荷保持不变，由 IPC 切换为 HTTPS JSON RPC / REST
- `KEEP_SSE`：由 Electron `ipcRenderer.on` 切换为标准 `EventSource` / `fetch` 流式 SSE

| # | 顶层命名空间 | 原方法数 | Web 保留数 | 处置动作 | 目标云端归属与改造说明 |
| :---: | :--- | :---: | :---: | :--- | :--- |
| 1 | `maomaoAuth` | 3 | 3 | `ADAPT` | 对接毛毛云端登录，Refresh Token 改走 `HttpOnly` Cookie |
| 2 | `maomaoCloudSkills` | 4 | 4 | `KEEP_RPC` | 云端 BFF 内存缓存目录与授权校验；完整技能及片段库不下发浏览器。作者要求的初始锚点走专用单片段投影，只返回出处和真实正文，独立于技能选择并经 Core CAS 保存 |
| 3 | `catalog` | 38 | 36 | `ADAPT` / `KEEP_RPC` | 短篇/剧本/素材库/本地技能库 CRUD 迁入 PG；移除 `openProject`/`unregisterProject` 磁盘文件夹挂载概念，`chooseExternalLibraryEntries` 改为文件上传 |
| 4 | `long` | 27 | 25 | `ADAPT` / `KEEP_RPC` | 长篇工作区、文档、检索与连续性账本迁入 PG+COS；移除 `openExisting`/`unregister`，3 处本地导入改为上传暂存 |
| 5 | `versions` | 3 | 3 | `KEEP_RPC` | 文档最近 50 版历史列表、回读与回滚，底层 `.md.gz` 存 COS |
| 6 | `bookImages` | 1 | 1 | `ADAPT` | `pick` 改为浏览器选图/粘贴直传个人 COS 空间并返回相对文件名 |
| 7 | `bookTemplates` | 3 | 3 | `KEEP_RPC` | 开书模板存入 PG 用户配置表 |
| 8 | `libraryPackage` | 4 | 4 | `ADAPT` | 资料包 `.zip` 改为浏览器上传预览导入与流式下载导出 |
| 9 | `longMaterialPack` | 7 | 7 | `KEEP_RPC` | 长篇资料包解析、预览、转换与指南应用迁入后端领域服务 |
| 10 | `manuscript` | 2 | 2 | `ADAPT` | 服务端按 `bookId` 读库流式生成 `.docx`/`.epub`/`.md`/`.txt`/`.zip` 下载 |
| 11 | `session` | 4 | 4 | `KEEP_RPC` + `KEEP_SSE` | `prompt`（含可选 `conversationRole` 职能，缺省 `auto`；保留旧 `teamDispatchOnly` 载荷兼容） / `abort` / `submitUserInput` / `steer` 经 Web 网关路由至 `Realtime Agent Worker` |
| 12 | `events` | 1 | 1 | `KEEP_SSE` | 替代 `deepwrite:event`，基于 SSE + `Last-Event-ID (seq)` 推送智能体流式增量与后台拆书进度 |
| 13 | `conversationPersistence` | 18 | 17 | `ADAPT` / `KEEP_RPC` | 增量日志 `commit`/`stage`/分页查询与 `teamResult`（含 `expectedSections` / `sectionLengths` 分段边界元数据）迁入 PG+COS；移除 `onBeforeClose` 桌面关窗钩子 |
| 14 | `conversationExport` | 4 | 1 | `ADAPT` | 简化为单次服务端流式导出会话 `.json` 下载（无需前端分块写本地盘） |
| 15 | `models` | 17 | 3 | `ADAPT` | 仅保留云端 writing 模型 `list`、`resolveCapacity`（及必要的云端连接检测），清理 14 个旧版免费/官方/自填 Key 接口 |
| 16 | `modelUsage` | 1 | 1 | `KEEP_RPC` | 查询个人模型 Token 用量统计（读 PG 用量汇总表） |
| 17 | `workspaceAgents` | 3 | 3 | `KEEP_RPC` | 短篇/剧本单智能体配置覆盖存 PG 用户配置表 |
| 18 | `longAgents` | 3 | 3 | `KEEP_RPC` | 长篇阶段智能体配置覆盖存 PG 用户配置表 |
| 19 | `libraryAgents` | 3 | 3 | `KEEP_RPC` | 素材/技能库智能体配置存 PG 用户配置表 |
| 20 | `agentTeams` | 12 | 5 | `KEEP_RPC` | 保留 `list`、`setEnabled`、`setBookBinding`、`setMemberModel`、`setMemberModels`；移除 7 个已禁用的本地团队写/装包方法 |
| 21 | `extrasAgents` | 4 | 4 | `KEEP_RPC` | 扩展智能体任务发起与个人预设档案配置（`profiles.*`）迁入服务端 |
| 22 | `shortBookAnalysis` | 5 | 5 | `ADAPT` | `chooseSources` 改为浏览器文件上传，其余列表/加载/删除存 PG+COS |
| 23 | `longBookAnalysis` | 6 | 6 | `ADAPT` | `chooseSource` 改为浏览器上传 TXT/章节目录，章节校对与范围确认存 PG+COS，50 章流水线移入后台队列 |
| 24 | `longBookDecomposition` | 9 | 9 | `KEEP_RPC` | 全部 9 个接口保留，但把原本跑在前端标签页的 `engine.ts` 循环移入服务端 BullMQ 后台 Worker |
| 25 | `longBookTransformation` | 10 | 10 | `KEEP_RPC` | 关联剧本改编对话准备与历史旧版批量任务读取迁入后端 |
| 26 | `bookIdentity` | 12 | 10 | `ADAPT` | 保留书名/简介/封面构思、本地传图排版与采用；**删除 `renderCover`、`cancelRender`** |
| 27 | `appearance` | 5 | 5 | `ADAPT` | 主题字号外观存 PG；自定义字体上传至个人 COS 并返回签名 URL |
| 28 | `generalSettings` | 3 | 2 | `ADAPT` | 保留 `list`、`save`；删除 `openNotificationSettings`（改用浏览器 Web Notification 权限） |
| 29 | `appAlerts` | 2 | 1 | `ADAPT` | 保留云端公告拉取 `get`，已读状态存用户配置或 `localStorage` |
| 30 | `system` | 1 | 1 | `KEEP_RPC` | 映射为 `/api/health` 服务健康检查 |
| 31 | `fanqie` | 12 | 0 | `DELETE` | 决策确认：云端移除番茄资料下载 |
| 32 | `imageModels` | 5 | 0 | `DELETE` | 决策确认：云端移除封面图片模型配置与测试 |
| 33 | `voice` | 6 | 0 | `DELETE` | 决策确认：云端移除语音输入与语音模型配置 |
| 34 | `marketplace` | 18 | 0 | `DELETE` | 清理已停用的上游技能广场 |
| 35 | `deviceSync` | 1 | 0 | `DELETE` | 云端在线实时同步天然替代 WebDAV |
| 36 | `cloudBackup` | 5 | 0 | `DELETE` | 退役机器码阿里云 OSS 备份，改用全库 ZIP 下载与老客户端迁云工具 |
| 37 | `externalControl` | 3 | 0 | `DELETE` | 移除本地 stdio MCP 入站服务 |
| 38 | `updates` | 5 | 0 | `DELETE` | 移除桌面端自动更新 |
| 39 | `storageSettings` | 5 | 0 | `DELETE` | 移除本地 `userData` / 工作目录存储面板 |
| 40 | `workspaceDirectory` | 2 | 0 | `DELETE` | 移除本地工作目录选择器 |
| 41 | `windowFrame` | 2 | 0 | `DELETE` | 移除桌面无边框标题栏窗口控制 |
| 42 | `textContextMenu` | 2 | 0 | `DELETE` | 移除 Electron 原生右键菜单 IPC |
| **合计** | **42 个命名空间** | **280** | **188～198** | — | **净砍掉超过 80 个本机耦合方法，核心创作体验 100% 保留** |

---

## 3. 云端存储架构方案（PostgreSQL 行级真源 + 腾讯云 COS 内容寻址池）

### 3.1 必须根治的 4 个单机存储瓶颈

1. **`long/index.json` 全量序列化写放大**：桌面端每次修改单章状态、章卡、人物或提交账本，都会重写整本书的 `long/index.json` + `deepwrite.json`（`apps/desktop/src/utilities/long-project-store/documents.ts`）。
2. **`source.json` 整书单文件内存尖峰**：`long-book-source-store.ts` 将整本几百万字小说及每次切章修订存为完整大 JSON（上限 `400 MB`）；整书拆解每提交一个单元都会 `JSON.parse` 整本书，在多用户服务端会造成单次 `30～150 MB` 的 V8 堆内存尖峰。
3. **拆书小文件碎片爆炸**：一本 300 万字 / 1,500 章作品拆解会生成 `~5,000+` 个磁盘小文件（`records/*.json`、`receipts/*.md`、`body.md`、`card.md`），且 `job.json`（`1.5～4 MB`）每完成一个单元就要原子重写两次。
4. **`conversations.sqlite` 单队列阻塞与大字段膨胀**：内置 SQLite Worker 挂起队列硬上限为 `32`（超限即抛 `queue_full`），且提问附图 Base64（最高 `25 MiB`/轮）与百万字修改提案 `beforeText`/`afterText` 直接混存在会话分块库中。

---

### 3.2 目标存储分层与核心表结构设计（首期个人空间，预留 `team_id`）

所有核心业务表统一包含：`user_id UUID NOT NULL`（首期强制行级租户过滤）、`team_id UUID NULL`、`visibility VARCHAR(16) NOT NULL DEFAULT 'private'`。

#### 第一层：腾讯云 COS 内容寻址池（CAS，不可变大对象与媒体层）

- **对象键规则**：`cas/{user_id_or_org}/{sha256[0..2]}/{sha256}`（用户空间内相同内容自动去重，零拷贝）。
- **承载内容**：
  1. **导入原著章节原文块**：校对确认后的原著按单章切片写入 COS，拆书 Worker 按章号并发拉取对应几千字切片，彻底消灭 `400 MB` `source.json` 全量加载。
  2. **文档历史快照（`.md.gz`）与长篇恢复点（`.json.gz`）**：对应原 `.deepwrite/versions/`（每文档保留最近 `50` 版）与 `.deepwrite/restore-points/`（保留最近 `100` 点），仅在查看历史或回滚时拉取。
  3. **作品图片、封面与自定义字体**：正文插图、手动上传/排版后的封面图、提问附件图片（彻底告别 Base64 进数据库）、个人自定义字体文件；缩略图统一使用 COS 数据万象实时 URL 参数生成。
  4. **超大会话字段卸载**：单条长度 `> 32 KB` 的提案 `beforeText`/`afterText` 差异原文与 `submit_team_result`（最高 200 万字符）团队交付全文存 COS，PG 仅保留摘要预览与 `cas_sha256` 指针。

#### 第二层：PostgreSQL 核心业务表（行级 ACID 事务 + 乐观锁 CAS）

| 表名 | 替代的原本地文件 | 关键设计要点 |
| :--- | :--- | :--- |
| `projects` | `catalog-registry.json`、`long-project-registry.json`、各书 `deepwrite.json` 顶层元数据 | 统一管理 `short`、`script`、`long` 三类作品；通过 `adaptation_source_book_id` 显式关联原著与嵌套改编剧本；维护作品级单调递增 `revision` |
| `project_documents` | `stages/*.md`、`characters/*.md`、`adaptation/*.md`、`AGENTS.md`、`long/**/*.md` | **保留 `virtual_path` 唯一索引**（如 `stages/draft/sec_1.body.md`、`long/chapters/<hash32>/body.md`、`AGENTS.md`），使现有前端提案组件与 Agent 读写工具**零改名无缝衔接**；存当前最新 UTF-8 正文、`content_sha256`、`char_count`、`updated_at` 并建立全文检索索引（`pg_bigm` / `zhparser`）替代磁盘遍历搜索 |
| `document_versions` | `.deepwrite/versions/<hash>/index.json` | 记录每篇文档最近 `50` 个版本的 `seq`、`origin`（合并同一 `runId` 的连续会话保存）、`cas_sha256`，由后台定时清理无引用的过期 COS 快照 |
| `long_workspace_entities` | `long/index.json`、`long/ledger/<hash>.json` | 将长篇的世界观分类/条目、人物卡元数据、分卷、弧光、章卡、故事事件、伏笔线、连续性账本提交拆为按 `(project_id, entity_type, entity_id)` 主键存储的行记录；单章编辑或账本提交只锁单行，彻底消除整书大 JSON 重写 |
| `libraries` & `library_entries` | `<workspace>/materials/*`、`material-groups/*`、`skills/*` | 统一承载个人素材库、素材分组与用户自建技能条目（每库上限 `4,096` 条保持不变）；保留拆书写入幂等回执表 `project_write_receipts` |
| `analysis_sources` & `analysis_source_chapters` | `short-book-analysis-sources`、`long-book-analysis-sources/<id>/source.json` | 原著拆为「源头元数据/确认版本表 + 章节顺序与 COS 切片指针表」；切章校对只更新章节边界行，不复制正文 |
| `book_identities` | `<projectDir>/book-identity/identity.json` | 保存书名、简介、封面构思轮次记录与当前采用项及封面 COS 引用 |
| `user_settings` | `<userData>/config/*.json` + 前端 `localStorage` 双模型配置 | 按 `(user_id, domain)` 存储通用设置、外观主题、开书模板、各域单智能体覆盖参数、云端团队启用列表、作品团队绑定、成员模型绑定，以及原存于浏览器 `localStorage`（`deepwrite:dual-model-workflow:v1`）的 `dual_model_workflow` 规划/正文双模型偏好，确保换设备/换浏览器即刻同步 |
| `conversation_sessions`、`conversation_messages`、`conversation_team_results` | `renderer-state/conversations.sqlite` | 完整保留前端 `persistence-journal.ts` 的 `expectedRevision + generation + sequence + batchId` 幂等增量协议；`conversation_team_results` 持久化 `continued_from`、`completed_sections`、`missing_sections`、`expected_sections`、`section_lengths` 与分节映射 `result_sections`；小文本存 PG JSONB，超长文本/图片自动转存 COS CAS |
| `decomposition_jobs` & `decomposition_units` | `long-book-decomposition-jobs/<jobId>/{job.json, records/*, drafts/*, completion.json}` | 任务主表 + 单元状态行级表（`pending` / `running` / `writing` / `done` / `conflict` / `failed`）+ 分批暂存表；每个单元状态推进只更新单行，彻底消灭 `job.json` 全量重写与 5,000 个小文件 |

---

## 4. 多用户服务端智能体与异步拆书架构

长篇 Worker 复用 `LONG_CARD_RULES` 和 `LONG_ROLLING_PLAN_RULES`。保留书、卷、十章和单章的读者体验衔接。正文与审读只把预期感受当作创作意图，不能写进事实账本。长卡预览需核对头尾版本，缺失时回读完整章卡。

正文 Worker 用完整作品规则选取、验证样章，渲染作品事实和排序目录时排除锚点，工艺后单独提供一次文风片段和白话交稿要求。已选技能照常鉴权、加载；不把规划手册自动带入正文或压缩恢复，保留正文题材方法。规划、审稿、剧本不套用白话交稿要求。

### 4.1 现有客户端代码直接上云会触发的 6 处单租户故障点

1. **全局扩展运行硬上限 `MAX_ACTIVE_EXTRAS_RUNS = 3`**（`apps/desktop/src/utilities/agent-run-registry.ts`）：第 4 个在线用户运行聊天、拆书或文风比对即报 `agent.extras_capacity_reached`。
2. **内部命令桥硬上限 `MAX_PENDING_INTERNAL_COMMANDS = 32`**（`utilities/runtime.ts`、`main/supervisor.ts`）：多人子智能体并发读文稿或取凭证时，第 33 个请求不排队直接抛 `utility.internal_command_limit`。
3. **SQLite 挂起写队列硬上限 `pending.size >= 32`**（`conversation-storage/worker-client.ts`）：多人流式落盘直接抛 `queue_full`。
4. **整书拆解与 50 章分析的调度循环跑在浏览器标签页内**（`renderer/src/extras/long-book-decomposition/engine.ts`、`long-book-analysis/analysis-pipeline.ts`）：关闭网页即中断整书拆解推进，且 50 章分析的内存中间笔记直接丢失。
5. **进程内常驻 `CONVERSATION_AGENT_CACHE_LIMIT = 100` 个活跃会话上下文**（`pi-runtime-adapter/src/kernel/run-agent.ts`）：多用户长上下文常驻单进程会导致数 GB V8 内存占用与频繁驱逐重水合。
6. **等待用户点击「接受修改提案」时阻塞挂起运行协程**（`createWriteApprovalGate`）：桌面端挂起单个本地进程无妨，服务端若大量会话停在待用户点「接受」状态，会长期占死运行槽位与连接。

---

### 4.2 目标服务端双池架构（面向 30～100 人同时在线规模）

网文交稿与入账（2026-12-12）：云端重复项已清理，模型目录恢复。Web 端写章沿用真实样章门禁，短剧改编向仍交小说正文；状态更新走正文通道独立审批。Worker 按向导指定章节 ID 读取当前保存稿，不取编辑器选区、样章或旧候选替代。证据只附本轮，预载上限 12,000 字符，截断需续读；读取失败或空稿停止。不得以预载替代工具证据与冲突校验。

状态向导合并提案须绑定唯一目标章，章末状态与接续包均需附原文引证。Worker 在建立审批卡前用所读正文逐条核对 `>` 引文，不能据此默认解释正确。保留人工拒绝与最新记录单独修订能力，普通批次与历史复核保持兼容。

长篇实例复验（2026-12-11）：新会话默认规划，已有记录按原角色恢复；根据未入账章序推荐，写章前读已保存章卡并在发送前复核。服务端按当前登录会话校验模型目录，区分请求失败与有效空结果，失败不持久化空列表、不切模拟模型。云端报告 `WRITING_GATEWAY_PROVIDER_DUPLICATE` 时应由配置负责人核对重复线路，不能让客户端自行选择或替换。

单人长篇向导（2026-12-11，本地未发布）：Web 端按作品与会话职能恢复对话及草稿，任务预览不触发生成。Worker 保留手动审批、目标章与版本校验、已有文风门禁及提案回执；已保存章节与账本提交分别计数。作者确认不由点击进度或模型推断代替。浏览器不运行跨阶段后台循环。

正文反馈修复（2026-12-10，本地未发布）：Worker 复用 `prose-feedback-v2` 缓存隔离及旧 assistant/checkpoint 机器回执行过滤；不得删用户原话或持久历史。普通正文只返回字数/段数，不向模型回送 advisory、S8/S9 或句段比例。正文技能仅取已标记题材方法，原文短摘录须题材匹配且让位作者样章；精简设定索引仍保留按需读取入口。沿用当前模型、思考档和单智能体，不引入自动润色或额外权限。


- **开书派发可靠性（2026-12-10，本地修复）**：快捷指令在输入框为空时使用不依赖草稿内容的就绪门禁，同时保留上下文、预检、审批和繁忙条件。复用已有职能会话时须等待历史读取完成，确认作品及目标会话仍有效后再填入和发送；失败、切书或销毁不发送。
- **开书与滚动规划（2026-12-10）**：引导按钮携带明确规划/正文角色，复用对应会话且保留用户当前模型参数。全书主线、卷纲、剧情点、人物和章卡沿用原生存储；已保存正文数只触发回看提示，不自动生成或覆盖。原文语流参考只在正文阶段使用，先去除来源目录和分析内容，有作者样章/手选章节锚点则不叠加通用摘录。

- **长篇显式职能契约**：`session.prompt.conversationRole` 为可选枚举 `auto / planning / drafting / review`，Preload、Main 与 Agent 端同源校验透传；会话摘要也保留此字段，旧记录缺省为 `auto`。Web 网关保持该可选字段及会话归属，不能通过用户文本覆盖显式职能。
- **Worker 隔离与写入门禁**：按有效职能装配上下文与技能；规划屏蔽用户样章、文风锚点和对照例，正文屏蔽题材规划卡，审稿屏蔽用户样章及锚点。显式规划禁止正文及连续性提交，正文禁止规划结构/人物核心档案/章卡修改，审稿只读。写入仍走既有提案与 Core 审批，不能仅靠提示词落实限制。章卡与交接单同源校验大白话、禁用策划黑话和 AI 总结腔；合法写作叮嘱随章卡预览交接。
- **顶部对话标签（2026-12-11）**：常驻规划栏与正文栏，切换复用相应历史，首次打开才新建；当前职能点击不新建。显式职能空会话/未发送草稿也经现有快照和 journal 保留，Web 历史摘要不得再按零消息数过滤；普通聊天规则不变。忙碌及预检保护沿用既有协调器。
- **前端与偏好**：新建长篇会话提供规划、正文、审稿预设并显示徽标，模型、思考档位和温度按 `long:${bookId}:${role}` 分域；规划章卡接受后可打开本书正文会话，不复制规划聊天历史。账号、云端技能授权和技能原文只在 Main/Agent 内存使用的边界不变。


创作域会话采用 Single-Agent-First。Realtime Worker 忽略历史请求的自由团队委派字段，复用目录定位、按目标读取、提案审核和共享内核截止策略。整书拆解由用户显式启动，继续走独立工作流。云端团队目录、绑定和技能鉴权沿用既有边界。

```mermaid
flowchart LR
  Browser["浏览器 SPA\n(Vue 3 + Pinia)"]

  subgraph Gateway["无状态 Web API / BFF 层"]
    REST["REST / RPC 控制器\n(鉴权 / 作品读写 / 上传下载)"]
    SSE["SSE 流式网关\n(按 Last-Event-ID 续传)"]
  end

  subgraph Workers["水平扩展 Worker 层"]
    AgentW["Realtime Agent Worker 池\n• 复用 pi-runtime-adapter\n• 单回合无状态水合 (L1/L2 压缩)\n• 17岗短剧室 / 4岗网文室 / 抽卡"]
    JobW["Background Job Worker 池 (BullMQ)\n• 长篇整书拆解工作流\n• 50章商业拆书 batch→reduce→final\n• 短篇多预设批量拆书"]
  end

  subgraph Infra["数据与外部网关"]
    PG[("PostgreSQL")]
    Redis[("Redis\n分布式锁 / 队列 / PubSub")]
    COS[("腾讯云 COS")]
    MaomaoLLM["毛毛云端网关\nLLM / 云端技能 / 联网搜索"]
  end

  Browser <-->|"HTTPS JSON"| REST
  Browser <--|"SSE EventEnvelope"| SSE
  REST --> PG
  REST --> COS
  REST --> Redis
  Redis <--> AgentW
  Redis <--> JobW
  AgentW --> PG
  AgentW --> COS
  AgentW --> MaomaoLLM
  JobW --> PG
  JobW --> COS
  JobW --> MaomaoLLM
  AgentW -->|"写入 seq 事件流"| Redis
  JobW -->|"推送进度事件"| Redis
  Redis --> SSE
```

#### 核心改造规则：

1. **`Realtime Agent Worker`（实时创作与团队协作对话）**
   - **创作域单智能体工作边界**：日常创作、修改与对齐由主智能体直接完成。先读作品目录和连续性摘要，按任务精读目标正文及必要邻接证据，写入沿用现有 Proposal 审批；不得向主智能体暴露团队成员派发、团队结果读取或队长技能正文。创作会话接受旧客户端数据时也强制清除团队运行定义。保留云端团队目录/绑定管理和显式整书拆解扩展工作流。会话准备阶段设 `10 分钟` 绝对截止；开始执行后不按累计墙钟时间中断，以无进展空闲截止收束；取消宽限为 `5 秒`，活动工具排空前维持会话所有权；模型请求严格超过 `90 秒` 的失败只在原有重试预算内追加至多一次重试。人工提问及写入审批等待暂停执行预算，回答后恢复剩余时间；所有排队问题结束才恢复，手动取消仍可生效。Renderer 等待卡片时不能因迟到工具事件重启空闲超时。Worker 继续复用既有提示词、Core 只读桥、提案以及正文几何和机检代码。
   - **Hajimi 工具调用恢复**：Hajimi OpenAI-compatible Worker 请求须设置 `parallel_tool_calls: false`；若该线路仍返回空工具名，在 Agent 执行前归一化为不可执行的 `unknown_tool`，将工具错误回送模型并继续处理同批有效调用，不得因 IPC 事件 schema 校验错误终止整轮。
   - **真实文风锚点**：正文模型请求前强制读取当前真实片段，不能受可选上下文预览超时影响；缺失/损坏/读取失败停止。初始锚点由固定受鉴权来源按题材投影单片段；作者手选章节/真实片段优先，发送前从权威存储回读，CAS 防覆盖。整份样本库不得成为模型工具候选；风格说明、统计指纹和自动首章不能满足此门禁。
   - **空回复与输出上限**：Worker 复用 `classifyEmptyResponse` 和现有重试协调器；空 stop/toolUse 仅追加一次非持久化的最小步骤续接提示，保留已完成工具结果。只有思考按独立原因记录，无正文 length 提示调整输出预算，内容过滤不自动重试；诊断导出保留四类失败标签，不暴露正文。
   - **直连数据层与长流传输保障**：在 Worker 内将 `callCore` 适配为直接读取 PostgreSQL / COS 的带租户校验 Repository（强制核对 `run.userId === project.userId`），彻底解除 32 并发内部命令瓶颈；Worker 进程启动时同步调用 `configureAgentFetchDispatcher()` 关闭 Node `undici` 默认 `300s` `headersTimeout`/`bodyTimeout`，并将网关/Nginx SSE 读超时设为 `≥ 10 分钟`。
   - **回合级无状态水合（Stateless Turn Execution）**：Worker 空闲时不驻留用户上下文；收到 `session.prompt` 后通过 Redis 获取 `lock:session:<sessionId>`，从 PG 水合最近一次 L2 检查点后的消息启动本轮运行，运行结束后立即释放内存。
   - **题材和文风参考**：正文回合复用题材套件、参考卡和作者文风选择逻辑。合并并发云端技能目录与解析请求时，按租户与登录会话隔离，并在会话切换后丢弃旧响应。技能预载比对忽略正文首尾空白，但保留正文完整性校验；角色工具筛选题材方法或语流片段后保留技能标头，公开事件不得含私有正文。
   - **SSE 断线无损续传**：沿用现有的 `EventEnvelope.seq` 单调序号写入 Redis Stream（TTL 30 分钟）；用户刷新网页或网络闪断重连时携带 `Last-Event-ID`，立即补齐缺失增量。
   - **语剧分离与作者指定锚点**：规划/审稿隔离用户样章、外部剧情样章及旧写作历史；正文读取本书事实与按阶段授权的工艺参考。作者在正文编辑器选择已保存章节作为文风锚点，可多选、取消或清空；正文接受后不自动升格首章。`book_chapters` 与章节 ID 存入现有 AGENTS 风格块；沿用 `expectedContent` 后端事务 CAS，失败或冲突保留原锚点。
   - **小说正文局部修改**：`fix` 模式由 Agent Worker 在完成团队成果回收后、形成正文提案前执行。复用运行时内部 Zod 补丁契约，失败返回回执，审批与 Core 写入沿用既有契约。
   - **修改提案审批非阻塞化与团队成果直写**：在「请求批准」模式下，智能体产出修改提案事件并持久化到会话消息后正常结束本轮流式计算、释放 Worker；用户在界面点「接受 / 拒绝」时通过独立 RPC 完成文档 CAS 写入（校验 `expectedSha256` / `revision`）。若提案携带 `source_result_id` / `source_section_id`（或 `state_source_result_id`），服务端直接复用 `resolveFullTeamResult` 从 `conversation_team_results` + COS CAS 校验完整性（支持最高 `20` 层 `continuedFrom` 续补链）并逐字落库，既避免协程挂起，也无需将百万字团队成果往返浏览器。子任务交齐本批后即可接续调度。交接与全文回执按整链汇总 `expectedSections` 和历史 `missingSections`，尚有缺项时按部分成果交接并省略全文回执。

2. **`Background Job Worker`（整书拆解与批量拆书分析）**
   - **工作流控制器上移服务端**：把前端 `long-book-decomposition/engine.ts` 与 `long-book-analysis/analysis-pipeline.ts` 完整移入后端 BullMQ Worker。前端页面退化为纯状态展示与控制面板（开始、暂停、重试失败单元、确认名册），**关掉浏览器或电脑休眠完全不影响后台跑完几千章拆书**。
   - **小说人设与对白** 保留中英文小说运行规则，覆盖自定义角色。开书不按首个难题倒推职业，正文从首稿起覆盖旁白、心理、动作、转场与对白，保留正式引文，审稿按信息和语气判断重复。保留作者原话，不设置自动替换或词频门槛。
   - **网文参考卡路由**：Worker 从整份作品 `AGENTS.md` 读取 `maomao:genre-suite`。旧作品在缺少专用块时读取初始文风锚点的套件标签，保存自定义文风时将旧标签写入专用块。预载题材方法卡及标杆卡时，套件名称、标签及题材匹配优先于通用提示词的同分排序，剩余方法卡按当前任务匹配。没有已存套件时用查询或作品背景中的完整词匹配 `maomao:suite-keywords`，提示中匹配的四字及以上完整中文词在题材方法卡和标杆卡计分时加权。「秘境夺宝」匹配传统修仙执行卡，「玄幻脑洞」「都市脑洞」「奇趣」匹配共用脑洞执行卡，单独的「脑洞」沿用悬疑脑洞执行卡。都市概念脑洞使用「系统漏洞」作为标签，悬疑中的「规则漏洞」按悬疑题材匹配。中英文直接写稿指令优先预载去 AI 味写作版，04 经角色专属预载另带审稿版，明确的规划指令优先于写稿匹配。
   - **统一收口后台分析任务**：将「长篇整书拆解」「50 章长篇/商业网文拆书」「短篇多预设拆书」收口到同一套任务表与 BullMQ 调度器下，50 章拆书的 `batch` / `reduce` 中间笔记落盘 PG，不再因刷新网页丢失。
   - **两级并发限流（防打爆上游大模型 429 与服务器内存）**：
     - **个人级限额**：单账号同时运行 `1` 个整书拆解任务（单任务内部子智能体并发默认 `3～5`），且不挤占该用户自己在创作台写正文的实时对话通道。
     - **全局并发池 + 友好排队**：服务端全局限制后台拆书池总并发 LLM 流（如 `20～30` 路，可按上游配额热调）；超出时任务自动进入排队态并向前端推送前方排队数，彻底消除硬报错。
   - **个人同源拆书缓存复用**：同一账号对已导入确认的同一本原著（相同 `sourceFingerprint`）切换模式（例如先跑了「素材模式」，后续又想跑「改编模式」或新建目标），直接复用已持久化的通读记录与名册，跳过占总成本 70% 以上的通读阶段。

3. **服务器容量测算（30～100 人活跃用户参考配置）**
   - 由于 95% 负载为异步等待大模型流式 HTTP I/O、且已砍掉图片处理与音视频逻辑，资源开销极低：
     - **Web API + Realtime Agent Worker**：`2 × 2C4G` 容器实例（支持水平扩容）
     - **Background Job Worker（拆书队列）**：`1～2 × 4C8G` 容器实例
     - **基础存储**：托管 PostgreSQL（2C4G 起）+ Redis（1G 起）+ 腾讯云 COS 标准存储

---

## 5. 分阶段实施路线图与验收清单（预计总工期：5～6.5 周）

### Phase 0：前端传输层解耦与包体积减负（0.5～1 周，零破坏前置）
- [ ] 建立 `PlatformApi` 接口注入层，替换 `56` 个生产文件中的 `window.maomaoxiezuo` 直接引用，补充 ESLint 规则禁止业务层新增裸调 `window.maomaoxiezuo`。
- [ ] 移除废弃依赖 `@office-ai/aioncli-core` 与 `pnpm-workspace.yaml` 中的 `keytar` / `node-pty` / `tree-sitter-bash` 原生构建项。
- [ ] 改造 i18n 语言资源为按需异步加载，首屏应用包腾出 `> 400 KB` 余量。
- [ ] 新增独立纯 Web 构建配置 `vite.web.config.ts`（脱离 `electron-vite` 主进程/Preload 捆绑，直接产出纯静态 SPA 产物），验证 `pnpm lint:boundary` 与 `vue-tsc` 通过。

### Phase 1：云端存储底座与核心写作台 Web 闭环（1.5～2 周）
- [ ] 完成 PostgreSQL 初始化 Migration（含 `user_id` 强制隔离与 `team_id` 预留列）及腾讯云 COS CAS 上传/签名服务。
- [ ] 对接毛毛云端 Web 登录（`HttpOnly` Refresh Cookie + 内存 Access Token 续期）。
- [ ] 实现 `catalog.*`、`long.*`、`versions.*`、`bookTemplates.*`、`appearance.*`、`generalSettings.*` 的云端服务与 HTTP 接口（完整迁移短篇 `revision` CAS、长篇 `expectedSha256` CAS、关联改编剧本 `prepareScriptAdaptation` 事务）。
- [ ] 切换正文插图、封面图与自定义字体至 COS 签名 URL；实现浏览器文件上传导入与服务端流式 `.docx` / `.epub` / `.md` / `.txt` / `.zip` 导出下载。
- [ ] 接入 `vue-router` 同步作品、章节与功能页 URL；下线第 `2.1` 节全部 12 个已裁剪模块入口；将腾讯朱雀页改为一键复制外跳。

### Phase 2：多租户流式智能体与会话持久化上云（1.5～2 周）
- [ ] 实现 PostgreSQL + COS 大字段分离的会话历史服务（兼容 `persistence-journal.ts` 全部增量指令、`stage` 分片与 `teamResult` 分页读取）。
- [ ] 搭建 `Realtime Agent Worker` 与 SSE 网关（含 Redis 会话互斥锁、`seq` 断线续传、直连 PG/COS 只读桥、云端技能内存加载与非阻塞写稿提案审批）。
- [ ] 端到端回归验证：短篇/剧本/长篇日常对话写作、L1/L2 上下文自动压缩、17 岗短剧编剧室、4 岗长/短篇网文编辑室、子智能体抽卡模式及小说转短剧承接全链路。

### Phase 3：后台异步拆书队列与扩展分析全闭环（1～1.5 周）
- [ ] 完成原著按章切片上传 COS 与线上章节校对/范围确认持久化。
- [ ] 将 `long-book-decomposition` 与 `long-book-analysis`（含商业网文拆书）工作流调度器迁入服务端 BullMQ `Background Job Worker`，配置单用户与全局并发池限流。
- [ ] 接通短篇拆书、修改分析、文风比对、智能体聊天与书名/简介/封面构思（无 AI 出图版）。
- [ ] 验证「发起百万字整书拆解 → 关闭浏览器 → 重开网页查看实时进度 → 名册确认 → 进入关联剧本改编」全流程不断连、无状态丢失。

### Phase 4：桌面老用户数据一键上云与正式切流（0.5 周）
- [ ] 提供「本地工作区打包上云」导入通道（支持上传现有桌面端作品目录 `.zip` 或备份快照包，按原 `bookId` / 素材库 ID 幂等导入个人云空间，完整保留关联改编剧本映射、连续性账本与历史设定）。
- [ ] 完成多账号数据隔离审计（越权 ID 访问拦截测试）、30～50 并发压测与正式域名上线。
