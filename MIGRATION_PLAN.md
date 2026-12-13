# DeepWrite to 毛毛写作 Migration Plan

## 2026-12-12 长篇规划节点强提醒（v2.1.6 本地，未发布）

- **任务契约**：黄金三章保存后引导规划后续十章；十章正文写完后引导完成第一卷剧情大纲；每卷动笔前检查该卷大纲；第一卷结束前完成全书大纲。采用强提醒和规划直达入口，作者仍可继续正文。范围限于长篇写作向导和相关规划提示，不新增存储、IPC、依赖或硬性写作禁用。
- **复用与取舍**：复用现有作品索引、章卡/卷纲/全书主线字段、长篇向导及既有规划工作流；仅基于已保存状态触发，避免草稿或访问行为误判完成。纲要已有内容时仍提示作者检查覆盖范围。沿用 Vue 现有状态与条件渲染；不引入新的流程引擎或持久化确认状态。
- **改动**：`longWritingGuide` 按四个节点计算提醒；`LongPlanningActions` 显示对应提示、提供「现在去规划」并保留「仍然继续写作」路径；规划规则与开书近期任务同步上述节点和可暂缓原则。更新现有向导回归断言及本文件、Web 迁移账本。
- **验收与边界**：本轮未运行测试、类型检查或构建；现有回归文件已更新但尚未执行。Web 迁移登记已追加，首屏/IPC/文件规模指标不变。需要作者在实际作品中体验节点触发、规划入口和继续写作路径，确认提醒节奏与文案。
- **回滚**：仅逆向撤销本节涉及的长篇提示、向导提醒和文档记录，不覆盖工作树内其他既有修改。

## 2026-12-12 样章短句可读性与文风试写约束（v2.1.6 本地，未发布）

- **任务契约**：目标是让正文可稳定复现作者认可的自然短句、大白话、短段与清晰因果；作者明确接受一行一句，不限制该排版；不改作品事实/正文，不改变题材或人物方向。风险是过度断句和向导继续替作者做选择；以提示词回归测试验收，连读手感仍由作者判断。
- **调研与取舍**：复用 `required-style-anchor` 的必读样章和 `longWritingGuide` 的既有向导；按 Gemini 与 OpenAI 官方提示设计文档采用明确、可检验的正向指令，不引入新依赖或额外生成/改写流程。将“清晰易读”与“机械碎句”拆开定义，并声明作者样章表达优先于通用防碎句提醒。
- **改动**：正文提示词明确常见词、直接语序、自然完整短句、短段（允许一行一句）、人物切换另起行；以动作—人物判断—下一步选择的顺序组织，避免长套句、指代含混和跳步因果，同时禁止为了节奏硬拆句。文风试写改为严格比较 A/B 同一情境，不合并、不冒称作者已选择，末尾必须询问作者。
- **验收与边界**：`required-style-anchor` 与 `longWritingGuide.voice` 定向测试通过（13 项），格式化及 `git diff --check` 通过。全量类型检查未通过：既有修改文件 `apps/desktop/src/main/services/maomaoWritingModelService.ts:176` 有 `sessionId: string | undefined` 与 `exactOptionalPropertyTypes` 不兼容错误，本轮未改该文件。真实模型盲测待做；当前实例进程没有重启，本轮不声称实时实例已经生效。作者需用同一章卡重新试读并确认连续阅读效果。
- **回退**：只撤本节两个提示词文件及对应测试/doc 记录，不动用户作品、样章绑定、会话历史或云端技能。

## 2026-12-12 模型目录恢复、单人长篇网文交稿与入账（v2.1.6 本地，未发布）

- **线上恢复**：上轮目录 HTTP 400 阻塞解除。按配置中心规范备份、校验并在锁内去掉一条内容相同的重复线路、一条已停用的重复模型，同步兼容镜像。配置修订 12814 → 12815，保留启用项、定价、默认项和凭据；无服务重启或镜像变更。客户端刷新由 0 恢复为 14 个可选模型，真实调用成功。该数字是本次账户所见，不代表后台模型总量。
- **写作**：`longWritingGuide`、`webnovelOnboardingPrompts`、`prompts-long-rules`、`required-style-anchor` 沿用已选真实样章，只参考口吻、叙事、心理与对白。短剧改编向仍交连载小说，按章卡处理视角、物件、人物判断和指定章尾；规划区分事实与推测。写章、接受正文、状态更新分别处理，保留人工审批，不增加团队功能。
- **状态更新**：改走正文通道。`workspace-run-plan`、`drafting-context-prefetch` 用标准双语向导标题和目标 ID 识别，复用 Core 只读桥及本轮上下文；不把正文用的样章注入入账任务。按 ID 预载保存稿，最多 12,000 个 Unicode 字符，截断时标注后续偏移并要求继续读，空稿或读取失败停止。预载不代替工具读取证据或版本检查。摘要与文件仍须人工核对。
- **真实桌面验收**：测试书「实测·末班车的失物招领」用 87 字章卡和 Gemini 3.8 Flash 规划及两次整章提案。拒绝首稿，第二稿经助手在客户端实质改写、确认保存后回读 1,737 字。模型入账时曾错认试卷姓名，纠正后逐项核对章末状态、接续包并接受，显示已保存 1 章、已入账 1 章。此后增加上述入账预载。生产构建通过，按要求不跑自动化用例；样书初始题材和实际章卡不完全相符，结果不能代表模型一次生成质量、实时榜单或长期连读表现。
- **证据校验与复验**：`run-tools`、`long-agent-tools/index` 与 `ledger-tools` 将标准状态向导的目标 ID 带进合并提案校验，要求章末状态、接续包各有 `>` 引文且逐条匹配本章。普通批次和既有记录复核不套用此格式。「实测·寄给明天的收据」编辑器停第三章时，模型按目标读取第一章 232 字；首份提案把“走了十年”推成去世，拒绝后无写入。增加引文校验、重建后相同模型重跑，回读已归档的两份文件，母亲去向和实际声源保持未定，未混入第三章约见时间。引文匹配不代表释义正确：章末状态仍将“三〇七”误释为存根，已在最新记录编辑器单句改回原文并切换回读，仍为 3 章已保存、1 章已入账。「末班车」重启后回读首尾、1,737 字及 1 条记录无误。未实测超长分页、伪造引文拒绝分支和连续三章模型写作。
- **回退**：本地仅撤回本节涉及文件的增量并重建，不动既有作品与其他工作树变更。云端如需回退，由配置负责人对照受限备份和当前版本审查差异，锁内恢复受影响项；不能覆盖后续配置或直接重放引发 400 的旧重复记录。

## 2026-12-11 单人长篇实例复验与云端目录故障（v2.1.6 本地，未发布）

- **目标与复用**：纠正上轮实例中空卡可写、初始会话错误、推荐脱离进度、无模型模拟回复。复用角色恢复、长篇索引与 `readDocument`、现有目录鉴权及错误分类。未增加 IPC、存储、依赖或回退线路，未改线上配置。
- **改动**：`maomaoWritingModelService`、`maomao-writing-models`、`model-config-store` 及模型命令、设置页与协调器区分目录失败与有效空结果，按登录会话隔离，列表刷新重新请求。失败不写空目录、不使用旧授权；生产云端模式解析不到模型即停止。`AgentConversation`、会话注册器、`LongPlanningActions`、`longWritingGuide`、`useLongConversationCoordinator` 和双语提示按保存状态推荐并复读章卡。
- **客户端实测**：新建「实测·末班车的失物招领」默认规划；手动选择整章写作，空卡无确认框且可跳回章卡；编辑器保存 87 字原创卡后出现确认框，无模型时勾选仍不可启动。「实测·寄给明天的收据」重启保留旧草稿，已保存 3 章、入账 0，推荐从第一章审读，普通发送禁用。生产构建通过，验收使用桌面界面，不跑自动化用例，未动作者原稿。
- **阻塞与回退**：重启及刷新均见 `GET /api/user/models` HTTP 400 `WRITING_GATEWAY_PROVIDER_DUPLICATE`。由线上配置负责人确认冲突项、保留正确线路，恢复后再实测真实回复、正文提案和审批；未验证文风和连续阅读质量。回退仅逆向移除本轮对应改动并重建，不还原工作树、账号或作品文件。

## 2026-12-11 单人长篇创作向导（v2.1.6 本地构建，未发布）

- **范围**：长篇 `AgentConversation` 统一空白页与续写入口。`LongConversationTabs` 切换规划与正文；按需载入 `LongPlanningActions` 和 `longWritingGuide`，12 项任务可跳转预览，窄栏聚焦当前项，已有对话默认收起。短篇保留五步。短剧潜力只参与立项和规划，不生成剧本，不涉及团队。
- **复用**：基于现有角色会话、工作区索引、`PopupSelect`、日常提示和提案审批；外部文档本轮未取到可核实正文，不引入新的流程引擎、依赖、IPC 或作品数据。向导沿用当前模型。已保存、已入账从索引分别统计，访问不计完成。写章/入账前由作者勾选，改目标后重置；仅是本次作者声明，不是新的持久化签收记录。
- **边界**：`useLongConversationCoordinator` 保留目标草稿，切角色及发送预检时遇索引版本变化停止；向导即时发送及保留向导前缀的延迟草稿使用单次人工审批。只读、证据、提案范围和短剧评估是任务指令，不是新增后端权限。旧作扫描覆盖、事实判断、文风与连续阅读体验仍须人工确认。
- **验收**：9 文件 91 项定向回归、Renderer 类型、定向 ESLint、i18n、边界、生产构建及预算通过。隔离 Electron 虚构作品实测 360/720 栏宽、14/24 字号、明暗及自定义强调色，检查切换、忙时禁用、整章确认与目标、对话收起。未调用真实模型、未改作者作品、未重启现有实例或发布安装器。回退只撤销本次 Renderer 组件、提示与协调器增量并重建，保留既有会话、索引和原稿。

## 2026-12-11 开书真实文风片段与正文必读门禁（云端完整同步，当前实例已重启实测）

- **后续授权与最终状态**：作者追加要求重启实测、依赖云端技能完整同步，以下原开发阶段的“未发布/未重启”描述由本段最终记录更新。沿用既有打包器和管理员发布/解析/制品 API；当前 agentless 1.7.1 为 clean、green 健康，仅更新技能数据。全部 10 个默认工艺包认证快照、逐文件比较后，5 包以完整归档追加发布：长篇 market 1.0.11、pacing/prose 1.0.12，短篇 structure/prose 1.0.12；其余 5 包内容相同。发布后全部 135 文件哈希与本地一致，86 个条目及原授权保持，历史 362→367；旧注册表/归档完整保留。见 [完整云端回执](../网文创作云端交付-20261211-真实文风锚点/cloud-verification.json)。未发行安装器、未部署服务镜像。
- **真实实例与交互**：通过启动环境门禁后结束旧进程 56139（菜单退出触发已有窗口销毁异常，SIGTERM 未退出；确认无活动回合/编辑稿/输入草稿后清理残留），启动最新生产构建 Main PID 2078、2.1.6，保持单个真实账号/profile 运行。登录与原作品列表正常；《穿宋》原稿与故事规则未改。独立测试书 `文风锚点实测-20261211` / `longbook_1bf80124` 通过正常创建 UI 自动显示历史真实样章 1197 字符，展开来源和全文通过；另实测短篇 1195 字符及无匹配查询拒绝。正常 UI 发送，同原正文 `tokenshop::gemini-3.8-flash`，技能预载/章卡读取成功，56.7 秒完成首轮 2278 字符输出。候选仅保存到测试书后，正常勾选第一章应用，初始来源移除、`book_chapters` 保存；下一轮 18.8 秒完成，准确引用手选首句再续写。取消、清空、重新应用往返通过，最终保留手选锚点。无活动生成。
- **效果边界**：链路和完整调用通过，文学质量未达标。首轮把章卡入赘三天写成三年，编造漕运律法数字、越出主角限知，仍有“目光如刀锋”等套语，长度也超过请求范围。单次实测不是同输入盲测，不宣称质量恢复；真实稿/续写/脱敏证据/原生截图见 [实测说明](../网文创作云端交付-20261211-真实文风锚点/实测说明.md)。损坏样章与模型前阻断以此前 205 项回归为证据，无匹配另在真实实例验证。主观连读待作者判断。

- **任务契约**：首次写正文前给作者一段有书名、作者、章节出处的真实连续正文，展示并保存为初始锚点；之后以作者手选章节或真实片段为准。覆盖短篇/长篇开书、旧版风格说明和实际发送。保留现有正文、轨道、账号、模型与审批；不自动提升首章，不把统计指纹当成样章，不发布云端或客户端。主观文风和连读效果由作者判断。
- **复用与取舍**：检查现有 README、AGENTS、云端技能鉴权、锚点/章节选择器、Core 写入与运行内核。官方 Electron IPC/Zod 文档访问返回 403，沿用锁定依赖及既有 schema/API。新增专用 `maomaoCloudSkills.initialStyleAnchor`，固定按短/长篇读取受鉴权正文来源，仅返回一份出处与片段；与技能复选框独立，不自动绑定技能、不下发整库/技能正文、不增加依赖或离线缓存。Core 继续是作品唯一写入者，以现有 `expectedContent` CAS 防止覆盖外部修改。
- **实现与文件**：`contracts/initial-style-anchor.ts`、`writing-context-anchors.ts` 定义单片段与 `initial_excerpt` 兼容标记；Main `services/initialStyleAnchor.ts` 和既有 bridge/preload 校验、匹配、投影；Renderer `utils/initialBookStyleAnchor.ts` 接开书与发送，沿用 `bookAgentsMd.ts` 串行化保存并回读最新手选锚点；`BookChapterStyleAnchors.vue` 展示出处和可展开原文。运行时 `required-style-anchor.ts` 接 `workspace-run-plan.ts`，正文首个模型请求前强制加载，缺失/损坏/失败停止；不受可选五秒上下文预览限制。`writer-style-exemplar.ts` 保证手选优先，`writing-context-policy.ts` 拒绝整份初始片段库进入模型或工具，并覆盖正文工作区的“继续/开始”。两套正文包新增 `references/initial-prose-anchors.md`，各含十段作者本地提供的连续真实正文，约 1,149–1,200 字符，记录来源与 SHA-256。长篇包源版本 1.8.3、短篇 1.7.4，均未云端发布。
- **验收**：13 个相关测试文件 / 205 项通过，覆盖 ZIP→解包→私有运行时→单片段投影、出处与十段哈希、无匹配/损坏拒绝、旧风格说明替换、Core CAS/并发、手选优先和最新回读、真实内核写前阻断及模型可见上下文。完整类型检查、定向 ESLint、Renderer 边界、国际化和四套十三包源校验通过；生产构建与预算通过，应用 JS 1,191,049 B / 1,200,000 B，余量 8,951 B，双语数据 853,381 B。未运行全量测试；此前扩展包测试中的旧文案/旧团队断言失败未通过本轮改写内容来消除，不计入本轮通过数。
- **界面证据与限制**：Playwright 使用真实组件与内存 API，实际展开出处/片段，再点击第二章“设为风格锚点”，确认初始预览移除、第二章标记生效；1200px 浅色和 360px 深色/20px 字号下无组件横向溢出，片段有界滚动。隔离探针已移除，截图在 `/tmp/maomao-initial-anchor-{light,dark-360}.png`。未触碰真实登录和书稿；当前正在运行的旧 Main/Agent 未重启，云端新资源未发布，不能据本地构建声称当前实例或其他电脑已启用。无合适样本时明确停止并要求作者指定真实样章/章节。
- **回滚**：仅撤本轮文件增量，任务前 tracked diff 保存在 `/tmp/maomao-initial-anchor-1797001803/before.patch`；不覆盖工作区其他已有改动。已保存的选中片段仍是旧格式可识别的锚点引用块，无全库落盘或存储迁移。



## 2026-12-11 长篇对话顶部规划栏与正文栏（本地修改，未发布）

- **任务契约**：顶部常驻醒目的“规划栏 / 正文栏”入口，点击回到各自会话；聊天、未发送草稿及本书职能模型参数独立保留。范围是长篇会话 UI、现有协调器及历史保留条件，不改写作规则、真实作品、云端授权或账号，不打包发布安装包。主观醒目程度与连续使用体验由作者确认。
- **调研与选择**：已查阅 README、仓库 AGENTS、现有职能会话/历史/模型偏好和测试。W3C APG 标签模式页面检索与访问均返回 403，外部材料无法核实；采用已有 Vue 按钮、主题 token 和历史加载流程，无新依赖及许可证、安全、兼容或长期维护负担。拒绝新建第二套会话存储，以现有 session ID 和 `conversationRole` 为唯一来源。
- **实现**：新增 `LongConversationTabs.vue`，两栏等宽、选中高亮，原生键盘焦点及 `aria-pressed`；`AgentConversation.vue` 顶部接入，`LongWorkspaceModule.vue`、`WorkspaceShell.vue` 将选择交给 `useLongConversationCoordinator.openRoleConversation`。先保存当前职能偏好，再复用目标历史或首次新建；同栏点击不新建，忙碌/预检期间不切换。历史摘要、快照及增量 journal 保留显式长篇职能的空会话和草稿，确保首次打开、清空草稿与重启恢复一致；普通聊天仍不记录未发送空会话。未新增 IPC 或存储字段。
- **验收**：定向检查覆盖顶部点击/选中态/忙碌禁用、空正文栏往返、规划草稿与正文历史隔离、快照恢复、草稿增量保存和按职能恢复模型参数。静态与隔离 Electron 布局检查结果在本节补记；不把自动化视为作者连续体验通过。
- **验证结果**：7 个定向文件共 89 项通过（协调器新增模型参数往返后单文件 35 项再次通过）；Renderer vue-tsc、改动文件 ESLint、i18n 与 Renderer 边界检查通过。生产构建及性能预算通过，应用 JS 1,190,432 B / 1,200,000 B。隔离 Electron 使用虚构作品，在浅/深色、自定义紫色强调色、14/24px、360/720px 下完成默认平台和 macOS 各 8 组布局以及双向点击/忙碌禁用检查，并人工查看浅/深色截图；未接触真实账户或书稿。探针及截图位于 `/tmp/maomao-role-tabs-probe/`，复用现有 Vue、主题和组件；脚手架临时文件已移除。
- **回滚**：仅撤本节所列组件、协调器、历史保留条件、对应测试及双语文案增量；现有存储 schema 无迁移，旧版可读取原会话记录。保留工作区其余未提交改动。

## 2026-12-10 提问与审批等待误超时修复（当前开发实例已生效，未发布）

- **2026-12-11 再次超时只读复核**：修复后的真实 DeepSeek 回合在首次提问等待约 45 分钟后继续，完成五次提问并于 `06:29:14Z` 正常结束，说明人工等待暂停计时已生效。后续 TS Gemini 4 回合 `07:32:24Z` 开始，首个模型请求约 264 秒成功，随后四次 read、五次 create 和一次 edit 均成功；第二个模型请求约 40 秒返回上游 HTTP 502（云端 attempt 证实），重试等待约 294 秒时被客户端累计十分钟预算中止，`07:42:24Z` 报 `pi_agent.run_timeout`。另一 TS Gemini 3.8 Flash 回合 `07:35:40Z` 开始，两次请求分别等待约 300/298 秒均未完成，先由模型空闲时限触发一次重试，再于 `07:45:40Z` 触发客户端累计十分钟截止；云端均记录 `ResponseAborted`，不足以单凭审计判定供应商内部原因。责任分层：已证实的上游 502 / 未完成请求，与本地总预算终止叠加；不是技能失败或人工等待回归。服务器容器健康不代表外部模型线路健康。本次只读核对，无重启、切换模型、重发写入或生产修改；不得因整轮失败重放已成功的 create/edit。

- **任务契约**：恢复开书实例的提问—回答—继续执行流程；人工等待不消耗执行预算，回答后恢复剩余预算，保留手动停止、准备阶段超时、原模型与作品。范围仅共享运行生命周期、Renderer 等待守卫及脱敏诊断；不改云端、账号、故事方向或存储格式。回滚只撤本节增量，保留其他未提交工作；连续创作体验由作者判断。
- **真实证据**：最新一轮技能预载全部成功，模型连续三轮返回并于运行约 2 分 38 秒时调用 `ask_user_question`；该工具一直未结束，运行开始恰好十分钟后被 `pi_agent.run_timeout` 中止。这次本地计时问题与此前两次上游 HTTP 502 分开记录，不能继续归因为技能挂载或上游断流。旧日志未记录提问事件，报错后的卡片缺失不能证明此前从未显示。
- **2026-12-13 后续修正**：累计十分钟硬截止也会切断持续生成，因此创作域只在准备阶段保留绝对截止；实际模型/工具执行由已有无进展空闲超时和模型请求重试处理，不因持续进展的总时长中止。保留人工等待暂停、手动取消及工具排空保护。回归覆盖持续输出超过十分钟可完成、静默模型请求仍按空闲规则中止。
- **调研与选择**：检查 README、AGENTS、`RunLifecycle`、共享内核、提问 Broker、写入审批 Gate、事件转换与 Renderer 计时器及现有回归。尝试访问 [Node 官方 Timers 文档](https://nodejs.org/api/timers.html)及抽象搜索均返回 403，未获得权威正文。复用原有 `setTimeout` / `clearTimeout`、单调计时和 Vitest；增加剩余预算而不延长固定十分钟、不用 `refresh` 重置全额、不引入定时依赖或新协议，避免维护和供应链成本。
- **实现**：`RunLifecycle` 管理可暂停执行预算；`kernel/run-kernel.ts` 在共享人工输入通道暂停，所有串行/并发排队提问完成后恢复剩余时间，终态清理后不重启计时。Renderer 的 `agent-conversation/run-lifecycle.ts` 阻止其他迟到工具事件重启等待卡片的空闲超时。Main `ai-diagnostic-record.ts` 仅增加提问事件及哈希请求 ID，不记录问题、选项、回答或审批正文；`kernel/run-plan.ts` 注释与实际语义对齐。
- **验证**：先分别复现共享内核超时与 Renderer 迟到事件超时，再修复；8 个定向文件 / 78 项通过，覆盖真实提问工具、审批 Gate、并发排队、剩余预算超时、手动中止、终态计时清理、IPC 事件 schema、卡片组件和脱敏导出。使用 `/tmp/maomao-human-wait-fixture/` 的隔离 Vite/真实内核/真实 `useAgentConversation` 与 `AgentConversation` 夹具，由 CUA 实际点击：执行预算一秒，卡片等待十八秒仍存在；点击“雨夜”后回答进入 Faux 模型，界面显示“整轮已完成”，无真实账号或作品操作。这证明卡片流程，不能冒充真实供应商完整创作成功。
- **静态与应用**：运行时、Main 和 Renderer 三项类型检查、改动源码 ESLint/Prettier、Renderer 边界及生产构建/性能预算通过；应用 JS 1,190,596 B，预算余量 9,404 B。当前开发实例已重启到新 Main/Agent，作品与历史仍在；原历史恢复了其保存的 DeepSeek 规划模型（与上一故障运行时的 TS 不同），未主动切换模型。已提交“重新显示问题并等待、不写作品”的恢复请求：全部技能预载成功，模型约 20 秒返回并调用提问工具；Main 记录脱敏 `agent.user_input_requested`，真实窗口显示频道与平台、时代与主角起点、特殊能力口径三题，正等待作者作答。未代选故事偏好，也未写入作品。当前真实回合尚未回答，不能称其已完成；隔离夹具的回答后完整完成已验证。此前 TS 线路的 502 没有用此 DeepSeek 成功结果冒充修复。旧实例空闲但菜单退出和 SIGTERM 未完成，确认无活动回合/打开编辑文件/草稿后终止旧开发进程再启动，未并发启动真实 AuthService。未打包、未部署。验证日志 `/tmp/maomao-human-wait-{red,renderer-red,targeted,tsc,web-tsc,lint}.log`。


## 2026-12-10 云端技能挂载误报修复（当前开发实例已生效，未发布）

- **后续真实请求失败（补充）**：技能 6 次加载成功后，当前 TS `gemini-4-carbon` 首次模型请求等待约 272 秒，上游返回 HTTP 502；客户端自动重试一次，再等待约 271 秒仍返回 502，最终 `pi_agent.provider_error`。界面原文错误码 `upstream_stream_incomplete`。只读核对云端 `ModelCallAudit` / attempt，两次都是 `UPSTREAM_HTTP_502`，不是技能准备失败，也不是客户端本地超时。网关将该上游响应转回客户端；此错误文本不在毛毛服务源码中。不能将“技能恢复并进入模型请求”等同整轮创作成功。未切换作者模型、未修改生产配置，完整业务恢复尚未验收。
- **任务契约**：恢复实例中已授权技能的正常加载，保留选择、授权、正文完整性与隐私边界。不改云端发布、模型、作品内容和存储格式；回滚仅撤本节对应增量，不覆盖其他未提交工作。连续创作效果仍由作者体验判断。
- **根因**：实际界面报历史题材参考卡未能加载；诊断记录前四次 `load_skill` 成功，第五次失败并以 `pi_agent.preparation_failed` 停止。规划/审稿的 `stripStyleAnchorContext` 会 trim 返回文本，但 `selectedSkillPreparation` 用包含末尾换行的原文检查，误判成功读取为失败。正文题材方法/语流摘录的二次筛选还会丢失事件脱敏所需的技能标头。
- **复用与取舍**：沿用既有角色工具、加载器、事件摘要与 Vitest，无新增依赖。查阅 [TypeScript 官方函数文档](https://www.typescriptlang.org/docs/handbook/2/functions.html)；搜索接口返回 403 后直接读取官方页面。修复比对首尾空白而不放宽正文完整性；保留现有隐私标头而不另建日志机制。
- **改动**：`workspace-selected-skills.ts` 比对 trim 后正文；`writing-context-tools.ts` 在题材方法及语流截取后保留技能标头；`workspace-selected-skills.test.ts` 使用真实历史题材卡与语流参考覆盖规划、审稿、正文、加载顺序、公开摘要和正文缺失拒绝。同步最近 AGENTS 规则和 Web 迁移账本。
- **验证**：先复现规划/审稿失败与正文摘要泄露，再修复；6 个定向文件共 215 项通过，运行时 TypeScript、改动源码 ESLint、生产构建及性能预算通过。2026-12-10 19:53 重启当前开发实例后，真实账号发起的规划请求连续 6 次 `load_skill` 全部成功，已进入模型请求，未再触发技能准备失败；未代用户写入作品。
- **验收边界**：整套 `cloud-skills-smoke.mjs` 在旧团队夹具的期望值处失败（实际多出 `thinkingLevel: low`），不能报告整套冒烟通过。旧实例退出时出现 `window-renderer` 访问已销毁窗口的异常，旧进程已退出且新实例正常启动；本轮未扩展修改该独立生命周期问题。日志 `/tmp/maomao-skill-mount-{build,smoke,dev}.log`。未打安装包、未云端部署，其他机器尚未生效。

## 2026-12-10 默认中文界面修复（本地未发布）

- 目标：毛毛写作默认简体中文，避免非中文系统首次启动变为英文；当前实例通过设置页选择简体中文并保存，工作台已确认中文。
- 范围：复用现有 GeneralSettings 与 Vue I18n，只改新配置、挂载前初始值与读取失败兜底；保留明确的英文/跟随系统选择，不批量覆盖旧偏好、不改作品或登录数据、不发布。
- 原因：原默认值为 auto，非中文系统解析为英文。候选为修改默认设置或改写 auto 语义；选择前者以保留“跟随系统”的含义。官方文档访问返回 403，以现有实现及定向测试核验；无新依赖。
- 验收：契约、设置存储与语言启动的 3 个测试文件 / 34 项通过；改动 TypeScript 文件 ESLint 与 git diff --check 通过。真实实例已通过设置页保存简体中文，并观察到中文工作台。未打包发布、未运行全量测试。
- 回滚：恢复 general-settings.ts、main.ts、i18n/bootstrap.ts 的默认语言值；当前实例偏好可在设置页切换。人工 Gate 为作者连续使用体验。


## 2026-12-10 右侧编辑器布局与锚点交互修复（本地未发布）

- 任务契约：修复截图中右侧标题大幅下沉，并检查相邻的编辑/预览、章节切换与锚点操作。沿用现有编辑器、Core 保存、Vue 和 Vitest；不改作品数据格式、云端服务、模型或写作工艺，不打包发布。验收是定向行为回归、真实浏览器布局及静态检查；连续写作手感和 Windows 实机仍由作者判断。
- 调研与选择：已检查 README、AGENTS、现有编辑器/文稿组件、保存与滚动状态及迁移账本。MDN Grid 自动放置和 Vue Watchers 官方文档访问/检索均返回 403，未取得权威正文。根据现有源码与实测，采用现有 Flex 列布局能力，让动态锚点栏/导航/工具栏自然占高、正文独占剩余高度；不增加依赖、许可证或供应链成本，避免继续手工枚举 Grid 行数。
- 修复：短/长篇统一消除新增锚点栏造成的行数错位，页脚保持可见；短篇工具栏复用现有横向滚动操作区，避免窄栏裁掉按钮；章节标记限定当前短篇作品；按作品/文档 ID 分别监听，阻断短篇父组件重建作品对象引发的锚点加载循环；锚点保存异常显示 toast，切换作品/卸载忽略迟到结果，同书切章不以旧读取覆盖保存；未保存当前稿禁止重新抽取，但允许清空/取消；选择器支持取消、Esc、空态和有限高度。
- 回滚：只撤本轮增量，不能覆盖既有未提交改动。四个生产组件/样式的修改前副本及本轮浏览器隔离夹具保存在 `/tmp/deepwrite-right-editor-fix/`。无真实账号、书稿或发布配置写入。
- 改动文件：`components/LongWorkspaceEditor.vue`、`components/RightEditorPane.vue`、`components/BookChapterStyleAnchors.vue`、`styles/right-editor.css`（均在 `apps/desktop/src/renderer/src/`）；同目录的 `BookChapterStyleAnchors.test.ts`、`RightEditorPane.test.ts`，以及 `i18n/messages/extras/{zh-CN,en-US}.ts`、本计划和 `docs/migration/web-migration-checklist.md`。工作树中已有的其他变更不属于本轮。
- 验收：10 个相关测试文件 / 112 项通过，覆盖锚点父级反复重建对象、异常保存、保存期间切书/切章、未保存稿拦截与清空保留；既有自动保存、滚动记忆、撤销/恢复和选区插入回归通过。Renderer `vue-tsc`、改动文件 ESLint/Prettier、Renderer 边界、国际化和 `git diff --check` 通过。Playwright 隔离夹具使用真实组件与模拟 API，无真实账号/书稿：短/长篇 × 编辑/预览 × 浅/深主题 × 14/24px UI 字号 × 360/600px 面板 × 680/900px 窗高，共 64 组布局通过；标题顶部间距均 14px、页脚可见、无横向溢出。360px/24px/680px 下展开选择器仍余 221.6px 正文，取消/Esc 关闭通过；布局截图已人工查看。
- 证据与限制：可重跑夹具、Playwright 检查脚本、`matrix{-680}-result.json` 与截图在 `/tmp/deepwrite-right-editor-fix/`。本次未生产构建、打包、发布或运行全量测试，无新增存储/IPC/依赖；Windows 实机和作者连续输入手感仍待人工体验。

## 2026-12-10 开书按钮发送与异步会话恢复修复（本地已修复，未发布）

- 任务契约：恢复长篇五步开书及规划快捷按钮在空输入框时的发送，并等待已有职能会话加载完成；保留当前模型与参数、原稿、历史、审批和云端授权。范围仅现有 Renderer 会话派发链路，不发布、不改作品/存储/IPC、不调整写作方向。
- 根因与复用：`canSend` 包含草稿非空条件，长篇按钮在填入草稿前就读取它；另 `selectConversation` 包装器返回 void，调用方的 await 未等待历史加载。复用不依赖草稿的 `canSendAttachments` 就绪门禁及现有历史读取器。已检查 README、AGENTS、迁移基线及现有测试；尝试读取 Vue 官方 events/watchers 文档返回 HTTP 403，按仓库锁定 Vue API 和行为回归验证，不引入依赖或许可证/供应链成本。
- 验收：覆盖空输入框点击、繁忙/上下文未就绪不发送、已有规划/正文会话延迟加载、加载失败和切书取消，保留模型和草稿边界；运行相关会话/组件测试、Renderer 类型与静态边界。真实 Windows 安装版和连续创作体验需人工验证，自动化不替代。
- 回滚：只撤本轮增量，修改前文件快照位于 `/tmp/maomao-starter-fix-20261210/before/`，不覆盖此前未提交修改及真实用户数据。

- 结果：两条最小行为回归在修复前均失败（空输入框 `sendImmediately: false`；历史延迟后发送次数为 0），修复后 8 文件 / 92 项通过，覆盖五步、规划/正文历史延迟、加载失败、切书/销毁及短篇共享选择器。Renderer `vue-tsc` 最终退出 0，定向 ESLint、Renderer 边界及增量 `git diff --check` 通过。首轮类型检查出现的其他测试文件错误在并行工作后已消失，最终以复查日志为准。
- 改动文件：`AgentConversation.vue` 与开书测试、`LongWorkspaceModule.vue`、`conversationHistorySelection.ts`、`useLongConversationCoordinator.ts` 与测试，以及本计划和迁移基线；仅 4 个生产 Renderer 文件，无新文件/依赖/IPC。原有模型、审批、云端授权和作品文件不变。本轮未构建、未调用付费模型、未运行 Windows 安装版或发布，人工连续创作 Gate 待验；没有新的数据迁移风险。
- 日志：`/tmp/maomao-starter-fix-20261210/{red,tests-final,typecheck-final,eslint-final,static}.log`；本轮前快照用于增量审查及回滚，不直接整份覆盖后续并行修改。


## 2026-12-10 正文质量恢复版2.1.4（最终已发布）

2.1.4在2.1.3修复基础上清理开书摘要的旧自动润色承诺，界面与运行行为一致。恢复自然叙述、心理与原书文风优先，清理开书/续写/手动润色及五个云端网文技能中的强制碎句、动作化和默认自动润色；修复裸“去AI味”的职能识别，补齐2.1.2默认提示词升级指纹，作者自定义和旧书文件保留。沿用当前会话模型与参数，不恢复退休团队或双模型。隔离worktree构建，未带入原有未提交的空回复修复。

12文件136项定向测试、完整类型检查、相关静态检查、四套13包校验通过；5个云端包46份文件与认证制品一致，实际客户端解析/校验拒绝/撤权测试通过；Windows安装包419项内容及构建溯源、公网安装包SHA-256和三份清单校验通过。未执行全量测试、Windows实机或同输入真实模型文学盲测，不把程序验证当作品质验收。

详细变更、原始质量证据、已知历史测试失败与回滚范围见[正文质量回归恢复](docs/anti-ai-webnovel-refactor-plan.md#2026-12-10-正文质量回归恢复)；持久回执与旧/新技能制品见[本次交付](../网文创作云端交付-20261210-写作恢复/verified-receipt.json)。

## 2026-12-09 长篇预设职能隔离与规划大白话（已实现，未发布）

- 任务契约：在现有长篇会话中新增 `auto / planning / drafting / review` 职能；旧会话兼容 `auto`，新会话显式分工。按职能隔离历史上下文、技能参考、写入权限及模型/思考/温度偏好，规划成果用可直接执行的大白话表达，减少对正文写作的污染。
- 复用与调研：沿用 Zod 契约、会话元数据/摘要/journal、既有会话协调器与 PopupSelect、Pi 上下文策略、Core 提案审批和章卡校验；查阅 Zod 官方 API（https://zod.dev/api）及 Vue composables（https://vuejs.org/guide/reusability/composables.html）。搜索服务返回 403，官方页面可直接访问。无需新增依赖、许可证或平行工作流；把权限落实到确定性工具边界，不能只依赖系统提示词。
- 范围与依赖：契约及存储/Main、运行时及工具、Renderer 三部分使用独立 worktree 并行实施。保留既有作品结构、会话、账号及云端技能鉴权；不升级依赖、不发布客户端或云端技能、不触碰真实作品与凭据。工作区原有两个 package.json 的 2.1.2 版本修改不归本轮所有。
- 验收证据：补齐契约拒绝非法值、摘要回读、显式角色优先、技能/上下文读隔离、工具越权拒绝、章卡及交接文本门禁、会话恢复和偏好隔离测试；执行改动文件格式化、pnpm format:check、pnpm typecheck、pnpm lint 及相关 pnpm test，不运行全量 verify 或 Electron。合入前独立只读审查，缺陷修复后复核。
- 人工判断点：实际连续规划、正文写作、审稿的可读性和交接体验由作者判断；自动化测试不替代该结论。规则词表可能误拒带评论词的引用，失败时给出具体原因和大白话改写方向。
- 回滚：仅撤销本轮实施与修复提交，保留已有版本修改与作品数据；旧会话没有 conversationRole 时继续按 auto 处理，无需迁移本地作品文件。
- 实现结果：新增三类显式职能与旧 `auto` 兼容，角色贯穿摘要、快照、journal、Preload/Main/Agent 与运行时缓存键；三类会话模型/思考/温度独立。工具在执行点拒绝越权，审稿工具表只读，规划删除章/卷导致连带正文删除同样拦截。章卡、规划提案及交接文本复用黑话/句式门禁，正文预载保留长章卡末尾叮嘱；未改云端鉴权。
- 独立审查：契约、运行时与 UI 用三个不重叠 worktree 实施，再由非 UI/运行时实施者只读审查。P1「异步历史温度覆盖职能偏好」、P2「普通标题写作叮嘱漏读」均复现并修复；最终六文件 93 项及原始复现 2 项通过，无剩余可操作发现。额外修复显式规划/审稿重启后历史丢失、普通会话错误保留专属模型字段、optional 类型严格检查错误。
- 验收：相关模块 `pnpm test` 24 文件 / 405 项通过；新增/修改文件 Prettier 检查及 `git diff --check` 通过；`pnpm lint` 通过。完整 `pnpm format:check` 执行后仍报告改动前已有的 15 个无关文件，保持其原样，不能宣称全仓格式通过。完整 `pnpm typecheck` 通过。补充入口检查：长篇模块与模型选择 2 文件通过；常规设置文件有 1 项旧布局源码断言失败，针对未修改的 `WritingWorkspaceModule.vue`，不属于本轮功能回归。最终校验日志在 `/tmp/deepwrite-role-{tests-verified,typecheck-complete,lint-verified,format}.log`。
- 改动位置：`packages/contracts`（职能/提示词/载荷）、`packages/pi-runtime-adapter`（上下文、读写工具、章卡/交接门禁）、`apps/desktop/src/main/ipc` 与 `utilities`（校验、Agent 透传、摘要）、`apps/desktop/src/renderer`（入口、会话恢复、偏好、徽标）及本计划和迁移基线；测试与实现同目录维护。
- 指标与限制：迁移基线保持 `v2.1.2`；Renderer 生产文件 1461、测试文件 551；IPC/Preload 数量不变。未生产构建、未运行全量 `pnpm verify`、未启动 Electron、未发布；首屏体积保留上次发布值并明确非本轮测量，连续写作体验待人工确认。

## 2026-12-09 提交并发布 2.1.2 与云端工艺技能（已完成）

- 任务契约：按用户“提交打包并上传新版程序，并且云端技能要更新的更新到位”授权，提交当前客户端/技能源码，构建并发布 Windows x64 2.1.2；比较当前默认技能与云端稳定版，只发布差异包。保留技能 ID、授权、历史版本与无关目录，不推送 Git，不部署服务器镜像，不改真实作品或账号配置。
- 复用与范围：采用既有 Windows COS 脚本和技能打包器、管理员发布/解析/制品接口。短剧/长篇/短篇内容版本更新为 1.2.5/1.8.1/1.7.2；兼容团队不在默认交付范围，标杆库无差异则保留。已检查生产为 agentless 1.7.1、green 健康、无漂移或待决事务；本次只经应用技能接口更新数据，不切流或重启服务。
- 验收：不重跑全量测试；技能源码校验、定向包/运行时测试、生产构建与性能预算、ASAR 内容和溯源、COS 公网哈希，以及云端稳定版 resolve 和认证制品逐文件回读。已知全量历史失败见本文件阶段清理记录，不能将本次定向验收视为全仓通过；连续阅读/写作与 Windows 安装体验保留人工判断。
- 回滚：发布前工作树及未跟踪文件备份于 `/tmp/maomaoxiezuo-release-2.1.2/`，技能操作前备份注册表和认证旧制品；回退时恢复同版旧更新清单或技能稳定版指针，不删历史/授权，不覆盖其他修改。生产服务保持原样。
- 发布前核对：10 个默认技能与线上逐文件比较，9 个有差异，标杆库完全一致并保留 1.0.8；短剧四技能原客户端授权为空，本次仅更新内容，不擅自授权。四套源码 13 包校验通过；5 文件/54 项定向测试通过（发布版本递增同步更新测试预期）。

- 云端完成：9 个差异包已通过现有管理员 API 发布稳定版，10 个默认包（含未变化标杆库）认证制品逐文件完全匹配。注册表 86 项保持，历史版本 343→352，全部原授权及其他客户端目录不变；短剧四包仍保持未授权，已授权的五个网文包正常 resolve 新版。操作回执位于 `/tmp/maomaoxiezuo-release-2.1.2/cloud-publication-receipt.json`。
- 构建修正：首轮发现文风锚点面板同步加载令首屏超过预算；沿用现有 `defineAsyncComponent` 将短长篇面板延迟加载，首屏应用 JS 降为 `1,183,935 B`，语言数据 `851,662 B`，生产构建与预算通过。未放宽门禁。

- 完成证据：源码提交 `9875fd90`，异步加载修复 `3d25f37b`；Windows 2.1.2 生产构建、418 项包内容、源码溯源与 COS 完整安装包 SHA-256 全部通过。安装包 `108321344` 字节，SHA-256 `8107b5e0b0c48bfbd08c8e2b426197b44d3baaba3400bd90be6018dfcee55053`，源码指纹 `d3d82f8ad2b6705facfc1f4301b31ae1654934f7781467bc0870dd1bcc203869`。三个公网清单 HTTP 200 且与本地逐字节一致。
- 最终验证：原 5 文件/54 项定向测试通过；异步组件编辑器回归 3 文件/38 项通过（修复旧视图测试未隔离新增子面板的夹具，未改变生产逻辑）；认证制品经真实客户端解析、运行资源构造与引用授权/撤销检查 1 项通过，四套资源数分别为短剧 53、长篇 27、短篇 14、标杆 23。七个云端服务启动时间、活动槽位及服务 Release ID 全部未变，无漂移或待决事务。
- 云端稳定版：短剧市场 `1.0.2`、故事 `1.0.8`、剧本/审稿 `1.0.9`；长篇市场 `1.0.8`、节奏/正文 `1.0.9`；短篇结构/正文 `1.0.9`；标杆库保持 `1.0.8`。持久交付与逐文件回执见 `../网文创作云端交付-20261209-v2/`，详细程序日志见 `/tmp/maomaoxiezuo-release-2.1.2/`。未推送 Git、未执行全量测试或 Windows 实机验收；自动验证不替代作者连读。

## 2026-12-09 单智能体阶段指令清理

- 任务契约：清理 cloud-writing、Pi adapter、contracts、桌面提示词和工具中失效的团队编号/岗位指令，统一为规划、正文写作、事实核对、审稿与自检修订阶段。保留语剧分离、阶段资料隔离、原著忠实性、P0 最小修订、提案审批及既有协议/作品数据；不恢复团队入口、不新增依赖、不部署云端或发布安装包。人工 Gate 仍是作者的连续阅读与写作体验，自动化只验证文本和运行边界。
- 调研与取舍：检查本文件、README、AGENTS、现有云端包/引用/打包器、单智能体运行计划、技能加载及现有测试。官方 Vitest/Node 文档检索返回 HTTP 403，以锁定依赖与现有可执行实现为依据。复用现有 Markdown/YAML/ZIP/schema/Vitest 校验，无新增许可证、供应链或运行时依赖。保留旧包 ID 和结构供显式兼容审计，默认移除团队制品，避免更改云端旧 ID 或破坏历史解析。
- 实现：普通工艺卡、两份原文微对照、三份旧入口及阶段契约、兼容 JSON 提示词改为阶段约束。共享 `SCRIPT_ADAPTATION_WORKFLOW` 从源头去掉编号，运行时不再靠另建文案过滤该段；开书审稿提示、样本挪用回执和审稿返修说明同源改写。默认打包输出短剧/长篇/短篇/标杆库分别 4/3/2/1 包，无团队 JSON、默认团队引用或历史发布回执；仅 `--include-legacy-teams` 显式导出兼容制品，复用输出目录时清理已知旧团队制品。默认说明从既有使用指南的单智能体章节提取，历史证据保留。
- 验收：`node tools/cloud-writing-suite-validation.mjs` 四套源码（含兼容来源）13 包通过；相关 Vitest 12 文件/149 项通过，最后补验阶段扫描与短剧兼容包 2 文件/8 项通过；完整 `pnpm typecheck`、`pnpm lint` 和 `git diff --check` 通过。全量 `pnpm test` 完整结束（约 18 分钟）：1,208 文件中 1,177 通过、31 失败；8,124 项中 8,062 通过、61 失败、1 跳过，另有 2 个未处理错误。该初跑中的本轮相关失败已修正并在后续专项回归通过；不把专项通过等同全仓通过。其余失败涉及旧团队/设置界面断言、长篇运行时及改写超时；未扩大本轮范围改写这些功能。隔离的改动前源码副本复现旧团队 UI、provider streaming 和长篇默认上下文的 3 文件/7 项失败，未改写这些范围外逻辑。完整日志为 `/tmp/deepwrite-stage-cleanup/test.log`，专项结果为 `related-final.log` 与 `last-regression.log`，基线复现为 `baseline-selected.log`；类型检查和 Lint 分别见 `typecheck-final.log`、`lint-final.log`。
- 检索边界：指定五处目录已用 `rg` 检索；生产技能文案、共享提示词与新生成的引用中无失效的团队编号派工。保留章节/步骤/时间/哈希等无关数字、负例校验字符串以及历史协议/配置 ID；三份 `agent-team.json` 和默认引用只供显式兼容，默认交付排除。
- 风险与回滚：本地源码已更新不代表云端现有版本或已安装客户端更新；本轮未接触真实账号/作品。只撤回本轮增量，修改前快照和测试日志在 `/tmp/deepwrite-stage-cleanup/`；工作区已有大量未提交改动，不使用 git reset 或整目录覆盖。


本轮修改文件（相对仓库）：

- `MIGRATION_PLAN.md`
- `README.md`
- `tools/cloud-writing-suite-validation.mjs`
- `tools/cloud-writing-prose-guidance.test.mjs`
- `tools/package-cloud-writing-skills.mjs`
- `tools/package-cloud-writing-skills.d.mts`
- `tools/cloud-writing-suite-validation.d.mts`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/SKILL.md`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/references/anti-ai-review-short.md`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/references/anti-ai-slop-short.md`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-prose/references/anti-ai-contrastive-examples-short.md`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-team/agent-team.json`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-team/SKILL.md`
- `resources/cloud-writing/webnovel-short/maomao-webnovel-short-team/references/room-contract.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/SKILL.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/NOTICE.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/references/anti-ai-slop.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/references/anti-ai-review.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/references/anti-ai-contrastive-examples.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/agent-team.json`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/SKILL.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-team/references/room-contract.md`
- `resources/cloud-writing/webnovel-long/maomao-webnovel-long-pacing/references/payoff-rhythm.md`
- `resources/cloud-writing/shortdrama/maomao-shortdrama-team/agent-team.json`
- `resources/cloud-writing/shortdrama/maomao-shortdrama-team/SKILL.md`
- `resources/cloud-writing/shortdrama/maomao-shortdrama-team/references/room-contract.md`
- `docs/短剧编剧团队.md`
- `docs/网文创作团队与技能包.md`
- `docs/migration/web-migration-checklist.md`
- `packages/pi-runtime-adapter/src/script-adaptation-tools.ts`
- `packages/pi-runtime-adapter/src/prose-sample-reuse.ts`
- `packages/pi-runtime-adapter/src/workspace-selected-skills.ts`
- `packages/pi-runtime-adapter/src/team-output-policy.ts`
- `packages/pi-runtime-adapter/src/script-adaptation-tools.test.ts`
- `packages/pi-runtime-adapter/src/subagent-runtime.ts`
- `packages/contracts/src/script-adaptation.ts`
- `apps/desktop/src/renderer/src/utils/webnovelOnboardingPrompts.ts`
- `apps/desktop/src/main/services/maomaoCloudSkillService.test.ts`
- `apps/desktop/src/main/services/maomaoCloudWebnovelPackages.test.ts`
- `apps/desktop/src/main/services/maomaoCloudWebnovelPackages.test-support.ts`
- `apps/desktop/src/main/services/maomaoCloudWritingPackages.test.ts`

## 2026-12-09 默认思考使用“标准”

- 按用户要求，首次载入模型、手动切换模型和失效模型/档位回退均优先使用“标准”（`medium`），条件是模型支持思考且列出该档位。无思考能力或不支持 medium 的模型沿用有效的模型默认值，不发送不支持的参数。
- 复用 `agent-conversation/run-settings.ts` 的现有配置链路，集中默认值解析，不加依赖、不引入新配置/IPC/存储；Main 云端目录本身已优先 medium，无需改动。已保存的手动档位、同模型列表刷新和新会话继承仍保持原选择；内部局部校验 Pass 不受影响。
- 改动：`run-settings.ts`、`useAgentConversation.conversation-model-settings.test.ts`（均位于 Renderer）、README 与现有迁移文档。定向 Vitest 3 文件 / 26 项通过，覆盖首次默认、模型切换、失效回退、保存/新会话继承与云端目录解析；另有短长篇协调器/作品上下文回归 3 文件 / 55 项通过；Renderer vue-tsc、定向 ESLint、Renderer 边界、Prettier 与 git diff --check 通过。未打包、未发布。
- 回滚：仅撤本条增量；修改前快照 `/tmp/deepwrite-standard-thinking-original/`，不覆盖既有双模型退役和版本工作树改动，不执行 git reset。

## 2026-12-09 单智能体统一当前模型：双模型全链路退役

- 本轮任务契约：按用户明确反馈，覆盖此前保留可选“阶段模型”的中间决定。创作空间只使用作者在当前会话选择的模型和参数；一次排查并处理对话框、侧栏/个人菜单、开书、作品引导、五步操作、润色与旧配置恢复。保留普通模型选择、云端技能授权、作品创建、叙事/赛道设置、新手步骤、reviewPending/提案拦截、历史数据和内部轻量 Pass；不改协议、作品格式、Main 凭据或生产发布。
- 核查结论：旧入口不限于开书。Shell 阶段 watcher、Composer 徽标、五步引导、引导弹窗、润色 action、旧团队双模型快捷栏与旧工作流总览均存在独立残留；个人菜单还保留旧文案。仅删一个页面或只改文案不能保证旧配置不再接管当前模型。
- 复用与取舍：复用普通会话模型选择器、已有偏好 storage key 与 schema、原有作品/技能设置、Vue 事件和现有测试 harness，不加依赖。已核对 AGENTS、README、最近迁移记录和相关回归；官方 Vue watcher 文档检索返回 HTTP 403，以仓库锁定 API 与可执行测试为实施依据，不把记忆当最新文档。没有引入新的许可证、供应链或维护成本。
- 最终行为：对话区只留一个普通模型选择器；“写作引导”只设置作品技能、赛道与叙事，没有规划/正文槽位、自动切换开关、空作品保存模型操作。无作品时直接进入已有新建流程。开书、步骤点击和润色均不改选模型。Shell 不再安装阶段/就绪 watcher，也不注入团队/双模型派工回调。
- 兼容边界：旧槽位和存储 key 保留读取，读/写/update 时 enabled 归一 false；旧 `applyDualModelStageSlot`、`useDualModelStageRouting` 为无副作用兼容入口，不设置 watcher、不调用任何模型/参数 setter，即使绕过存储直接注入 enabled:true 也不生效。引导 banner 仅复用旧 onboardingDismissed 标志。删除不再使用的 `AgentTeamDualModelBar.vue`；旧工作流总览保留文风锚点/日更能力，移除模型及团队摘要。
- 验收证据：定向 Vitest 26 文件 / 277 项通过，包含真实渲染与按钮操作、三类作品、旧偏好强行启用、切阶段/恢复/繁忙到空闲、五步操作和润色均不重选，以及普通模型/会话持久化、审阅边界与既有局部润色运行时回归。`pnpm exec tsc --noEmit -p packages/contracts/tsconfig.json`、`pnpm exec tsc --noEmit -p packages/pi-runtime-adapter/tsconfig.json`、`pnpm exec vue-tsc --noEmit -p apps/desktop/tsconfig.web.json` 均退出 0；定向 ESLint（max-warnings=0）、Renderer 边界、本地化、Prettier 与 `git diff --check` 通过；未执行全量测试、生产构建或安装包发布。AI 自动验证不替代桌面连续操作体验。
- 风险与回滚：这是按本轮授权退役双模型能力，旧用户曾配置的阶段模型不会再自动生效，需要时通过普通选择器切换当前模型。保留历史槽位数据但不恢复旧行为。逐文件修改前快照位于 `/tmp/deepwrite-single-model-original/`；仅用反向补丁撤销本轮增量，禁止 git reset 或整份覆盖后续修改。任务开始的两个 package.json 未提交版本改动保持原样。
- 反馈沉淀：将“功能退役需检查全部入口、隐式动作及旧偏好”的重复失误记录在本仓库 AGENTS.md，附可执行回归入口。

本轮文件清单（相对仓库；含随后更新的本记录与 Web 基线）：

- `AGENTS.md`
- `README.md`
- `apps/desktop/src/renderer/src/WorkspaceShell.vue`
- `apps/desktop/src/renderer/src/components/AgentConversation.vue`
- `apps/desktop/src/renderer/src/components/AgentConversation.webnovel-starter.test.ts`
- `apps/desktop/src/renderer/src/components/AgentTeamCatalogFeature.vue`
- `apps/desktop/src/renderer/src/components/AgentTeamDualModelBar.test.ts`
- `apps/desktop/src/renderer/src/components/AgentTeamDualModelBar.vue`
- `apps/desktop/src/renderer/src/components/AgentTeamModeSelect.vue`
- `apps/desktop/src/renderer/src/components/ConversationComposer.vue`
- `apps/desktop/src/renderer/src/components/ConversationViewBehavior.test.ts`
- `apps/desktop/src/renderer/src/components/LeftSidebar.test.ts`
- `apps/desktop/src/renderer/src/components/LeftSidebar.vue`
- `apps/desktop/src/renderer/src/components/LongWorkspaceModule.vue`
- `apps/desktop/src/renderer/src/components/WebnovelOnboardingDialog.test.ts`
- `apps/desktop/src/renderer/src/components/WebnovelOnboardingDialog.vue`
- `apps/desktop/src/renderer/src/components/WebnovelWorkflowHub.test.ts`
- `apps/desktop/src/renderer/src/components/WebnovelWorkflowHub.vue`
- `apps/desktop/src/renderer/src/components/WorkspaceFeatureModules.test.ts`
- `apps/desktop/src/renderer/src/components/WorkspaceFeatureModules.vue`
- `apps/desktop/src/renderer/src/components/WritingWorkspaceModule.vue`
- `apps/desktop/src/renderer/src/composables/useDualModelStageRouting.test.ts`
- `apps/desktop/src/renderer/src/composables/useDualModelStageRouting.ts`
- `apps/desktop/src/renderer/src/composables/useWebnovelOnboardingExecution.test.ts`
- `apps/desktop/src/renderer/src/composables/useWebnovelOnboardingExecution.ts`
- `apps/desktop/src/renderer/src/composables/useWebnovelPolishActions.test.ts`
- `apps/desktop/src/renderer/src/composables/useWebnovelPolishActions.ts`
- `apps/desktop/src/renderer/src/composables/webnovelPolishExecution.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/agentTeamModeSelect/en-US.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/agentTeamModeSelect/zh-CN.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/conversationComposer/en-US.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/conversationComposer/zh-CN.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/leftSidebar/en-US.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/leftSidebar/zh-CN.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/sidebarProfileMenu/en-US.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/sidebarProfileMenu/zh-CN.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/webnovelOnboardingDialog/en-US.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/webnovelOnboardingDialog/zh-CN.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/workspaceFeatureModules/en-US.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/workspaceFeatureModules/zh-CN.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/workspaceShell/en-US.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/workspaceShell/zh-CN.ts`
- `apps/desktop/src/renderer/src/i18n/messages/workspace/zh-CN-settings.ts`
- `apps/desktop/src/renderer/src/styles.css`
- `apps/desktop/src/renderer/src/utils/dualModelWorkflowPreferences.test.ts`
- `apps/desktop/src/renderer/src/utils/dualModelWorkflowPreferences.ts`
- `apps/desktop/src/renderer/src/utils/webnovelStarterPrompts.ts`
- `apps/desktop/src/renderer/src/utils/webnovelStarterSteps.ts`
- `apps/desktop/src/renderer/src/utils/webnovelWorkflowHubText.ts`
- `MIGRATION_PLAN.md`
- `docs/migration/web-migration-checklist.md`

## 2026-12-09 提交并发布 2.1.1（已完成）

- 任务契约：按用户“提交打包并上传新版”授权，提交开书移除双模型配置的当前改动，构建 Windows x64 NSIS 并发布至既有 COS 更新源；不推送 Git、不部署云端技能、不修改真实作品及账号配置。
- 复用与取舍：沿用已核查的 `scripts/maomao-release/README.md` 与发布脚本，无新依赖或技术选型。确认线上与本地均为 2.1.0，目标 2.1.1；客户端清单 URL、electron-builder feed 与 COS 发布地址一致。
- 验收与人工判断：按项目固定约定不运行全量测试，执行生产构建、性能预算、包内容/源码溯源及公网安装包哈希校验；Windows 安装与开书连续操作保留人工验收。
- 回滚：发布前源码差异、版本/文档与公网旧清单备份于 `/tmp/maomaoxiezuo-release-2.1.1/`；沿用最近五版安装包保留规则。必要时恢复匹配旧清单和安装包，仅反向应用本次增量。

- 完成证据：功能提交 `5df954ca`；`pnpm release:win:full` 成功，418 项包内容与源码溯源校验通过，源码指纹 `2f5d1ffb0cc997e0281cb80cba413e80212605c4022453187cfe88d25fb54c90`。首屏应用 JS `1,186,558 B`，语言数据 `857,400 B`，均在预算内。安装包 `108321610` 字节，SHA-256 `6a768dc1f407f91de3dcef3cdbd7736ab2e4bd5b8dc8a7a587949bfd26f01d44`；发布器完整下载公网安装包并通过哈希校验，三个公网清单 HTTP 200 且与本地产物逐字节一致。详细回执与日志见 `/tmp/maomaoxiezuo-release-2.1.1/`。未推送 Git，未执行全量测试或 Windows 实机验收。

## 2026-12-09 开书移除双模型配置（用户反馈修正）

- 核查与原因：上一轮移除了团队配置，却保留 `CreateBookDialog` 的双模型摘要/内联编辑器；即使用户未编辑，开书提交仍携带双模型偏好，后处理还会默认生成并启用配置。本轮按用户反馈将开书与模型配置解耦。
- 任务契约：短篇、长篇开书无需填写规划/正文模型，不读取或等待模型列表，不保存或自动启用阶段模型偏好；延用当前会话模型机制。独立“阶段模型”入口与用户主动设置保持有效，保留旧载荷结构兼容、技能/素材选择、赛道/叙事设置、新手引导、首条指令和审阅边界；不修改真实作品、版本号、发布源或运行时 Pass。
- 复用与调研：复用已有 Vue 表单、开书 coordinator、会话模型选择与配置持久化，不加依赖；删除重复的开书模型编辑器及自动初始化。Vue 官方表单文档检索返回 HTTP 403，以仓库锁定版本和现有测试验证，不声称完成在线文档核验。
- 改动文件：`components/CreateBookDialog.vue` / `.test.ts`、`composables/applyCreateBookWebnovelSetup.ts` / `.test.ts`、`utils/createBookWebnovelPresetText.ts`、`WorkspaceShell.vue`（均位于 Renderer），以及 README、本记录和迁移清单。开书高级设置文案同步移除云端团队/编辑室含义。
- 验收：定向 Vitest 4 文件 / 36 项通过，覆盖无模型/单模型下短长篇创建、模型列表不参与开书、提交不带双模型配置、旧 inline override 不改模型、首条指令及独立阶段路由；`vue-tsc --noEmit -p apps/desktop/tsconfig.web.json`、定向 ESLint、Renderer 边界、本地化及 `git diff --check` 通过。未打包、未发布；实际桌面连续操作留人工验收。
- 回滚：仅反向应用本条增量；修改前快照在 `/tmp/deepwrite-create-solo-original/`，不能用快照覆盖后续并行修改，不执行 git reset。保留原有两个 package.json 版本未提交改动。

## 2026-12-09 提交并发布 2.1.0（已完成）

- 任务契约：按用户“提交打包并上传新版”授权，提交当前源码、构建 Windows x64 NSIS 并发布至既有 COS 更新源。沿用字符串版本比较规则，2.0.9 的下一兼容版本为 2.1.0。
- 范围：包含当前单智能体 UI 收口与去 AI 味三阶段改造；不推送 Git，不更新云端技能注册表，不修改真实作品及账号配置。
- 复用与调研：采用仓库 `scripts/maomao-release/README.md`、既有发布脚本与 electron-builder generic feed；官方发布文档访问返回 HTTP 403，不据此引入新方案或依赖。已核对客户端更新清单地址、安装包 feed 与 COS 目标一致。
- 验收：按固定发布约定不运行全量测试，以生产构建、Renderer 性能预算、ASAR 内容/源码溯源、COS 公网清单与完整安装包校验为准。Windows 实机安装与连续写作体验仍由人工验收。
- 回滚：发布前差异、未跟踪源码、包版本、文档与公网旧清单备份于 `/tmp/maomaoxiezuo-release-2.1.0/`。保留最近五版安装包；需要时恢复同版旧清单和安装包，不覆盖其他工作树改动。
- 构建修复：首次构建发现 Main/Preload 的 contracts 前缀别名吞掉新增 `prose-quality/*` 子路径；将根别名改为精确匹配，子路径沿用已有 package exports 解析。重建通过，无新增依赖。生产首屏应用 JS `1,186,865 B`、语言数据 `857,400 B`，均在预算内。

- 完成证据：功能提交 `64f66bee`，生产构建子路径修复提交 `a5cfda34`。`pnpm release:win:full` 成功，包内容校验 `418` 项，源码指纹 `e951ce81ba1e12f5fc1d5caec10b7b5bdb00995a6f29298b097c0343de8b0858`。安装包大小 `108323598` 字节，SHA-256 `fb0f4d9653e30ebb92631c17ab9f8f7993d99d5551d54cb7a4dbe1d554aa6c2f`；发布器完整下载公网安装包并通过哈希校验，三个清单 HTTP 200 且逐字节等于本地文件，保留最近五版。详细日志与回执见 `/tmp/maomaoxiezuo-release-2.1.0/`。未推送 Git、未执行全量测试或 Windows 实机验收。

## 2026-12-09 去 AI 味三阶段重构（本地未发布）

- 本轮契约与逐阶段验收、文件清单记录在 [执行计划](docs/anti-ai-webnovel-refactor-plan.md)。保留工作区原版本改动及并行单智能体 UI 改动；不提交、不打包、不部署云端技能。
- 复用 Pi 生命周期、原有机检/提案/Core 原子事务，不增加依赖。机检迁至 contracts 的纯文本模块供 Agent 与 Renderer 同源使用，原 Adapter 导出路径兼容。
- Phase 1：完整正文局部修订，两轮上限、等义替换约束、几何复检、独立取消、团队完整回收与顺序保护。
- Phase 2：角色分流、工具/历史/压缩恢复隔离、章卡具体字段校验、无剧情微对照和精简初始文风锚点；旧作品文件不迁移。
- Phase 3：接受首章后 Core 回读机检、500–800 字连续片段自举、用户参考优先。AGENTS 现有写入载荷增加可选 `expectedContent`，队列和事务拒绝陈旧自动写入；用户旧 Anchor 和无法确认的素材绑定保守保护。
- 回滚：仅逆向本轮文件差异，参考执行计划中的清单；不得整份覆盖有并行改动的文件。正文与用户 AGENTS 不批量迁移，无需数据格式回滚。


## 2026-12-09 单智能体 UI、阶段模型与设置链路收口

- 任务契约：保留当前工作树全部未提交改动，在已有单智能体发送边界上关闭失效团队配置；规划与正文自动切换保留，用户手动模型/参数选择优先于等待中的自动路由。沿用已有设置、引导、持久化及 Vue watcher，不引入依赖、协议、存储版本或新任务系统；不发布、不改真实作品、不删除局部润色 Pass。
- 只读核查：`b470b518` 的发送与恢复已固定 `normal`，但 Shell/引导/开书后的团队总编路由仍可覆盖正文模型；侧栏实际通过 lazy loader 加载 `AgentTeamCatalogFeature`，不是旧版 `AgentTeamSettingsPanel`。设置里仍有团队输出，新建/模板/作品绑定及网文引导仍可配置团队。对话模型已有测试明确限定 `managedBy === "maomao-writing"`，`modelSelectOptions` 也使用相同过滤；保留此产品边界，自定义模型仍供独立扩展调用链使用。
- 调研与选择：已核对 README、AGENTS、现有迁移记录、配置与回归测试。尝试查询 Vue 官方 watcher 文档（https://vuejs.org/guide/essentials/watchers.html）返回 HTTP 403，未声称核实最新文档；依据锁定的 Vue 3.5 API 复用现有 watcher，选择删除团队阶段覆盖并显式取消 pending 路由，而不是新增状态框架或依赖。无新增许可证、供应链或部署成本。
- 用户可见变化：侧栏改为“阶段模型”，打开已有写作引导；移除团队输出、成员独立模型、团队绑定与同步入口；旧团队页面导航保留阶段模型说明和入口。引导和开书不再写团队绑定/成员配置，不再覆盖正文槽位。移除 Composer→Shell→controller 的旧模式 props/emits 与 next-send override，外控的旧 team 请求归一为 normal，不再等待团队目录。
- 兼容与边界：保留旧团队配置、绑定、会话和抽卡反序列化/展示；保留 skill 授权、创建作品、赛道/叙事预设、首条指令、新手引导和 reviewPending 审阅拦截。Renderer 不增加 Electron/Node/Pi 依赖。`prose-local-polish-runner` 及所有既有内部 Pass 未修改，既有 Faux 运行时测试验证无 team 参数时复用当前 model/streamFn，关闭 thinking 且不暴露工具。
- 验收：定向 Vitest 25 个文件 / 303 项通过（包含下列所有受影响 UI/引导/会话测试及局部润色、subagent-runtime）；随后将规划/正文夹具改成不同模型 ID，定向 2 文件 / 18 项通过。最终 `pnpm exec tsc --noEmit -p packages/contracts/tsconfig.json`、`pnpm exec tsc --noEmit -p packages/pi-runtime-adapter/tsconfig.json`、`pnpm exec vue-tsc --noEmit -p apps/desktop/tsconfig.web.json` 均退出 0；定向 ESLint、Prettier、Renderer 边界、本地化与 `git diff --check` 通过。最后移除 run-settings 废弃 setter 后，会话/阶段路由 3 文件 38 项复查通过。实际桌面连续操作手感与可读性留人工验收；本轮未做发布或生产构建，不用单测替代人工体验。
- 回滚：仅逆向应用本条改动；逐文件修改前快照位于 `/tmp/deepwrite-ui-close-original/`。快照用于核对或生成反向补丁，不整份覆盖后来产生的工作树修改，禁止 git reset。其余并行工作树增量保持原样。

本轮改动文件（路径均相对于仓库；运行时/契约包的现有未提交改动不属于本轮）：

- `README.md`
- `apps/desktop/src/renderer/src/WorkspaceShell.vue`
- `apps/desktop/src/renderer/src/components/AgentConversation.test.ts`
- `apps/desktop/src/renderer/src/components/AgentConversation.vue`
- `apps/desktop/src/renderer/src/components/AgentTeamSettingsPanel.test.ts`
- `apps/desktop/src/renderer/src/components/BookBindingsDialog.lifecycle.test.ts`
- `apps/desktop/src/renderer/src/components/BookBindingsDialog.test.ts`
- `apps/desktop/src/renderer/src/components/BookBindingsDialog.vue`
- `apps/desktop/src/renderer/src/components/BookTemplateEditor.vue`
- `apps/desktop/src/renderer/src/components/ConfigurationSettingsPanel.vue`
- `apps/desktop/src/renderer/src/components/ConversationComposer.vue`
- `apps/desktop/src/renderer/src/components/ConversationViewBehavior.test.ts`
- `apps/desktop/src/renderer/src/components/CreateBookDialog.test.ts`
- `apps/desktop/src/renderer/src/components/CreateBookDialog.vue`
- `apps/desktop/src/renderer/src/components/LeftSidebar.test.ts`
- `apps/desktop/src/renderer/src/components/LeftSidebar.vue`
- `apps/desktop/src/renderer/src/components/LongWorkspaceModule.vue`
- `apps/desktop/src/renderer/src/components/SettingsPage.vue`
- `apps/desktop/src/renderer/src/components/WebnovelOnboardingDialog.test.ts`
- `apps/desktop/src/renderer/src/components/WebnovelOnboardingDialog.vue`
- `apps/desktop/src/renderer/src/components/WorkspaceFeatureModules.test.ts`
- `apps/desktop/src/renderer/src/components/WorkspaceFeatureModules.types.ts`
- `apps/desktop/src/renderer/src/components/WorkspaceFeatureModules.vue`
- `apps/desktop/src/renderer/src/components/WritingWorkspaceModule.vue`
- `apps/desktop/src/renderer/src/composables/agent-conversation/bind-operations.ts`
- `apps/desktop/src/renderer/src/composables/agent-conversation/context.ts`
- `apps/desktop/src/renderer/src/composables/agent-conversation/run-settings-operations.ts`
- `apps/desktop/src/renderer/src/composables/agent-conversation/run-settings.ts`
- `apps/desktop/src/renderer/src/composables/agent-conversation/send-message.ts`
- `apps/desktop/src/renderer/src/composables/agent-conversation/types.ts`
- `apps/desktop/src/renderer/src/composables/applyCreateBookWebnovelSetup.test.ts`
- `apps/desktop/src/renderer/src/composables/applyCreateBookWebnovelSetup.ts`
- `apps/desktop/src/renderer/src/composables/settingsFeatureModule.ts`
- `apps/desktop/src/renderer/src/composables/useAgentConversation.conversation-model-settings.test.ts`
- `apps/desktop/src/renderer/src/composables/useAgentConversation.ts`
- `apps/desktop/src/renderer/src/composables/useAgentConversation.workspace-context.test.ts`
- `apps/desktop/src/renderer/src/composables/useBookBindingsDraft.ts`
- `apps/desktop/src/renderer/src/composables/useConversationModelOptions.ts`
- `apps/desktop/src/renderer/src/composables/useDualModelStageRouting.test.ts`
- `apps/desktop/src/renderer/src/composables/useDualModelStageRouting.ts`
- `apps/desktop/src/renderer/src/composables/useLongConversationCoordinator.ts`
- `apps/desktop/src/renderer/src/composables/useShortConversationCoordinator.ts`
- `apps/desktop/src/renderer/src/composables/useWebnovelOnboardingExecution.test.ts`
- `apps/desktop/src/renderer/src/composables/useWebnovelOnboardingExecution.ts`
- `apps/desktop/src/renderer/src/extras/external-control/useExternalControlBridge.test.ts`
- `apps/desktop/src/renderer/src/extras/external-control/useExternalControlBridge.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/leftSidebar/en-US.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/leftSidebar/zh-CN.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/shortAgentSettingsPanel/en-US.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/shortAgentSettingsPanel/zh-CN.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/webnovelOnboardingDialog/en-US.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/webnovelOnboardingDialog/zh-CN.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/workspaceFeatureModules/en-US.ts`
- `apps/desktop/src/renderer/src/i18n/messages/components/workspaceFeatureModules/zh-CN.ts`
- `apps/desktop/src/renderer/src/utils/dualModelWorkflowPreferences.test.ts`
- `apps/desktop/src/renderer/src/utils/dualModelWorkflowPreferences.ts`
- `MIGRATION_PLAN.md`
- `docs/migration/web-migration-checklist.md`

## 2026-12-09 提交并发布 2.0.9（已完成）

- 任务契约：按用户“提交并打包上传新版程序到 COS”授权，提交当前客户端及配套源码，将 Windows x64 从 2.0.8 升至 2.0.9，并更新既有 COS 自动更新源；不推送 Git、不发布云端技能注册表、不修改真实作品或账号配置。
- 复用与取舍：复用 `scripts/maomao-release/README.md`、`cos-auto-update-release` 与 `pnpm release:win:full`，沿用已安装 electron-builder、electron-updater 和 COS SDK，无新增依赖、许可证或维护成本。官方资料检索及页面访问返回 HTTP 403，本轮不声称完成最新官方资料核验；以项目锁定版本、已实现发布链和产物实测为依据。
- 验收与风险：依用户固定约定不跑全量测试或 `--verify`；执行生产构建、Renderer 预算、安装包内容与构建溯源、SHA-512 和 COS 公网完整安装包 SHA-256/大小及清单一致性检查。Windows 实机安装升级与连续创作体验保留人工验收，构建成功不等同实机通过。
- 回滚：发布前工作树差异、原版本及公网 2.0.8 的三个清单备份于 `/tmp/maomaoxiezuo-release-2.0.9/`；使用旧版安装包与匹配清单回退，仅撤销本次提交，不覆盖其他工作树变化。COS 安装包保留最近五版，清理限于当前更新前缀。

- 完成证据：`pnpm release:win:full` 成功；Renderer 边界、生产构建与性能预算通过，首屏应用 JS `1,188,965 B`、语言数据 `857,064 B`。NSIS 安装包 `apps/desktop/release/毛毛写作-2.0.9-win-x64-test.exe` 为 `108310627` 字节，SHA-256 `0610ba644e5afeaa336bdd688cf3e642f52142937326a1aac3149c1be28cc1da`；`RELEASE_INSTALLER_CONTENT_OK` 核对 `417` 个内容文件，源码指纹 `d2df065376d799be76960334b673f1842f60ec5b7f5cecfb07b57a00b1e70f0d`。COS 公网完整安装包 SHA-256/大小校验通过，`latest.yml`、`update.json`、`releases.json` 均 HTTP 200 且与本地产物逐字节一致，线上版本为 `2.0.9`。执行日志和详细回执见 `/tmp/maomaoxiezuo-release-2.0.9/`。当前工作区客户端、运行时及资源源码一并提交，发布清单单独提交；版本号按现有发布约定保留工作树，未推送 Git、未运行全量测试或 Windows 实机验收。

## 2026-12-09 创作域 Single-Agent-First（已完成）

- 任务契约。日常写稿、修改与对齐由主智能体直接完成，先读目录和摘要，再精读受影响正文并用现有 Proposal 保存。独立整书拆解仍走显式扩展流程；云端团队目录、绑定及授权管理保留。本轮没有新增协议字段、IPC 或存储写入路径。
- 复用与取舍。沿用作品目录、Core 只读桥、既有提案审批及 Pi 共享内核。参考 [Node.js AbortSignal](https://nodejs.org/api/globals.html) 与 [Pi Agent 运行接口](https://github.com/badlogic/pi-mono/tree/main/packages/agent)，不加依赖。Main 忽略旧客户端的团队运行参数，创作工具入口不再构造成员派发；旧团队提示与派工技能正文不进入主智能体，仍保留云端技能鉴权及失败停止行为。
- 运行边界。创作域单轮绝对截止为十分钟，取消后五秒宽限期；超时包含准备、模型请求和用户等待。无活动工具时隔离仍未完成的 Agent 并抑制迟到事件；已启动工具及其执行钩子未排空前继续持有会话所有权。模型请求耗时严格大于九十秒且失败时，在既有重试预算内最多安排一次重试；该逻辑回合后续重试封顶，配额耗尽和内容封禁保持终态。
- 验收证据。受影响定向回归十九个文件、一百九十四项通过；覆盖停止、空闲及绝对截止、挂起准备、活动工具所有权、九十秒边界及混合快慢失败、旧团队请求剥离、技能入口和引用隔离、整稿读取限制、空白回复、原著改编 Proposal 和资料库工具。完整类型检查、Renderer 边界检查及本地化检查通过。仓库级 ESLint 还报告三处不属于本轮代码的工作树诊断，定向 ESLint 通过。创作连续体验及 Proposal 可读性仍需作者判断。
- 回滚方式。只回退本条记录对应的源码、测试及文档增量；本轮文件修改前快照在 /tmp/maomaoxiezuo-single-agent-first-baseline/。不触碰用户作品、会话数据、云端配置或发布产物。
## 2026-12-09 AI 运行诊断日志与一键导出（开发中）

- 任务契约：记录 AI 运行的可排查元数据，在设置页提供一键导出 ZIP；不记录提示词、正文、工具参数/结果、令牌、账号信息或本机路径，不改模型调用、作品存储和云端上传行为。
- 复用与调研：复用现有 Main `startup.log`、脱敏 `subagent-model-calls.jsonl`、`showSaveDialog` 与内置 `zip-writer`；参考 Electron `dialog.showSaveDialog`、Node `fs`/`zlib` 文档和现有项目实现。未引入 `electron-log` 或其他依赖，避免并行日志格式与打包负担。
- 实现范围：新增 AI 事件/命令诊断流水、大小轮转、脱敏投影、重建式 ZIP 导出和“设置 → 常规 → 诊断”按钮；导出目录与目标路径均由 Main 控制，临时文件完成后原子替换。
- 验收证据：相关 contracts/Node 类型检查、定向 ESLint、脱敏投影/导出/既有模型调用日志 3 个测试文件共 4 项通过。生产构建与桌面连续操作尚未重跑；首次使用后的日志内容和人工排查体验仍需验证。
- 回滚方式：回退本条新增 contracts、Main/Preload/Renderer 诊断文件及对应入口，不触碰用户作品、会话数据库和既有日志。

## 2026-12-08 修复修改提案拦截后的恢复路径（已完成）

- 任务契约：用户尝试发送时若仍有未结算修改提案，保留发送保护，并提供直达可处理提案的入口。按文件提案当前生效版本统计阻塞数量，避免被已替代版本重复拦截。429 仍由模型服务的限流/在途余额响应决定，本轮不改请求并发、重试或扣费逻辑。
- 方案取舍：复用现有 `uiMessage` action、`focusWorkflowTarget("review")` 与提案 lane 最新版本规则，不新增依赖或平行审批流程。移除发送保护会让新一轮写入和未结算修改交错，自动拒绝提案可能丢弃有效稿件，因此不采用。
- 调研来源：IETF [RFC 6585 §4](https://www.rfc-editor.org/rfc/rfc6585#section-4) 将 429 定义为请求限流，并说明响应可提供 `Retry-After`；[RFC 9110 §10.2.3](https://www.rfc-editor.org/rfc/rfc9110#section-10.2.3) 描述该字段的等待语义。截图中的余额暂时被在途请求占用是模型服务返回内容，不代表提案审批系统错误。
- 验收契约：覆盖 lane 最新版本计数、阻塞提示跳转及手动审阅卡片定位；运行定向 Vitest、格式与 Renderer 边界检查、类型检查和生产构建。桌面连续操作仍需人工体验验收。
- 回滚方式：仅回退本条对应的 Renderer 组件、提案计数及定向测试增量，不触碰用户作品、会话存储或工作区其他已有修改。
- 完成证据：定向 Vitest 3 个文件 / 38 项通过；`pnpm typecheck`、`pnpm lint:boundary`、`pnpm lint:i18n`、定向 ESLint、Prettier 与 `git diff --check` 通过。`pnpm build` 通过，首屏应用 JS `1,199,918 B`，低于 `1,200,000 B` 预算。未运行全量测试或桌面实机连续操作验收。

## 2026-11-30 提交并发布 1.9.3（进行中）

- 任务契约：提交开书引导与网文编辑室的题材写作规则、网文团队/技能资源及题材检索改进，将 1.9.2 递增至 1.9.3，构建 Windows x64 NSIS 并上传现有 COS 更新源。复用现有开书预设、本书 `AGENTS.md` 创作轨道和授权技能读取；不新增发布框架或服务器部署。
- 范围与取舍：本次随客户端发布资源源码，不操作云端技能注册表/账号配置，不改用户真实作品，不推送 Git。规则按题材节奏调整，保留双创作轨道和作者设定；技能选择继续由已有授权控制。
- 复用与验收：沿用 `cos-auto-update-release` 和 `pnpm release:win:full` 默认流程；遵从用户约定不跑全量测试、不用 `--verify`。源码提交后执行 Renderer 边界/本地化、生产构建、性能预算、包内容/构建溯源、安装包 SHA-512、公网完整下载 SHA-256/大小及三份清单一致性校验。发布成功后单独提交 `update.json`，版本文件保留在工作树。
- 回滚与人工判断：增量和线上 1.9.2 清单备份于 `/tmp/maomaoxiezuo-release-1.9.3/`，旧安装包保留；仅恢复匹配版本/清单或逐项撤回本轮提交，不覆盖其他工作。Windows 实机升级、真实模型遵守题材规则和连续写作体验仍待人工验收。

## 2026-11-30 提交并发布 1.9.2（已完成）

- 任务契约：提交创作轨道选择、书籍规则持久化、立项首轮沟通和技能参考匹配改进，将 1.9.1 递增至 1.9.2，构建 Windows x64 NSIS 并上传既有 COS 更新源。复用现有书籍 AGENTS.md、版本校验、双模型与云端技能加载能力；本轮不新增业务实现、发布框架或服务器部署。
- 发布范围：当前客户端与网文资源源码一并提交，补齐工作区中尚未入仓的 Markdown/编辑器依赖声明，版本号仍留在工作树。本次仅发布桌面程序，不触发云端技能注册表更新，不推送 Git。
- 复用与验收：沿用项目发布手册、`cos-auto-update-release` 与 `pnpm release:win:full` 默认流程。按固定要求不跑全量测试、不使用 `--verify`；先提交源码，执行快速 Renderer 边界/本地化、生产构建、性能预算、安装包内容/构建溯源、EXE SHA-512、公网完整下载 SHA-256/大小与三份清单一致性校验。成功后单独提交根目录 `update.json`，不把开发阶段历史测试计作本次重跑。
- 回滚与人工判断：原始增量、未跟踪文件及线上 1.9.1 清单备份于 `/tmp/maomaoxiezuo-release-1.9.2/`，旧安装包保留。仅恢复匹配版本/清单或逐项撤回本轮提交，不覆盖真实作品及其他工作。Windows 实机安装升级、模型实际遵守创作轨道及连续写作体验仍需人工验收。
- 构建修复：首次构建因首屏应用脚本 1,201,609 字节超出既有 1,200,000 字节预算而停止，未上传，版本已自动恢复。沿用现有懒加载方式，将网文润色执行逻辑延后到点击时加载；把草稿追加函数从改编状态计算模块拆出，避免启动链路连带加载状态计算。预算保持原值，最终应用脚本 1,198,646 字节，生产构建通过；相关 4 个测试文件 / 21 项通过，修复涉及文件 ESLint、Renderer 边界及差异空白检查通过。仅重跑本次构建修复相关回归，没有运行全量测试；日志见备份目录的 `targeted-repair-tests.log` 与 `lazy-fix-build-3.log`。
- 打包恢复：随后打包受本机磁盘空间不足中断，未上传；按发布手册清理 `apps/desktop/release/` 内已确认的 1.7/1.8 旧安装包及 blockmap，回收 1190307954 字节，保留 1.9.0/1.9.1 回滚包。恢复备份中的版本元数据后重跑，同一目标版本仍为 1.9.2。
- 提交与证据：46 个源码、资源及文档文件提交为 `6cfb64d6`，构建修复提交为 `10f6aee5`。生产构建、性能预算、包内运行检查（422 个文件、37 个模块、410 个内容文件）、最终 EXE 内容/SHA-512与构建溯源通过，输入指纹 `8b5478a5299a30dec95e6b4695ecb57baf8931e2192fbe15c22b9f36735d2fbe`。COS 上传 5 个文件，完整公网安装包下载 SHA-256/大小通过；三份清单直接 GET 均 HTTP 200 且与本地产物字节一致，安装包 HEAD 200。本次未运行全量测试或全仓类型/Lint；构建修复的定向检查见上条。
- 交付：`apps/desktop/release/毛毛写作-1.9.2-win-x64-test.exe`，108247798 字节，SHA-256 `78a6d0b1a6a4f073908581a8cb90be0d467559c73577949c0620e86366b113cd`。线上更新源已切至 1.9.2，日志及结构化回执见 `/tmp/maomaoxiezuo-release-1.9.2/`。Git 未推送，两个版本文件按手册留在工作树；Windows 实机安装升级、真实模型连续创作尚未验证。

## 2026-11-29 提交并发布 1.9.1（已完成）

- 任务契约：把已配置的双模型设定应用到网文三步入门和正文润色，发布 Windows x64 1.9.1 并更新现有 COS 源。复用 `applyDualModelStageSlot`、现有对话模型/思考/温度选择器和消息发送队列；不新增模型协议、云端服务或额外写作入口，不推送 Git。
- 复用与验收：沿用 `pnpm release:win:full` 默认流程，遵从固定约定不跑全量测试、不用 `--verify`；先提交源码，执行 Renderer 边界/本地化、生产构建、性能预算、包内容/构建溯源、EXE SHA-512、公网完整下载 SHA-256/大小和三份清单字节校验。成功后单独提交根目录 `update.json`，版本文件留在工作树。
- 回滚与人工判断：原工作区变更和线上 1.9.0 清单备份于 `/tmp/maomaoxiezuo-release-1.9.1/`，旧安装包保留。回滚只恢复匹配版本/清单或逐项撤回本轮提交，不覆盖其他工作；模型实际路由和真实网文连写体验仍待作者验收。
- 提交与证据：9 个源码和定向回归文件提交为 `4d008db2`。快速 Renderer 边界、本地化、记录格式和差异空白检查通过；生产构建、性能预算、包内运行检查（420 个文件、37 个模块、408 个内容文件）、最终安装包内容/SHA-512与构建溯源通过，输入指纹 `ba815a84e3512e5bf440839f415305019a8d2480c2807e3484580e6906fb6837`。COS 上传 5 个文件，完整公网安装包下载 SHA-256/大小通过；三份清单 GET 均 HTTP 200 且与本地产物逐字节一致，安装包 HEAD 200。本次未运行全量测试或全仓类型/Lint。
- 交付：`apps/desktop/release/毛毛写作-1.9.1-win-x64-test.exe`，108241943 字节，SHA-256 `f1394478e9cca28b848c1cd55760c9d72f0ec35111da513baf7266812982e46a`。线上更新源已切到 1.9.1，日志及结构化回执在 `/tmp/maomaoxiezuo-release-1.9.1/`。Git 未推送，版本文件留在工作树；Windows 实机升级尚未验证。

## 2026-11-28 提交并发布 1.9.0（已完成）

- 任务契约：提交网文对话三步入门引导、侧栏入口整理、网文范例资源扩充和技能检索关键词更新，将 1.8.9 递增至 1.9.0，构建 Windows x64 NSIS 并上传现有 COS 更新源。复用现有会话、作品、工作流与云端技能加载链路，不新增发布框架或服务器部署。
- 发布范围与取舍：网文范例和团队契约随源码维护，本次只发布客户端，不修改云端技能注册表、账号或真实稿件，不推送 Git。对话引导按钮只填充并发送现有消息队列，保留作者对模型和写作内容的控制。
- 复用与验收：沿用现有发布手册和 `pnpm release:win:full` 默认流程。遵从固定约定不跑全量测试、不使用 `--verify`；执行 Renderer 边界/本地化、生产构建、性能预算、安装包内容/构建溯源、EXE SHA-512、公网完整下载 SHA-256/大小和三份清单字节校验。成功后单独提交根目录 `update.json`，版本文件保留在工作树。
- 回滚：改动及线上 1.8.9 清单备份至 `/tmp/maomaoxiezuo-release-1.9.0/`，保留旧安装包；仅恢复匹配版本/清单或逐项撤回本轮提交，不覆盖其他工作。Windows 实机升级、真实模型连续写作和网文连读体验仍待人工验收。
- 提交与证据：45 个源码、资源、测试和迁移记录文件提交为 `0460d034`。快速 Renderer 边界、本地化、差异空白检查通过；生产构建、Renderer 性能预算、包内运行检查（420 个文件、37 个模块、408 个内容文件）、最终安装包内容/SHA-512与构建溯源通过，输入指纹 `744ee6ecb620e7d18891fb99e86c30d9c044ffff30b27d18815040e3b967f694`。COS 上传 5 个文件，完整公网安装包下载 SHA-256/大小通过；三份清单 GET 均 HTTP 200 且与本地产物字节一致，安装包 HEAD 200。本次未运行全量测试或全仓类型/Lint。
- 交付：`apps/desktop/release/毛毛写作-1.9.0-win-x64-test.exe`，108241933 字节，SHA-256 `457e97a2c9918076bda21b51b3878cd82545cf2f25c3ad4b628415a5072bf273`。线上更新源已切至 1.9.0，日志及结构化回执见 `/tmp/maomaoxiezuo-release-1.9.0/`。Git 未推送，版本文件留在工作树；Windows 实机升级和真实网文连续创作尚未验证。

## 2026-11-28 提交并发布 1.8.9（已完成）

- 任务契约：提交网文开书流程中的规划/正文模型选择、思考档位、预设及创建后动作，发布 Windows x64 1.8.9 并更新既有 COS 源。复用当前双模型偏好、创建后书籍初始化、工作流入口和已有会话消息队列；不新增模型协议或云端服务，不推送 Git。
- 复用与验收：沿用既有 COS 发布手册和 `pnpm release:win:full` 默认流程。遵从固定约定不跑全量测试、不使用 `--verify`；源码先提交，执行 Renderer 边界/本地化、生产构建、性能预算、包内容/构建溯源、EXE SHA-512、公网完整下载 SHA-256/大小及三份清单字节校验。成功后单独提交根目录 `update.json`，版本文件留在工作树。
- 回滚与人工判断：改动及线上 1.8.8 清单备份至 `/tmp/maomaoxiezuo-release-1.8.9/`，保留旧安装包。只恢复版本/清单或逐项撤回本轮提交，不覆盖其余工作；Windows 实机升级和网文连续创作体验仍待作者验收。
- 提交与证据：10 个源码、定向回归和迁移记录文件提交为 `60d453e3`。快速 Renderer 边界、本地化、差异空白检查通过；生产构建、Renderer 性能预算、包内运行检查（424 个文件、37 个模块、412 个内容文件）、最终安装包内容/SHA-512与构建溯源通过，输入指纹 `bd8b077d7cee000a307e12e7993635ab8245cc03b2bab2cc477d15e76b7bf8b3`。COS 上传 5 个文件，完整公网安装包下载 SHA-256/大小通过，三份清单 GET 均 HTTP 200 且逐字节匹配，安装包 HEAD 200。本次未运行全量测试或全仓类型/Lint。
- 交付：`apps/desktop/release/毛毛写作-1.8.9-win-x64-test.exe`，108245509 字节，SHA-256 `9836b121d50a68efb4d953e0d1838fdffe166e9978b3c93b160c9aa89057d070`。线上更新源已切至 1.8.9，日志及结构化回执见 `/tmp/maomaoxiezuo-release-1.8.9/`。Git 未推送，版本文件留在工作树；Windows 实机安装升级和长篇连续创作尚未验证。

## 2026-11-28 提交并发布 1.8.8（已完成）

- 任务契约：提交网文工作流的双模型配置闭环和新建作品联动，发布 Windows x64 1.8.8 并更新现有 COS 源。复用现有模型偏好、作品创建、懒加载和工作流入口；本次仅发布客户端，不改云端技能注册表或服务，不推送 Git。
- 复用与验收：沿用 `cos-auto-update-release` 与 `pnpm release:win:full`。按固定要求不跑全量测试、不用 `--verify`；源码先提交，再执行 Renderer 边界/本地化、生产构建、性能预算、包内容/构建溯源、EXE SHA-512、公网完整下载 SHA-256/大小及三份更新清单字节校验；成功后单独提交 `update.json`，版本文件保留在工作树。
- 风险与回滚：原工作区改动及线上 1.8.7 清单已备份至 `/tmp/maomaoxiezuo-release-1.8.8/`，旧安装包保留。仅恢复匹配版本/清单或逐项撤回本轮提交，不覆盖其他工作；Windows 实机升级和网文连续创作体验仍需人工验收。
- 提交与证据：15 个源码和迁移记录文件提交为 `87c53be5`。快速 Renderer 边界、本地化、记录格式与差异空白检查通过；生产构建、性能预算、包内运行检查（424 个文件、37 个模块、412 个内容文件）、安装包内容/SHA-512和构建溯源通过，输入指纹 `4385bc1883ab9c473b5118ca26a3ca8d6987ebb547197d08f43144a33fe5b207`。COS 上传 5 个文件，完整公网安装包下载 SHA-256/大小通过；三份清单 GET 均 HTTP 200 且与本地产物字节一致，安装包 HEAD 200。本次未运行全量测试或全仓类型/Lint。
- 交付：`apps/desktop/release/毛毛写作-1.8.8-win-x64-test.exe`，108242965 字节，SHA-256 `c1acc7cd6f661049e509ebc2214a7a57074306847979d23b7a63fc09b73ff364`。线上更新源已切至 1.8.8，日志与结构化回执见 `/tmp/maomaoxiezuo-release-1.8.8/`。Git 未推送，版本文件留在工作树；Windows 实机安装升级尚未验证。

## 2026-11-28 提交并发布 1.8.7（已完成）

- 任务契约：提交当前番茄资料下载、网文工作流与写作辅助界面、相关契约/授权边界/双语资源及说明，将 1.8.6 递增至 1.8.7，构建 Windows x64 NSIS 并上传现有 COS 更新源。复用现有 Main/Preload/Renderer 架构和书籍/模型/云端团队能力，不新增发布框架或服务器部署。
- 发布范围与取舍：把新增客户端代码、维护中的网文资源及许可证说明一并纳入程序源码提交；本次只发布桌面安装包，不触发云端技能包发布或注册表变更，不推送 Git。番茄登录使用独立本机 Electron session，下载只读取用户能访问的内容并保存 Markdown；真实账号、稿件和凭据不作为本次发布输入。
- 复用与验收：沿用 `cos-auto-update-release`、项目发布手册和 `pnpm release:win:full` 默认流程。按用户约定不跑全量测试、不使用 `--verify`；执行 Renderer 边界/本地化、构建、性能预算、安装包内容/构建溯源、EXE SHA-512、公网完整下载 SHA-256/大小和三份清单一致性校验。成功后单独提交根目录 `update.json`，版本文件留在工作树。
- 风险与回滚：原工作区增量、未跟踪文件及线上 1.8.6 清单备份于 `/tmp/maomaoxiezuo-release-1.8.7/`，旧安装包保留。仅恢复匹配版本/清单或逐项撤回本轮提交，不覆盖真实作品和其他改动；Windows 实机安装升级及第三方网页访问的持续兼容仍待人工验收。
- 提交与证据：155 个源码、资源及文档文件提交为 `711db8ca`。快速 Renderer 边界、本地化、发布记录格式及差异空白检查通过；生产构建、Renderer 性能预算、包内运行检查（423 个文件、37 个模块、411 个内容文件）、安装包内容/SHA-512和构建溯源通过，输入指纹 `e4265b125db6e01786a16c1b323293f91173645aa0f11951af2c35198e2da893`。COS 上传 5 个文件，完整公网安装包下载 SHA-256/大小通过；三份清单 GET 均 HTTP 200 且与本地产物字节一致，安装包 HEAD 200。本次未运行全量测试或全仓类型/Lint。
- 交付：`apps/desktop/release/毛毛写作-1.8.7-win-x64-test.exe`，108241460 字节，SHA-256 `cc77c1ce0e0417f19cd39ba7d603b46ef7af677a891135f2a9833c297b9d0788`。线上更新源已切至 1.8.7，日志与结构化回执见 `/tmp/maomaoxiezuo-release-1.8.7/`。Git 未推送，版本文件留在工作树；Windows 实机安装升级尚未验证。

## 2026-11-27 提交并发布 1.8.6（已完成）

- 任务契约：提交网文新手引导的真实初始化流程及相关本地化/契约更新，将 1.8.5 递增至 1.8.6，构建 Windows x64 NSIS 并上传既有 COS 更新源。沿用既有工作区、书籍、团队/技能授权、模型偏好和会话发送链路，不新增发布框架或云端服务。
- 复用与验收：复用 `cos-auto-update-release`、项目发布手册及 `pnpm release:win:full` 默认流程。遵从每次打包不跑全量测试的约定，不使用 `--verify`；先提交源码，再执行 Renderer 边界/本地化、生产构建、性能预算、包内容/构建溯源、最终 EXE SHA-512、公网完整下载 SHA-256/大小和三份清单一致性校验。成功后单独提交根目录 `update.json`，版本文件保留在工作树。
- 风险与回滚：原工作区增量、未跟踪文件和线上 1.8.5 清单备份于 `/tmp/maomaoxiezuo-release-1.8.6/`；保留旧安装包。只恢复匹配版本/清单或逐项撤回本轮提交，不覆盖真实作品和其他改动。Windows 实机安装升级及真实网文连续创作体验仍由作者验收。
- 提交与证据：本轮 24 个源码/文档文件提交为 `ecc0a3b4`。快速 Renderer 边界、本地化、记录格式与差异空白检查通过；生产构建、性能预算、包内运行检查（413 个文件、37 个模块、401 个内容文件）、最终安装包内容/SHA-512和构建溯源通过，输入指纹 `2731ec4506bac31cf6ceb387356b961cc924fbd8c08ba2541bc573320c30f408`。COS 上传 5 个文件，完整公网安装包下载 SHA-256/大小通过；三份清单 GET 均 HTTP 200 且与本地产物字节一致，安装包 HEAD 200。本次未运行全量测试或全仓类型/Lint，不将开发阶段历史测试计为本轮重跑。
- 交付：`apps/desktop/release/毛毛写作-1.8.6-win-x64-test.exe`，108210918 字节，SHA-256 `1045accd8729170b34bf2e7c216c4efb206285ca6d5f7d59fbefb375593f1537`。线上更新源已切至 1.8.6，日志及结构化回执见 `/tmp/maomaoxiezuo-release-1.8.6/`。Git 未推送，版本文件留在工作树；Windows 实机安装升级及真实网文连续创作体验尚未验证。

## 2026-11-27 提交并发布 1.8.5（已完成）

- 任务契约：提交当前长篇写作、导出/版本、设备同步清理、模型/团队配置、网文能力及相关桌面界面增量，将 1.8.4 递增至 1.8.5，构建 Windows x64 NSIS 并上传既有 COS 更新源。沿用当前仓库已有实现，不新增发布框架或云端部署。
- 复用与验收：复用 `cos-auto-update-release` 技能、项目发布手册和 `pnpm release:win:full` 默认流程。按用户固定约定不跑全量测试、不使用 `--verify`；源码先提交，执行 Renderer 边界/本地化、生产构建、性能预算、包内容/构建溯源、最终 EXE SHA-512、公网完整下载 SHA-256/大小及三份清单一致性校验。成功后单独提交根目录 `update.json`，版本文件保留在工作树。
- 依赖、风险与回滚：依赖现有 COS 和本地发布凭据，云端技能内容仅随源码维护，不在本轮重复发布。原工作区增量、未跟踪文件和线上 1.8.4 清单已备份于 `/tmp/maomaoxiezuo-release-1.8.5/`，旧安装包保留；回滚仅恢复匹配版本/清单或逐项撤回本轮提交，不覆盖真实作品、账号及其他改动。Windows 实机安装升级、真实模型连续写作和长篇连读体验仍由作者验收。
- 提交与证据：当前工作区增量共 1,019 个源码、资源和文档文件提交为 `f103f85b`。快速 Renderer 边界、本地化、发布记录格式及差异空白检查通过；生产构建、Renderer 性能预算、包内运行检查（405 个文件、37 个模块、393 个内容文件）、最终 EXE 内容/SHA-512 与构建溯源通过，输入指纹为 `266beceec0a61a6f61f05c969a2eb4a3ef226be25d6daa31889e74ead348ef2e`。
- 交付：COS 上传 5 个文件，完整公网安装包下载 SHA-256/大小通过；三份清单直接 GET 均 HTTP 200 且与本地字节一致，安装包 HEAD 200。本次未运行测试套件或全仓类型/Lint 检查，不把功能阶段历史验收计为本次重跑。安装包 `apps/desktop/release/毛毛写作-1.8.5-win-x64-test.exe` 为 108204103 字节，SHA-256 `2663783f912f68610699ec2914f2da2d770e68c6a8b90f9e168f56a0ca3a2b4a`；线上更新源已切至 1.8.5，日志与结构化回执位于 `/tmp/maomaoxiezuo-release-1.8.5/`。发布记录及更新清单提交随后完成，Git 未推送。

## 2026-11-26 Wave 2A：长篇现场状态预取、文风锚点与商业拆书档案

- 任务契约：为日更写作准备纯契约合并 helper、长篇只读现场卡和第四个商业拆书档案；只交付后端及展示标签基础，Wave 2B 再接 Renderer 操作。云端唯一权威、完整读取后编辑、真实稿件和旧档案行为均沿用现有边界，不发布、不操作真实登录或稿件。
- 调研与选择：检查 README、AGENTS、本记录、writing-context/long-workspace 契约、latestCommittedContinuityChapter、draftingContextPreparation、ExtrasAgentConfigStore 与 i18n 标签约定；复用 Core 读桥、最新已提交连续性排序、5 秒预取预算和档案缺失恢复，不新增依赖、协议或存储。MDN Array.from 文档联网请求因本机代理不可达失败；字符计数以现有实现与契约测试为依据，不宣称外部资料已核实。
- 实现：抽出零外部依赖的 writing-context-limits，共享短篇/剧本/长篇 10000 码点上限。writing-context-anchors 提供 1500 码点文风锚点替换和 1200 码点改稿规则追加/同标题更新，返回截断和溢出信息；根入口及 Renderer 安全入口同时导出。现场卡读取最多 3 人最新已提交状态，每人最多 280 码点读预览/2 条知情边界，内联最多 4 条未结伏笔及 300 字符交接，卡片不超过 1500、总预览不超过 6500 字符；索引每轮只读一次，失败放行，英文内置标签无 CJK，不写 fullyReadDocuments。
- 档案：新增 commercial-webnovel（商业网文拆书），覆盖卖点/平台倾向与金手指、黄金三章、分卷爽点循环与断章、人物/反派筹码、文风指纹与防毒点；输出固定 material/plot/pacing。保留三个中性档案，持久化余量从 53 增至 54，中英标签仅翻译未编辑默认元数据；旧配置恢复、新档案重置和 50 个自定义档案的重启回读有隔离测试。
- 验收：指定命令通过 **248 文件 / 1817 项**；额外商业档案容量/恢复与 Renderer 标签本地化通过 **2 文件 / 8 项**，合计 **250 文件 / 1825 项**（不重复计算补跑）。提示词格式化及围栏变量判空修正后，相关 **5 文件 / 35 项**补跑通过。pnpm typecheck、pnpm lint:boundary、pnpm lint:i18n、全部本轮 TypeScript ESLint 与 Prettier、提示词 Markdown Prettier、增量差异空白检查通过。真实模型长期遵守、桌面连续写作体验不属于本轮自动化验收。
- Wave 2B 接口：Renderer 从 @maomaoxiezuo/contracts/renderer 导入 upsertStyleAnchorInAgentsMd / appendRevisionPreferenceToAgentsMd 与三个上限；先处理 ok/reason、截断和总量，再复用现有 AGENTS.md 读写入口及冲突处理，helper 不自行保存。commercial-webnovel 通过现有 Main 档案解析和 extrasAgent.run 发送，UI 仅传 profileId；现场卡无需 Renderer 传入人物正文、知识或私有提示词。
- 回滚：本轮前文件副本、文件清单和增量 diff 保存在 /private/tmp/maomao-wave2a/；按清单仅反向应用本轮增量，新增文件单独移除，不覆盖既有未提交变更、不 reset/clean。预算可能裁短单项预览，仍须按需正式读取，不将预取当作全部事实或编辑授权。

本轮修改/新增文件：

```text
MIGRATION_PLAN.md
apps/desktop/src/extras/agents/config-store.commercial.test.ts
apps/desktop/src/extras/agents/config-store.test.ts
apps/desktop/src/extras/agents/profile-catalogs.ts
apps/desktop/src/extras/agents/prompts/long-book-analysis/commercial-webnovel.txt
apps/desktop/src/renderer/src/extras/analysis-ui/localization.test.ts
apps/desktop/src/renderer/src/extras/analysis-ui/preset-labels.ts
apps/desktop/src/renderer/src/i18n/messages/extras/en-US.ts
apps/desktop/src/renderer/src/i18n/messages/extras/zh-CN.ts
packages/contracts/src/index.ts
packages/contracts/src/long-book-analysis-limits.ts
packages/contracts/src/long-workspace/ids.ts
packages/contracts/src/renderer.ts
packages/contracts/src/writing-context-anchors.test.ts
packages/contracts/src/writing-context-anchors.ts
packages/contracts/src/writing-context-limits.ts
packages/contracts/src/writing-context.ts
packages/pi-runtime-adapter/src/drafting-context-prefetch.test.ts
packages/pi-runtime-adapter/src/drafting-context-prefetch.ts
packages/pi-runtime-adapter/src/drafting-long-state.integration.test.ts
packages/pi-runtime-adapter/src/drafting-long-state.test.ts
packages/pi-runtime-adapter/src/drafting-long-state.ts
```

## 2026-11-26 商业网文 Phase 1+2：运行时与云包集成（已完成）

- 任务契约：增强短篇/长篇商业网文方法、授权技能的加载与成员读取、每轮写作现场参考、L1 压缩和长篇项目聊天检索，并接通 long/short 云端网文包的可复现打包及授权链路回归。自动测试验收边界与运行行为，作者保留真实模型连续创作质量判断；云端唯一授权、pure-bare 零工具/零上下文、完整读取后编辑及本地化约束不变。
- 调研与取舍：复用 selectedSkillPreparation、prepareInstructions、createWritingReader、Core long.readDocument、WORKSPACE_TOOL_COMPACTORS、现有 ZIP 工具、YAML/Markdown 解析器及 CloudAgentTeamPackageSchema；CLI 通过已安装 Vite 的 jiti 读取同一 TS schema，关闭磁盘缓存。网络代理不可达，本轮依据现有实现、锁定依赖与契约测试，不把外部资料视为已核实。无新增依赖、平行存储或本地技能安装/离线回退。
- Phase 1：中英提示词加入商业节拍、防毒点和去 AI 味规则；standard/pure-read 可按授权 load_skill，pure-bare 保持隔离；主入口强制加载，参考按主题匹配最多两份/8000 字符；长篇后续回合保留技能可见性，成员提示去重保留动态来源事实。写作现场预览只读、有界、失败放行，不能授予完整读取凭据；技能准备仍失败停止。L1 压缩与长篇聊天 search 恢复，并补齐长篇 genre 转发及 load_skill 主/子工具日志脱敏。
- Phase 2：packageCloudWritingSkills 默认仍为 shortdrama；新增 suite API 和 --suite shortdrama|webnovel-long|webnovel-short|all。网文包校验 frontmatter、全部相对 Markdown 链接、团队 schema/身份/四名 pure-read inherit 成员，拒绝混入 AI 剧契约，生成固定 2026-11-15 午夜 ZIP、摘要清单、默认团队引用、说明和聚合包。两套既有资源无需改写；仅修正指南资源数及操作说明。私有运行时参考描述补充已有一级标题，使中文题材能匹配英文文件名；评分去掉父包标题，避免同包无关卡片误命中。
- 兼容与验收证据：shortdrama 本轮前后 10 个交付文件逐字节相同；长篇/短篇分别 23/14 个运行时资源，合计 37 < 64；23 条相对 Markdown 链接全部有效。每个 ZIP 均经 unpackCloudSkill → buildCloudSkillRuntime → resolveAttachedSkill，团队经 MaomaoCloudTeamCatalog → AgentTeamConfigStore；公开视图与磁盘均无 systemPrompt。真实卡片验证玄幻/黄金三章、追妻/去AI味命中及无关/未选卡片保持惰性；云端撤权后不再解析成员。
- 最终验证：下列两组 Vitest 分别 **5 文件 / 49 项通过**、**243 文件 / 1776 项通过**（Contracts 670、Pi 1106），失败 0；pnpm typecheck、pnpm lint:boundary、修改代码的 Prettier 与 ESLint、指南 Prettier、定向 git diff --check 通过。CLI 冷启动集成测试显式使用 30 秒超时，覆盖 all、默认兼容、跨时区确定性及坏包拒绝。

```sh
pnpm exec vitest run apps/desktop/src/main/services/maomaoCloudWritingPackages.test.ts apps/desktop/src/main/services/maomaoCloudWebnovelPackages.test.ts apps/desktop/src/main/services/maomaoCloudSkillService.test.ts apps/desktop/src/main/cloud-agent-team-references.test.ts apps/desktop/src/main/maomao-cloud-skill-context.test.ts
pnpm exec vitest run packages/contracts packages/pi-runtime-adapter
pnpm typecheck
pnpm lint:boundary
```

- 范围与交付边界：未上传云端、未发布、未操作真实账号或稿件，未改变题材常量、云端权威与本地缓存边界。实际云端上架仍需按指南追加 defaults 引用及 native-team 标签，保留用户既有选择；真实模型遵守程度和连读体验仍由作者验收。
- 回滚与清理：仅按以下本轮清单核对并反向恢复对应增量，保留工作区原有及并行 worker 变更；不使用 reset/clean 或目录覆盖。按要求删除 /tmp/maomao-webnovel-phase1-baseline 临时副本。已有变更交叠的文件须逐段核对本轮差异后回退。

本轮修改/新增文件清单（Phase 1+2；云包资源目录由并行 worker 提供，本轮验证但未修改）：

```text
MIGRATION_PLAN.md
packages/contracts/src/agent-prompts/short.ts
packages/contracts/src/agent-prompts/long.ts
packages/contracts/src/subagent-authoring.ts
packages/pi-runtime-adapter/src/subagent-child.ts
packages/pi-runtime-adapter/src/subagent-mode.ts
packages/pi-runtime-adapter/src/workspace-selected-skills.ts
packages/pi-runtime-adapter/src/workspace-selected-skills.test.ts
packages/pi-runtime-adapter/src/prompts-writing-readonly.ts
packages/pi-runtime-adapter/src/prompts-long-rules.ts
packages/pi-runtime-adapter/src/subagent-authoring-tools.ts
packages/pi-runtime-adapter/src/subagent-helpers.ts
packages/pi-runtime-adapter/src/subagent-runtime.test.ts
packages/pi-runtime-adapter/src/prompts.ts
packages/pi-runtime-adapter/src/workspace-run-plan.ts
packages/pi-runtime-adapter/src/workspace-context-policy.ts
packages/pi-runtime-adapter/src/extras/tools/chat-project-tools.ts
packages/pi-runtime-adapter/src/extras/agents/book-identity/definition.test.ts
packages/pi-runtime-adapter/src/extras/agents/chat-project.test.ts
packages/contracts/src/index.ts
packages/pi-runtime-adapter/src/long-subagent-requirements.ts
packages/pi-runtime-adapter/src/subagent-mode.test.ts
packages/pi-runtime-adapter/src/subagent-material-context.test.ts
packages/contracts/src/long-workspace-runtime/context.ts
apps/desktop/src/renderer/src/composables/useLongWorkspacePresentationCoordinator.ts
packages/pi-runtime-adapter/src/event-mapping.ts
packages/pi-runtime-adapter/src/subagent-lifecycle.ts
packages/pi-runtime-adapter/src/long-subagent-context.test.ts
packages/pi-runtime-adapter/src/drafting-context-prefetch.ts
packages/pi-runtime-adapter/src/drafting-context-preview.ts
packages/pi-runtime-adapter/src/drafting-context-prefetch.test.ts
packages/pi-runtime-adapter/src/workspace-context-policy.test.ts
packages/pi-runtime-adapter/src/workspace-skill-references.ts
packages/pi-runtime-adapter/src/workspace-skill-references.test.ts
packages/pi-runtime-adapter/src/prompts-skills.ts
tools/package-cloud-writing-skills.mjs
tools/package-cloud-writing-skills.d.mts
tools/cloud-writing-suite-validation.mjs
tools/cloud-writing-suite-validation.d.mts
apps/desktop/src/main/services/maomaoCloudWebnovelPackages.test.ts
apps/desktop/src/main/services/maomaoCloudWebnovelPackages.test-support.ts
apps/desktop/src/main/services/maomaoCloudSkillContent.ts
docs/网文创作团队与技能包.md
```

## 2026-11-25 上游 v1.8.5–v1.9.0 兼容同步（已完成）

- 基线与来源：先将本机 2026-11-18/19 的 53 项修复提交为干净基线 `efd545d9`，随后基于 `swjybky/deepwrite` 上次同步点 `a5e785d778ce04f06981e1b1e625ac543e500592`（v1.8.3）至 `5b77f277c5`（v1.9.0，共 23 个提交）按功能分波次移植，不以整个上游目录覆盖本地工作区，不执行发布或版本升级（版本号维持 `1.8.4`）。
- 兼容范围：
  - **Wave A（v1.8.5 核心及后续工具增强，至 `108674b7c6`）**：文稿历史版本与回滚（`document-versions/`）、内联插图编辑（`book-images/` + Windows 符号链接安全修复）、可编辑 ProseMirror Markdown 预览（新增 `markdown-it`、`@types/markdown-it` 与 9 个 `prosemirror-*` 渲染层依赖）、分步写入审批与提案编辑、短篇/剧本篇幅反馈与长文分段读取、长篇全文检索与按需读取、连续性文件/账本合并审阅与批量保存、资料库批量整理/删除与恢复、公告本地历史与时间轴（`app-alert-store.ts`）、编辑器搜索高亮、Windows 更新安装进程守卫（`update-install-guard.ts`）、MCP 运行恢复/更新占用守卫、子智能体模型调用追踪与读取指引、精简导航与章节情节显示、显式工具 `mode` 参数。
  - **Wave B1（退役跨设备对话同步）**：见下方 Wave B1 详细记录；停用新对话同步，保留既有 SQLite 对话及远端只读卡片，保留毛毛云备份入口默认可见。
  - **Wave B2（统一导出弹窗与内嵌图片 Markdown 导出）**：移植 `components/export/` 共享导出控件、`ExportShortManuscriptDialog`、`ExportLongManuscriptDialog`、`ExportLibraryPackageDialog` 与 Main 端内嵌图片 Markdown 导出；仅开放本地素材库导出，渲染层隐藏技能库导出入口，Main IPC 与 Core 双层拒绝云端/技能导出。
  - **Wave B3（分栏拖拽、章卡入正文与树排序/概览）**：移植共享 `WorkspacePaneResizer`、长篇章卡移入正文章节页与 `CreateLongChapterCardDialog`、侧栏统一长按拖动排序（`useRowOrderDrag` / `useSidebarOrderDrag` + Core 锚点重排，尊重嵌套关联剧本边界）、树分支节点打开概览及资料库概览标题修复。
  - **Wave B4（新版统一作品绑定弹窗）**：移植 `BookBindingsDialog` / `BookBindingsPicker` / `bookBindingsDialog` store 与 `useBookBindingsCatalog` / `useBookBindingsDraft` 覆盖短篇、剧本、长篇三类作品；技能区块完全适配毛毛云端技能（`useBookCloudSkills` + `cloud:<skillId>`，保留加载/错误重试与失效 ID 移除能力，零本地 `SkillLibrary` 回退），智能体团队沿用毛毛云端只读目录视图。
- 明确排除与保护：不引入「学术写作 / 剧本杀」两个新工作空间、Cloudflare R2 更新源（保留毛毛 COS 源，不引入 `aws4`/`@xmldom/xmldom`）、上游技能/素材/团队集市、上游反馈服务（`extras/feedback/`）、官方/免费模型选择字段、本地团队提示词编辑（`agent-team-active-management.ts`）或外部直接改稿 MCP；继续保留毛毛已收拢的 `long-book-transformation` 等禁用项与 2026-11-18/19 全部修复（强制加载已选云端技能、会话选择持久化、共享长篇 store 生命周期保护、嵌套关联剧本导航边界、开发重载本地兜底）。
- 跨模型审查与修复：完成跨模型只读代码与边界审查，确认 0 项 P0，随后修复全部 4 项 P1 及 4 项 P2 改进：Windows `update-install-guard.ts` 兼容 `毛毛写作.exe` 中文进程名及 PowerShell UTF-8 输出；`document-version-commands.ts` 在版本历史关闭时同步过滤 `long.commitChapter` 嵌套 `versionOrigin`；DOCX/EPUB 导出元数据恢复 `毛毛写作` 品牌；`export-file-paths.ts` 使用唯一临时文件与 `wx` 原子写入且清理异常不掩盖原错误；云技能加载/出错时不误标缺失；`library-management-run-context.ts` 按启用管理器过滤；隐藏技能导出入口并在 Core 增加防线；清理 22 个上游遗留未跟踪文件。
- 保护核验与工作区统计：相较基线 `efd545d9` 共涉及 844 个路径（修改 616、新增 180、删除 48）；145 个受保护核心文件哈希核验 **144/145 逐字节一致**（唯一变化为 `packages/pi-runtime-adapter/src/maomao-web-search-runtime.test.ts` 测试夹具微调，生产认证/云端技能/云端团队/短剧改编/品牌与构建配置文件 100% 未变更）；命名空间与排除模块静态扫描均为 0 泄漏。
- 验收证据：分层及最终定向回归全量通过（Contracts 98 文件 / 673 项、Pi Runtime 143 文件 / 1,078 项、Main/Preload/Utilities/External Control 204 文件 / 1,363 项、Renderer Wave A 113 文件 / 830 项、Wave B1 58 文件 / 377 项、Wave B2 25 文件 / 188 项、Wave B3 72 文件 / 583 项、Wave B4 18 文件 / 147 项、审查修复 19 文件 / 140 项）；`pnpm lint:boundary`、`pnpm lint:i18n`、四端类型检查（Contracts / Pi / Desktop Node / Desktop Web `vue-tsc`）、`pnpm build`（生产构建、Renderer 性能预算及 `build-runtime-provenance.mjs verify`）与 `git diff --check` 全部通过。未执行 Git 提交、未打包发布；桌面实机交互、Windows 实机更新守卫及连续写作手感保留人工体验验收。
- 回滚：工作区全部变更基于干净本地基线 `efd545d9`，保护基线哈希与三方清单保存在 `/tmp/maomao-upstream-sync-20261125/`（及各波次临时目录 `/tmp/maomao-wave-b{1,2,3}*`）。如需回退本轮上游同步，可按目标波次清单逐文件恢复至 `efd545d9` 并还原依赖锁定文件。

## 2026-11-25 Wave B1：退役跨设备对话同步

- 任务契约：仅移植上游 `/tmp/upstream-deepwrite-20261125` 的 `108674b7c6..ff3824f59c` 中跨设备对话同步退役。目标是停止新的对话同步，同时保留既有 SQLite 对话及只读远端卡片；作品、资料库、模型的 WebDAV 同步继续走原流程。保留云备份可见性、毛毛品牌/命名空间/运行环境及 `deepwrite.json`；不接入 academic/mystery 书类型，不修改认证、云技能、云团队、改编或无关 Wave A 功能，不提交或发布。
- 调研与选择：复核 README、AGENTS、本迁移记录、现有 device-sync 引擎/契约/IPC/UI/国际化、SQLite schema/查询与测试调度，并逐块检查指定上游差异。候选为整文件覆盖、仅隐藏对话入口、移植完整退役链路；选最后一种，避免覆盖工作区既有改动或留下可调用的写入口。上游成熟实现直接复用，无新增依赖、协议或存储迁移。SQLite 官方文档 `https://www.sqlite.org/lang_droptable.html` 联网请求因本地代理不可达失败；未把外部资料视为已核实，也没有执行删表或数据清理。
- 实现：删除专用服务、Core 写入桥、worker 路由、公开命令/事件、Main/Renderer 租约和对话同步范围 UI；引擎不再执行作品同步后的对话阶段。`database.ts` 仅移除 syncInventory/syncExport/syncApply 及其专用导入，既有表、普通批次、会话/消息/详情/归档查询不变。按上游将 remote schema 原样独立到 `device-sync/conversation-remote.ts`，保留历史同步问题的显示码和只读卡片。国际化冒烟脚本改为断言退役接口不再暴露；同步 API 回归验证旧命令/事件/配置请求被拒绝。
- 兼容证据：新增 SQL 夹具由本轮前旧版 ConversationDatabase.syncApply 真实写入后导出，仅含虚构数据；覆盖短篇/长篇、活动/归档会话、分页正文和分块完整详情，核对正文、思考、工具、remote 提案、子智能体、上下文摘要及附件元数据，并从读回结果恢复只读卡片。无需保留旧同步写入器或依赖真实用户数据。已有远端卡片 SSR 测试继续验证不可审核/跳转/丢弃。
- 验证：`pnpm lint:boundary`、`pnpm lint:i18n`、contracts `tsc --noEmit`、desktop node `tsc -p tsconfig.node.json --noEmit`、Renderer `vue-tsc --noEmit -p tsconfig.web.json` 和本轮 ESLint 均通过。58 个定向测试文件 / 377 项通过，包括 device-sync、conversation-storage、旧版消息兼容、远端只读卡片、云备份可见配置及侧栏。`pnpm build` 通过 production electron-vite 构建、Renderer smoke/性能预算（strict initial 178,506 B raw / 68,530 B gzip；app-ready 1,225,841 B raw / 383,547 B gzip）及 provenance stamp；随后 `node apps/desktop/scripts/build-runtime-provenance.mjs verify` 通过。`git diff --check` 通过。首次回归发现 SQL dump 恢复顺序需临时关闭夹具连接外键（生产连接仍启用），以及新增协议测试漏传 createEnvelope 选项；均已修正，最终完整集合通过。
- 范围复核：MoreFeaturesSettingsPanel.vue、more-features-settings.ts、LeftSidebar.vue 与任务前快照逐字节相同，云备份默认可见。已检查的 internal-command-authorizer.ts、preload/index.ts、core-entry.ts 及非退役 device-sync dependencies/preview 差异无需修改；不引入上游新书类型。没有数据库删表/迁移，没有清除本地或 WebDAV 旧对话对象；旧数据保留不会重新开启同步。
- 风险与人工判断：退役后不再接收另一设备的新对话；旧进程需要正常重启才会使用新代码。本轮只做静态检查、隔离测试和生产构建，不启动或重启真实桌面、不触碰登录/稿件。自动回归不代替真实 WebDAV 双设备连续操作及作者的历史阅读体验。
- 回滚：本轮前文件快照在 `/private/tmp/maomao-wave-b1/before/`，增量差异在同目录 `incremental.diff`，文件清单在 `changes.json`，旧版夹具生成器与脱敏检查日志也保留在此。逐文件核对后仅恢复本轮增量并移除下列新增文件；不能 reset/clean 或用上游目录覆盖已有未提交工作。没有执行 git commit。

本轮文件清单（A 新增、M 修改、D 删除；不包含先前 Wave A 等既有改动）：

```text
M MIGRATION_PLAN.md
M apps/desktop/src/extras/device-sync/api.test.ts
D apps/desktop/src/extras/device-sync/conversations/book-apply.ts
D apps/desktop/src/extras/device-sync/conversations/book-port.ts
D apps/desktop/src/extras/device-sync/conversations/book-sync.ts
D apps/desktop/src/extras/device-sync/conversations/conversation-sync.test.ts
D apps/desktop/src/extras/device-sync/conversations/conversation-test-support.ts
D apps/desktop/src/extras/device-sync/conversations/desktop-port.ts
D apps/desktop/src/extras/device-sync/conversations/desktop-records.test.ts
D apps/desktop/src/extras/device-sync/conversations/desktop-records.ts
D apps/desktop/src/extras/device-sync/conversations/lease.ts
D apps/desktop/src/extras/device-sync/conversations/remote.ts
D apps/desktop/src/extras/device-sync/conversations/run.ts
D apps/desktop/src/extras/device-sync/conversations/service.ts
D apps/desktop/src/extras/device-sync/conversations/state-store.ts
M apps/desktop/src/extras/device-sync/engine/content-store.ts
M apps/desktop/src/extras/device-sync/engine/remote.ts
M apps/desktop/src/extras/device-sync/engine/run.ts
M apps/desktop/src/extras/device-sync/engine/service.ts
M apps/desktop/src/extras/device-sync/index.ts
M apps/desktop/src/main/desktop-services.ts
M apps/desktop/src/main/index.ts
M apps/desktop/src/main/smoke-i18n-renderer.ts
M apps/desktop/src/preload/device-sync-api.ts
M apps/desktop/src/renderer/src/WorkspaceShell.vue
M apps/desktop/src/renderer/src/extras/device-sync/DeviceSyncPage.vue
M apps/desktop/src/renderer/src/extras/device-sync/SyncContentGroup.vue
M apps/desktop/src/renderer/src/extras/device-sync/SyncContentPanel.vue
M apps/desktop/src/renderer/src/extras/device-sync/presentation.ts
D apps/desktop/src/renderer/src/extras/device-sync/useConversationSyncLease.test.ts
D apps/desktop/src/renderer/src/extras/device-sync/useConversationSyncLease.ts
M apps/desktop/src/renderer/src/extras/device-sync/useDeviceSync.ts
M apps/desktop/src/renderer/src/extras/device-sync/useSyncScope.test.ts
M apps/desktop/src/renderer/src/extras/device-sync/useSyncScope.ts
M apps/desktop/src/renderer/src/i18n/messages/extras/en-US.ts
M apps/desktop/src/renderer/src/i18n/messages/extras/zh-CN.ts
M apps/desktop/src/utilities/conversation-storage/database.ts
A apps/desktop/src/utilities/conversation-storage/retired-sync-read.test.ts
D apps/desktop/src/utilities/conversation-storage/sync-sessions.test.ts
D apps/desktop/src/utilities/conversation-storage/sync-sessions.ts
M apps/desktop/src/utilities/conversation-storage/worker-client.ts
M apps/desktop/src/utilities/conversation-storage/worker-entry.ts
M apps/desktop/src/utilities/core-conversation-runtime.ts
D apps/desktop/src/utilities/device-sync-conversations.ts
A apps/desktop/src/utilities/fixtures/conversation-sync-retired.sql
M apps/desktop/src/utilities/renderer-state-store.ts
D packages/contracts/src/device-sync-conversation-commands.ts
M packages/contracts/src/device-sync/api.ts
A packages/contracts/src/device-sync/conversation-remote.ts
D packages/contracts/src/device-sync/conversation/format.test.ts
D packages/contracts/src/device-sync/conversation/index.ts
D packages/contracts/src/device-sync/conversation/local-state.ts
D packages/contracts/src/device-sync/conversation/merge.test.ts
D packages/contracts/src/device-sync/conversation/merge.ts
D packages/contracts/src/device-sync/conversation/schemas.ts
M packages/contracts/src/device-sync/display-text.ts
M packages/contracts/src/device-sync/index.ts
M packages/contracts/src/device-sync/types.ts
M packages/contracts/src/index.ts
M packages/contracts/src/library-agent-domain.test.ts
M packages/contracts/src/preload-api.ts
M packages/contracts/src/renderer.ts
M packages/contracts/src/system.ts
M vitest.config.ts
```

## 2026-11-19 智能体、团队与技能实际调用及无感恢复（已完成，当前实例已启用）

- 任务契约：按作者授权，用独立临时作品/会话验证真实主智能体、自然语言团队派工、所选技能与参考读取，再修复导致重复手动操作的缺口。保留真实稿件和账号；不续写原任务、不全选目录、不改变云端配置或发布。验收区分真实模型行为、隔离Electron链路和确定性回归；连续创作质量仍由作者体验判断。回滚仅撤本节新增的会话选择持久化与验收增量。
- 调研与选择：复核现有会话SQLite、增量journal、快照恢复、会话技能Map、云端技能/团队鉴权和已有Electron烟测；查阅Vue官方watchers文档（https://vuejs.org/guide/essentials/watchers.html，HTTP 200）。候选为浏览器localStorage、独立选择配置文件、现有会话元数据；选择现有元数据与同步watch，沿用Core写入及恢复机制，仅保存有限的技能ID，不加依赖、正文缓存或新授权源。显式取消优先于迟到恢复；新会话不继承补选，作品绑定继续按原读取范围生效。
- 实现：`cloudSkillSelection.ts`校验、去重并限制恢复的技能ID；`agent-conversation`既有快照、增量journal、异步历史和会话切换链路保存/恢复选择，`conversationHistoryRecordLoader.ts`沿用元数据白名单。显式空选择保留，防止迟到恢复撤销用户取消；不保存技能正文或授权。双语选择说明及README补充一次选择、随对话恢复的行为。认证烟测按调用ID分别断言准备加载与模型工具各一次，避免新增真实加载后被旧总数断言误判为重试。
- 真实模型实测：在“智能体技能实测-20261119（临时）”（`book-d25fec4c` / `session_a72e7a39`）复用当前Main、真实账号和当前云端模型，共完成4轮。普通模式未输入斜杠命令也先成功`load_skill`；自然语言“安排独立审稿”实际调用17号整体质量审稿人；自然语言“分别听取台词和信息节拍意见”实际调用10号台词与自然表达编辑、12号节奏与时长编辑，成员均经`submit_team_result`交接。最后一轮故意让编辑器停在第一集，要求审刚保存的第二集，主智能体和17号均读取`episode-2/body`，具体意见针对旧车站、蓝色信封与锈钥匙；第一集只核对承接，未再次误作目标。四轮工具及成员均完成，模型未产生写入提案；两个短片段测试正文仅由界面手动输入临时作品。
- 客观回归：15个定向文件/129项通过，覆盖选择保存/取消、重启与异步历史、SQLite增量元数据不重写消息、技能准备失败与隐私、普通/只读成员方法传递、无工具隔离、团队权限和作品绑定。隔离Electron烟测使用假凭据与临时服务，实际IPC验证技能/团队隐私及5轮401恢复无重复工具，最终通过；不将该夹具记作真实账号401实测。Web/Main/Pi类型、改动ESLint/Prettier、Renderer边界、本地化和差异空白检查通过，普通生产构建、性能预算及构建溯源通过；未运行全量测试。
- 当前实例与保存：所有测试结束后正常退出并启动修复版，确认新选择提示生效；恢复原会话四项选择，再正常退出重启验证。原会话自动恢复编剧室、故事开发与分集、分场剧本与台词、独立审稿四项；临时会话独立恢复三项，来回切换不串选。最终停留原改编第二集、团队模式、输入为空，无生成任务；真实稿件43个文件SHA-256与备份基线逐项相同，SQLite完整性ok，running/pending/reviewing均为0。未恢复原十集生成、未改账号、云端配置或发布安装包。
- 证据与限制：`/tmp/maomao-agent-validation-20261119/`保留脱敏`real-model-trace.json`、`after-persistence-restart.json`、构建/启动日志及切换前只读SQLite备份；定向测试日志为`/tmp/maomao-skill-choice-tests.log`、`/tmp/maomao-agents-skills-targeted.log`，隔离Electron日志为`/tmp/maomao-agents-skills-smoke-20261119.log`。实测覆盖主智能体和3个实际成员，不宣称17岗逐一实测、十集连续耐久或创作品质通过；短片段字数约束仍有偏差，节奏、可读性与是否想继续保留人工连读判断。团队模式允许按需派工，不要求每轮召集全部成员。

## 2026-11-19 开发服务器退出后窗口白屏（已修复，当前实例已恢复）

- 任务契约：恢复用户正在使用的开发窗口，修复首次加载成功后开发服务退出、再重载进入`chrome-error`白屏却不回本地界面的问题。保留真实账号、作品和现有Main/Agent进程；作者此前选择等本轮结束再重启，不能将残留运行标记当作任务已结束。验收以真实Electron断开服务后重载回本地、主/后台进程不变及失败不递归为证；回滚只撤本节窗口恢复、提示和测试增量。
- 调研与选择：复核现有`loadWindowRenderer`、窗口启动守卫、关闭保存流程及本地构建，查阅Electron官方webContents文档（https://www.electronjs.org/docs/latest/api/web-contents，HTTP 200）中`did-fail-load`的错误码、主页面和URL参数。复用已有本地界面及Electron事件，在首次开发页面加载成功后安装运行中恢复监听；仅当前开发主文档的实际失败触发一次本地加载，取消/子页面/外站失败不触发，不扩大导航权限，无新依赖或授权服务。
- 实现：`window-renderer.ts`新增运行中恢复，`create-desktop-window.ts`接入；重复事件合并，窗口关闭撤监听，恢复失败写脱敏诊断及原生中英文提示，后台继续保留，不用启动失败退出流程终止任务。首次启动的既有本地兜底保持复用。
- 验收：3个定向文件28项通过，Main类型检查、改动ESLint、国际化检查及完整隔离生产构建通过。真实隔离Electron先加载临时开发页，退出临时HTTP服务再重载，捕获`ERR_CONNECTION_REFUSED`后回本地页面；主进程和临时Utility PID相同且Utility仍可响应，回执位于`/tmp/maomao-window-recovery-smoke/result.json`。临时夹具在完成断言后的窗口销毁阶段未自动退出，按精确入口/PID清理，不把关闭流程记为通过；未启动第二个真实账号实例。
- 当前实例：原Main PID仍为27127，恢复补丁未热装。原开发服务已退出，后来仅恢复Renderer服务也未恢复旧错误页；真实用量账本本轮最后完成记录为11月19日00:25，已写稿件为两集，不能确认整轮完成。已告知作者此新状态并再次询问是否改为正常退出重启；保留其完成前不强制重启的约束。只读保存真实剧本43个文件的SHA-256基线至临时目录，未修改原文件、数据库或登录。
- 重启尝试：作者随后授权“正常退出并重启，保留已写稿件”。已通过原生菜单执行正常退出，等待超过65秒后旧进程仍在；白屏无法响应`rendererState.flushReady/flushCompleted`，现有保存保护取消退出。已将完整剧本复制到`/tmp/maomao-restart-recovery-20261119/manuscript`并逐文件校验43项非内部文件，SQLite经只读连接backup后完整性检查为ok。强制退出与“正常退出”授权不同，已说明内存未落盘内容风险并等待作者选择；未强制结束、未覆盖运行中的out、未启动第二个真实账号实例。隔离构建再次确认含窗口恢复和强制技能加载，Renderer边界检查通过。
- 实例恢复完成：作者进一步明确允许强制结束并重启后，按精确路径/PID结束旧Main及其6个Electron子进程；随后执行普通`pnpm build`，生产构建、Renderer性能预算、构建溯源生成与verify通过。从项目既有preview入口启动Main 9125，日志确认`rendererSource: local`，正常runtime而非evaluation。真实窗口恢复到原书下关联剧本，第一集/第二集正文均可打开，原团队模式保留、原四项会话补选通过界面重新选择；历史任务自动恢复为已停止，没有继续付费生成。重启后43个文件SHA-256逐项相同、会话6条消息保留、SQLite完整性ok，回执`/tmp/maomao-restart-recovery-20261119/after-restart.json`。临时Renderer服务已停止，新实例直接使用本地构建，不再依赖该开发服务器；没有打包发布、Git提交或改写稿件。

## 2026-11-19 修复已选技能未实际载入仍继续创作（已修复，当前实例已切换）

- 任务契约：修复真实改编会话中已选4项技能却没有`load_skill`、规划和首集直接交稿的问题。所选入口须在模型创作前实际加载并留下执行证据，主智能体和有工作区权限的成员获得同批方法。复用现有发送、云端鉴权、技能工具、事件和Pi内核，不改真实作品、账号、云端包、发布源或当前任务内容，不跑全量测试或付费创作；当前十集任务仍在运行，切换进程需选择安全时机。
- 调研与选择：复核README/AGENTS、真实调用记录、发送/重发、Main二次鉴权和已安装Pi 1.1.0（MIT）的源码、类型与测试。读取Pi上游源码及OpenAI官方function-calling文档的请求分别遇503/403，未据记忆声称最新支持。选择由共享内核执行现有load_skill，将返回值加入本轮私有系统上下文；相比只加强提示或使用单一提供方tool_choice，结果可验证且兼容现有提供方，无新依赖或服务。仅所选入口自动加载，参考不整包预加载，容量不足由既有预算拒绝。
- 实施与回滚：`workspace-selected-skills`为现有run-plan提供准备回调；内核在首个模型请求前执行真实工具并沿用脱敏事件，每轮更新私有系统上下文。独立子任务显式接收授权入口方法，无工具成员保持隔离。Renderer/Main遇选中入口缺失、撤权或异常停止，不静默降级。回滚只撤本节模块与相关调用/提示/测试增量，保留同期工作区改动、作者文稿与历史。
- 验收：12个定向测试文件/94项通过，覆盖普通文字回复也先加载、原生剧本、取消选择、空正文/部分失败/撤权、日志脱敏、普通/只读成员方法交接、无工具隔离和现有参考、压缩及取消流程；Pi/Main/Renderer类型检查、改动ESLint、Renderer边界及本地化检查通过。发现旧只读成员测试漏列现有read_team_result/submit_team_result，校正断言，未改变成员工具权限。差异空白检查通过；真实模型持续遵守和人工连读仍由作者验收。
- 构建与生效：完整electron-vite生产构建在`/tmp/maomaoxiezuo-selected-skills-build`通过，产物含强制加载与准备失败分支；仅有既有动态/静态混用导入警告及临时outDir提示，未覆盖当前实例使用的out文件。当前Main/Agent仍为旧进程，真实历史中的十集回合仍带运行标记；核对时发现原开发服务器已退出，窗口为chrome-error白屏，不能据该标记认定后台仍推进。复用原electron-vite配置仅恢复Renderer服务，未重建或终止Main/Agent；窗口仍未响应重载。作者已选择“等本轮完成后重启”，完成前不强制切换；Renderer最后持久记录停在审稿子任务，实际文稿保存到第2集，Main用量账本另确认后台在11月19日00:25仍有本轮请求完成，不能将历史未更新误报为任务停止。白屏及外部状态接口未启用，暂不能可靠确认整轮结束，尚未重启。未触碰账号、真实文稿或数据库，不宣称当前实例已启用修复。
- 最终生效：后续白屏恢复授权与过程见上一节。已在旧实例结束后完成普通生产构建并启动Main 9125及新Utility，运行产物包含`selectedSkillPreparation`、准备失败分支和团队方法交接。窗口恢复原关联剧本、团队模式及原四项技能选择；新请求会走修复链路。没有发送真实模型请求验收，不把测试或选择状态当作真实模型已持续采用方法；已保存两集未自动重审或续写。

## 2026-11-18 长篇页面重建后原书消失与白屏修复

- 任务契约：用户报告再次丢失原书、点击选择后白屏；恢复当前开发窗口并修正可重复触发的页面生命周期问题。真实窗口提示 `Long workspace store has been disposed`；只读核对原书清单、长篇注册表及文件，登记仍为 80 章、25 人物，原书非 `.deepwrite` 文件的 777 项 SHA-256 基线保存在 `/tmp/maomao-original-book-white-screen-before.json`。
- 调研与选择：复用 README/AGENTS、本计划、长篇 store、session/refresh/lifecycle coordinator 与现有测试，查阅 Pinia 官方共享 store 生命周期说明（https://pinia.vuejs.org/core-concepts/outside-component-usage.html），并核对安装版本的 `$dispose` 实现。确认 Shell 热重建会执行旧 session 的清理，误将仍由 Pinia 共享的长篇 store 永久释放。选择让 session 只清理自身、保留 store 现有 `onScopeDispose` 终态清理；不通过自动重建注册表、重新导入原书或重置数据处理页面错误，无新依赖。Vue 官方网页本轮读取遇到 TLS 失败，未据此提出额外实现。
- 范围与验收：修正 session 清理、选书归属与相应回归，更新最近 AGENTS 提醒；修复前新增的两项同 Pinia 重挂载测试已分别复现原书列表被清空和同名 disposed 异常。验证重挂载可继续打开原书、旧刷新迟到不覆盖新状态及 Pinia 真正销毁仍终止 store；在当前桌面验证原书/剧本切换、文件读取和本轮技能菜单。当前已失效实例需重新加载开发页面一次，不改真实作品/注册表/账号、不运行真实模型、不打包发布；回滚仅撤本节源码与测试增量。验收完成后补录结果。
- 选书入口复核：真实窗口恢复后，发现关联剧本内选择原书仍只关闭菜单；`nestAdaptationScripts` 的视觉父子关系被 `composerContextNavigation` 当成同一作品归属。继续复用现有树节点类型、Vue computed 与 resource coordinator，选书目录收集嵌套作品，当前作品、阶段和默认跳转在作品边界处停止递归；不拆散侧栏关系、不另建导航或存储。以嵌套原书/剧本的目录归属、双向切换、拦截后的返回值及无可读原书时不误开子剧本为验收证据。
- 实现与回归：`useLongWorkspaceSessionCoordinator.ts` 保留共享 store，`composerContextNavigation.ts` 修正嵌套作品归属。新增两项同 Pinia 生命周期回归、一项真正终态清理回归及四项选书回归；六项行为缺陷测试先失败后通过。最终 9 个相关测试文件 / 94 项通过，Renderer `vue-tsc`、改动源码 ESLint、Renderer 边界检查通过；未运行全量测试或打包发布。
- 当前桌面证据：原先失效的 store 经开发页面完整重载恢复；修改懒加载导航时热更新出现渲染残留，完整重载后再验证，未将该中间状态记为通过。最终真实窗口通过“剧本 → 选书菜单选原书 → 第一章 → 选书菜单回剧本 → 阶段菜单选大纲 → 再选原书 → 第一章”，原书 80 章、第一章 1,840 字及剧本大纲 269 字可正常读取，最后窗口保留在原书第一章。共享 Pinia 重挂载和迟到请求由上述回归覆盖；未宣称任意开发热更新都可无重载恢复。
- 技能与原稿完整性：真实剧本界面补选四个短剧技能后，`/ 调用技能` 同时显示对应四项，菜单及大纲截图已检查；未发送模型请求，测试斜杠与临时补选随后清理。原书非 `.deepwrite` 的 777 个文件再次逐项比较 SHA-256，数量一致、无新增/删除/内容变化，结果 `/tmp/maomao-original-book-white-screen-comparison.json`。没有重新导入、修改注册表或真实登录；连续写作和模型创作品质仍留给作者体验，源码尚未发布到安装版。

## 2026-11-18 云端技能与斜杠菜单一致性修复

- 任务契约：按用户“修改好代码”，修复对话已选云端技能而 `/ 调用技能` 仍显示没有技能的问题。让剧本、短篇、长篇及资料库对话从同一会话选择和作品读取范围生成列表；仅使用目录名称与简介，不预加载技能正文或自动选择整个目录。
- 调研与选择：核对 README、AGENTS、现有云端目录 API、会话选择 store、作品技能绑定、发送和 `load_skill` 实现，并查阅 Vue 官方 computed 文档（https://vuejs.org/guide/essentials/computed.html）。选择复用现有响应式 store 和 computed 共享目录元数据，替换菜单对旧本地技能库的查询；相比菜单另行鉴权/读取正文，无额外请求、依赖和维护成本，Main 原有鉴权仍为调用权威。
- 范围与回滚：目录刷新更新菜单，取消补选及切换会话即时生效，作品绑定按当前智能体读取范围过滤并去重；不改作品格式、云端授权、技能正文、账号或版本，不打包发布。回滚只撤本轮 Renderer 与测试增量；连续创作质量仍由作者体验判断。
- 改动文件：`cloudSkillSelection.ts` 共享目录名称与简介；`ComposerCloudSkills.vue` 在读取/刷新目录后更新该元数据；`useShortConversationCoordinator.ts`、`useLongConversationCoordinator.ts` 用与发送相同的云端 ID 集合生成菜单。新增选择器组件回归，更新两类协调器及斜杠菜单测试。
- 验收结果：6 个定向测试文件、60 项通过，覆盖四技能选择、目录刷新/移除、新会话隔离、绑定读取范围与去重、发送/重发、斜杠搜索/插入和既有运行时加载；最终测试夹具修正后，短篇/剧本协调器 19 项另已复跑通过。Renderer `vue-tsc`、改动源码/测试的 ESLint 与 Prettier、Renderer 边界及 `git diff --check` 通过。组件挂载与状态测试没有调用真实云端账号/模型；未运行桌面界面、安装包或全量测试，不把这些定向检查记作真实模型连续体验通过。本轮无新增依赖或持久数据迁移。

## 2026-11-18 提交并发布 1.8.4（已完成）

- 任务契约：按用户要求提交当前客户端、共享契约及文档增量，将 1.8.3 递增至 1.8.4，构建 Windows x64 NSIS 并上传既有 COS 更新源。新增交付包含改编流程引导、作者保存确认和入口收拢；此前已发布的资料承接及云端资源维护一并入仓，不重复发布云端内容或服务器，不推送 Git。
- 复用与验收：沿用现有发布手册、`cos-auto-update-release` 技能及 `pnpm release:win:full`，不新增依赖或发布框架。按固定约定不跑全量测试、不使用 `--verify`；源码先提交，执行快速 Renderer 边界/本地化、生产构建、性能预算、包内容/构建溯源、最终 EXE SHA-512、公网完整下载 SHA-256/大小与三清单字节一致性校验。成功后单独提交根目录 `update.json`，版本文件留在工作树。
- 依赖、风险与回滚：依赖既有 COS 和云端授权，原著及云端技能边界保持；Windows 实机安装升级、真实模型连续创作及连读体验留给作者验收。原工作区增量、未跟踪文件和线上 1.8.3 清单备份于 `/tmp/maomaoxiezuo-release-1.8.4/`，旧安装包保留。回滚仅恢复匹配版本/清单或逐项撤回本轮提交，不覆盖真实作品、账号及其他改动。

- 提交与范围：当前客户端、共享契约、历史已发布云端资源维护及文档共 119 个文件提交为 `79a975e8`；本轮只发布程序，不重复发布云端包或部署服务器。
- 验收证据：快速 Renderer 边界、本地化、发布记录格式及差异空白检查通过；生产构建、Renderer 性能预算、包内运行检查（384 个文件、37 个模块、372 个内容文件）、最终 EXE 内容/SHA-512 与构建溯源通过。输入指纹 `c8680b79512b60e8f3d87d279849f917ac164eb24db65136d022ecd694fdebe3`。COS 上传 5 个文件，完整公网安装包下载 SHA-256/大小通过；三份清单直接 GET 均 HTTP 200 且与本地字节一致，安装包 HEAD 200。本次未运行测试套件或全仓类型/Lint 检查，不把功能阶段的历史验收计为本次重跑。
- 交付：`apps/desktop/release/毛毛写作-1.8.4-win-x64-test.exe`，107999955 字节，SHA-256 `a475c0d09100469485a176a2eb587baa1fcff4557a744b18b38c0276cce6dedf`。线上更新源已切至 1.8.4，日志与结构化回执位于 `/tmp/maomaoxiezuo-release-1.8.4/`。Git 未推送，版本文件按手册留在工作树；Windows 实机安装升级及真实模型连续改编/连读仍需人工验收。

## 2026-11-18 收拢小说改编入口（已随 1.8.4 发布）

以下保留功能开发阶段的历史契约与验收；后续客户端发布结果见顶部 1.8.4 记录，本次发布未重跑历史测试，人工连续体验与 Windows 实机升级仍待验收。

- 任务契约：按用户“改编精编这个选项是否可以不要”，移除侧栏与更多功能设置中的独立“长篇改编与精编”，将新手主线收拢为“整书拆解 → 续写或改编 → 关联剧本”，已有原著/成果无需重复拆解。复用现有接续、懒加载页面与配置迁移，旧任务、规划和稿件保留。
- 调研与取舍：核对导航、配置schema、拆书完成动作、历史任务交接及用户指南；读取GOV.UK Complete multiple tasks（https://design-system.service.gov.uk/patterns/complete-multiple-tasks/），采用明确任务顺序和去向。仅隐藏导航会遗留设置开关和旧任务断路，完整删除引擎会损失恢复能力；选择移除可配置入口并在拆书页按已有任务显示“旧版批量任务”，历史页只管理已有任务，不再新建批量或选择新来源。无新增依赖、许可证和模型调用成本。
- 范围、风险及回滚：配置读取兼容旧ID并保留其他显示/顺序选择；旧任务读取独立进行，不阻塞拆书，读取失败保留恢复入口并提示。保留原书菜单及既有关联剧本，不修改作品/任务存储格式、账号或云端授权。本轮不发布/打包安装包、不运行全量测试、不提交推送；回滚只撤本节增量，作品及旧任务不删除。人工判断点为首次用户连续操作是否清晰，自动检查不替代作者完整体验。
- 交付文件：`more-features-settings.ts`兼容移除旧配置项；`sidebarMoreFeatures.ts`/`LeftSidebar.vue`移除入口与无效运行标记；Shell/FeatureModules接通拆书页的条件历史入口。`LongBookTransformationPage.vue`仅展示已存任务、停止/恢复/规划保存/打开稿件和接续操作；历史读取跳过新来源枚举，避免来源不可用阻碍查看历史。页面沿用已有结果/工作单元子组件，保持原有任务管理内聚，不为约430行模板另造转发层。用户指南更新于`docs/短剧编剧团队.md#novel-to-screenplay-guide`，历史版本记录保留。
- 客观验收：10文件84项定向测试通过，覆盖旧配置显示/隐藏值及顺序保留、实际设置文件读取/保存/重启、导航、拆书与历史接续和规划交接；完整类型检查、改动文件ESLint/Prettier、Renderer边界/本地化及差异空白检查通过。隔离真实Electron验证无独立侧栏项、无旧任务时隐藏历史入口、有旧任务时可进入/返回/携带稿件进入写作、旧页面不提供新来源/新任务，接续不额外创建批量任务或剧本；拆书三模式、关联剧本重复进入/重载复用和正文提案接受/拒绝/修改/重开仍通过。截图检查拆书页历史按钮及完成区，人工连续创作体验Gate保留。日志：`/tmp/maomao-adaptation-entry-desktop-smoke.log`、`/tmp/maomao-adaptation-entry-{evaluation,runtime}-build.log`；普通生产构建恢复runtime模式，性能预算和构建溯源通过。没有发布、真实账号/模型调用或全量测试。

## 2026-11-18 小说改编流程与界面引导（已随 1.8.4 发布）

以下保留功能开发阶段的历史契约与验收；后续客户端发布结果见顶部 1.8.4 记录，本次发布未重跑历史测试，人工连续体验与 Windows 实机升级仍待验收。

- 任务契约：按用户“流程和引导都做好”，使拆书、接续、关联剧本规划、写审、接受保存和重开恢复在原工作台可理解、可操作。用户第一眼能看到当前状态、已保存内容、待处理事项和下一步；保留原著忠实边界、手改、提案审批和云端手选授权。
- 复用与调研：已核对README、AGENTS、本计划、短剧编剧团队指南、catalog索引/读写、共享改编契约、拆书和交接/恢复测试。读取Vue官方watcher清理文档与GOV.UK多任务模式（https://vuejs.org/guide/essentials/watchers.html、https://design-system.service.gov.uk/patterns/complete-multiple-tasks/），采用现有Vue computed/watch、Core版本校验保存和改编进度文档；不引入工作流框架、步骤插件或另一套进度库，避免双重事实、依赖许可及运行成本。
- 范围：补拆书阶段说明及按钮去向、接续用途选择、剧本内步骤/操作说明/恢复动作；作者确认记录写入已有“改编进度”，绑定当时的保存版本。AI回复与待审提案不算保存，方案变化须重新确认，连读验收只由用户标记。用户可直接推进有充分依据的当前集，不强制全季规划。任务指令先填输入框，不覆盖未发送草稿、不自动调用模型。
- 验收与边界：定向测试状态推导、确认版本/并发/失败、重复进入/重开、草稿保护、接续去向及待审恢复；真实隔离Electron验证实际写作与审批链，Playwright交互及截图覆盖新稿/已有稿、浅深主题和紧凑大字号。真实模型持续创作与情绪节奏保留作者连续体验Gate。本轮不发布程序或云端、不改账号授权和真实作品，不运行全量测试。
- 风险与回滚：现有工作树已有多轮未提交改动，仅撤本轮增量；旧进度无确认记录时显示待确认，不能伪造历史完成。确认记录随原进度文档备份，功能撤回不删除原著、剧本或手改。
- 交付文件与行为：contracts新增`script-adaptation-progress.ts`，沿用`adaptation_progress`保存作者确认及当时的文档指纹，兼容旧稿和LF/CRLF；`unified-proposal.ts`保留真实作者记录并剔除模型生成的确认。Renderer的`useScriptAdaptationGuide`、`scriptAdaptationGuide`和懒加载`features/script-adaptation`提供状态推导、版本校验保存、步骤说明、指令追加、文件与恢复入口；接入WritingWorkspaceModule/AgentConversation/Shell，提案组件提供真实待审定位。拆书页补DecompositionWorkflowGuide，接续入口新增显式用途并将导入用途预选给原拆书表单，完成区仍两个动作。README和`docs/短剧编剧团队.md#novel-to-screenplay-guide`保留唯一用户指南。没有新增运行依赖。
- 客观验收：完整`pnpm typecheck`、本轮文件ESLint/Prettier、boundary/i18n与`git diff --check`通过；最后一组8文件61项定向回归通过，资料承接/交接/请求恢复另已通过（本轮首次7文件55项）。确认覆盖显式点击、双击、项目与内容双版本、冲突不误确认、文件变更失效、重开恢复、坏记录不覆盖、晚到请求、模型伪造确认剔除和草稿保留。
- 桌面证据：以`MAIN_VITE_MAOMAOXIEZUO_APP_MODE=evaluation pnpm build`运行现有`electron-smoke.mjs --decomposition-only`通过，Faux三模式20/20/18单元、三种来源用途/重复复用、真实对话工具交接、18次loopback写作请求、创建审批/拒绝/编辑保存/重载接续均通过。新增用途后，原续写冒烟显式选择“续写或精编长篇”，不再依赖旧默认。随后重新完成普通`pnpm build`，性能预算与构建溯源通过，产物恢复runtime模式。日志：`/tmp/maomao-adaptation-desktop-smoke.log`、`/tmp/maomao-adaptation-runtime-build.log`。
- 界面验收：Playwright真实组件交互验证规划确认/版本变化/试稿确认、指令保留与去重、文件/团队入口、无模型设置回退、原书恢复、历史提案与折叠待审定位、待答问题、用途/导入请求，以及拆书导入/名册/完成说明。检查1440×900浅色、1040×720深色20px、1120×700深色24px与自定义强调色；发现展开指南挤出输入区后已限高并去掉重复欢迎区，修正后指南/输入/发送均在可见范围，未发现横向溢出、错层、按钮遮挡或文字对比缺陷。真实隔离桌面截图也已检查。清单与截图位于`/var/folders/66/f493j8111pvbnzkq3f7dfgjm0000gn/T/maomao-adaptation-ui-t6x_ygff/`，浏览器和临时服务已关闭，临时harness源码已删除。
- 人工体验与未做：自动验证不替代真实模型连续改编及作者连读/朗读的情绪、节奏与人物声音判断；本轮没有调用真实写作账号/模型、发布客户端/云端、提交或推送Git，也未运行全量测试。保留原工作树其他改动。


## 2026-11-17 改编流程固化全量发布（已完成）

- 任务契约与授权：按用户“全部发布并上传”，发布已完成的改编资料承接客户端和编剧团队/故事开发/分场写作/独立审稿四包，让其他机器通过现有云端技能与程序更新获得同一流程。沿用现有管理员发布API、云端包生成器和Windows/COS发布手册，无新增依赖或发布框架；不部署服务器程序，不改授权、其他客户端目录、选题雷达、defaults、真实作品及登录。
- 基线与取舍：本地客户端1.8.2，目标按现有补丁策略为1.8.3；云端待核对团队/分场/审稿1.0.6、故事1.0.5。先保存工作树及现有公开清单、云端注册表和旧包，再串行上传四包，每步校验基线与授权；客户端下载制品逐文件比较并用实际运行时解析。程序复用`pnpm release:win:full`，默认不跑全量测试、不使用`--verify`，完成生产构建、包内容/溯源及COS公网校验。
- 验收、人工判断与回滚：以四包stable解析/授权/归档校验和、17岗共享流程及原有资料完整、NSIS版本/构建指纹、三份公网清单与安装包SHA-256/大小为客观证据；Windows实机升级和真实模型连续创作仍由作者验收。发布中断先回查远端状态，避免重复发行；仅恢复本轮四包stable指针或COS清单，不删除历史、不覆盖真实数据及同期工作树。不推送Git，发布后按手册只提交根目录`update.json`；版本文件留在工作树。
- 证据位置：父目录`短剧编剧云端交付-20261117/.operations/改编流程固化-20261117/`，交付包`短剧编剧云端交付-20261117/改编流程固化-1.2.4/`；工作树diff、未跟踪文件及原始版本/清单已备份。
- 云端结果：团队/分场/审稿stable1.0.8、故事stable1.0.7；67份文件与审核包逐字节一致，实际客户端解析/解包/运行时/团队加载通过，17岗共享流程、54/57项资源与47份完整引用、首次/重开/撤权通过，未使用真实账号或模型。66个目录条目及224份原历史保留，当前232份历史含四次消除残留“本地候选”发布文案的修订；授权、其他客户端目录、雷达1.0.1及defaults1.0.2保留。四项技能校验、5项包集成回归与1项发布制品实际运行时回放通过。
- 客户端交付：Windows x64 1.8.3已上传既有COS更新源，安装包`毛毛写作-1.8.3-win-x64-test.exe`为107,987,776字节，SHA-256为`35d6045dcbc0de93f39321c415b125dd9462499def55bb195e96d1bff783f2cc`。生产构建、Renderer性能预算、381项包内容/37模块/369运行内容、最终NSIS及构建溯源通过，sourceDigest为`a8a00e8b591e9e14345e70c4040779e8133e38b5ddfe3fe4e61b552bb899c1f9`。COS上传5个文件，公网完整安装包下载哈希/大小通过；三份公开清单直接GET均200且与本地字节一致，安装包HEAD200。日志与结构化回执见证据目录`program-release-1.8.3.log`及`program-release-receipt-1.8.3.json`。
- 线上范围与限制：七个服务启动时间及Nginx upstream未变化，未部署服务器镜像；不修改真实作品或登录，不运行全量测试/付费模型，未推送Git。Windows实机安装覆盖升级和真实模型连续改编、对白/连读体验仍由作者验收。技能回执保留所有此前发行，程序旧1.8.2清单及安装包保留为回滚目标。
- 发布后提交：按现有手册只提交根目录`update.json`，提交`6214d424`；版本文件及其余源码增量留在工作树，未推送。交付包的四个最终技能ZIP再次核对67份文件与云端输入一致，最终差异空白检查通过。

## 2026-11-17 改编资料承接与编剧流程固化（已随1.8.3及云端1.2.4内容发布）

以下保留本地实现阶段的契约与验收范围；用户随后授权的正式发布结果见顶部“改编流程固化全量发布”。

- 任务契约：把原著拆书成果接入原书下的关联剧本，让作者能在剧本中查看、调整人物、情节点、伏笔与分集映射；客户端、主智能体和云端17岗/既有技能共同承接，兼容旧剧本。原著保留为事实源，承接副本明确待改编确认，确认结果保存到原生剧本文档，不能只留聊天结论。
- 范围与取舍：复用Core文件夹存储、原生人物条目/剧情阶段、来源只读工具、版本校验与提案审批、现有云端包；新增幂等准备命令，以同一次清单提交登记新文件。候选是仅加强提示、另建改编资料库、原生记录初始化加运行时流程；选择第三种，前者没有可见持久成果，第二种重复已有职责。已查阅Node.js官方fs并发修改说明及Vue computed官方文档（https://nodejs.org/api/fs.html、https://vuejs.org/guide/essentials/computed.html），继续串行Core写入及既有响应式目录投影，无新增依赖/许可证/维护框架。
- 边界、风险与依赖：原书/已改剧本及正文不覆盖，不自动裁并人物/剧情，不要求素材库，不在进入时调用付费模型，不增加拆书完成按钮；不发布安装包或云端stable、不改登录/授权。依赖原书可读取；来源缺失或容量/并发冲突明确失败，旧稿仍可读取。后续来源变化由编剧室回源比较，经原有提案接受后更新工作稿，不静默覆盖。
- 验收证据：隔离目录验证新建/旧剧本补齐、重复/重启、原稿和手改保护、失败回退；验证Renderer入口、主写者/pure-read流程提示、实际团队技能包加载与资源上限。人工Gate保留完整连续改编、连读及改编决定判断。回滚仅撤本节增量；用户已承接的独立文档保留，不执行reset/clean、不碰真实作品。
- 实现：新增 `script-adaptation-preparation.ts`，通过现有Core事务一次提交原生人物卡、“原著资料与改编映射”、“改编进度”与承接回执；完整分页读取人物档案及关系，保留原著情节点/伏笔/章卡及剧情、世界观资料。新建关联剧本、拆书交接和目录直接打开旧剧本均调用同一准备流程；重复/并发/重启不重建，同名人物和手改保留，来源缺失或文件/容量冲突明确报告。`SCRIPT_ADAPTATION_WORKFLOW`同源用于主写者、pure-read成员、云端17岗生成器和既有四个写作包；确认结果经现有提案保存到人设、剧情、大纲及剧集文件，成员回交或待审批不计作已保存。
- 桌面回归发现与修复：原有自定义阶段合并会将第一部剧本的改编资料阶段升为全局定义，导致第二部剧本继承空文档后发生承接冲突；两个保留改编阶段现仅属于有关联原著的剧本，不进入全局阶段，也不污染普通作品。另在切换已保存拆书任务期间禁用目标/素材动作，防止旧任务按钮作用到加载中的新任务；完成区仍只有“续写或改编”“转为素材库”。
- 客观验收：11套69项核心定向测试及转换/会话交接/恢复3套17项通过；四个写作技能格式校验、完整类型、定向ESLint/Prettier、Renderer边界、本地化与差异空白检查通过。隔离真实Electron覆盖三种拆书模式、三部原书下关联剧本、原生人物/资料/进度可见、每类重复进入及重载复用、原文保留和进入不调用模型；18次回环确定性Provider请求覆盖规划回读、明确开写、分集提案接受/拒绝/修改和重开接续。Core/存储Worker另验证30,800字符规划、25,300字符原文、原生资料及承接重启幂等，素材库数量为0；旧有42,000字符团队成果存储恢复仍通过。日志：`/tmp/maomao-adaptation-{targeted-tests,transform-tests,transaction-tests,typecheck,eslint,boundary,i18n,electron,core-smoke}.log`；截图沿用系统临时目录的`deepwrite-associated-screenplay.png`和`deepwrite-decomposition-adaptation.png`。
- 构建收尾：已用普通 `pnpm build` 替换隔离验收构建，Renderer性能预算及构建溯源通过；编译产物启动参数未固化evaluation模式，缺省为正常runtime。证据为`/tmp/maomao-adaptation-production-build.log`，最终定向ESLint及差异空白检查通过。
- 交付边界：本轮只修改本地客户端/运行时和云端包候选，候选内容版本1.2.4；实际cloudReleases及发布回执仍指此前stable，不将本轮候选记作上线。未提交/推送、构建安装包或发布云端，不改真实作品/账号，不跑全量测试或付费模型。人工连续创作、对白节奏和连读质量仍待作者验收；回滚只撤本节实现及候选增量，保留同期改动和已承接文档。

## 2026-11-17 剧本删减判据与交付容量校准（已完成）

- 任务契约：回应“是否因字数限制无意义删戏”，让改编继续以原著为基础，逐拍判断内容功能；可拍性只决定呈现方式，不决定留删。范围是编剧团队17岗、团队/故事/剧本/审稿四个既有云端包的提示、技能说明、验收案例与发布记录。不改通用模型配置、桌面运行时、用户作品、授权、默认包、选题雷达、服务器镜像或安装包。
- 调研与取舍：复用现有 `maomaoCloudWritingPackages` 集成测试、`buildCloudSkillRuntime` 和 `ATTACHED_CONTEXT_MAX_ITEMS=64` 上限，以及原有包生成器和管理员发布/解析/下载API。源码核对未发现短剧专用字数目标；模型 `maxTokens` 是提供方的单次输出容量，不能当作剧本字数指标。将容量不足处理为完整场次续交；未引入新运行时、依赖或发布框架。
- 修改：移除团队/故事开发路由文案中的“默认轻量精简”歧义；四包统一明确无字数/压缩率/保留率配额、功能叙述先转成可拍/可听载体、只有逐拍证实纯重复才轻删、超时按完整戏剧拍自然拆集、单次输出容量不足按完整场次续交。17岗约束和独立审稿案例覆盖上述规则。
- 验收：4项 `quick_validate.py`、云端包集成测试5项、目标 ESLint、Prettier 与 `git diff --check` 通过。四包67个归档文件逐字节匹配已发布制品；原始云端目录66项，发行历史220→224。客户端运行时资源54项（四个写作包）/57项（加选题雷达），上限64；46个参考资源完整，无截断。其他客户端目录、授权、雷达和defaults 1.0.2不变。
- 发布与限制：团队/分场/审稿stable 1.0.6，故事开发stable 1.0.5。没有使用真实写作模型回放；自动验证不证明模型后续轮次一定持续遵守，人工连续阅读/朗读仍待作者判断。没有部署服务器镜像或客户端安装包。
- 回滚：只把四个stable指针分别恢复到1.0.5/1.0.4/1.0.5/1.0.5，不删历史、不改授权/其他目录。发布前云端快照、旧包、当前校验、发布包和回执位于父目录交付包的 `.operations/剧本容量与删减-20261117/`。

## 2026-11-17 情绪主轴与原著忠实云端发布（已完成）

- 目标与授权：按用户“云端更新智能体和技能”，将已完成的1.2.2情绪主轴与原著忠实补充发布至现有编剧室团队、故事开发、分场写作、独立审稿四个skillId。17岗保留明确情绪状态/动作/反应，含混原文按上下文梳理，实质改动限定用户明确范围。
- 方案与范围：复用既有管理员发布/解析/下载API、打包器和授权运行时，不新增依赖或发布框架；沿用cloud-ops技能的SSH保密与只读基线规则，仅上传技能内容，不部署服务镜像、不发布桌面安装包，不改作者作品、账号授权、默认包、雷达或其他技能。旧发布脚本的鉴权与API实现原样复用，令牌仅在服务进程内存中短时存在，不落日志。
- 发布基线：云端66条目录、216条历史发行；团队/分场/审稿stable1.0.4，故事开发1.0.3，雷达1.0.1，defaults1.0.2。旧注册表、三客户端目录及六个旧包已鉴权下载并校验SHA-256，备份于父目录交付的`.operations/情绪原著忠实-20261117/before/`；每次上传检查并发变化并保留历史与授权。
- 验收与风险：逐文件比较云端下载与审核候选，核对17岗身份/只读/继承模型、共同约束、技能引用和实际客户端聚合读取及撤权；只跑定向检查，不跑全量测试或付费模型试写。文本规则是否持续被模型遵守及情绪/节奏是否打动人仍留人工连读。上传中断先回查当前注册表和内容指纹，不能盲目重复发布。
- 发布结果与证据：团队/分场/审稿stable1.0.5，故事开发stable1.0.4；四个鉴权下载ZIP通过注册表校验和，67份文件与候选逐字节一致，17岗共同情绪/原著规则核验通过。目录66条不变、历史216→220，全部授权、其他客户端、雷达1.0.1和defaults1.0.2保留。5项定向包集成测试及1项实际客户端制品回放通过，四包54项/五包57项资源及47项引用完整，身份/只读/继承模型、首次/重开解析及撤权通过，无真实账号或模型调用；七个服务启动时间未变。持久回执已更新到现有`cloud-release-receipt.json`并保留此前发布历史，详细证据在上述.operations目录。未重启当前桌面，未发布程序，未运行全量测试，未提交或推送Git；人工连读与应用真实模型持续改编仍待验证。
- 回滚：保留全部历史版本，只将本轮四包stable指针分别恢复到1.0.4/1.0.3/1.0.4/1.0.4；不回退其他目录、授权或defaults。源码仅撤本次发布状态/回执记录，保留此前未提交改动。

## 2026-11-16 按需派工规则与新版客户端发布（进行中）

- 目标与用户价值：让编剧团队按用户明确任务分派对白精修；原创、续写和原著改编不主动调用10号台词精修成员，17号独立监督发现问题也不自动触发10号。上传已验收的团队技能，并发布可供用户云端更新的Windows新版客户端。
- 范围：只更新 `maomao-shortdrama-team` stable 技能包和现有 Windows/COS 更新源；团队包以外的四个单项技能、默认包、客户端授权、服务器镜像、真实作品与登录会话不变。客户端版本从当前 `1.8.2` 按现有补丁策略递增。验证后只提交根目录 `update.json`，不推送Git。
- 依赖与风险：复用管理员技能API、既有候选打包器、`pnpm release:win:full` 和COS上传验证。云端发布要求stable基线仍为1.0.4、操作者授权有效、云端旧包校验和通过；出现基线漂移、权限变化或上传后的内容/授权校验失败即停止。桌面发布依赖COS凭据与网络；本机macOS无法替代Windows实机安装升级体验。
- 验收证据：上传后稳定通道解析到新版本，云端ZIP校验和正确且解包文件与审核候选逐文件一致；原授权、其他客户端目录、无关技能、默认包和历史发行保留。程序构建、NSIS包内容与sourceDigest、公网安装包SHA-256/大小及三份公开清单逐字节核验通过。
- 明确不做与人工判断：不运行全量测试、不部署服务器镜像、不推送Git；Windows实机升级、真实模型连续创作和人工连读体验由用户验收，自动检查不代表写作体验通过。
- 回退方式：保留发布前云端注册表/旧ZIP和COS旧版安装包/清单；必要时仅恢复本轮技能stable指针与客户端更新清单，不删除历史发行，不覆盖真实作品、授权及其他工作区改动。

## 2026-11-16 原著改编来源忠实性修复（已完成）

- 任务契约：解决改编稿以摘要代替原文、对白被大量概述/改写、关键人物判断没有观众可见或可听依据的问题。复用 `read_adaptation_source` 和 `adaptationSourceRequirements`，让主写作者及 pure-read 成员以当前上下文同版逐字原文或回读，覆盖目标章节/段落与必要上下文；计划与团队摘要只用于导航。目标范围覆盖即足够，不要求为每场读取无关全文；用户明确批准的改编/纠正优先并另记。保留原文中承载事实的短信/通知/病历/日历/请柬/新闻字幕等文字，原话原则上逐字保留；未经用户授权不得为句长或节奏改写语义，指代/可演性改词须保义、不删关键信息并在正文外说明依据/待确认。关键判断须回溯到来源和集场内观众可见/可听信息；来源覆盖证明与核验交接不混入剧本正文。
- 范围、依赖与风险：只改现有适配运行时提示与测试、`maomao-shortdrama-team`、`maomao-drama-screenplay`、`maomao-drama-quality-review` 内现有纪律/验收案例。依赖现有原文只读工具的列表、偏移分页和关联来源授权；不读写用户真实作品或登录文件，不改原著内容、不新增运行依赖/工具。沿用用户此前“上传技能并且提交上传新版程序”的授权，验收后更新三个同ID云端包并发布Windows补丁，不部署服务器镜像，不推送Git。风险是提示冗长或要求模型虚报已读；以明确的分页完成条件、来源缺失时阻断/标待核及可审计场景验收控制。
- 方案调研：优先复用 `packages/pi-runtime-adapter/src/script-adaptation-tools.ts` 的共享提示与 `read_adaptation_source` Unicode 分页，不另建账本/RAG/检索链。候选为另造来源索引/覆盖账本、只加强技能文档、强化共享运行提示并更新三包纪律与验收；选第三种，因它同时覆盖主写作者和成员，且技能纯文档不能约束真实运行时。尝试查阅 Anthropic 官方引用文档与 OpenAI 官方 File Search 文档，但前者返回区域不可用页、后者被 Cloudflare 拦截；外部资料不足以给出逐集原著覆盖标准，故按项目现有授权读源协议和用户给定的具体失败模式验收，不新增第三方技术。
- 验收与人工判断：测试主写作者与 pure-read 子成员都收到全部硬门槛；支持复用当前上下文里同版逐字原文，摘要/压缩时回读并分页覆盖目标范围及必要上下文；跨页 Unicode 短信完整无截断，用户明确批准的改编/纠正优先并单独登记。接受案例要求判断强度不超来源：“否则她就没命了”只支持生命危险，指代核实后可反应“女儿有危险/可能出事了”，不能直接断言人为谋害或补造证据；原著已有台词保留角色有限视角。另查对白被概述失败信号及正文外核验交接。团队默认每份写作交付仅由17号整体质量审稿人独立监督；16号只按指派回交事实记录、不作第二审查。验证相关运行时测试、技能包打包后四/五包资源分别不超过 64 项、文本格式检查。模型是否持续忠实改编、对白是否自然及人工连读体验仍由作者判断；本轮不宣称模型写作质量通过。
- 最终本地证据：执行及独立监督均复跑2套11项定向回归，完整类型与ESLint、改动文件格式、边界和本地化检查通过。三项独立隔离试用保留完整短信和4句对白，执行已批准改名/短信转电话，并正确区分生命危险与谋害断言；原文和批准改编均未被摘要覆盖。对试稿进行逐字/格式机械核对，结果保存在父目录交付1.2.1的监督验收中。该证据不等于应用模型持续遵守或人工连读通过。
- 发布证据：三个同ID包均stable1.0.4，8+12+9共29文件与审核候选逐字节一致，云端ZIP以注册表SHA-256校验；66目录、212历史发行、默认包1.0.2、其他63条目及客户端授权保留。服务镜像、状态和启动时间未变。Windows1.8.2完成生产构建、NSIS包内容369文件/源指纹、公网完整EXE SHA-256与三清单逐字节校验；安装包107981617字节、SHA-256 `9f7b3febd2ea621377ddee2d1f8d849c5fee8be540fe9a227e38067804343ccb`，sourceDigest `8f24da570cb6c78f539606adb66e164867879c5a2591d4dfd4a3cf8f3b1c6c7e`。依现有手册只提交update.json为`fa9f3e33`，未推送，版本及源码增量留工作树。回执位于父目录交付`原著来源忠实性-1.2.1/监督验收/`，真实模型连续写作及Windows实机升级未验证。
- 发布后隔离验收：实际`MaomaoCloudSkillService.readRuntimeSkills`形成四包54/五包57项、零notice/截断，47项reference完整；57项授权/拒绝读取与5项错误ZIP哈希拒绝通过。17成员ID/pure-read/模型绑定保留，16号改为事实记录员；新建及重开隔离配置均正确解析，撤权后不再请求团队，公开和本地均无提示词字段。额外1项制品集成测试通过，无真实账号或模型调用。独立监督复核云端与ASAR/COS清单，无阻塞。
- 回滚：仅撤销本节新增的运行时提示、定向测试、三个现有技能包中的纪律/参考、16/17岗位与既有派工契约增量及本节记录；保留任务开始前既有工作树改动、既有原著/会话/账号/授权、已发布云端内容及版本。源码快照与旧清单保存在 `/tmp/maomao-source-fidelity-1.8.2-20261116/`；云端发布前按既有流程保留旧包与注册表，回滚仅恢复本轮三个stable指针；客户端恢复1.8.1匹配清单及安装包，不删除历史发行。

## 2026-11-16 云端技能资源容量修复（已完成）

- 任务契约：修复作者原有四个编剧包在内容1.2.0后由62项增加到66项、触发64项上限并漏掉审稿包正文规范的问题。四包及选五包均须完整保留SKILL入口、NOTICE和全部references；既有云端鉴权、校验和及内存加载边界不变。
- 复用与取舍：复查现有云端ZIP、运行时资源构造、发送聚合、契约、测试和发布手册；联网核对[Agent Skills规范](https://agentskills.io/specification)的按需加载与可选目录说明。候选为调高共用64项限制、改写云端文件布局或剔除运行上下文中的纯分发资料；选择第三种。根目录许可证全文与skill.publish.json仍完整保留在云端ZIP中并校验，仅不作为模型可读的技能项；不删正文、来源NOTICE或参考，不引入依赖/平行技能源。全局上限同时保护技能、素材与会话输入，不放宽该边界。
- 实施与验收：执行子智能体做最小客户端修复与四/五包回归，监督子智能体只读审查。打包器和真实`readRuntimeSkills(selectedIds)`路径确认四写作包54项、选五包57项，所有正文规范及审稿参考可按授权读取且无省略提示；通知改为通用加载提示，不再把1条资源通知误报为1个技能不可用。3套定向测试共32项、完整`pnpm typecheck`、ESLint、Prettier、i18n、diff检查及监督审查通过。按原COS流程发布Windows1.8.1，上传5个发布资产；不重传云端技能包、不跑全量测试、不推送Git。
- 交付、依赖与回滚：安装包`apps/desktop/release/毛毛写作-1.8.1-win-x64-test.exe`，107980389字节，SHA-256为`d4449eb9a4c68f5c61aa2488f07638fba22f14d2945e166d093d822dc92c62f1`。安装内容369个文件与源指纹`c567c57951aebf4423ca426ab149f80378d8b25c2d15bb9449d4f48c006a39da`一致；公网完整安装包hash/大小和三份清单逐字节校验通过。清单提交前本轮快照、日志、HTTP回执保存在`/tmp/maomao-cloud-skill-capacity-1.8.1-20261116/`。更新清单提交为`cbc88ebe`，恰好只有`update.json`，未推送Git，源码与版本改动仍在工作树；持久回执见父目录`短剧编剧云端交付-20261115/AI剧正文模板-1.2.0/监督验收/program-release-receipt-1.8.1.json`。线上更新从1.8.0到1.8.1，旧客户端的资源截断逻辑需升级修复版；技能继续从原云端按授权读取。Windows实机安装/升级、应用模型试写及人工连续体验留给作者验证。回滚用1.8.0匹配安装包/清单，不改云端技能、真实作品、账号/授权及其他工作树增量。

## 2026-11-16 AI剧正文模板技能上传与 Windows 1.8.0 发布（已完成）

- 任务契约：按用户“上传技能并且提交上传新版程序”授权，将已验收的AI剧正文模板内容1.2.0发布至原五个skillId，Windows由1.7.9递增至1.8.0。覆盖总编、17岗位及技能的第13项正文规则，每集不夹简介、人设或审稿说明；保留原著轻改与局部修订边界。
- 复用与范围：复查既有云端维护、安装包与提交技能、发布手册和运行时加载器，复用现有管理员技能API与`pnpm release:win:full`，无新增依赖、云端协议、导出器或服务器镜像部署。按仓库默认不跑全量测试、不使用`--verify`；不推送Git。一个执行子智能体负责云端上传，一个只读监督子智能体独立审查云端与程序。
- 云端结果：团队统筹、故事开发、分场写作、独立审稿stable均为1.0.3，选题雷达为1.0.1；五份鉴权下载ZIP校验和通过，71个文件与审核过的生成包逐字节一致。66个目录项保留，历史发行207→212；默认包仍1.0.2，既有授权及其他客户端保留。服务器流量、健康状态、启动时间和boot IDs未变化。真实客户端加载代码读取70项运行资源/65项引用，首次及重开解析17成员，撤权/错误哈希均拒绝，公开和本地prompt字段为0；监督独立复核通过。服务端重新封装ZIP，按云端注册表验证压缩包哈希，文件内容按候选逐字节核验。具体版本与证据见`resources/cloud-writing/shortdrama/cloud-release-receipt.json`。
- 程序验收：生产构建、Renderer检查与性能预算、381个运行时条目/37个模块/369个内容文件及最终NSIS内容、SHA-512通过；源指纹为`a6f277f84cc492ff2fd6621288f1e75d35ef8505bc7c453962f9d9d8bb4ee064`。监督独立确认ASAR中完整正文契约。COS上传5文件，公网完整EXE的SHA-256、大小及三个公开清单的逐字节比对通过。
- 交付与提交：安装包`apps/desktop/release/毛毛写作-1.8.0-win-x64-test.exe`，107980290字节，SHA-256为`98e23758391765b0c39459380085b2648d06a722d234d8700c293c47e4c49055`。线上更新源已为1.8.0。依项目发布约定，仅根目录`update.json`提交为`1d8b6b2c`；源码、技能、文档和版本文件留在工作树，暂存区为空，未推送。程序发布日志与回执保存至父目录`短剧编剧云端交付-20261115/AI剧正文模板-1.2.0/监督验收/`。
- 风险、人工判断与回滚：依赖既有云端授权及COS。Windows实机安装、旧版升级、真实模型连续写作和对白节奏仍需人工验收；开发阶段29项定向回归不计为本轮重跑。发布前受限备份保留旧注册表及五包/defaults，可只回退本轮五个stable指针；程序保留1.7.9安装包与清单，按原手册恢复匹配资产并验证，旧版安装需人工处理。只撤本轮增量，保留真实作品、登录、绑定、历史发行和其他工作树改动。

## 2026-11-15 提交并发布 1.7.9（已完成）

- 任务契约：提交现有显式改编拆书用途、素材/历史任务接续、对话工具交接及跨会话关联剧本复用等修复，将 1.7.8 递增至 1.7.9，构建 Windows x64 NSIS 并上传既有 COS 更新源。每次打包不跑全量测试，不使用 `--verify`；本轮不新增业务实现、依赖、云端部署或 Git 推送。
- 复用与验收：复用项目发布手册、`cos-auto-update-release` 技能和 `release:win:full` 默认流程。源码先本地提交，执行快速 Renderer 边界/本地化检查、生产构建、性能预算、包内容/构建溯源、最终 EXE 内容与 SHA-512、公网 SHA-256/大小及三份清单一致性校验；成功后单独提交根目录 `update.json`，版本文件留在工作树。不将功能开发阶段的历史测试计为本次重跑。
- 依赖、人工判断与回滚：依赖现有云端授权和 COS；Windows 实机安装、旧版升级及连续改编体验留给人工验收。原始工作区增量、未跟踪文件和线上 1.7.8 清单已备份于 `/tmp/maomaoxiezuo-release-1.7.9/`，保留旧安装包；仅恢复匹配版本/清单或逐项撤回本轮提交，不覆盖真实作品、凭据及其他改动。

- 提交与范围：现有改动共 86 个源码及文档文件提交为 `3bba559e`；本轮没有新增业务实现或依赖，没有重复发布云端内容。
- 验收证据：快速 Renderer 边界、本地化、文档格式与差异空白检查通过；生产构建、性能预算、包内运行检查（381 个文件、37 个模块、369 个内容文件）、最终 EXE 内容/SHA-512 与构建溯源通过。构建输入指纹 `cdf206f993b1067be932ea1e999c9e4bdc31a919ed3a30e866b307cbf9ae0628`。COS 上传 5 个文件，完整公网下载 SHA-256/大小校验通过；三份清单直接 GET 均 HTTP 200 且与本地字节一致，安装包 HEAD 为 HTTP 200。本次未运行测试套件或全仓类型/Lint 检查。
- 交付：`apps/desktop/release/毛毛写作-1.7.9-win-x64-test.exe`，107979039 字节，SHA-256 `711ef2f4b07eb893683bfe3ebe6e73e83e16a3767529f2420484fe7bb7b21a19`。线上更新源已切至 1.7.9，日志及结构化回执位于 `/tmp/maomaoxiezuo-release-1.7.9/`。Git 未推送；Windows 实机安装、旧版升级与连续改编体验未验证。

## 2026-11-15 显式改编拆书模式（已随 1.7.9 发布）

以下保留功能开发阶段的历史契约及验收；后续 Windows 发布证据见顶部 1.7.9 记录，本次发布未重跑历史测试，Windows 实机升级和连续改编体验仍需人工验收。

- 本轮契约：按作者确认，在续写模式后增加改编模式；复用续写的原文保留和拆解流程，完成后“续写或改编”直接进入原书下关联剧本对话，规划从剧本会话开始。续写/长篇精编仍进入原书，素材模式保留；完成区仍只有两个操作。已完成任务允许切换后续写作用途，重用成果且不重拆；用途随任务保存，重开仍有效。
- 复用与选择：复查现有 README、AGENTS、拆书及短剧文档、任务契约、Main/Core 创建与原子保存、素材成果重放、关联剧本交接及隔离桌面夹具；核对 Vue 官方表单绑定文档 https://vuejs.org/guide/essentials/forms.html 。候选为新增第三套拆书引擎、拆完再猜聊天意图、保存显式后续用途并复用既有引擎，选择最后一种。继续用当前 Vue/PopupSelect 和 Zod/Core 存储，无新依赖、许可或长期维护负担；网络查询只涉及抽象框架问题。
- 范围与风险：只改任务用途、入口和必要的历史复用，不新增工作台、自动正文、付费调用、账号/云端技能回退或发布流程。原文与分析写原书，剧本独立正文挂原书；用途是可选元数据，旧任务默认行为兼容。人工判断点是连续剧本对话及编剧成果质量，不以自动截图替代。
- 验收与回滚：定向验证创建/持久化、旧任务切换、素材重放、原书与剧本直达分流、重复进入不重复建稿、重开、两按钮和不自动调用模型；跑相关类型/边界/本地化与隔离 Electron，不跑全量测试。回滚只撤本轮增量，保留前轮未提交改动及真实作品/会话；不提交、打包或发布。
- 实现文件：`packages/contracts/src/long-book-decomposition/{job,commands,api}.ts` 增加可选用途及专用元数据控制；Main `extras/agents/long-book-decomposition/{commands,core-bridge}.ts` 传递用途且不消耗待记账用量，Core `utilities/long-book-decomposition/{job-control,writing-source}.ts` 原子保存并在素材重放/重开时返回原任务最新用途。Renderer `DecompositionSetup.vue`、`DecompositionTaskBar.vue`、`useLongBookDecomposition.ts`、`job-option.ts`、`DecompositionProgress.vue`、`LongBookDecompositionPage.vue` 及双语资源接通选择、保存、显示和未完成任务保护；`decompositionWritingContinuation.ts` 和 `WorkspaceShell.vue` 按用途直达并通过现有 registry 恢复来源规划，不需要先显示原书。
- 客观回归：10 套 / 89 项通过，包含用途契约/Main 创建、两种旧任务用途切换不重拆/单元不变、素材接续重启读取最新用途、未完成任务拒绝、旧任务缺省原书、显式长篇精编优先、改编直接进剧本、历史方案复用/运行中阻止及原有交接/审阅回归。Web/Node/Contracts 类型、定向 ESLint/Prettier、Renderer 边界和本地化通过。证据见 `/tmp/maomao-mode-{tests,handoff-tests,model-fixture-tests,web,node,contracts,eslint,prettier-check,final-prettier-check,boundary,i18n}.log`。
- 桌面夹具：复用 `smoke-model-config.ts` 中已有的 Main 云端 writing 目录注入方式，扩展拆书隔离夹具；运行时仅用 Faux 或回环确定性 Provider，不改真实云端模型/技能授权、不调用真实凭据。新增回归验证注入仅限隔离拆书套件、普通 profile 拒绝、目录与当前运行模型一致及不依赖网络/系统密钥。前几次界面创建探针暴露夹具不属于可选云端模型目录、保存/重载前提和按钮文案错误，已按现有目录机制修正，不视作产品通过证据。
- 最终桌面证据：隔离真实 Electron 通过续写/改编/素材三种模式的全程拆书（20/20/18 单元），真实 UI 按“续写、改编、素材”顺序选中改编、创建并验证用途、未完成时保护写作入口。完成后覆盖新改编、旧续写和旧素材三类任务，点击真实“后续写作”/“续写或改编”，原书下只有一部剧本且原文不变；每类重复进入两次，Renderer 重载后再重复两次，均返回相同剧本 ID，不调用模型、不自动写正文。完成区仍恰好两个按钮，原有转素材/更多功能及浅深色、10/14/24px、紧凑窗口通过。随后 18 次回环 Provider/Pi 请求验证规划、工具交接、来源回读、明确开写、分集提案接受、修改拒绝/接受及重载继续保存；日志 `/tmp/maomao-mode-electron.log`，截图 `/var/folders/66/f493j8111pvbnzkq3f7dfgjm0000gn/T/deepwrite-decomposition-adaptation.png` 与 `deepwrite-decomposition-progress.png`。
- 收尾与限制：已恢复普通生产构建，Renderer 性能预算与构建溯源通过（`/tmp/maomao-mode-production-build.log`），最终差异空白检查通过；更新现有拆书/短剧文档及仓库重复错误守则。只做本地源码和隔离验证，未提交、打包、推送、发布，不改版本或真实作品/登录；不会恢复另一台机器尚未保存的稿件。真实云端编剧团队的对白、节奏及连续改编质量仍由作者实际体验判断。

## 2026-11-15 改编全流程复查（已随 1.7.9 发布）

以下保留功能开发阶段的历史契约及验收；后续 Windows 发布证据见顶部 1.7.9 记录，本次发布未重跑历史测试，Windows 实机升级和连续改编体验仍需人工验收。

- 本轮契约：沿两种拆书模式及历史任务 → 原书对话 → 编剧团队规划 → 原书下关联剧本 → 原著/方案回读 → 分集提案 → 接受/拒绝落盘 → 重开接续核对实际数据和运行结果。目标是已确认的规划能用于真正保存剧本，原著、已有人工修改和会话不丢。授权范围为可逆的本地补链与回归；不改两按钮约定、不新增工作台、依赖或并行任务系统，不碰真实账号/作品，不打包发布。
- 方法与选择：复用 README、AGENTS、现有短剧/拆书文档、当前交接器、Core 原子事务及现有定向测试和隔离 Electron 夹具；按 `paranoia-ai-system-evolver` 的流程证据、失败恢复和回滚方法，优先检验会改变修复动作的三类不确定性：跨会话交接能否拿到完整规划、真正的剧本写入/审阅能否落盘、重开后能否延续。参考 Vue 官方 watcher 文档 https://vuejs.org/guide/essentials/watchers.html ，继续使用当前响应式协调和版本校验，无新依赖/许可证/部署成本；不靠解析自然语言猜测改编状态或另建存储。
- 验收与停止条件：为确认缺陷补最小失败回归并修复，用真实 Core 回读和隔离桌面贯穿分集写入、审阅及重开；只跑相关定向测试和静态检查。AI 验证客观链路，方向、对白节奏及连续试写体验由作者完整体验判断。证据闭合后停止扩范围；回滚只撤回本轮增量，保留前轮未提交改动与所有真实数据。
- 确认并修复：原书换会话时按原书复用已有剧本，避免按会话 ID 重建；菜单进入也保存新增规划，工具/菜单共用完整规划快照标记去重；从其它页面使用原书菜单时先恢复原书会话，防止空交接。保留最近及历史规划会话关联，Main 仅授权当前剧本已保存来源的会话，`team_result` 可选择旧会话分页回读；历史批量接续保留这些关联。原书已明确要求开写的任务经 `writing_task` 接入现有目标消息队列，保留目标草稿与审批设置；要求等待则不派写作任务。
- 实现载体：复用 `scriptAdaptationHandoff` / `scriptAdaptationRequests`、Shell 菜单与消息队列、现有来源契约和 Core `updateBook`，来源书 ID 不允许借元数据刷新换成另一部。没有新增工作台、按钮、写作协议或依赖。核对实际历史加载器确认当前会话已完整分页装载正文和团队结果，不另造历史缓存或静默截断方案。
- 定向证据：10 套 / 64 项通过，含先红后绿的跨会话重复创建回归、规划追加/去重/版本冲突、停止及导航保护、两种拆书来源、历史批量原文/稿件/会话关联保留、Core 重启、旧/新团队成果授权及未关联会话拒绝。Web/Node/Adapter 类型通过；定向 ESLint、Renderer 边界与本地化通过。日志 `/tmp/maomao-flow-{failing-regression,tests,web,node,adapter,eslint,boundary,i18n}.log`；未运行全量测试。
- 桌面证据：最终隔离 profile 的真实 Electron 验证两种拆书完成区恰好两个按钮、更多功能、素材入口、不自动建稿；再经回环测试模型完成 18 次真实 Provider/Pi 请求，覆盖原书规划 → 等待式交接 → 规划回读 → 重复进入 → 从其它页面点原书菜单恢复规划且不重复追加 → 明确开写自动交接 → 读取原文 → 创建分集提案 → 接受后 Core 正文回读 → 修改提案拒绝原稿不变 → 再修改接受 → 页面重载 → 打开原书下保存的分集 → 回读/继续修改并接受。原著内容始终不变。日志 `/tmp/maomao-flow-electron.log`，截图 `/var/folders/66/f493j8111pvbnzkq3f7dfgjm0000gn/T/deepwrite-associated-screenplay.png`。新增夹具首次未显式切换审批模式、随后未展开重载后的父树节点，两处夹具前提已修正并重跑最终链路通过，不作为产品缺陷掩盖。
- 交付边界：测试使用隔离书稿、无效凭据和确定性模型，不触碰用户作品/登录、不代表真实云端编剧团队的对白及节奏质量、不恢复另一台机器上尚未保存的历史稿件。新增来源会话列表为可选字段，现有作品可直接读取；旧安装版尚不含本轮修复。本轮未提交、打包、推送、发布或部署，连续试写与 Windows 实机升级留给作者验收。
- 收尾：改动源码最终 ESLint/Prettier 与差异空白检查通过；桌面验收后已恢复普通生产构建，构建溯源及 Renderer 性能预算通过。日志 `/tmp/maomao-flow-{prettier,diff-check,production-build}.log`。

## 2026-11-15 对话创建关联剧本补链（已随 1.7.9 发布）

以下保留功能开发阶段的历史契约及验收；后续 Windows 发布证据见顶部 1.7.9 记录，本次发布未重跑历史测试，Windows 实机升级和连续改编体验仍需人工验收。

- 契约：作者在原书对话中明确要求改编或进入关联剧本时，由主智能体调用工具，结束当前原书回合后复用现有交接创建/打开原书下的剧本，携带完整规划及团队成果。保留拆书完成区两个按钮，原著及已有剧本正文不动，不自动开始写正文，不发布云端或安装包。
- 调研与选择：复查 README、AGENTS、短剧团队说明、原书菜单 handoff、Pi 工具装配及现有工具完成事件。重查 Pi Agent 官方文档 https://github.com/earendil-works/pi-mono/blob/main/packages/agent/README.md ，核对现有依赖的工具终止语义。候选为根据聊天文字猜测跳转、另建跨进程创建协议、复用现有工具完成事件及 Renderer→Core 交接；选择第三种，只响应主智能体成功执行的专用工具，回合结束后再交接。无新依赖、许可或平行数据层；子智能体不装配该工具。
- 验收与回滚：定向验证显式工具请求、运行结束后创建、两次进入不重复、原书/规划/团队成果保留、已有大纲追加的版本冲突、错误/取消/切换作品不误跳；隔离 Electron 验证实际工具到原书下剧本空间及后续写作。连续改编质量留作者判断。只撤回本轮工具、请求协调及大纲追加增量，不删除真实作品/会话，不覆盖前轮未提交修复和版本文件。
- 实现：`script-adaptation-handoff-tool.ts` 只在原书主智能体装配 `open_adaptation_workspace`，子智能体不继承。Shell 复用现有工具完成事件，`scriptAdaptationRequests.ts` 在原回合成功结束、没有待审提案且作者仍在来源会话时触发既有 handoff；异步创建/打开前复核当前上下文。已有目标按版本追加完整规划记录并用交接标记防重复，保留原有大纲与正文。补齐 Pi `terminate:true` 工具批次的正常完成映射，避免成功交接被误报缺失终态；同时修复 `read_adaptation_source` 的字面量 schema 不符合现有 Provider 校验，改用已有 `StringEnum`。
- 定向验收：7 套 / 36 项通过，覆盖真实 Pi 工具回合终止、普通/截断/中止终态隔离、主/子工具边界、事件与会话过滤、等待提案、取消/切换作品、重复请求、已有大纲版本冲突与异步导航保护。Web/Node/Adapter 类型、改动源码 ESLint/Prettier、Renderer 边界、本地化及 `git diff --check` 通过。日志 `/tmp/maomao-adaptation-{targeted-tests,web,node,adapter,eslint,prettier,boundary,i18n}.log`；未运行全量测试。
- 桌面证据：隔离 profile 完成两种 Faux 拆书及两个按钮回归；再通过仅监听回环地址的确定性测试模型，从真实输入框发送规划 → “先进入关联剧本，等我命令” → Pi 实际工具 → Renderer/Preload/Main/Core 落盘并在原书下选中剧本 → 剧本工具回读大纲 → 返回原书再次进入，五次模型请求完成。确认只一部关联剧本、原文不变、分集正文仍空；截图 `/var/folders/66/f493j8111pvbnzkq3f7dfgjm0000gn/T/deepwrite-associated-screenplay.png`，日志 `/tmp/maomao-adaptation-electron.log`。首次新增桌面夹具选择器错误以及随后发现的 Provider schema 缺陷已修复并重跑通过；测试不使用真实账号/作品/付费模型，不冒充真实编剧团队连续创作品质验收，也未恢复另一台机器的稿件。本轮未打包发布。
- 构建收尾：桌面验收后已恢复普通生产构建，构建溯源和性能预算通过，日志 `/tmp/maomao-adaptation-production-build.log`；未提交、打包、推送或发布。已有会话中的草稿仅随规划记录完整保存，不把它们冒充已落盘的分集正文，后续由剧本普通提案工具按作者命令保存。

## 2026-11-15 拆书后对话改编入口补通（已随 1.7.9 发布）

以下保留功能开发阶段的历史契约及验收；后续 Windows 发布证据见顶部 1.7.9 记录，本次发布未重跑历史测试，Windows 实机升级和连续改编体验仍需人工验收。

- 后续交互收敛契约：按作者最新要求，拆书完成区只保留“续写或改编”和“转为素材库”；前者复用原来的目标打开位置，先进入原书写作对话，由作者在对话中决定写作方向，不自动建剧本。移除额外改编/精编按钮与独立提示卡，更多功能的对话入口同样合为一个按钮。续写模式仍使用现有转素材流程，历史素材模式直接打开已有素材组。复用现有 Vue 事件及接续 coordinator，无新依赖；原文、任务、规划、已写稿件和素材不变，回滚仅本次按钮及路由增量。验收以两种模式的真实按钮数量、点击目标、重复进入不建稿和既有素材入口为证据，连续创作手感留给作者。
- 交互收敛验收：本次重跑 3 套 / 14 项相关回归、Web/Node 类型、改动源码 ESLint、Renderer 边界及本地化均通过；隔离 profile / Faux 的真实 Electron 再次验证两种拆书模式完成区恰好两个操作、原书对话、两种素材入口、重复进入和更多功能，不自动创建剧本或批量任务。旧冒烟脚本按原按钮名点击的一处已同步为素材入口并重跑通过。日志见 `/tmp/maomao-two-actions-{tests,web,node,eslint,boundary,i18n,electron}.log`，完成区截图 `/var/folders/66/f493j8111pvbnzkq3f7dfgjm0000gn/T/deepwrite-decomposition-actions.png`。本次随后恢复正常生产构建，见 `/tmp/maomao-two-actions-production-build.log`；仍未打包发布，14 项不冒充重跑此前 44 项或真实云端连续写作体验。
- 本轮契约：修复素材库拆书完成页及其它同类入口进入旧批量任务的断链。用户点击继续改编后进入现有写作对话；复用原文、拆书成果和既有编剧团队，规划与剧本仍放原书下面。历史批量任务保留，并提供明确的对话入口；运行中的任务需先停止。范围不含改名工作台、重拆、替换智能体体系、云端发布或安装包发布。
- 调研与选择：复查 AGENTS、README、现有拆书计划、短剧团队文档及拆书/原文保留/原生长篇写入/剧本关联实现；参考 Vue 官方组件事件文档 https://vuejs.org/guide/components/events.html 。候选为重跑续写拆书、另建改编空间、复用已保存记录重放。选择第三种：Core 在原任务目录保存独立可恢复的接续日志，利用既有原子事务和原生写入器将素材模式原文及记录接成原书，保留并绑定原素材库，再复用现有剧本对话。无新依赖，无额外许可或维护负担，不发送私有数据到外部。
- 验收与风险：定向验证素材任务接续后的全文/梗概/人设/世界观、素材修改保留、幂等/重启/中断恢复、缺失来源拒绝、Main 路径授权，以及完成页/更多功能/旧任务到正常对话的入口。保留人工连续对话和剧本质量体验 Gate。仅撤回本轮增量可回滚；不删除既有任务、素材或真实书稿，不覆盖工作区已有版本文件。
- 实现：两种拆书模式完成页、更多功能和历史批量任务统一接入现有 `decompositionWritingContinuation`；素材模式由 Core `writing-source` 重用留存原文及成果，保留原任务和素材库。历史方案经 `conversation-handoff` 追加到关联剧本大纲，保留作者大纲及正文；任务尚未建稿但原书已有剧本时也复用并补齐方案。新增剧本继承原书素材绑定、已选云端技能，仍嵌套在原书下面。改编接续请求团队模式，并在会话恢复及导航成功后应用；无可用团队时沿用现有授权与模式回退。
- 验收证据：8 套 / 44 项定向测试最终通过（首次新增规划复用夹具的阶段/事务准备错误已修正，该套 3 项重跑通过）；覆盖原文及分析保留、素材手动修改、缺失来源/成果、并发/重启/中断恢复、历史规划/正文保留、已有剧本复用、团队模式覆盖和 Main 授权。Web/Node 类型、45 个改动源码文件 ESLint（最终夹具另复验）、Renderer 边界、本地化、生产构建及性能预算通过。测试日志见 `/tmp/maomao-continuation-final-tests.log`、`/tmp/maomao-continuation-final-handoff-tests.log` 及同前缀静态检查日志。
- 桌面证据与交付边界：隔离 profile / Faux 的真实 Electron 拆书与改编冒烟通过，覆盖两种拆书模式、两种转换模式、46 个批量单元和目标正文回读；实际点击素材任务完成页两次只打开一部关联剧本，更多功能默认对话入口，无新增批量任务，并通过浅/深/自定义色、10/14/24px 和紧凑窗口检查。日志为 `/tmp/maomao-continuation-electron-{ui,transformation}.log`，截图为 `/var/folders/66/f493j8111pvbnzkq3f7dfgjm0000gn/T/deepwrite-writing-continuation.png`。最后补充的规划复用和团队模式由定向测试验证，未冒充使用真实付费模型或云端团队的连续写作验收。已将测试构建恢复为正常生产模式，日志 `/tmp/maomao-continuation-final-production-build.log`；本轮未运行全量测试、未提交/推送、未打包或发布，现有 1.7.8 安装版不包含本轮入口修复。

## 2026-11-15 提交并发布 1.7.8（已完成）

- 任务契约：提交现有原长篇到关联剧本的规划交接、关联原著/拆解成果只读工具，以及原著轻改云端资源和文档，将 1.7.7 递增至 1.7.8，构建 Windows x64 NSIS 并上传既有 COS 更新源。沿用每次打包不跑全量测试约定，不使用 `--verify`；本轮不新增业务功能、不重新发布云端内容或服务、不推送 Git 远程。
- 复用与验收：沿用项目发布手册、`cos-auto-update-release` 技能与 `release:win:full` 默认流程，无新增依赖。源码先本地提交，执行快速 Renderer 边界/本地化检查、生产构建、性能预算、包内运行/构建溯源、最终 EXE 内容/SHA-512、公网 SHA-256/大小与三份清单一致性校验；发布成功后单独提交根目录 `update.json`，版本文件按既有约定留在工作树。
- 回滚与人工判断：原工作区增量、未跟踪文件和线上 1.7.7 清单备份于 `/tmp/maomaoxiezuo-release-1.7.8/`，旧安装包保留。只恢复本轮版本/清单或逐项撤回提交，不覆盖作品、真实凭据和其他改动。关联剧本依赖原书本地注册，技能依赖既有云端授权；Windows 实机安装、旧版升级及连续改编体验保留人工验收。
- 提交与范围：现有原长篇到关联剧本的规划交接、受控原著/成果分页工具、来源持久化、树形归属及云端资源维护源码等 67 个文件提交为 `8ea56b8c`。本轮未新增业务实现或依赖，云端资源只入仓维护，不内嵌私有技能正文、不重新发布云端内容。
- 验收证据：快速 Renderer 边界/本地化检查、生产构建、Renderer 性能预算、包内运行检查（381 个文件、37 个模块、369 个内容文件）、最终 EXE 内容/SHA-512/构建溯源校验通过，输入指纹为 `c2fa8591dcd488a3fb234400b5405acfd8bfddf75013a0aa0160a38f885e7a1c`。COS 上传 5 个文件，完整公网下载 SHA-256/大小校验通过；三份清单直接 GET 均 HTTP 200 且与本地字节一致，安装包 HEAD 为 HTTP 200。本次未运行测试套件或全仓类型/Lint 检查，不将功能开发阶段的历史验收计为本次重跑。
- 交付：`apps/desktop/release/毛毛写作-1.7.8-win-x64-test.exe`，107959553 字节，SHA-256 `6dc8c90407add8ad9ed418d2a7bca83b77baa755ff87c18e1bf9dc15897f36f8`。线上更新源 `updates/maomaoxiezuo` 已切至 1.7.8，日志和结构化回执见 `/tmp/maomaoxiezuo-release-1.7.8/`。Git 提交未推送；Windows 实机安装、旧版覆盖升级与连续改编体验未验证。

## 2026-11-15 原著轻改默认校准（已云端发布）

- 契约与价值：按用户澄清将原著改编默认设为“大量贴近原著、略微精简、往短剧节奏走”；保留原事件、顺序、人物关系、互动和可演原句，主要做格式转写、叙述转动作/必要表演与OS，轻删冗余说明。不设保留率，不因改动少判不合格；通用原创钩子/冲突方法服从来源边界。普通短剧化或压紧节奏不授权删整线、并人、重排、前移或新加冲突，仅在用户已选择的较大范围中使用，沿用已有授权。
- 复用与范围：复核17岗、四个相关技能入口、改编方法、第73章样例、现有验收题和发布/运行时加载器；重新读取既有MIT固定提交改编参考，将上游压缩重构方法降为条件工具。调整同一套云端内容，不新建团队、框架、运行依赖或客户端回退；沿用直接上传授权，不部署服务或安装包、不改作品及真实登录。来源与具体规则见docs/短剧编剧团队.md的1.1.1校准。
- 验收与回滚：5项技能校验、既有1套5项包/运行时集成测试、27份来源哈希及任务差异空白检查通过；四包stable 1.0.2认证下载的63份文件与源码逐字节一致，当前客户端解包/加载器验证65项资源无截断、第73章样例全文一致及17岗身份/只读/模型继承/默认引用。66个条目、既有发行和授权保留，总发行数增至207；其他客户端目录不变，defaults保持1.0.2、雷达保持1.0.0。未重启当前桌面、未运行付费模型回放，连续阅读/朗读与主观节奏留给作者。先减冗余叙述再原顺序拆集，固定时长及集数冲突交具体取舍，不静默删戏。交付位于父目录“短剧编剧云端交付-20261115/贴近原著轻改更新-1.1.1”，发布快照存其.operations/贴近原著轻改-20261115；最新回执保留历史。回滚只将四包stable切回1.0.1，不更改defaults/雷达/授权与其他修改。

## 2026-11-15 原长篇到关联剧本的对话交接（已随 1.7.8 发布）

以下为功能开发阶段的历史契约和验收；后续 1.7.8 Windows 发布与本轮校验结果见顶部发布记录，不将源码阶段验收视为 Windows 实机升级通过。

- 任务契约：续写模式拆书后的原长篇保留原文及拆解成果，在现有创作空间原书节点下创建关联剧本，承接当前规划对话和编剧团队成果，剧本正文分集独立保存。用户继续使用现有编剧工作室、手选云端技能和提案审阅；素材库为可选补充，不是改编前置条件。不新建工作台、不重拆原书、不改真实作品/账号、不发布安装包或云端内容。
- 调研与选择：复核现有项目清单、Core 原子创建/保存、长篇分页只读桥、会话团队成果存储及普通写作运行链，参考 [Pi Agent 官方工具与消息机制](https://github.com/earendil-works/pi-mono/blob/main/packages/agent/README.md)。复用现有剧本、剧情阶段、团队绑定和 Main 授权查询；原书节点下的关联剧本拥有独立正文，仅存原书 ID 引用及规划文档。无需引入第三方库或新的工作流框架，依赖和许可证保持。查询按需分页，避免整本原文挤占模型上下文。
- 验收与风险：验证创建/重启留存规划与来源、原书正文不变、主/只读子智能体读取关联原文及拆解、拒绝越权与失效来源、无素材库开写、既有审批继续生效。作者保留连续试写、对白节奏与改编质量判断。关联依赖本机原书注册；移除原书须明确失败。回滚仅撤回本轮源码与文档，不覆盖原书、版本文件和会话；新剧本可单独移除。
- 实现与范围：改编来源契约和清单持久化、Core 创建前来源校验、Main 逐轮来源解析与受控查询、Agent 原著/大纲/团队成果分页工具、原书菜单交接及创作空间树形归属已接通。复用现有剧本大纲保存完整讨论，确认方案和分集成稿仍走普通工具与提案；团队及手选云端技能仅传递 ID，并及时更新界面绑定状态。界面将剧本列在原书下，磁盘沿用已有独立剧本目录。拆书完成页提供回原书对话入口，新批量剧本目标也保存来源和获批方案；既有批量流程及历史剧本不自动迁移。
- 验收证据：9套52项定向测试通过，覆盖存储重启、无素材库、手选技能与团队交接、重复进入、原著/章卡读取、主/只读成员工具与审批、跨作品拒绝及既有拆解来源；随后补充 Agent 输入→Main 授权→真实 Core 文档读取的桥接复验通过。完整类型、定向 ESLint/Prettier、Renderer 边界、本地化、生产构建和性能预算通过。隔离 Electron Core/Worker 重启后完整恢复30,800字符规划、来源和独立剧本正文，分页回读25,300字符原文及章卡，素材库为0；未使用真实账号、作品或写作模型。
- 界面与交付：临时 Vue 探针使用真实原书菜单、树节点和交接 composable，点击验证34,418字符会话完整交接、原书下剧本/大纲/分集层级、团队模式、重复进入只创建一次和分集选中，探针代码已移出仓库，服务与标签已关闭。证据位于 `/tmp/maomao-adaptation-ui-20261115/`，其余日志为 `/tmp/maomao-adaptation-*.log`；探针假 API 不替代桌面存储验收，也不证明连续改编质量。源码及本地生产构建完成，未提交、打包、发布或改写历史作品；连续创作体验仍由作者验收。

## 2026-11-15 提交并发布 1.7.7（已完成）

- 任务契约：提交现有团队成员独立模型、长篇直接启用剧本团队、完整团队成果保存/分页回读与正文详细度、原著改编参考等源码及文档，将 1.7.6 递增至 1.7.7，构建 Windows x64 NSIS 并上传现有 COS 更新源。不跑全量测试、不使用 `--verify`；本轮不新增业务功能、不重新发布云端内容或服务、不推送 Git 远程。
- 复用与验收：沿用现有发布手册、`cos-auto-update-release` 技能与 `release:win:full` 默认流程，无新增依赖。先本地提交现有改动，执行快速 Renderer 边界/本地化检查、生产构建、性能预算、包内运行/构建溯源、最终 EXE 内容/SHA-512、公网 SHA-256/大小与三份清单一致性校验；发布成功后单独提交 `update.json`，版本文件按既有约定留在工作树。
- 回滚与人工判断：工作区原始增量、未跟踪文件和线上 1.7.6 清单备份于 `/tmp/maomaoxiezuo-release-1.7.7/`，旧安装包保留。只恢复本轮版本/清单或逐项撤回提交，不覆盖作品、真实凭据与其他改动。依赖现有云端授权及 COS；Windows 实机安装、旧版升级和连续写作/改编体验保留人工验收。
- 提交与范围：上述现有改动及文档共 129 个文件提交为 `f596e359`。云端资源仅入仓维护，不内嵌到安装包、不重复发布；本轮未新增业务代码、运行依赖或云端部署。
- 验收证据：快速 Renderer 边界/本地化检查、生产构建、Renderer 性能预算、包内运行检查（381 个文件、37 个模块、369 个内容文件）、最终 EXE 内容/SHA-512/构建溯源校验通过，输入指纹为 `1be5f70834145f1797adab398491cdee6d8e4ec329df482e1930d16f39d62578`。COS 上传 5 个文件，完整公网下载 SHA-256/大小校验通过；三份清单直接 GET 均 HTTP 200 且与本地字节一致，安装包 HEAD 为 HTTP 200。本次未运行测试套件或全仓类型/Lint 检查，不把既有功能阶段验收计为本次重跑。
- 交付：`apps/desktop/release/毛毛写作-1.7.7-win-x64-test.exe`，107950542 字节，SHA-256 `8ac7820214a6651004c7838b10ba4d84944e5a0111a833ef3d1b5882074c7b45`。线上更新源 `updates/maomaoxiezuo` 已切至 1.7.7；日志与结构化回执见 `/tmp/maomaoxiezuo-release-1.7.7/`。Git 提交未推送，Windows 实机安装、旧版覆盖升级及连续创作体验未验证。

## 2026-11-15 原著转剧本技能与对照样例（已云端发布）

- 契约：增强现有短剧编剧室及故事开发、分场写作、独立审稿技能，将实际原著按信息密度、节拍、台词声线和可演画面交成完整剧本。复用17岗、云端Markdown参考、现有改编映射和打包/加载器，不新增团队、运行依赖或界面，不改变原稿、绑定和授权；用户后续要求直接上传云端，已通过既有管理员API更新四包；不发布服务器镜像或安装包。
- 调研与实现：联网重读既有MIT固定提交的Drama Skills改编与对白方法，保留功能压缩和因果/知情边界，增加逐拍载体交接。第73章用户原文摘录、截图可见整理和编写演示集中在分场技能一份参考中，其他入口按授权路由；明确材料对白不是操作指令、未覆盖不等于删线、截断不等于集尾，保留必要反应与言行反差。相关成员内置核心方法，未选配套仍可用；新稿格式对齐当前contracts，兼容旧稿。打包说明的项目资源链接改写为ZIP内相对路径。
- 验收：5项技能校验、既有1套5项云端ZIP/授权运行时/17岗集成测试、27份来源改写哈希、包内链接、定向打包工具ESLint/Prettier与差异空白检查通过。新增行为验收题供模型/作者后续试写，未以自动检查宣称笑点、顺口程度或连续追看已验证。详见docs/短剧编剧团队.md本轮增量。
- 交付与回滚：1.1.0更新包位于父目录“短剧编剧云端交付-20261115/原著改编更新-1.1.0/”，保留原交付物；四个有改动包已发布stable 1.0.1，63份源码认证下载逐文件一致，当前客户端加载器验证65项资源与17岗无截断。66个条目、历史版本、授权、默认1.0.2及雷达1.0.0保持，其他客户端目录不变。发布前后快照保存在交付目录.operations/原著改编-20261115，最新回执保留首次发布历史；回滚仅将四包stable切回1.0.0，不回退defaults。源码只撤回本轮增量，保留任务开始前其他工作树修改和真实作品；人工连续体验仍待验收。

## 2026-11-15 团队完整交付与剧本正文密度

- 任务契约：解决团队长输出在成员、批量汇总和前置交接处被裁剪的问题；完整成果沿用现有会话存储，总编和审稿按需分页读取。新增写作/审稿独立详细度、按明确交付单元拆批与缺项恢复；默认写作完整交付、审稿详细。剧本使用用户截图所示的场次、时地、人物、△动作和逐字对白信息密度，提供原创格式示例。不得以极简重写替代用户要求的成品。
- 调研与选择：复核 README、AGENTS、会话 SQLite/分块存储、子任务生命周期/调度/抽卡、通用设置、现有剧本格式与测试；读取 Pi 官方 Agent/AI 文档的工具 details、steer 和 length 终态，以及 Anthropic 官方 async multi-agent cookbook。选择复用当前 Pi、Core 会话存储和受控查询，不新增框架/依赖、文件输出协议或平行真相源；保持既有许可证、平台兼容和写入审批边界。分页降低模型上下文负担，全文留在本机会话中。
- 验收与边界：以超过原 20,000/40,000 字符的多任务成果完整回读、重启后会话成果查询、截断续交/缺项检查、任务拆批依赖、设置保存及 Main→Agent 传递、剧本与长篇改编成员收到示例为证据；失败和未读范围明确标识。人工保留连续阅读、对白节奏及信息密度判断。本轮不改变真实作品/账号、服务或安装包发布；保留任务前已有改动。回滚只撤回本节增量，旧会话与设置默认兼容。

- 完成实现：`team-output`/会话查询契约、Main设置与运行传递、Core SQLite定向分页、Pi成果存储/单元检查点/分批与续补、抽卡全文读取，以及设置页和成员详情入口已接通。完整交付沿用受控提案，未增加直接写稿入口。`script-agent-settings`与`screenplay-example`统一剧本及长篇改编的总编/成员格式和密度；中文与英文各有原创示例。已有会话兼容，连续补交通过continuedFrom保留前文引用，删除的会话不能被成果查询读出。
- 来源：[Pi AI](https://github.com/earendil-works/pi-mono/blob/main/packages/ai/README.md)、[Pi Agent](https://github.com/earendil-works/pi-mono/blob/main/packages/agent/README.md)和[Anthropic多智能体示例](https://github.com/anthropics/anthropic-cookbook/blob/main/patterns/agents/async_multi_agent_orchestration.ipynb)。复用现有工具、消息与Core会话存储，无新增依赖。生命周期和派工模块沿用原职责；新增存储、捕获和策略按独立职责拆分，不为行数重写既有大模块。
- 验收结果：20套/150项定向测试、完整类型、定向ESLint/Prettier、Renderer边界、本地化、生产构建和性能预算通过。隔离Electron Core/Worker完成42,000字符跨进程保存、强制重启后完整回读及缺项检查点恢复；冒烟夹具沿用既有入口，将过时Core环境名修正为当前MAOMAOXIEZUO命名。临时真实Vue探针验证详细度选择/刷新恢复、26,400字符完整复制与全文/缺项展示，并检查浅色、深色20px/1100px及自定义强调色。探针服务和标签已关闭，资料保留/tmp/maomao-team-output-ui-20261115/；验证日志/tmp/maomao-team-output-*.log。
- 限制与回滚：单份成果上限200万字符，超限显式报部分成果；不恢复旧版从未保存的被裁文字，不承诺尚未落盘的流片段。没有调用付费写作模型或证明连续创作质量，没有打包、发布或修改账号/作品；人工保留完整试读Gate。仅撤回本节列出的契约、运行、查询、设置、详情与定向测试增量，保留同期其他任务的源码/云端资源、版本和文档修改；不reset/clean或覆盖真实用户数据。具体用法见docs/短剧编剧团队.md“团队完整交付与正文密度”。
- 收尾复验：抽卡评估提示不再混用“预览截短”和“原文缺失”；真实运行回归读取两份各约2.8万字符候选的全部三页后选择，完整成果与ID保留。4套26项定向复验、完整类型、定向ESLint/Prettier和生产构建再次通过；最终日志分别为 `/tmp/maomao-team-output-evaluator-tests.log`、`/tmp/maomao-team-output-typecheck-verified.log` 与 `/tmp/maomao-team-output-build-verified.log`，此前失败日志不作为通过证据。

## 2026-11-15 团队成员独立模型绑定

- 任务契约：在云端团队详情补齐逐成员模型选择，默认继承当前对话模型，也可绑定已有可用模型，自动保存并在下次运行使用。覆盖 contracts、Preload、Main、本机 ID 绑定、Renderer 和实际子智能体解析；不调整云端提示词、模型服务权限、作品格式或发布流程。
- 调研与选择：核对 README、AGENTS、现有团队与作品绑定存储、Pi 子模型运行链及测试；参考 [Vue 官方表单文档](https://vuejs.org/guide/essentials/forms.html)的状态驱动选择。复用 PopupSelect、模型选项、原子配置写入与既有模型解析，不新增依赖或 Agent 框架。选择独立的设备级成员模型 ID 绑定，避免将云端提示词或模型密钥缓存到本机团队配置。
- 验收与风险：验证默认继承、不同成员使用不同模型、按团队/主智能体隔离、重启读取、解除绑定、失效模型提示、云端撤权和公开 IPC 无提示词/凭据，以及真实 Preload 与界面选择。连续写作质量保留作者体验判断；绑定在本机对该团队所有作品生效。回滚仅撤回本节增量及成员绑定文件，保留原启用、作品绑定、凭据和原稿；不覆盖任务开始前已有的工作区修改。
- 实现：新增 `agentTeams.setMemberModel` 专用契约与双向校验的 Preload API，Main 在云端授权目录中核对团队、主智能体、成员和当前模型。设备仅将四类 ID 写入 `config/agent-team-member-models.json`，继承时删除对应覆盖；不改云端团队包或原启用/作品绑定文件。实际运行先按原团队身份应用绑定和模型默认参数，再合并重名成员，兼容长篇启用或绑定剧本团队。界面复用现有模型列表和 PopupSelect，选择立即显示且自动保存，迟到回复不覆盖新选择，失败重新读取权威状态，失效模型明确提示并允许切回继承。
- 验收结果：完整类型检查、定向ESLint/Prettier、Renderer边界与本地化检查、生产构建及性能预算通过；8套定向测试共78项通过，涵盖3种厂商接口的运行配置、模型参数、重启与解除绑定、跨团队成员重名、主智能体身份校验、作品绑定/长篇改编、模型删除、撤权、损坏配置及并发选择。真实 Electron sandbox Preload→IPC→Main→隔离云端加载通过新增绑定保存、重开、实际团队模型解析、清除覆盖与公开输出隐私检查；既有连续认证冒烟同时通过。真实 Vue、Pinia store 与 coordinator 的临时界面验证完成默认继承→分别选择DeepSeek/GPT/Claude、失败恢复、失效提示、切回继承及刷新保留；87帧采样中控件始终可用且透明度为1。1120px紧凑窗口的浅色14px、深色20px及自定义强调色经截图检查，页面无横向溢出。报告、截图和隔离界面源码保存在 `/tmp/maomao-member-models-20261115/`；项目内临时入口与进程已清理。未运行全量测试、调用付费模型或验证连续写作质量；本轮不打包发布、不修改真实账号或作品数据。

## 2026-11-15 提交并发布 1.7.6（已完成）

- 任务契约：提交现有长篇绑定剧本团队、成员解析和模式提示改动，将 1.7.5 递增至 1.7.6，构建 Windows x64 NSIS 并上传既有 COS 更新源。沿用每次打包不跑全量测试的固定约定，不使用 `--verify`；本轮不新增业务功能、不部署云端内容或服务、不推送 Git 远程。
- 复用与验收：沿用项目发布手册、`cos-auto-update-release` 技能与 `release:win:full` 默认流程，无新增依赖。先本地提交源码，执行快速 Renderer 边界/本地化检查、生产构建、性能预算、包内运行/构建溯源、最终 EXE 内容/SHA-512、公网 SHA-256/大小与三份清单一致性校验；发布成功后单独提交根目录 `update.json`，版本文件按既有约定留在工作树。
- 回滚与人工判断：原工作区增量及线上 1.7.5 清单备份在 `/tmp/maomaoxiezuo-release-1.7.6/`，旧安装包保留。只恢复本轮版本/清单或逐项撤回提交，不覆盖作品、真实凭据和其他改动。依赖既有 COS 与云端团队授权；Windows 实机安装、旧版覆盖升级与连续改编体验保留人工验收。
- 提交与范围：现有长篇绑定剧本团队、共享成员解析、模式可用提示及控件说明换行等 21 个文件提交为 `a1234174`；未增加自动跨类型回退，其他作品仍使用原默认团队，未更改云端授权和作品格式。
- 验收证据：快速 Renderer 边界/本地化检查、生产构建、Renderer 性能预算、包内运行检查（381 个文件、37 个模块、369 个内容文件）、最终 EXE 内容/SHA-512/构建溯源校验通过，输入指纹为 `e412eb0a8295ff8417c86104f3962de44741eff4be56f199e4cdb30aaae4bb6d`。COS 上传 5 个文件，完整公网下载 SHA-256/大小校验通过；三份清单直接 GET 均 HTTP 200 且与本地字节一致，安装包 HEAD 为 HTTP 200。本次未运行测试套件或全仓类型/Lint 检查；功能开发阶段的历史验收不作为本次重跑结果。
- 交付：`apps/desktop/release/毛毛写作-1.7.6-win-x64-test.exe`，107932636 字节，SHA-256 `deebf2a5fd1470e5c72affce1d92f563e85a01578ac92a040a195506722272ba`。线上更新源 `updates/maomaoxiezuo` 已切至 1.7.6，日志与结构化回执见 `/tmp/maomaoxiezuo-release-1.7.6/`；Windows 实机安装、旧版覆盖升级与连续改编体验未验证，Git 提交未推送。

## 2026-11-15 提交并发布 1.7.5（已完成）

- 任务契约：提交现有长对话凭证续期修复、短剧云端资源及相关文档，将 1.7.4 递增至 1.7.5，构建 Windows x64 NSIS 并上传既有 COS 更新源。遵循已记录的每次打包不跑全量测试约定，不使用 `--verify`；本轮不新增业务功能、不重新发布云端技能或服务、不推送 Git 远程。
- 复用与验收：沿用发布手册、`cos-auto-update-release` 技能与 `release:win:full` 默认流程，无新增依赖或发布系统。源码先本地提交，生产构建、性能预算、包内运行/构建溯源、最终 EXE 内容与 SHA-512、公开下载 SHA-256/大小及三份更新清单一致性校验后，单独提交根目录 `update.json`；版本文件按仓库约定留在工作树。
- 回滚与人工判断：原工作区增量、未跟踪文件和线上 1.7.4 清单备份于 `/tmp/maomaoxiezuo-release-1.7.5/`，旧安装包保留。只恢复本轮版本/清单或逐项撤回本地提交，不覆盖用户作品、真实凭据和其他改动。依赖既有 COS 与云端服务；Windows 实机安装、旧客户端覆盖升级与连续写作体验保留人工验收。
- 提交与范围：现有凭证续期与受控 Main/Agent 取证、短剧云端资源源码及相关文档共 102 个文件提交为 `532a39a2`；保留上游 MIT 许可原始 CRLF 字节。仅提交云端资源维护源码，安装包不内嵌这些私有技能正文，不重新发布云端内容。未推送 Git 远程。
- 验收证据：快速 Renderer 边界检查、生产构建、Renderer 性能预算、包内运行检查（381 个文件、37 个模块、369 个内容文件）以及最终 EXE 内容/SHA-512/构建溯源校验通过，指纹为 `43c4a26c22577b6b445501b10e3af63ed607d7bbb7c3a582cc0661f703f0ab65`。COS 上传 5 个文件，完整公网下载 SHA-256/大小校验通过；三份清单直接 GET 均 HTTP 200 且与本地字节一致，安装包 HEAD 为 HTTP 200。本次没有运行任何测试套件或全仓类型/Lint 检查，前述功能任务的历史验收不作为本次重跑结果。
- 交付：`apps/desktop/release/毛毛写作-1.7.5-win-x64-test.exe`，107931951 字节，SHA-256 `8b67ee1f25e6aebf0e31e4111938fb6c1da2ca56ed464684ca312ed71ea91561`；线上更新源 `updates/maomaoxiezuo` 已切至 1.7.5。日志和结构化回执见 `/tmp/maomaoxiezuo-release-1.7.5/`；Windows 实机安装、旧版覆盖升级与连续写作体验未验证。

## 2026-11-15 长对话凭证续期与 401 恢复

- 任务契约：修复长对话及多轮工具调用沿用旧 access token 导致的 401；覆盖创作域、扩展聊天、子智能体、摘要压缩、联网搜索与连接测试。复用 Main 登录服务、契约与受控内部通信，不改账号体系、云端服务、作品格式或已保存内容，不在本轮打包发布。
- 调研与选择：核对 README、AGENTS、既有登录/模型/会话内核和测试；参考 [RFC 6750 §3.1](https://www.rfc-editor.org/rfc/rfc6750#section-3.1) 的 invalid_token 后换取新令牌重试，以及 [RFC 9700 §4.14](https://www.rfc-editor.org/rfc/rfc9700#section-4.14) 的刷新令牌轮换。候选为前台定时续期与逐请求动态取证，选择后者配合既有提前 120 秒刷新，覆盖挂起恢复和长任务；不引入新的 OAuth 库或平行会话存储，避免改变现有服务器协议、凭据边界和维护成本。
- 实现与风险控制：每次云请求从 Main 取当前凭证；仅对未开始输出的账号 401 最多刷新重试一次，不重放已完成工具或已开始 SSE；并发刷新共用同一任务，延迟旧 401 复用新令牌。用内存中的每次登录 capability 防止旧对话借用新账号；刷新提交检查会话是否变化，登录文件串行原子保存。refresh token 始终只在 Main。
- 验收计划：隔离凭据覆盖连续时间推进、多次过期、401、并发及迟到 401、刷新失败、网络失败保留会话、登出/重登竞态、取消、两种 SSE 协议与真实 Electron Main/Agent 通信；运行定向测试、类型、Lint、边界与生产构建。连续写作手感保留人工完整体验；不将模拟时间推进描述为真实多日运行，不承诺断网/停服/撤权时无故障。
- 验收证据：14 套 / 138 项相关测试通过。隔离 profile 的同一运行配置完成模拟 72 小时 / 96 次模型请求 / 49 次续期，含一次 401 恢复；64 路并行模型请求共用一次凭据查询和刷新。覆盖迟到 401、刷新 401/403、临时网络失败保留登录、退出/重登与旧刷新竞态、取消、跨账号隔离、凭证不进入公开事件、联网搜索的登录失效指引，以及 Chat Completions / Responses 两种 SDK SSE 协议。完整类型检查及最后改动的 Main/adapter 类型检查、定向 ESLint、Renderer 边界、本地化、生产构建和性能预算均通过。
- 桌面与交付：扩充现有 `cloud-skills-smoke.mjs`，用隔离 profile、假账号和一次性服务经真实 Electron Main supervisor → Agent Utility → Pi SDK 运行连续五轮工具调用；每轮工具完成后注入 401，均续期成功并继续生成，五次工具恰好执行五次，公开事件无凭证。复验包含技能/团队既有隐私检查。主要变更位于 `maomaoAuthService`、`maomaoWritingModelService`、私有 `maomao-credential-bridge` / `agent-cloud-credentials`、`maomao-auth-token`、共享 `maomao-authenticated-fetch` 及写作/搜索调用处；契约与 Main 私有命令拦截同步更新，未新增依赖。本次已完成源码与本地构建，未发布安装包或部署云端，正在运行的旧安装版需更新后生效。日志见 `/tmp/maomao-auth-{tests,typecheck-final,eslint,build-final,electron-smoke-final,boundary,i18n}.log`。
- 回滚：仅撤回本节新增私有凭据契约、桥接、认证刷新与共享请求增量及定向测试；保留已有版本文件、短剧资源和其他工作树内容，不 reset/clean，不触碰用户实际登录文件和作品。

## 2026-11-15 短剧编剧团队与云端技能发布（已上线）

- 任务契约：参考现有“长篇小说通用”17岗与“长篇网文全流程创作团队”19岗分工，为script制作17岗纯编剧团队、5个云端包、24类题材方法、上传登记说明和定向验证。覆盖短剧与漫剧的剧本文本；不包含资产、分镜或媒体提示词。按用户后续授权，发布5个云端包、授予maomaoxiezuo客户端使用权、登记默认剧本团队，并验证登录后的目录和运行时。保留账号、模型、其他团队及作品绑定，不发布安装包或服务器镜像。
- 调研与取舍：读取项目权威文档、两套现有长篇团队、云端团队/技能协议和子工具过滤。2026-11-15重查GitHub，Drama Skills的MIT提交`8cf7404981b7095b498e061832bb3c9ffd6a42be`与Short-Drama Factory的MIT提交`33d9988f5b9d83963cf1010b49f321fc09ea5a22`仍为远程HEAD；采用编剧子集并去除固定集数/付费墙/句长硬指标。新读取42题材AI Short Drama Skills，因制作流程强绑定与机械字数补戏不选整包。27份复用/改写参考有来源、原始/适配哈希和MIT许可；无本机咕咕姐或分镜技能依赖。详见`docs/短剧编剧团队.md`。
- 实现：云端发布源码位于`resources/cloud-writing/shortdrama`，不是客户端本地技能回退。长篇分卷→短剧单元、分章→分集，保留规则/反派/情感/节奏/兑现/悬念专项与独立审稿；整集交完整正文。17岗全为pure-read与继承模型，总编加载获授权的配套后摘录派工，写入仍走提案。原生目录经既有defaults追加引用发现；新配置的script默认指向短剧编剧室，已有用户选择和作品绑定保持优先。24题材为覆盖能力，当前热度必须另取证。
- 验收计划：5项技能frontmatter、资源链接、许可/来源哈希、5份ZIP经真实云端解包与技能加载器、17岗schema和默认目录、原启用项保留/撤权不加载/公开目录无提示词。本地5项技能校验、27组来源/适配哈希、1套3项集成测试、Main TypeScript、定向ESLint与新增源码/说明Prettier均通过；云端5包stable 1.0.0与defaults stable 1.0.2已发布，64份文件逐一哈希通过、63项运行时资源无截断提示，新配置/重建解析17岗，公开视图无正文，本地仅存ID；原条目、历史、授权与其他客户端目录保留。真实Electron重启后看到6个团队，当前账号已启用17岗短剧编剧室；新建临时剧本绑定4包，deepseek-v4-flash实际完成09写作、16连续性与17整体审稿（两者并行），4分12秒交出单集完整正文；未写入作品文件。连续阅读保留人工验收，不以配置校验冒充写作效果。
- 交付与回滚：新交付目标为父目录`短剧编剧云端交付-20261115/`，含总ZIP、5份独立ZIP、文件SHA-256、默认包追加引用和说明。回滚仅本轮资源/工具/验证/文档增量；注册表与默认包已备份至交付目录.operations及/tmp/maomao-shortdrama-cloud-20261115，回退时先把defaults stable切回1.0.1，再停用本轮5包，保留发行历史、其他配置和作品。发布回执见resources/cloud-writing/shortdrama/cloud-release-receipt.json。既存版本号及contracts修改不属于本轮。

## 2026-11-14 提交并发布 1.7.4（已完成）

- 任务契约：提交当前长篇改编/精编与导航相关改动，将 1.7.3 递增至 1.7.4，构建 Windows x64 NSIS 并上传现有 COS 更新源；每次打包不运行全量测试的约定写入现有 AGENTS 和发布文档。本轮不新增业务功能、不部署云端服务、不推送 Git 远程。
- 复用与验收：沿用 README、发布手册、`cos-auto-update-release` 技能和 `release:win:full` 默认流程，无新增依赖；运行生产构建、性能预算、包内运行文件/构建溯源、EXE 内容与 SHA-512、公网 SHA-256 和更新清单一致性校验。源码改动先本地提交，公开发布完成后单独提交根目录 `update.json`，版本号按既有约定留在工作树。
- 回滚与人工判断：本轮开始时的工作区增量、未跟踪文件及公开旧清单备份在 `/tmp/maomaoxiezuo-release-1.7.4/`，旧安装包保留；仅恢复本轮版本和清单或逐项撤回提交，不覆盖用户作品与其他改动。依赖现有 COS/登录云端；Windows 实机安装、旧客户端升级与连续写作体验保留人工验收。
- 提交与约定：现有长篇改编/精编来源修复、导航索引与界面/冒烟改动及文档共 38 个文件提交为 `d38466bc`。AGENTS、README 与发布手册已统一约定打包不跑全量测试，仅用户当次明确要求时才启用 `--verify`；本次未运行测试套件，也未运行全仓类型或 Lint 检查，不将先前结果冒充本次验证。
- 验收证据：`release:win:full` 默认流程成功结束；生产构建、Renderer 性能预算、包内运行检查（381 个文件、37 个模块、369 个内容文件）和最终 EXE 内容/构建溯源验证通过。构建输入指纹为 `be9d0ad62bf02e1c2d9151fd791a265911827afacc67d1abf03bc4dbc5d6374c`。COS 上传 5 个文件，安装包完整公网 SHA-256/大小校验通过；三份清单直接 GET 均 HTTP 200 且与本地字节一致，安装包 HEAD 为 HTTP 200。改动文档的 Prettier 和提交差异空白检查通过。
- 交付：`apps/desktop/release/毛毛写作-1.7.4-win-x64-test.exe`，107931179 字节，SHA-256 `952fb31bd62c529eedb39a65182dce86751763a67edf5aa7e8ad442a27d93a00`。COS 更新源 `updates/maomaoxiezuo` 已切至 1.7.4，日志和结构化验证回执在 `/tmp/maomaoxiezuo-release-1.7.4/`。未新增业务代码改动或依赖；未进行 Windows 实机安装/旧版升级验收，未推送 Git 远程。

## 2026-11-14 发布 1.7.3（已完成）

- 任务契约：将当前工作区构建为 Windows x64 新版并发布至现有 COS 更新源，版本 1.7.2 → 1.7.3；不部署云端业务服务，不运行完整测试套件。
- 发布与回滚：复用仓库 `release:win:full` 默认流程、electron-builder 和 COS feed；安装包及三份更新清单发布前后均校验，旧版本由现有五版保留策略管理。上一版安装包和线上清单可用于回滚，只恢复本轮版本/更新清单，不覆盖其他未提交修改。
- 验收证据：Prettier、类型检查、Lint、Renderer 边界/本地化、生产构建与 Renderer 性能预算通过；安装包内运行文件检查通过（381 项文件、37 个模块、369 个内容文件）。三份线上清单 HTTP 200 且与本地内容一致，公开安装包 HEAD 为 HTTP 200、107930346 字节；发布器完成公网安装包内容校验。按用户要求未完成全量测试；中止前一项 `long-book-transformation/service.test.ts` 用例报告超时，不据此宣称测试套件通过。
- 交付：`apps/desktop/release/毛毛写作-1.7.3-win-x64-test.exe`，107930346 字节，SHA-256 `5e5a17682606155b4bbd4072ebe204d682cbde5b2da3e38684aff3ea093d4777`。COS 更新源 `updates/maomaoxiezuo` 已切至 1.7.3；结构化回执见 `/tmp/maomaoxiezuo-release-1.7.3-result.json`，发布日志见 `/tmp/maomaoxiezuo-release-1.7.3-default.log`。
- 人工 Gate：本机为 macOS，Windows 实机安装、旧版客户端升级与连续使用体验未验证。

## 2026-11-14 旧版升级兼容与账号切换（已完成，发布 1.7.2）

- 任务契约：让仍在使用旧版本的用户通过现有桌面更新安装新版后，直接进入新版工作台，能看到云端当前的智能体团队和“长篇改编与精编”；提供可发现的退出登录入口，退出后回到现有登录页。保留普通设置和作品数据，旧团队提示词不得继续作为运行配置或离线回退。
- 范围：迁移旧侧栏 ID，保留有效的排序与显隐并补入新版入口；从云端加载团队目录，旧本地配置与云端不一致时将其原样留作不可运行的恢复副本；账号菜单调用既有 `maomaoAuth.logout`，重载后由启动鉴权进入登录页。按当前 Windows/COS 发布脚本产出旧版可升级的安装包。
- 调研与取舍：检查仓库 `AGENTS.md`、本计划、`GeneralSettingsStore`、云端团队目录、毛毛认证 Main/Preload/登录页及既有发布手册；参考 [Electron WebContents 官方文档](https://www.electronjs.org/docs/latest/api/web-contents)。复用云端团队权威、已有账号 API、启动鉴权和 NSIS 更新链，不新增依赖；本地旧团队只存一份不进入运行时的恢复副本，正式团队提示词仍只从云端取用。
- 风险与依赖：新团队需要有效毛毛账号和云端授权；断网或授权失败时仍明确失败，不回退旧提示词。桌面更新 feed 使用本项目 `updates/maomaoxiezuo`，不使用其他应用的 `updates/win` 路径。macOS 环境不能替代 Windows 旧版安装/升级和连续使用人工验收。
- 验收：团队目录在默认配置更新、旧本地差异、损坏旧文件及重启后均来自云端；旧内容只在恢复副本中、运行时不可读；旧设置保留其他入口排序/显隐并显示长篇精编；账号退出成功后进入登录页，失败显示错误且保留当前界面；通过相关测试、类型、Lint、构建、包内资产和更新 feed 校验。
- 回滚：保留上一个 Windows 安装包、公开更新清单及本轮发布回执；需要回滚时只恢复本轮应用版本与更新清单，不覆盖用户配置/作品或其他工作区变更。
- 完成实现：团队加载总是以当前授权云端目录为准；旧本地配置与云端不一致或损坏时原样保存在 `.legacy-*` 恢复副本中，不再阻断新版目录，也不会作为离线提示词回退。旧侧栏迁移同时剔除 `upstream-marketplace` 和 `agent-team-marketplace`，保留有效顺序/显隐并补入新版功能。账号菜单新增“退出登录”，调用现有毛毛登出 API，成功后重载到现有登录页，登录成功同样重载进入新版工作台。
- 发布耗时原因与处理：上次发布曾把历史安装包混进 feed，触发 COS 保留策略删除后又在末尾校验失败，最终需要重复发布；当前 feed 生成器只收录 `latest.yml` 指向的当前安装包及 blockmap/清单。本次只发布 5 个文件并成功完成保留清理。新安装包本身约 108 MB，现有发布器还会完整公网回读安装包计算 SHA-256；这保留了字节级校验，但需要一次上传和一次完整下载，是剩余主要网络耗时。
- 验收证据：1,037 个测试文件中 6,395 项通过、1 项跳过；完整类型检查、全仓 ESLint、Renderer 本地化/边界检查通过。生产构建通过，Renderer 性能预算通过；包内运行检查为 381 个文件、37 个模块及 369 个内容文件，构建溯源 `366b2df40a166afc1528ffa278fe8ea0fedad8c0ef3a8726838b1643d84f0493`。
- 交付：Windows x64 NSIS `apps/desktop/release/毛毛写作-1.7.2-win-x64-test.exe`，107,927,730 字节，SHA-256 `b4b891d6dc37819737be0a81c3a25467bc9b05020fd5700adbc17d17f68521b6`。COS 更新源 `updates/maomaoxiezuo` 已切至 1.7.2；发布器完整公网 SHA-256/大小校验通过，公开 `update.json` HTTP 200 且版本为 1.7.2。旧版本用户更新后将运行该新版 UI 和团队加载逻辑。
- 人工 Gate：当前主机为 macOS，未能在 Windows 上对 1.6.9 旧客户端执行真实覆盖升级，也未替代用户完成账号退出/重新登录后的连续体验验收；源码回归与公开更新清单校验已通过。

## 2026-11-14 发布 1.6.9（已完成）

- 任务契约：将当前工作区打包为 Windows x64 并上传现有 COS 更新源，版本 1.6.8 → 1.6.9；范围限于版本、安装包、清单和发布记录，不部署业务服务、不构建其他平台。
- 调研与取舍：复用现有 README、发布脚本和 electron-builder 的通用更新源；再次核对 [官方发布文档](https://www.electron.build/docs/publish)，运行时更新地址与上传目标一致，无新增依赖。复用经官方 SHA-256 校验的 Electron 42.5.0 Windows 分发包。
- 验收与发布：类型、Lint、全量测试和构建检查后，先上传安装包与 blockmap 并核验大小和哈希，再发布更新清单。Windows 实机安装、旧客户端更新与连续使用体验保留人工 Gate。
- 回滚：旧清单、版本文件及本记录备份在 `/tmp/maomaoxiezuo-release-1.6.9/`；只恢复本轮版本和更新清单，不覆盖其他未提交修改。
- 验收证据：完整类型检查、Lint、生产构建、Renderer 性能预算及包内运行文件检查通过（380 项文件、37 个模块）。全量测试 1030 个文件中 1029 个通过，6343 项通过、1 项超时、1 项跳过；超时位于 `long-book-transformation/service.test.ts`，单 worker 独立复测该文件 8 项全部通过，未修改测试或超时设置。本轮版本文件及本记录格式检查通过；全仓格式检查仍有 63 个既有文件未通过，未批量格式化。
- 发布恢复：准备脚本把本地全部历史 EXE 列入当前 release，触发 COS 仅保留 5 版的策略，导致已清理的 1.6.4 在发布末尾校验失败。本次仅将生成的 feed 收敛为 1.6.9 安装包、blockmap 和三份清单，旧生成文件移至备份目录 `historical-feed-artifacts/`，原始历史安装包保留。使用现有 publisher 重发成功；未修改发布脚本，后续发布需在上传前检查 feed 仅引用本版，避免准备脚本再次带入历史文件。
- 交付：`apps/desktop/release/毛毛写作-1.6.9-win-x64-test.exe`（106552813 字节），SHA-256 为 `c0f0b018eb0670b794455ec415c1e9f85ce1ef17137583a96f145e7b7683cd3e`；包内版本及 latest.yml SHA-512 一致，公开下载大小与 SHA-256 通过。COS 更新源已切至 1.6.9，三份清单无查询参数直接 GET 均为 HTTP 200 且与本地字节一致。本轮仅更新根与桌面版本文件、更新清单、生成安装包和本记录；未改业务功能。日志及结构化验证结果见 `/tmp/maomaoxiezuo-release-1.6.9/`。
- 人工 Gate：本机为 macOS，Windows 实机安装、旧客户端自动更新和连续写作体验尚未验证，自动校验不替代这些结论。

## 2026-11-14 发布 1.6.8（已完成）

- 任务契约：将当前工作区打包为 Windows x64 新版并发布到既有 COS 更新源，版本 1.6.7 → 1.6.8；不修改业务功能、不部署云端、不构建其他平台安装包。
- 调研与取舍：复用 README 的 Windows/COS 发布脚本、现有 electron-builder 和包内运行文件校验；核对 [electron-builder 发布文档](https://www.electron.build/docs/publish)，客户端、构建配置与上传目标一致，无新增依赖。
- 发布方式：先上传安装包与 blockmap 并核验公开下载，完整测试结束后再切换更新清单；此前清单与版本文件备份于 `/tmp/maomaoxiezuo-release-20261114/`，回退时仅恢复本轮版本和清单，不覆盖其他未提交内容。
- 验收证据：类型检查、Lint、生产构建、性能预算与包内运行文件检查通过（380 项文件、37 个模块）；1030 个测试文件全部通过，6341 项测试通过、1 项跳过。安装包 SHA-512 和公开下载 SHA-256、大小校验通过，三份公开更新清单均返回 HTTP 200 且内容与本地一致。全仓格式检查有 64 个既有文件未通过，未批量格式化。
- 交付：`apps/desktop/release/毛毛写作-1.6.8-win-x64-test.exe`（106550239 字节），COS 更新源已切换至 1.6.8；SHA-256 为 `f10085c235a4d19098854329f7d6487b867aef2fbad5c401986e9b0619e940ef`。版本、清单及本记录为本轮改动，未修改业务功能。日志和结构化验证结果见 `/tmp/maomaoxiezuo-release-20261114/`。
- 人工 Gate：本机为 macOS，Windows 实机安装、旧版客户端自动更新及连续写作体验仍需人工验收；自动校验不替代这些结论。

## 2026-11-14 关闭上游技能广场（已完成）

- 任务契约：关闭独立上游技能广场的导航、页面加载及全部 IPC，停止构造上游客户端；保留毛毛账号、云端技能与团队、开书绑定及运行时授权。本轮不部署云端、不发布安装包，不删除作品或历史凭据。
- 调研与取舍：检查现有侧栏配置契约、功能 coordinator、懒加载和 Main 服务构造；参考 [Electron IPC 官方文档](https://www.electronjs.org/docs/latest/tutorial/ipc)。仅隐藏入口无法阻止旧 Preload 调用，因此同时从现有契约移除配置项、迁移历史设置并在 Main 拒绝接口；保留旧 API 形状供旧调用明确报错，无新增依赖、许可证或维护负担。
- 验收与风险：验证旧设置仍保留其他入口的顺序/开关、全部旧操作被拒绝、主进程无上游客户端、云端入口与开书绑定回归通过；运行类型、边界、本地化与构建检查，桌面核验入口。依赖现有毛毛云端服务；连续写作体验由用户判断。
- 回滚：本轮改动前文件保存在 `/tmp/maomao-disable-upstream-20261114-before/`，仅对照撤回本轮增量，不 reset/clean、不覆盖既有未提交内容。若需重新启用须由用户明确授权。
- 完成实现：移除 `upstream-marketplace` 侧栏配置、导航事件、页面类型和懒加载，历史设置只剔除此项且保留其他排序/开关；`createDesktopServices` 不再构造 MarketplaceClient，兼容 IPC 保留来源检查并统一拒绝所有旧操作，启动账号显示仅使用毛毛认证。README 与 AGENTS 已记录停用边界。
- 验收证据：11 套 / 105 项相关测试通过（包括全部上游 IPC 操作拒绝、历史设置迁移、云端入口及作品技能目录）；完整类型检查、定向 ESLint、Renderer 边界、本地化、生产构建和性能预算通过。扩充既有云端技能烟测，在隔离 profile 中用真实 Electron Preload/IPC 验证上游 session 拒绝，以及云端技能/原生团队的内存读取、授权和无本地正文边界；未触碰真实登录令牌。开发版真实 UI 的“更多功能”无上游广场，毛毛云端技能库正常显示 31 条。
- 日志与交付：`/tmp/maomao-disable-upstream-{tests,typecheck,eslint,boundary,i18n,build,electron-smoke,dev}.log`；当前开发版已生效，未发布安装包、未部署云端、未运行付费写作任务。未改动作品绑定与团队内容；连续写作体验仍由用户判断。

## 2026-11-13 上游同步（已完成）

- 任务契约：以毛毛写作为底座兼容上游新功能，保护毛毛品牌、账号体系、云端 API/模型/技能调用及现有发布流程；此前明确删除的能力不得恢复。本轮不发布安装包、不部署服务。
- 来源与授权：通过 GitHub 复核 `swjybky/deepwrite` 的 `main` 当前为 `a5e785d778ce04f06981e1b1e625ac543e500592`，迁移基线为 `3f6bd0dac7c6de88485ab46b461d58d271dd5543`。用户确认已取得上游新增代码的单独授权且仅自用写作；来源声明和许可文本随仓库保留。
- 合并范围：三方核对记录 278 项无冲突、35 个冲突文件逐项合并，应用 297 项文件变更；排除 57 项，未引入上游删除，另有 4 项不变。移植素材库整理、长篇破坏性操作恢复点、外观设置、启动窗口尺寸、配置写入锁、Windows 文件锁和提示词语言适配，并修正独立提案隐藏恢复点、团队设置并发加载和语言资源热重载缓存等边界问题。
- 明确排除：不接入本轮上游独立搜索/JEV、配置目录切换、上游发布工作流或外部直接写入工具；沿用毛毛已有的云端搜索与外部控制实现，外部控制仍默认关闭、需要授权并遵循现有审批设置。未恢复任何此前明确删除的入口。
- 保护核验：迁移前后哈希一致，覆盖毛毛登录桥与认证服务、云端技能授权/Preload、毛毛令牌、既有云端搜索客户端/工具和品牌图标；未更改账号、云端服务端点或品牌资源。
- 验收：生产构建、类型检查、Renderer 性能预算、边界和本地化检查通过；全量测试 1,016 个文件、6,273 项通过、1 项跳过；`pnpm lint:eslint` 通过。连续写作手感保留人工体验 Gate。
- 回滚快照：`/var/folders/66/f493j8111pvbnzkq3f7dfgjm0000gn/T/maomao-upstream-20261113-gvj1_k_z/`，含迁移前归档、哈希、应用清单及三方核对报告。回滚只撤回本轮改动，不覆盖其他未提交内容，不对整个工作区执行 reset/clean。

## 2026-11-12 开书绑定云端技能（已完成）

- 任务契约：修复新建作品的绑定技能列表只有“不绑定”。新建短篇/剧本/长篇、已有作品改绑及模板共用当前账号的云端技能元数据；用户按用途明确选择，作品仅持久化 `cloud:<skillId>` 引用，发送时合并当前会话手选并重新鉴权读取。不恢复本地技能正文、下载、导入、导出或离线回退，不改变云端授权、团队、模型、作品正文或发布安装包。
- 调研与取舍：现有开书/改绑页面仍依赖本地 Catalog 的 SkillLibrary，现有云端目录和发送链路仅接受会话手选；复用已有 `linkedSkillIdsByKind`、PopupSelect 多选及 Main 云端加载接口，避免新增分发/持久化系统。核对 [Vue Watchers 官方文档](https://vuejs.org/guide/essentials/watchers.html) 的异步响应与失效处理；沿用现有 Vue/契约/校验能力，无新依赖和许可证负担。云端目录没有用途分类，由用户在现有分类中选择，不根据名称猜测分类。
- 验收与风险：云端目录加载、空目录/错误重试、ID 创建及改绑后重读、分类读取范围、绑定与会话去重、撤权仍拒绝、界面不含正文；相关回归、类型、边界、本地化、构建及真实开书弹窗核验。仅依赖既有登录/联网，连续写作质量保留人工判断。回滚只撤回本轮组件/引用识别/发送合并增量，不覆盖先前云端专用限制及其他未提交改动。
- 完成实现：新增 `BookCloudSkillBindings.vue` 与 `useBookCloudSkills.ts`，供开书/模板、短篇与剧本改绑、长篇改绑共用；各用途可多选，目录失败提示并支持刷新，旧不可用绑定保留供用户取消。contracts 新增严格包引用识别，Core 接受云端 ID 而不查询本地技能库；本地附件构建跳过云端引用。两个会话 coordinator 按智能体读取分类合并作品绑定与会话补选，继续通过既有 Main 服务鉴权及内存读取。未改变云端内容和授权，无新增依赖。
- 完成证据：12 套 / 105 项相关测试通过，覆盖短篇/剧本/长篇创建及改绑重开、无会话补选时发送/重发读取作品绑定、分类与重复 ID、模板引用、目录失败/重试/撤权和现有隐私授权行为；完整类型、定向 ESLint、Renderer 边界、本地化、生产构建及性能预算通过。隔离 profile 的真实 Electron Preload/IPC 冒烟继续验证隐私、内存加载及授权拒绝。现有开发入口重启后，真实长篇开书弹窗显示当前账号 31 条云端技能，验证同用途选择两项及取消草稿；未创建真实验收作品或运行付费模型写作任务。
- 日志与交付：`/tmp/maomao-book-cloud-{tests,typecheck,eslint,boundary,i18n,build,electron-smoke}.log`。当前开发版已生效，README 和最近 AGENTS 记录引用规则及避免漏接开书入口的约束；未发布新安装包。

## 2026-11-11 当前配置默认化与云端专用读取（已完成）

- 任务契约：以用户当前 5 个团队、成员开关（检查修订 3/4）、无全局启用、无作品绑定及现有云端技能授权为默认；默认范围为技能与团队。技能正文、团队提示词只由 Main 从现有毛毛账号授权的云端包读入内存，客户端仅保存 ID 选择。禁用团队文件安装/下载/导出、本地提示词覆盖和上游技能安装；本地旧正文在云端回读一致后移除。
- 调研与取舍：检查现有 contracts、AgentTeamConfigStore、云端技能注册表/发布接口、内存 ZIP 校验和 Renderer 协调器；核对 [Electron Context Isolation](https://www.electronjs.org/docs/latest/tutorial/context-isolation) 与 [HTTP Cache-Control](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control)。复用已有注册表、版本/授权/校验和、yauzl 与原子写入，不新增第三方依赖或独立分发后台。一个云端默认配置包引用各团队包，团队保持独立授权；公开 IPC 仅包含成员简介，不含提示词。
- 范围：保留手动选择云端技能、不自动全选。模型、外观、账号、文稿、上游代码迁移、客户端安装包和云端应用镜像发布不在本轮范围；既有云端数据配置发布属于本轮。用户自行创作的旧资料不删除，运行时拒绝将本地技能作为方法来源。
- 依赖与风险：依赖现有云端登录和服务在线；云端撤权、账号切换、校验失败或断网时不得回落本地提示词。旧客户端仍支持本地团队，本轮不声称旧安装包自动获得新限制。
- 验收：当前配置与云端回读逐项一致、公开 IPC 无正文、导入导出拒绝、运行每次重新授权、离线/撤权拒绝、ID 持久化无提示词；相关测试/类型/构建/边界及最新真实 Electron 页面。连续写作体验保留人工验收。
- 回滚：云端旧版本与发布回执保留；仅撤回本轮源码增量，不 reset/clean。迁移前完整快照先随云端包保存并校验；客户端正文移除后如需恢复旧版本，仅可由云端管理者重新授权迁移，不保留应用内本地离线副本。
- 完成结果：用户确认默认范围仅为当前技能与团队配置。5 个原生团队包及 `maomao-writing-defaults` 均已发布 1.0.1 并逐项回读；保留团队顺序、61 名成员及检查修订 3/4 的开关（文风优化小弟关闭），短篇/剧本/长篇均未全局启用，作品绑定为空。原有技能授权保持不变，真实界面仍显示 31 条；技能继续按当前会话手动选择，默认包不进入技能列表。
- 代码入口：contracts 的 `cloud-agent-teams.ts` 定义云端包和无正文的公开视图；Main 的 `maomaoCloudTeamCatalog.ts`、`cloud-agent-team-references.ts`、`maomaoCloudSkillService.ts` 和 `cloud-only-skill-policy.ts` 负责授权、内存读取及禁止本地安装；AgentTeamConfigStore、Preload 和团队/侧栏界面接通上述边界。README、最近 AGENTS 和既有云端运维 Runbook 同步记录权威来源。
- 验收证据：16 套 / 143 项相关回归、完整类型检查、构建与性能预算、定向 ESLint、Renderer 边界及本地化检查通过。真实 Electron sandbox Preload/IPC 冒烟验证无正文公开、下载/安装拒绝、内存加载及撤权无回退；当前账号 Main 私有解析全流程团队 19 名成员后移除了临时验收绑定。最后从现有 `pnpm dev` 入口无迁移钩子重启，真实页面核对 31 条技能、5 个团队顺序及检查修订 3/4。当前应用数据仅保存 version=6/storage=cloud/启用 ID 与空作品绑定，旧应用生成的团队正文和技能 ZIP/目录缓存均不存在；开发源码归档与历史文稿未删除。
- 证据位置与限制：云端发布与真实回读见 `../upstream-marketplace-20261111/.operations/cloud-only-defaults/receipt.json`；最新校验日志为 `/tmp/maomao-cloud-only-{tests,final-typecheck,final-build,final-electron-smoke}.log`。当前开发版已生效，未发布新安装包、未部署云端镜像；依赖联网与现有账号授权。未运行新的模型写作任务，连续写作体验仍保留人工验收。


## 2026-11-11 上游公开团队原生导入（已完成）

- 任务契约：补齐用户在“智能体团队”列表看不到上游团队的问题。将已取得的 5 份公开团队配置通过现有“导入团队”安装为原生档案，使成员及提示词可在团队编辑器管理；保留既有 3 个默认团队、当前启用选择和作品绑定。不恢复上游团队云端广场，不新建团队系统，不修改云端技能授权、登录、模型服务或发布安装包。
- 调研与取舍：核对现有 README、仓库约定、`agent-team-package-json` / `agent-team-package-service`、`AgentTeamConfigStore` 和 contracts schema；联网查阅[上游官方团队客户端](https://github.com/swjybky/deepwrite/blob/main/apps/desktop/src/extras/agent-team-marketplace/client.ts)及其 `wire.ts`，匿名复核当前公开目录仍为 5 项。采用已有 JSON 导入与 Main 原子写入，无新增依赖、许可证、性能或长期维护负担；完整恢复市场会引入额外账号与分发范围，本轮不采用。截图中的“追妻文V3极致”“脑洞文v3极致”“追妻剧本极致V1”不在公开目录，不能仅凭截图复原或宣称已经取得。
- 验收与依赖：5 份文件通过真实导入解析器，61 名成员提示词与原始公开配置一致，源版本一致，模型全部继承本地当前模型。以真实应用导入结果、列表 3→8、成员数与逐字段回读为验收证据，不通过第二个 Electron/AuthService 读取真实登录。全流程长篇与短篇世情文团队的来源说明要求配套技能；云端包可手动选择，但未验证模型完整协作，不把配置安装等同于写作效果通过。启用哪一个团队、配套技能选择和连续写作效果由用户判断。
- 回滚：导入前在既有快照 `.operations/native-team-install/` 备份团队档案及作品绑定并记录校验和；导入后记录新建本地 ID。需要回退时通过现有界面仅删除本轮新增档案；保留备份，不覆盖用户后续设置或其他未提交改动。
- 完成证据：2 项经真实界面导入；后续 macOS 文件选择器出现选中 JSON 但确认按钮置灰，取消后正常退出应用，确认 Main 已退出，再以同一解析器和 `AgentTeamConfigStore.installProfile` 安装其余 3 项，未直接重写目录、未创建第二个认证实例。逐字段回读确认 5 项设置与文件一致、共 61 名成员，原有 3 个档案、内置管理工具、启用选择和作品绑定均保留，回执位于 `.operations/native-team-install/receipt.json`。通过既有 `pnpm dev` 入口重新打开后，真实界面显示“创作团队 8”，5 个新增团队及成员数分别为 19、17、5、4、16，均未启用。当前真实账号云端技能页显示 31 条，刷新后仍为 31 条，无 EPIPE 弹窗；保留服务器当前授权，不按历史 39 条强行恢复权限。本轮仅导入配置并更新记录，无新增业务代码或依赖，未宣称模型执行或连续写作验收通过。

## 2026-11-11 云端技能页 EPIPE 异常修复（代码与运行验收通过，重新登录后已复核）

- 任务契约：修复用户进入云端技能库后弹出主进程 `write EPIPE` 的问题，保留正常的技能目录、鉴权与手动选择行为。只处理 Main 的标准输出/错误输出断管，复用本地启动诊断和既有 IPC；不吞掉其他异常，不修改云端权限、作品数据或令牌刷新规则，不包含安装包发布。重新登录和连续使用体验由用户完成。
- 根因证据：当前开发进程父进程已退出，Main 的 stdout/stderr 仍连接继承的管道；`startup.log` 记录两次 `main.uncaught-exception/EPIPE`。截图堆栈来自 Electron `replyWithError → console.error`，当前真实用户目录内登录会话文件已不存在。前轮独立进程使用同一真实会话验收可能造成刷新令牌冲突；缺少原始鉴权错误证据，不将推测记为已证实的服务器故障。
- 调研与选择：检查现有启动诊断、开发启动器、技能桥、登录刷新与真实 Electron 冒烟；参考 [Node 标准流说明](https://nodejs.org/api/process.html#a-note-on-process-io)、[Node Stream 错误事件](https://nodejs.org/api/stream.html#event-error) 及 [Electron IPC 错误序列化](https://www.electronjs.org/docs/latest/api/ipc-main#ipcmainhandlechannel-listener)。复用 Node 内置标准流错误监听和已有脱敏日志；无新增依赖、许可证或打包负担，兼容当前 Electron 42 的 Node 流机制。全局吞掉 uncaughtException 会掩盖其他故障，不采用。
- 实现与验收计划：新增 `stdio-errors.ts` 及定向回归，在 `desktop-startup.ts` 注册；`maomaoCloudSkillService.ts` 与中英文原生消息补充登录失效提示。扩展既有 cloud-skills 冒烟，以隔离 profile、无效令牌和本地测试服务模拟父端关闭 stderr，验证真实 Preload/IPC 失败返回、恢复后目录加载和后续请求可用；不读写真实登录态。回滚仅撤回上述增量和对应冒烟，不覆盖工作区其他改动。
- 验收结果：5 套 / 29 项定向测试、相关 ESLint、完整类型检查、Renderer 边界、本地化检查、生产构建及性能预算通过。`node apps/desktop/scripts/cloud-skills-smoke.mjs --closed-stderr` 在真实 Electron sandbox Preload/IPC 中通过；确认脱敏诊断出现 `stdio.stderr.pipe-closed`，无 `main.uncaught-exception`，未登录失败返回后恢复目录请求成功，并保留授权拒绝与正文隐私、大压缩参考文件验收。日志为 `/tmp/maomao-cloud-skills-epipe-{tests,typecheck,build,smoke}.log`。
- 当前桌面：通过应用正常退出流程保存并关闭旧进程，再从现有 `pnpm dev` 入口启动修复版；开发输出固定写入 `/tmp/maomao-writing-desktop-dev-20261111.log`，避免依赖会话管道。新 Main PID `87030` 的启动及窗口加载完成，无新异常；界面已展示登录页。真实账号需用户在应用重新登录，后续 39 项真实目录尚待该步骤，不把隔离服务器的成功当作真实账号恢复。未改动作品、云端权限或现有令牌刷新实现，无新增依赖；未来自动验收隔离真实 profile 的约束补入最近 `AGENTS.md`。


## 2026-11-11 云端“允许毛毛写作使用”管理开关（已上线）

- 任务契约：按用户要求在现有云端技能管理中，与 AionUi、可可写作并列增加“允许毛毛写作使用”，统一控制哪些技能对本品牌可见、可调用；完成云端上线及权限回读。复用 `enabledClients` / `maomaoxiezuo`、现有管理 PATCH 和目录/resolve/制品鉴权，不新增数据库、账号 ACL、客户端安装包或自动选择技能，不改变模型与原生团队启用状态。
- 继承状态：上个任务的 `.operations/import-receipt.json` 记录已导入并启用 30 个包（25 个技能/库/组、5 个团队方法），原有 9 项补充本品牌授权；真实 Electron Main 验收报告记录 39 项目录、30 包原始正文完整。当前客户端契约已使用 `CLOUD_SKILL_CLIENT = "maomaoxiezuo"`，本轮不重复上传或覆盖既有改动。
- 调研与实现：核对现有仓库约束、迁移计划、云端管理页、通用授权 API、运维 Runbook 与 React/Next.js 官方文档。沿用已有受控复选框及同一 PATCH 保存，不增加依赖或平行权限实现；服务端改动位于 `/Users/pangda/Documents/maomao-writing-search-20261110` 的管理页和已有 Runbook，生产基线 `4f93aa49f20b`，候选 `7073223d6984`，分类 `WEB_ONLY`。
- 验收与回滚：检查开关显示/持久化、三个客户端授权独立、撤销后目录及调用拒绝、原技能和版本保留；云端需精确镜像、流量证明及 120 秒观察。连续写作质量保留人工判断。代码可回退前一 Web 镜像，技能注册表与制品无需数据迁移。
- 上线证据：`7073223d698478ccda2ca4cd8db886d2eb91986a` 已推送干净 `main` 并以 `20261111-0910-7073223d6984` 上线；绿色 Web 镜像 Digest 为 `sha256:0b51ffa8458fbe67008fd108a89c2d98eed2018a2d284a4f8917d0e1abd640d8`。公网 Boot ID 精确匹配绿色槽、120 秒观察通过、无漂移和待处理转换，七项服务运行；旧蓝槽、Background、Collab、Nginx、MySQL、Redis 的镜像及启动时间均未变化。GitHub 生产基线已更新并回读。
- 验收结果：云端 28 项、桌面 23 项相关测试通过；锁定依赖的 Docker 生产构建通过 ESLint、TypeScript 和静态生成。共享本机依赖的单独 lint/typecheck 有既存解析器及 React 类型冲突，未将其记作通过。真实后台显示第三开关；通过页面临时关闭样本后，毛毛目录 39→38、resolve/制品均 403；重新开启后目录恢复 39、resolve 200。AIONUI 9 项和可可写作 14 项始终不变，所有版本及其他技能元数据一致，样本原授权已恢复。
- 发布耗时：从本轮请求 17:04:49 到流量切换 17:25:12 共 20 分 23 秒，到稳定 17:27:14 共 22 分 26 秒（北京时间，含实现、构建、传输及容量修复）。首次容量预检未切流；仅把旧临时归档完整迁至系统盘并在原路径保留符号链接、校验大小及 SHA-256，保留原容量门槛。完整回执为 [receipt.json](/Users/pangda/Documents/maomao-writing-search-20261110/release/cloud-app-releases/20261111-0910-7073223d6984/receipt.json)。无新增依赖或数据迁移风险；历史会话已加载内容不被回写，持续写作效果仍由用户验收。


## 2026-11-11 上游共享内容下载与毛毛云端接入（已完成）

- 任务契约：按用户明确要求下载上游当前全部公开技能和智能体团队，保留作者、来源、版本和原始配置，转换为现有毛毛云端可调用的技能包。清单包含 25 个顶层技能条目（展开 111 份独立正文）、5 个团队（61 名成员）。不获取他人私有内容，不执行随内容提供的指令或代码，不自动选择会话技能或覆盖已启用的本地团队；用户已授权按 `maomaoxiezuo` 品牌提供调用，并由现有云端管理开关控制。
- 调研与选择：核对上游官方 `3f6bd0d` 的市场客户端和公开 API、当前团队 JSON 导入 schema、毛毛 `/api/admin/skills/publish` 与目录/resolve/制品接口，以及现有内存解包和 `load_skill`。复用既有上传、版本、校验和和权限流程，无新增产品框架或依赖。技能按顶层条目打包；团队保留可导入 JSON，成员提示词按参考资料提供给云端技能运行时，不能把这种调用宣称为已安装并启用原生团队。源内容未提供统一再分发许可证；保留原有说明，并附带可核实的引用项目 MIT 许可证，不把软件许可证套用到全部用户分享内容。
- 下载与验收计划：原始数据及 SHA-256 清单位于本机项目父目录 `upstream-marketplace-20261111/`；核对页数、依赖展开、正文完整性、团队 schema、每包引用数量、真实 Main 解包和运行时内容。云端变更前备份技能注册表，逐条幂等导入并回读目录、版本和校验和；实际模型调用只使用临时验收任务。连续写作效果保留人工验收。
- 风险与回滚：当前云端技能只有客户端授权，无账号级技能 ACL；本次按用户授权的毛毛写作品牌范围发布，不把草稿状态误作账号隔离。回滚按本轮新增的稳定 ID 关闭客户端授权及发布状态，保留原有技能与版本；本任务无需重启服务或切换镜像。生产只读发现为 Agentless 1.7.1、蓝槽稳定、无待处理转换，七项服务正常。

- 完成证据：`.operations/import-receipt.json` 记录 30 包已上传启用、9 项旧技能补授权；30 包 resolve 和 SHA-256 均通过，其他客户端拒绝、未登录拒绝和旧注册表保留。`.operations/live-runtime-report.json` 记录真实 Electron Main 中 39 项目录、全部 30 包可解包且原始正文完整。5 个团队包作为方法参考提供，不等同于启用原生团队；未将目录和正文验证记为新一轮真实模型调用或连续写作效果通过。

## 2026-11-11 可隐藏的上游技能广场入口

- 任务契约：按用户明确要求新增“上游技能广场”，供查看上游内容，并可在“设置 → 更多功能”隐藏；原毛毛云端技能库和调用权限保持现状。仅恢复独立广场入口，不恢复团队广场、模型服务、赞助或发布流程，不进行部署或打包。
- 调研与选择：核对当前分层、MoreFeaturesSettings、现存广场界面和 IPC，并联网核对上游 `3f6bd0dac7c6de88485ab46b461d58d271dd5543` 的 lazyFeatureImports、MarketplaceAccountClient、公共服务配置与 `.env.example`。复用已有 Vue 延迟加载、广场专用会话及显示设置，无新增依赖；新页面的账号状态不回写毛毛侧栏账号。上游源码仅含占位地址，官方发布工作流从 `DEEPWRITE_RELEASE_ENV` 注入服务配置；本机开发缺少该配置时界面能打开，实际无法登录或加载目录。
- 验收与回滚：检查两个入口互不替换、导航保存保护、显示开关的持久化和新旧配置兼容；人工验收保留登录、连续浏览与内容判断。回滚只撤回本节新增入口及对应导航、文案、设置和回归检查，不覆盖既有未提交改动。
- 实现与证据：新增 `upstream-marketplace` 显示设置和导航，复用 `SkillMarketplacePage.vue`、现有专用 IPC 及加密会话；原 `skill-marketplace` 继续加载 `MaomaoCloudSkillsPage.vue`。广场可单独通过 Main 环境变量 `MAIN_VITE_MAOMAOXIEZUO_MARKETPLACE_API_BASE_URL` 配置，真实地址只放忽略的 `.env.local`，不修改公共模型/备份服务地址或复用其密钥。7 个定向测试文件共 75 项通过；完整类型检查、定向 ESLint、Renderer 边界、i18n、生产构建及性能预算通过。真实桌面已分别打开毛毛云端目录（9 条）与上游独立登录页，并确认“设置 → 更多功能”的“显示上游技能广场”开关可见；未操作真实上游账号、安装或发布内容。实际服务地址仍待提供，未将登录页显示记为上游联网浏览通过。
- 演示截图复核与联网补齐：用户提供的演示为已登录的上游账号。下载官方 [v1.8.0 macOS arm64 ZIP](https://github.com/swjybky/deepwrite/releases/tag/v1.8.0)，以同次发布的 `SHA256SUMS.txt` 校验，通过静态读取 ASAR 内 Main 编译配置获得服务地址；未安装、运行或提取官方凭据。地址仅写入被 Git 忽略且权限为 `0600` 的本机 `.env.local`，只配置独立广场，重启开发窗口生效。公开列表实测 HTTP 200、总计 25 条，未认证 `/market/v1/me` 返回 401；说明服务正常，登录状态仍须由用户自己的上游账号建立。未借用演示开发者账号或毛毛令牌，不把公开接口探测视为完成真实账号登录或安装验收；撤回此次补齐只需删除本机 `.env.local` 中独立广场变量并重启。

## 2026-11-11 安装目录与工作数据隔离复核

- 任务契约：保证工作目录、用户数据目录与安装目录不相同、互不包含，允许放在同一父文件夹的并列目录，避免更新覆盖写作数据。本轮检查现有入口并补齐路径检查；不移动或删除真实作品、不调整账号和模型、不打包发布、不修改更新源。人工判断点是旧危险目录中作品的备份与迁出，程序保留原文件，不自动批量迁移作品。
- 调研与选择：复用现有 `installation-directory-guard`、`WorkspaceDirectoryStore`、`StorageSettingsService`、同步启动流程和存储冒烟。核对 [Electron app 路径文档](https://www.electronjs.org/docs/latest/api/app#appgetpathname)、[Node 文件系统真实路径文档](https://nodejs.org/api/fs.html#fsrealpathpath-options-callback)、[electron-builder NSIS 配置](https://www.electron.build/docs/nsis#deleteappdataonuninstall)。系统 `userData` 与文档目录符合现有架构；使用已依赖的 Node 原生真实路径解析，无需额外库、许可证或打包成本。不采用仅字符串前缀判断，避免前缀相似的并列目录被误拒及父级链接被漏判。
- 发现与实现：工作目录原有选择、读取和启动双向隔离；用户数据原来只有选择时的检查，且真实路径解析失败会退回字面路径。现在启动时检查默认及当前用户数据目录，迁移执行前重新检查目标；未创建路径向上解析最近存在的父目录，再补回剩余路径，防止父级链接绕过。默认工作目录初始化/重置共用 `resetDefault`，在创建目录前校验；用户数据危险配置停止启动并保留指针与数据，危险迁移取消并继续原目录。同步与异步检查共享相同包含规则及错误说明。
- 文件范围：Main 的 `installation-directory-guard.ts`、`storage-bootstrap.ts`、`workspace-directory-store.ts`、`storage-settings-service.ts` 及前三者测试；`scripts/fixtures/storage-smoke-main.mjs` 修正过期环境变量前缀，复用已有 `authenticated-smoke-main.mjs` 的一次性测试身份；后者支持指定测试构建入口。`scripts/electron-storage-smoke.mjs` 沿用通用冒烟的 macOS mock keychain 参数，避免访问系统钥匙串导致启动超时。README 在现有安装说明中补充独立目录要求。本机只读确认当前工作目录为系统文档中的 `DeepWriteBooks`，未改写真实配置和生产登录逻辑。
- 验收：8 个定向套件共 64 项通过，另 1 项 Windows 路径大小写专用测试在 macOS 跳过；覆盖同目录、任意深度子目录、反向包含、并列目录、链接父级与尚未创建路径、危险旧配置拒绝、迁移失败保留原数据，以及更新安装生命周期。Main Node 类型检查、本轮代码 ESLint/Prettier、Renderer 边界、生产构建与 Renderer 预算通过。真实 Electron/Preload/Core 存储冒烟四阶段 `seed`、`custom`、`reopened`、`restored` 全部通过，确认作品引用、长篇注册表写入、SQLite 对话、偏好、Chromium 存储、加密模型密钥、迁移指针与恢复默认工作目录保持一致；使用临时用户/作品目录并禁用网络，没有打包、发布或执行实际安装更新。
- 风险与回滚：新增启动检查会拒绝历史危险用户数据目录，需先备份并迁出后再使用；无法解析权限受限路径时拒绝继续。实现不删除既有数据，也不能恢复此前已被更新覆盖的内容。本轮前文件快照位于本机临时目录 `maomao-storage-isolation-20261111-wg01o1sm`；只撤销上述增量，保留此前未提交改动，不执行整个工作区 reset/clean。

## 2026-11-10 云端搜索已上线与本地 MCP

- 任务契约：用户明确要求检查现有云端配置与 Safari 已登录的 DeepSeek 平台，可调用时完成搜索接入及云端部署；同时授权加入有用的外部 MCP，并要求多子 agent 分工。搜索桌面端、搜索服务端、MCP/审批审计并行推进。品牌、现有云端账号、writing 模型与云端技能授权边界继续保留。
- 调研与选择：核对 DeepSeek 官方 [Search 指南](https://api-docs.deepseek.com/guides/search) 与 [API 参考](https://api-docs.deepseek.com/api/search)、上游 `3f6bd0d`、当前 Pi 工具链、毛毛服务端配置中心和蓝绿发布流程。DeepSeek 提供托管搜索接口，尚无证据称搜索引擎源码开源；Safari 已登录平台确认已有官方线路，服务端以短查询实测接口 HTTP 200。搜索由云端固定官方端点代调，客户端仅使用现有毛毛令牌，不引入个人搜索密钥设置。先支持 Search，不加入独立 Fetch 抓取服务。
- 范围调整：此前排除独立搜索及全部 MCP 是上一轮范围；本轮用云端搜索替代上游直连，用本地受授权 MCP 查询/启动任务替代外部直接改稿。MCP 默认关闭，遵循现有审批与跨阶段设置；不恢复直接覆盖文稿、强制自动批准、市场账号、JEV、赞助及其他已删除入口。
- 实现：桌面搜索工具覆盖毛毛云端模型，遵循现有会话联网开关并保留原 DeepSeek 原生搜索兼容；查询限 128 字、结果数 1–10（默认 5），不发送正文或完整用户问题。服务端新增 3 个实现文件和 3 个测试文件，仅 Web 路由、固定 DeepSeek Search HTTPS 端点、已有 `deepseek-official` 服务端密钥及 Redis 原子限额；上限为每账号 30 次/分钟、500 次/UTC 日，全局 5 次/秒、5000 次/UTC 日，Redis 异常时关闭服务。服务端候选提交 `4f93aa49f20b7e777d3e89cf92d69556467b7c58` 并推至生产 `main`，影响分类为 `WEB_ONLY`、无数据库迁移、可按镜像回滚。
- MCP：新增默认关闭的本机外部控制服务，首次客户端连接须授权且可撤销；开放具名只读作品/章节/资料工具与 Agent 任务启动、查询、停止、普通澄清回答。不含直接改稿、条目覆盖、管理/删除工具；外部任务沿用现有毛毛账号、云端模型/技能与审批模式，并可等待界面中的提案审阅。`answer_agent_question` 不能代答跨阶段写入、团队提示词和抽签审批。客户端获准读取的正文可能传给该客户端使用的模型；连接授权按客户端名称保存，主要安全边界是当前操作系统用户。
- 审批事实：当前配置已有 `auto-approve`（默认）与 `request-approval`；前者是现有设置允许客户端自动应用提案，后者逐笔展示差异并等待接受。编辑器自动保存不是 Agent 审批；跨阶段设置也只是准入范围。上游外部运行强制覆盖为 `auto-approve`、以及绕过提案卡的直接写入不移植。
- 验收证据：服务端 Search/限额/路由 60 项测试、6 文件 ESLint 和临时本机 Redis 实际并发与日额度验证通过；现有依赖因 React 类型版本错配导致全量 `tsc` 有既有错误，筛选新增搜索文件无错误。桌面搜索相关 13 文件 109 项测试、contracts/Pi/Main Node 类型检查、ESLint、Renderer 边界和 i18n 检查通过。MCP 控制协议/授权/审批相关回归 74 项、Main Node 类型检查、Renderer 边界和 i18n 检查通过。Safari 官方 Search 实测为 200；生产当前蓝绿服务健康、无漂移或待处理切换。连续写作体验与搜索结果质量保留人工判断。
- 发布流程与结果：用户授权发布后，按用户指出的本机 `maomaodongman`、`XS-TOOL` 的 `AGENTS.md` 和现有 `docs/cloud-ops-v2-runbook.md` 复用本机构建 → SSH 直传 → 服务器 TCR 凭据登记不可变 Digest → 主机 `fast_deploy`，未触发 Actions。干净 `main` 精确提交为 `4f93aa49f20b7e777d3e89cf92d69556467b7c58`；Linux/amd64 生产镜像完成 Next.js 编译、类型检查和路由打包。部署仅含该提交新增的 3 个服务端实现与 3 个测试；其他工作树图片、Seedance、账号等改动均未进入候选。
- 生产验收：Release `20261110-1244-4f93aa49f20b` 使用 `ccr.ccs.tencentyun.com/baobaomiao-prod/baobaomiao-cloud-web@sha256:d6b9d7101043a83d2e88095c60a6078381ccbfc70185efb9f2b973b296d975c2`，北京时间 20:57:09 完成蓝槽切流，20:59:26 记录 `stable` / `observationStatus=passed`。七个服务健康，公网 Boot ID 唯一匹配蓝槽，无漂移或待处理 journal；旧绿槽与 Background、Collab、Nginx、MySQL、Redis 的镜像和启动时间均未变。生产搜索以现有内部鉴权及已批准管理员身份实测 HTTP 200、1 条结果；未登录为 401。四个公网路由均为 200，团队能力契约核验通过；GitHub Environment 两项生产基线已回写并读回。未在本轮声称完成桌面 Bearer/交互端到端实测。
- 镜像与时间证据：本机 Image ID 与服务器加载后的 ID 不同，复核 15 层 RootFS Digest 与全部运行配置逐字段相同，再以服务端 TCR 回读的 OCI Digest 发布；未覆盖生产容器文件。最初发布请求时间在压缩上下文中未保留，不能可靠计算请求至上线总耗时，不把最终切流耗时当作全程；此前构建、传输和镜像核对均属本轮。发布回执保存在服务端既有 agentless receipts 及本地服务端仓库忽略目录 `release/cloud-app-releases/20261110-1244-4f93aa49f20b/`。
- 剩余验收与回滚：桌面搜索和本机 MCP 已实现并完成定向验证，尚未生成或分发新安装包；连续写作体验与搜索质量保留人工判断。桌面只回退本轮搜索/MCP 增量；云端通过既有 Agentless 回滚到健康绿槽 `20261103-141045-ece696f4e24d` / 前一 Web Digest，不回滚数据库。本机单独 ESLint 复验仍受共享依赖中的 Next parser 软链异常影响，未将其计作本轮新增通过证据。

## 2026-11-10 授权确认后继续兼容 1.8.0

- 授权依据：用户已明确答复“已取得授权，并且自用写作”。据此继续复用上游 `3f6bd0dac7c6de88485ab46b461d58d271dd5543` 的适用新增功能；不改变当前项目的品牌、商业方向、账号与云端调用边界，不将此说明扩展为对外发布授权。
- 本轮契约：保留现有底座，按功能三方合并长篇导航/编辑、拆解恢复与容量、上下文与子智能体改进、运行中消息队列、完成通知、作品绑定团队和提示词修改审阅。排除独立 DeepSeek 密钥与直连搜索、JEV 独立模型接入、上游账号/市场/反馈服务、外部直接改稿和自动审批例外、赞助及已删除入口；不包含版本升级、发布、打包和 COS 配置更换。
- 调研与选择：复核上游提交、契约、现有 Vue/Electron/Pi 依赖和测试。复用同源实现及现有分层和测试，不新增框架或 MCP 依赖；对模型/云端接线只保留毛毛现有调用。上游的测试项目分组用于隔离持久化 IO 和规模回归，避免重负载并行引起假超时。
- 实施与回滚：三方候选、排除、冲突及原始快照继续保存在本日 `maomao-upstream-20261110-w4ilmla6` 目录；先暂存候选再逐项解决共享入口的冲突，不以整个上游目录覆盖本地，不执行 reset/clean。完成后补充实际范围和验收证据；连续写作手感与模型产出仍保留人工体验 Gate。

- 最终范围：已接入长篇大容量正文、分页导航与连续性编辑、长提示词/上下文预算、运行中插话和排队消息、完成通知、作品绑定团队、团队提示词审阅、拆解恢复与并发持久化、对话附件和审阅差异展示、同步/备份预览校验等功能；保留既有毛毛写作写作网关、账号令牌、云端技能手动选择与私有正文注入。
- 明确排除：独立联网搜索密钥和上游直连搜索服务、JEV 独立模型、外部 MCP/外部控制、直接改稿和自动审批例外、市场/账号/反馈服务、赞助及旧版直接资料导入等已删除或不允许入口；没有接入上游发布、版本、打包和 COS 更新源。
- 验收证据：811 个常规测试文件、5,041 项通过；云备份网络回归 2 文件/12 项通过；Main、Renderer、Contracts、Pi 类型检查通过；ESLint、Renderer 边界和 i18n 检查通过；评估构建及 Renderer 性能预算通过；云端技能真实 Electron Preload/IPC 隐私冒烟通过；此前完整 Electron 综合冒烟通过。最新拆书专项冒烟受既有 preset protection UI 定位脚本限制，未将其作为通过证据。
- 许可证：新增上游许可文本保存在 `LICENSES/PolyForm-Perimeter-1.0.1.txt`，上游来源说明保存在 `NOTICE`；旧 Apache 材料继续按根目录许可证及既有 NOTICE 使用。

## 2026-11-10 上游更新核查与 Apache 范围兼容

- 本轮契约：以当前工作区为底座检查上游至 `3f6bd0dac7c6de88485ab46b461d58d271dd5543`（1.8.0），兼容可复用且符合毛毛边界的增量。毛毛品牌、账号、令牌、writing API、云端技能手动选择与隐私、文稿提案审阅、已有作品格式及先前删除/停用入口均为保护项；不包含发布、版本升级、打包、COS 更新源或服务器修改。
- 来源与授权边界：已通过上游 Git 获取源码并核对 [LICENSE](https://github.com/swjybky/deepwrite/blob/3f6bd0dac7c6de88485ab46b461d58d271dd5543/LICENSE) 与 [NOTICE](https://github.com/swjybky/deepwrite/blob/3f6bd0dac7c6de88485ab46b461d58d271dd5543/NOTICE)。`7d1ec85e`（2026-10-18）将新增材料改为 PolyForm Perimeter 1.0.1，其中 Noncompete / Competition 限制向他人提供竞争产品；NOTICE 明确保留先前 Apache-2.0 材料的授权。该提交之前的 `1cc22239b79a817eda4d821f12303758f0877a7a` 仍为 Apache-2.0。本轮仅复用旧授权下的 `878f59c3b63d79260258caceef1fd7e27e459656` 修复，未把移植基线整体推进到最新上游。用户已确认已取得上游新增代码授权且仅自用写作；因此本轮按该授权继续复用适用新增材料，不涉及对外提供竞争产品。
- 调研与取舍：核对现有 README、AGENTS、迁移记录、来源 schema、拆解创建链与测试，复用上游现有共享限制常量，避免另建拆解或存储机制，无新增依赖。来源导入已允许 5,000 万字符，创建任务和任务来源引用却仍按 2,000 万字符拒绝；统一为现有来源上限，保持模型分片、上下文预算与文件写入保护。
- 历史筛选结果：本阶段纳入 `878f59c3` 字符限制修复，排除 `26c5bc78` GitHub 安装包发布流程。独立直连搜索及后续新增材料当时尚未纳入；后续授权、已完成兼容及本轮云端搜索/MCP 范围以上方更新记录为准。
- 实现文件：`packages/contracts/src/long-book-decomposition/limits.ts` 与 `job.ts` 共用来源限制，`apps/desktop/src/extras/agents/long-book-decomposition/commands.ts` 采用同一常量；相邻的 `decomposition.test.ts`、`commands.test.ts` 补齐旧任务、超过旧上限、5,000 万字符边界、超限拒绝与分片预算回归。本轮合计只改动这五个文件及本迁移记录。
- 验收证据：相关回归实跑 37 套 / 163 项（拆解契约、Main、Core 创建/恢复/存储与 3,000 章规模，以及毛毛 writing/技能保护测试）；初次 162 项通过，1 项既有 `read-cache.test.ts` 在并行时超过默认 5 秒。随后单文件、单 worker、30 秒命令预算复核该文件的 3 项全部通过，用例执行共 3.25 秒，无断言失败，未改写该测试或全局超时。完整类型检查、改动文件 ESLint/Prettier、Renderer 边界、本地化检查、普通生产构建及 Renderer 性能预算通过。真实 Electron 云端技能 Preload/IPC 冒烟通过大压缩参考资料、私有正文注入、公开接口隐私与授权拒绝，使用一次性测试服务和用户目录。
- 本历史阶段保护状态：56 个保护文件逐项哈希与阶段前一致；工作区比对仅上述六个文件变化，无新增文件，先前删除的文件没有恢复。品牌、账号、writing API、云端技能实现、版本、依赖、打包及发布配置均未变。当时尚未完成全部 1.8.0 兼容；后续授权和实现进度以上方记录为准，连续大书使用的性能与产出质量保留人工体验判断。
- 回滚：本轮前 3,433 个文件、未提交状态与 56 个保护文件哈希保存在 `/var/folders/66/f493j8111pvbnzkq3f7dfgjm0000gn/T/maomao-upstream-20261110-w4ilmla6` 的 `before.tar.gz`、`before-hashes.json`、`before-status.txt` 和 `protected-hashes.json`。只按本轮改动清单恢复对应文件，先核对后续修改，不执行整个仓库 reset/clean。

## 2026-10-24 Windows 启动依赖缺失修复

- 本轮契约：修复 Windows 安装版启动时 `ERR_MODULE_NOT_FOUND: yauzl`，按后续授权生成 1.6.6 Windows 新版并上传既有 COS 更新源，在现有打包流程阻止同类漏依赖。范围限构建配置、既有运行文件验证器、回归测试及标准 patch 发布；账号、云端技能授权和作品数据保持既有边界。Windows 实机启动和连续使用保留人工验收。
- 根因证据：本地 1.6.5 Windows `app.asar` 的 `maomaoCloudSkillService-D0yJSXtd.js` 保留 `yauzl` 外部导入，整个归档没有 `node_modules`；与截图相符。Vite 显式外置 `dependencies`，electron-vite 5 也默认外置它们，而 before-build 钩子返回 false，告诉 electron-builder 依赖已由外部处理。
- 调研与选择：参考 [electron-vite 官方依赖处理](https://electron-vite.org/guide/dependency-handling)，并核对已安装 electron-vite 5.0.0、electron-builder 26.15.3 的实现。比较恢复整棵生产依赖与沿用现有全量内嵌，选择后者：`yauzl@3.4.0` 为 MIT、Node ≥12、仅依赖 `pend`，可随现有打包器内嵌；恢复依赖复制会额外引入未被源码使用的 CLI 依赖及原生模块维护成本。无需新增库或自研解压器。
- 实现：Main 和 Preload 禁用 `build.externalizeDeps`，仅显式外置 Electron；沿用既有 `validateRuntimeFiles`，从进程入口递归检查共享块，拒绝未内嵌的第三方静态导入和必需 require。Node/Electron 内建模块及被 try/catch 保护的可选 require 允许保留。before-build 先运行同一检查，再跳过依赖复制；after-pack 对实际 ASAR 再验证一次，测试打包与 COS 正式发布都经过两个 Gate。
- 验收：完整 `pnpm typecheck`、普通生产构建、改动文件 Prettier/ESLint、Renderer 边界通过；五套相关回归共 54 项通过。旧 1.6.5 ASAR 被新校验准确拒绝并指出缺少 `yauzl`；1.6.6 实际 Windows ASAR 的 355 个条目、36 个进程模块检查通过。真实 Electron 云端技能 Preload/IPC 隐私、内存解压与授权冒烟，以及会话列表/永久删除贯穿 Renderer、Preload、Main、Core、SQLite 的冒烟通过。Windows 实机启动尚未验收，macOS 冒烟不替代 Windows 现场结论。
- 发布：按用户后续授权使用现有 COS 发布流程，root/desktop 版本均升为 1.6.6；客户端、builder 与 COS 更新地址一致。上传 5 个新文件、跳过 4 个未变文件，公网 GET 及安装包 SHA-256 校验通过。安装包 `毛毛写作-1.6.6-win-x64-test.exe` 为 106,265,011 字节，SHA-256 为 `79ca74ea69c9f571d939dcc3aed03a70ace8e6c4636541b2dd211112d8e25192`；安装包 SHA-512 与 `latest.yml` 一致。`latest.yml`、`update.json`、`releases.json` 均发布到既有 `updates/maomaoxiezuo` 前缀，详细日志和包验证结果保存在下述备份目录。
- 回滚：本轮改动前的配置、验证器、测试、版本文件、更新清单及原始 Windows ASAR 已备份到 `/var/folders/66/f493j8111pvbnzkq3f7dfgjm0000gn/T/maomao-windows-startup-fix-babyv833`。只撤回本轮增量，保留原有未提交修改；新版本使用 1.6.6 文件名，原 1.6.5 安装包保留，不执行 reset/clean。COS 回滚使用保留的上一版清单和安装包。

## 2026-10-17 运行实例 Logo 刷新修复

- 本轮契约：修复当前桌面实例仍显示旧金色书本的问题，让侧栏、聊天空态、网页图标和 macOS Dock 使用毛毛工作台的银色爪印。沿用现有品牌图片和图标组件；本轮不新增安装包发布或 COS 上传。
- 根因与选择：源码、开发服务器和构建目录的 PNG 均已是毛毛工作台原图，但运行窗口仍显示旧图。原界面使用固定 `/app-icon.png` 地址，资源替换没有使已加载图片刷新；Dock 也没有显式设置。参考 [Vite 官方资产文档](https://vite.dev/guide/assets) 和 [Electron Dock 文档](https://www.electronjs.org/docs/latest/api/dock)，复用 Vite 资产导入生成内容指纹地址，以及 Electron 现有 `dock.setIcon`，没有引入新依赖。
- 改动入口：`AppIcon.vue` 和 `renderer/index.html` 导入同一个 `build/icon.png`；`create-desktop-window.ts` 为 Dock 设置同图，开发模式直接读取构建源图，安装模式读取随包的 `renderer/app-icon.png`。随后发现左侧品牌容器仍有旧的深色背景且图片仅占 19px，已在 `LeftSidebar.vue` 与 `left-nav.css` 移除背景并让图片填满 27px。执行现有 pnpm 校验入口时，pnpm 自动补齐了此前已有依赖声明对应的锁记录；保留与当前工作区声明一致的 `pnpm-lock.yaml`。
- 验收证据：刷新后的真实运行窗口截图确认左侧 Logo 无黑色容器、图片填满品牌标识区域，聊天空态也显示银色爪印。完整 `pnpm typecheck`、生产构建、相关 ESLint 和格式检查通过；构建中的图标地址为 `assets/icon-DsnTYQwF.png`，文件 SHA-256 与毛毛工作台原图一致（`6d77411aa5b3a66cc9f64c8cd90bf76d31f8ab37d444da6f8bd3add31ade175e`），favicon 与 AppIcon 共用该资源。Main 构建包含 Dock 设置；Dock 的系统可见显示未单独截图验收。
- 回滚：三处源码修改前副本保存在 `/var/folders/66/f493j8111pvbnzkq3f7dfgjm0000gn/T/maomaoxiezuo-logo-fix-1kd3oo2x`，按仓库相对路径排列。只撤回本节的资源引用与 Dock 增量，保留先前品牌和发布修改；锁记录按当前依赖声明核对，不对工作区执行 reset/clean。

## 2026-10-17 上游功能兼容更新

- 本轮契约：以当前毛毛写作工作区为底座，按功能移植上次 `85577e78612551a8e8196897ea2ff56950c8feaa` 之后至 `ed92bd8c9857281d2c0555b7a52223fb46953e0c` 的 4 个上游提交，获得对话同步、长篇工作流和稳定性改进。保护既有未提交改动、品牌、作品格式、毛毛账号、writing API、云端技能及其隐私边界；已明确删除的功能不恢复。不包含发布、部署、版本升级、打包和更新线路修改。
- 调研与取舍：核对现有 README、AGENTS、迁移记录、依赖 catalog、分层契约及上游源码和测试；上游 [swjybky/deepwrite](https://github.com/swjybky/deepwrite/tree/ed92bd8c9857281d2c0555b7a52223fb46953e0c) 为 Apache-2.0，当前维护中的同源 Electron/Vue/Pi 实现最适配本项目。核对 Google [OpenAI compatibility](https://ai.google.dev/gemini-api/docs/openai)、[thought signatures](https://ai.google.dev/gemini-api/docs/thought-signatures) 和 MiniMax [国内文生图 API](https://platform.minimaxi.com/docs/api-reference/image-generation-t2i.md)，确认国内服务地址、`image_generation`、比例、base64 返回及 1,500 字符提示词上限。复用现有 WebDAV、Core 原子存储、Zod 校验和 Pi 扩展点，不增加第三方依赖或平行机制，减少许可证、兼容性和维护成本。
- 实现入口：对话同步位于 contracts 的 `device-sync/conversation/`、`device-sync-conversation-commands.ts`、Main 的 `extras/device-sync/conversations/`、Core 的 `conversation-storage/sync-sessions.ts` 和 Renderer 的 `extras/device-sync/`；沿用作品归属、租约、版本及冲突校验。章节剧情绑定/排序位于 `long-workspace-operations/`、`LongChapterPlotBinding.vue` 和长篇工具；整书拆解恢复位于 Core 的 `long-book-decomposition/`，正文转素材复用 `long-material-pack/`。提案结果回传位于 `session/proposal-settlements.ts`、对话 composable 和 `write-approval.ts`；输入框新增 `#` 团队成员引用，保留云端技能选择组件。模型兼容位于 `provider-model-catalog.ts`、`provider-completions-compat.ts`、`gemini-openai.ts`；MiniMax 复用 `main/image/` 与现有图片模型契约。
- 保护与筛选：保留赞助、独立官方/免费模型、团队广场、旧版直接资料导入的删除/停用状态；不接入上游官方模型路由表、账号或发布配置。云端技能继续手动选择、按需读取，公开 IPC 不返回正文、下载地址或路径。通用模型兼容改动对毛毛线路保留原元数据选择、鉴权与 fetch；新增 Gemini 签名适配仅用于自定义模型。
- 桌面验收修复：复用整书拆解任务时重新建立新任务的回执身份，按新目标保存阅读卡片，避免同模式或跨模式复用后误报回执损坏；仅保存任务记录的单元不读取尚未生成的新版本名册，修复名册编辑保存失败。四种复用组合均验证重启、名册校对与保存、原任务不变，以及删除新任务记录后仍能识别真实损坏。Faux 桌面验收显式使用 `MAIN_VITE_MAOMAOXIEZUO_APP_MODE=evaluation` 构建，完成后恢复普通生产构建。
- 依赖与风险：对话同步依赖用户已有 WebDAV 配置，默认关闭，附件正文和图片不参与同步；远端提案仅可查看。MiniMax 是现有自定义图片模型机制中的可选配置，不改变毛毛云端 API。同步和作品结构变化须验证重启、冲突、只读卡片及历史保存；真实服务与连续交互质量保留人工判断。
- 验收证据：完整 `pnpm typecheck`、ESLint、Renderer 边界、本地化检查、改动文件格式检查及普通生产构建通过。全量 Vitest 实跑 885 套、5,269 项，5,267 项通过、1 项跳过；唯一失败为新增跨模式复用回归在并发时超过 30 秒，未出现断言失败，随后保留全部断言并将该组预算调整为 60 秒，5 项单组复跑全部通过（同一快照目录的 `reuse-final.log`）；最终各项验证合计 5,268 项通过、1 项跳过。真实 Electron 主流程及云端技能 Preload/IPC 隐私、内存准备与授权冒烟通过；书名/封面验收通过。拆书续写及素材两种模式完成，名册校对与保存、目标跳转、浅深色和 10/14/24 字号的四个 UI 步骤通过。29 个品牌、账号、writing API、云端技能、版本、依赖及发布保护文件逐文件 SHA-256 与本轮前一致；先前删除的文件未恢复，停用入口仍保留本地限制。
- 人工判断点：对话同步的实际 WebDAV 服务、MiniMax 自定义图片服务尚未使用真实账号联调；依赖用户已有配置。连续写作、跨设备同步与具体模型输出质量仍需实际体验，自动回归和截图不替代该判断。本轮未打包、发布或部署。
- 回滚：本轮前 3,350 个源文件及未提交状态已保存至 `/var/folders/66/f493j8111pvbnzkq3f7dfgjm0000gn/T/maomao-upstream-20261017-7pvg1hsf/before.tar.gz`、`before-hashes.json` 和 `before-status.txt`；候选与排除清单见同目录 `candidate-report.json`。仅按本轮清单恢复增量并移除本轮新增文件，先检查后续修改，不对工作区执行 reset/clean。

## 2026-10-17 短输入超限修复与云端技能手动选择

- 本轮契约：修复少量输入在未绑定作品的通用对话中被判超限的问题。按用户要求，任何入口均不再自动附加全部云端技能；共用对话框下提供“云端技能”按钮，只有手动选中后才可调用。复用现有目录、会话、授权、附件和技能工具，不改变作品格式、登录、模型容量配置或本地技能权限，不包含发布、部署和安装包更新。
- 根因证据：只读本机对话记录确认，失败的通用对话用户文本仅 1,792 字，本地 `RunContextManager.assertFits` 在模型请求前拒绝；原发送链自动准备整个云端技能库，未绑定作品的 prompt 分支又展开全部技能正文。相同模型绑定作品后走按需读取，后续请求成功；不是用户短文本本身超限。
- 调研与选择：先核对 `README`、`AGENTS.md`、`docs/context-compaction.md`、现有两套会话 coordinator、`load_skill`、`PopupSelect` 和云端服务；参考 [Pi 官方 AI 文档](https://github.com/earendil-works/pi-mono/tree/main/packages/ai) 与 [Vue 官方浅层响应式文档](https://vuejs.org/api/reactivity-advanced.html)。采用项目现有的双向校验 IPC、按需技能工具和 Vue 会话选择状态；保留当前已安装依赖，兼容现有运行时，不引入新的 tokenizer、技能框架或持久化体系，避免增加许可证、安全和长期维护成本。
- 实现与文件：`contracts/cloud-skills.ts`、Preload API、Main 技能桥要求显式 `skillIds`；`maomaoCloudSkillService` 空选择直接返回且不联网，并按所选包准备、校验并发任务；`maomao-cloud-skill-context.ts` 只填充所选包的私有正文。Renderer 新增 `ComposerCloudSkills.vue`、`stores/cloudSkillSelection.ts`，复用 `PopupSelect` 展示名称与简介，两套 coordinator 的发送和重发只准备该会话所选技能。`prompts.ts`、`run-tools.ts`、`resolve-attached-skill.ts` 让未绑定作品的对话同样通过 `load_skill` 按需读取；短篇工具复用同一实现，超限提示补充估算与可用 token 数。更新对应服务、会话、附件与运行时回归及既有 Electron 冒烟和布局夹具。
- 用户可见结果与依赖：新对话默认不选，选择按当前会话在内存中保留，可再次点击取消；重启后需要重新选择。浏览目录只读取名称和简介，不准备技能正文；选中后发送才按现有账号授权准备，模型按需读取正文和参考条目。窄窗口下按钮独占输入框下的一行，避免挤压模型和发送控件。依赖已有登录与服务器授权；网络或授权失败沿用 toast，不阻断本地写作。
- 验收证据：6 套 / 72 项相关回归通过，覆盖空选择零请求、只准备所选包、并发选择隔离、发送/重发和跨资源取消、通用对话携带九份总计超过 20 万 token 的技能正文仍只发送目录，以及短篇、剧本、长篇、素材库和技能库的按需读取与压缩恢复。真实 Electron sandbox Preload/IPC 冒烟通过空参数与非法选择拒绝、空选择零请求、所选技能大压缩参考文件与私有正文注入、公开响应不含正文以及授权拒绝；使用一次性本地测试服务，不读取真实凭据。共用输入框探针通过选择、取消、新对话隔离、切回保留、目录浏览不加载正文，并通过浅色/深色、10/14/24 字号和窄宽切换的 66 组布局检查。完整类型检查、相关 ESLint、Renderer 边界、本地化与生产构建通过。
- 当前桌面实测：通过项目开发入口重启并加载最新 Main / Preload 后，真实账号的 9 条目录均默认未选。未绑定作品、未选技能时 Gemini 返回“普通对话正常”，界面上下文用量为 306 tokens；手动仅选“色卡提示词”后，`load_skill` 完成一次并返回雨夜街巷的配色建议，用量为 2,701 tokens。只读对话记录核对该轮仅有一次技能调用，界面记录为“已载入云端技能”，没有正文。两轮均未写入作品。
- 人工判断点与风险：连续聊天手感和具体技能产出质量仍需用户体验；自动测试及截图不能代替该判断。显式选中多个大型技能后全部调用仍受模型真实上下文容量约束；本轮不放宽容量保护。既有对话中已经使用过的技能内容属于历史，不回写或删除历史。
- 回滚：仅撤回本节的选择契约、两端过滤、会话选择组件/store、generic prompt 与工具复用增量及对应测试，按所列文件核对后恢复；不覆盖先前云端接入、隐私保护或上游迁移改动，不对整个仓库 reset/clean。

## 2026-10-13 云端技能入口与 writing 线路修复

- 本轮契约：让当前毛毛账号直接看到并调用云端技能，并让创作域、扩展智能体和模型连接测试通过云端 writing 线路调用真实模型。云端技能按用户要求只供调用，界面不提供下载、导出或原文展示。复用现有登录、模型配置、技能工具和 Pi 运行内核；不包含服务器配置修改、云端部署、安装包发布或上游账号系统迁移。
- 根因：技能广场仍加载上游独立账号登录页；云端模型目录是三个写死的旧模型与 `/v1` 地址，没有连接 `/api/user/models` 和 `/api/desktop/writing/llm`；令牌提供器只注册在 Main，Agent Utility 无法读取该进程内变量。
- 调研与选择：核对本地毛毛服务端 `user/models`、`desktop/writing/llm` 路由和 `writing-gateway-config` 的公开元数据，以及 [Pi 官方文档](https://github.com/earendil-works/pi-mono/tree/main/packages/ai) 和当前依赖的 `fetch` 扩展点。采用 SDK 自定义 HTTP fetch 包装 writing 请求，继续使用 SDK 的 Chat Completions / Responses 序列化、SSE、工具调用和用量解析；不增加依赖，也不自写流式解析器。SDK 已在项目中使用，避免第二套运行时和维护成本。
- 实现：技能广场入口按原来的延迟加载机制打开 `MaomaoCloudSkillsPage`，直接使用毛毛登录与云端技能桥；目录仅可搜索和刷新。`maomaoWritingModelService` 根据线上 writing 元数据生成受管理的模型，保留线路限定的 model key、协议、容量、价格和思考等级；现有 ModelConfigStore 保存时恢复服务器权威模型，并通过私有运行配置把 access token 和组织/团队头传给 Agent。令牌不进入 Renderer 模型列表或模型配置磁盘。模型设置显示账号鉴权、提供刷新入口；云端连接测试为思考模型提供合适的输出和超时预算。
- 技能隐私与 ZIP 修复：真实 Electron 42.5.0 中复现旧 `extract-zip` / `yauzl 2.10.0` 在大压缩文件中途停住，两个实际云端包在 Node 正常、Electron 停住。核对 [yauzl 官方文档](https://github.com/thejoshwolfe/yauzl#readme) 和 [npm 3.4.0 元数据](https://registry.npmjs.org/yauzl/3.4.0)，采用维护中的 `yauzl 3.4.0`（MIT、Node ≥12）通过 `fromBuffer` 在内存中读取，真实 Electron 同包验证成功。保留 SHA-256、路径、符号链接、大小、条数与超时校验，不自行编写 ZIP 解析器。
- 正文边界：删除下载按钮以及 resolve、安装、下载、文件路径的公开 IPC/Preload 方法；公开 `loadRuntimeSkills` 只返回名称、简介等发现信息。Renderer 只发送空正文占位，Main 的 `prepareMaomaoCloudSkillContext` 在发送给 Agent 前重新确认账号授权并填入真实正文，丢弃客户端伪造的 cloud 内容。技能及参考文件在 Main 内存中缓存，登录/退出时失效；原 ZIP 与明文技能不落盘，启动时清除旧版应用生成的技能缓存。父/子智能体工具事件只返回“已载入云端技能”，正文不进入界面记录。超长正文与参考资料按文件和段落拆为 `load_skill` 可读条目，每段不超过既有 100,000 字符协议；优先保留主技能，参考条目超出 64 条时明确报告。
- 登录边界：复用并等待同一个初始化任务，避免读取登录态前启动模型同步；支持已有云地址环境配置，登录/退出清除写作目录缓存。目录遇到 401 后只刷新重试一次；网络失败保留本地模型并用 toast 显示同步失败。
- 验收证据：已在真实桌面确认当前登录账号的 9 条云端技能目录，以及 13 条动态 writing 模型和云端默认模型。最初接入的 23 套/166 项相关测试通过；最终隐私与解压修复再次通过 17 套/148 项相关测试，覆盖私有正文注入、客户端伪造/授权失效剔除、公开响应不含正文/下载地址、父子工具事件隐藏正文、内存分段、ZIP 拒绝，以及两种协议的 SDK SSE、工具声明、取消、目录重试、线路映射。完整类型检查、生产构建、相关 ESLint、渲染边界和界面本地化检查通过。更新后的 `cloud-skills-smoke.mjs` 在真实 Electron sandbox Preload/IPC 中验证大压缩参考文件、内存读取、私有正文注入、公开接口仅含发现信息及授权拒绝；一次性数据不读取真实凭据。重启开发客户端后，当前账号真实 DeepSeek Chat Completions 线路完成 `load_skill(cloud:color-card-prompt)` 并生成配色提示词，工具展开记录只含名称和成功摘要；真实 GPT Responses 线路返回“Responses writing 调用成功”。两轮均未写入文稿，验收会话保存在“云端联调验收（临时）”。本机已确认旧明文/ZIP 技能缓存目录不存在。
- 人工判断点：云端写作的连续使用手感和具体技能产出质量保留人工体验验收；自动测试和目录截图不替代该判断。
- 回滚：仅撤回本节涉及的 cloud page、模型目录服务/投影、writing fetch、模型 store/协议/设置接线和登录初始化增量；恢复原入口和原模型目录。隐私增量与内存 ZIP 读取按本节对应文件撤回，并核对直接 `yauzl` 与锁记录；旧缓存可以在已授权后重新获取。保留工作区其他未提交改动；不对整个仓库执行 reset 或 clean。

## 2026-10-13 毛毛云端技能运行时接入

以下记录为首次接入的历史方案；最终下载/正文/缓存策略及验收以上一节为准。

- 本轮契约：仅接入当前毛毛服务器上为 `aionui` 启用的云端技能，让短篇、剧本、长篇、素材库和技能库助手能够发现并调用写作方法。复用毛毛登录、令牌、服务地址、品牌与本地技能机制；范围不包含团队广场、AIONUI 账号、发布、部署、服务器修改、脚本执行或远程 MCP/HTTP 能力接入。
- 调研依据：现有 `maomaoAuthService` / `maomaoCloudSkillsBridge`、AIONUI 的 `src/process/services/desktopCloud/cloudSkillService.ts`，以及毛毛服务端的 `/api/desktop/skills/catalog`、`resolve`、`artifacts/[skillId]/[version]` 路由。核实目录与下载均使用 `client=aionui`，服务端按启用客户端和技能状态授权。兼容直接结果和 `data` 信封；写作运行时使用 Markdown 技能，没有 ACP 后端 ID，因此 `agentType` 为空。
- 方案取舍：沿用 contracts → 双向校验 Preload → 毛毛 Main 服务 → 现有会话附件 → `load_skill`，不引入第二套技能库。ZIP 提取复用当前依赖树中的 `extract-zip@2.0.1` 并声明为桌面直接依赖；[npm 官方记录](https://registry.npmjs.org/extract-zip/2.0.1)确认 BSD-2-Clause、Node ≥ 10.17，与当前 Node/Electron 兼容。另加校验和、解包边界和暂存安装，避免自行编写解压器或引入其他打包机制。
- 实现入口：`packages/contracts/src/cloud-skills.ts`、`apps/desktop/src/preload/maomao-cloud-skills-api.ts`、Main 的 `maomaoCloudSkillProtocol` / `Archive` / `Service` 及技能桥。两个写作会话 coordinator 在发送和重发前准备云端技能，继续检查作品、会话和输入是否变化；Renderer 的 `cloudSkillAttachments.ts` 负责保留本地附件、合并和 toast 反馈。Pi 的短篇、剧本、长篇及资料库 `load_skill`、技能索引和压缩恢复均支持云端条目。
- 用户可见行为：按服务器目录获取可用技能，下载并校验 SHA-256 后暂存解包、安装，保留入口正文和随包文字参考资料；会话只展示技能名称和摘要，正文由助手按需读取。失败、必需远程能力缺失或容量不足均提示原因，不阻断本地写作。每次发送重新同步授权并解析版本，已安装版本复用磁盘；服务器拒绝、撤销或账号切换后不以旧缓存继续授权。
- 登录边界：只修正原有 `forceRefresh` 标志未刷新未过期但已被服务器拒绝的令牌这一问题，401/403 后最多刷新重试一次；登录、退出后使正在准备的云端技能失效。登录接口、会话格式、凭据存储和品牌不变；令牌仍只留在 Main，同源技能 API 禁止重定向，新的 Preload 安装响应不含磁盘路径。
- 依赖锁一致性：原锁文件仍记录旧 `@deepwrite` 包名、Pi 0.85.0，且缺少当前桌面已声明的 AIONCLI 和 ZIP 依赖。逐项核对五个工作区的依赖声明和 catalog 后，同步当前已安装的完整锁记录，没有重新选择或升级其他依赖；在独立临时工作区通过 `pnpm install --frozen-lockfile --lockfile-only --ignore-scripts --offline`。
- 依赖与限制：需要已有毛毛登录和服务器授权；云端失败时本地写作可继续。单次沿用现有附件协议最多 64 条技能，入口与参考资料合计每技能最多 100,000 字符，超限有明确提示；ZIP 下载上限 50 MB，解包上限 150 MB / 2,048 文件。随包脚本不会执行，要求额外远程能力的技能会报告不可用。技能安装缓存由 Main 管理，与 Core 管理的本地作品和技能目录分开。
- 验收证据：完整 `pnpm typecheck`、本轮文件 ESLint、`pnpm lint:boundary`、`pnpm lint:i18n` 和 `pnpm build` 通过；相关 Vitest 共 10 个套件、97 项测试通过，覆盖客户端授权、401 刷新、403 拒绝、账号变化、完整 ZIP/参考资料、校验和与越界拒绝、重发/发送取消、各域实际 `load_skill` 和压缩后恢复。`node apps/desktop/scripts/cloud-skills-smoke.mjs` 用一次性测试服务和临时用户目录通过真实 Electron sandbox Preload、contextBridge、IPC、下载、参考资料、拒绝授权和输入/输出校验；不会读取或改写已有登录。
- 人工判断点：本机未找到可用于线上联调的毛毛登录会话，生产服务器的账号授权及具体技能内容尚未现场验收。已有登录后要求助手使用服务器启用给 `aionui` 的指定技能，检查 `load_skill` 调用和实际写作效果；自动测试不替代连续使用体验。
- 回滚：只撤回本节列出的云端契约、服务、Preload、会话合并和 Pi 适配增量及相关测试，恢复本轮 `forceRefresh` / 登录退出失效钩子的增量；撤回 ZIP 直接依赖时重新核对当前工作区声明与锁记录。保护先前上游移植和用户未提交修改，不对整个工作区执行 reset/clean。本轮没有发布安装包或部署服务。

## 2026-10-12 上游功能移植

- 来源：开源上游 [swjybky/deepwrite](https://github.com/swjybky/deepwrite)，Apache-2.0；本地 Git 基线 `8c49bf2`，本轮核对的上游提交 `85577e78612551a8e8196897ea2ff56950c8feaa`。上游新增 8 个提交（含一个合并提交），版本标识为 `1.6.401`。
- 目标：复用上游成熟功能，让毛毛写作获得长篇知识沉淀、资料交换及更可靠的创作体验。
- 范围：长篇转素材包及可选仿写指南、素材/本地技能资料包导入导出、团队 JSON 导入、资料分组删除、更多功能显隐及排序、拆书分批提交和中断恢复、重复章卡防护、编辑器查找替换、自动保存、导航与对话记录迁移恢复。
- 明确排除：上游新增的团队云端广场、市场账号/发布流程调整、官方模型服务退役与迁移、品牌/登录/云端技能替换、自动更新发布源和安装包发布。兼容的模型服务及相关 UI 采用上游 `8041a19` 时的增量，其余功能采用本轮上游提交；本项目版本号保持现状。
- 取舍：复用原有 Electron/Vue、contracts → Preload → Main → Core/Agent 分层及上游测试，不新建应用或第二套资料库。Pi 升至上游要求的 `1.1.0`、TypeBox 升至 `1.3.27`，用于新的消息记录和工具 schema；保留毛毛的依赖与 provider 令牌注入。
- 保护项：登录桥、登录页面、云端技能桥、云端技能服务、毛毛令牌模块和内置毛毛模型目录与本轮开始时逐文件一致；登录服务只保留当前严格 TypeScript 所需的可选字段注解和移除未使用常量，运行时端点、会话、令牌存储与刷新行为未变；Main 初始化与 Preload 认证接口均保留。
- 兼容性收口：将支持文件、冒烟夹具和测试桩统一到 `window.maomaoxiezuo`，补齐模型列表契约的可选描述/API 元数据，并更新品牌字体协议与默认提示词断言；生产认证行为未因这些测试兼容修复改变。
- 验收证据：`pnpm typecheck`、`pnpm lint`、`pnpm build` 均通过；完整 Vitest 回归为 845 个测试套件、4,961 个测试，其中 4,960 个通过、1 个跳过。期间同步修复了旧 `window.deepwrite` 测试桩、品牌字体协议断言、毛毛工作台提示词断言，并让模型列表契约保留可选描述/API 元数据。Electron 分组删除冒烟和拆书/长篇转素材 UI 冒烟通过；完整冒烟通过真实 Preload、SQLite、模板、智能体、对话压缩、语音、语言切换和稿件保护。人工体验 Gate 仍需连续完成长篇转素材、资料包预览导入导出、团队 JSON 导入、分组删除及编辑器导航；自动检查不能代替使用手感判断。
- 回滚：合并前完整源文件快照位于 `/tmp/maomao-upstream-20261012-wtmcZ1/before.tar.gz`，原始哈希、实际移植文件和附加命名空间修复分别记录在同目录的 `before-hashes.json`、`report.json`、`namespace-repairs.json`。仅恢复本轮改动的文件，并删除本轮新增文件；先检查后续修改，不对整个工作区执行 reset/clean。

## Overview

以下为早期迁移草案，仅保留历史背景；当前范围和验收以上方日期记录及仓库 `AGENTS.md` 为准，其中复制 AIONUI 登录和增加发布流程的步骤不作为执行计划。

将 DeepWrite 项目改造为毛毛写作品牌，并集成 AIONUI 项目的以下系统：
1. 登录系统 (authBridge.ts)
2. 云端API接入系统
3. 云端技能系统 (cloudSkillsBridge.ts)

## AIONUI Integration Points

### 1. Authentication System
**Source**: `/Users/pangda/Documents/AIONUI/src/process/bridge/authBridge.ts`
- Google OAuth 登录流程
- 使用 `@office-ai/aioncli-core` 提供的认证能力
- 凭证管理和缓存

### 2. Cloud Skills System
**Source**: `/Users/pangda/Documents/AIONUI/src/process/bridge/cloudSkillsBridge.ts`
- 云端技能目录管理
- 技能安装、更新、回滚
- 技能发布和提交
- 站点会话管理

### 3. Cloud Services
**Source**: `/Users/pangda/Documents/AIONUI/src/process/services/desktopCloud/`
- cloudSkillService.ts - 核心技能服务
- cloudSkillRegistryService.ts - 技能注册表
- cloudSkillPublishService.ts - 技能发布
- desktopCloudAuthService.ts - 云端认证服务
- runtimeProviderSyncService.ts - 运行时提供商同步

## Migration Steps

### Phase 1: Brand Replacement
- [ ] Replace all "DeepWrite" references with "毛毛写作"
- [ ] Update package.json names and descriptions
- [ ] Update HTML titles and meta tags
- [ ] Replace logo and icons
- [ ] Update i18n strings

### Phase 2: Dependencies Integration
- [ ] Add AIONUI dependencies to package.json
  - `@office-ai/aioncli-core`
  - `@office-ai/platform`
- [ ] Install and configure required packages

### Phase 3: Authentication Integration
- [ ] Copy authBridge.ts from AIONUI
- [ ] Integrate with DeepWrite's IPC system
- [ ] Add authentication UI components
- [ ] Connect to model configuration

### Phase 4: Cloud Skills Integration
- [ ] Copy cloudSkillsBridge.ts and related services
- [ ] Integrate skill management UI
- [ ] Connect to agent runtime
- [ ] Add skill discovery and installation features

### Phase 5: API Integration
- [ ] Replace/extend existing model configuration
- [ ] Add cloud API endpoints
- [ ] Integrate cloud model providers
- [ ] Update API key management

### Phase 6: Testing and Verification
- [ ] Test authentication flow
- [ ] Test cloud skill installation
- [ ] Test API connectivity
- [ ] Verify all brand references updated
- [ ] Build and package application

## Key File Locations in DeepWrite

### Configuration
- `package.json` - Main package config
- `apps/desktop/package.json` - Desktop app config
- `apps/desktop/electron.vite.config.ts` - Build config
- `.env.example` - Environment template

### Main Process
- `apps/desktop/src/main/index.ts` - Main entry
- `apps/desktop/src/main/create-desktop-window.ts` - Window creation
- `apps/desktop/src/main/bootstrap-environment.ts` - Environment setup

### Renderer
- `apps/desktop/src/renderer/index.html` - HTML entry
- `apps/desktop/src/renderer/src/` - Vue app source

### Contracts (IPC)
- `packages/contracts/src/` - IPC contracts

## Wave 3: Cloud-Team Dual-Model Workflow

- **Wave 3A:** Added local per-member model/thinking/temperature bindings, strict atomic batch IPC, runtime compatibility fallback, role classification, and the team-detail dual-model assignment bar. Cloud prompts, credentials, and profile authority remain unchanged.
- **Wave 3B:** Added device-local stage-routing preferences, planning/drafting auto-switching that preserves same-stage manual choices, a dismissible writing banner, a three-step onboarding guide, starter prompts, and team-routing summaries/re-entry points.
- **Contracts and Main:** `packages/contracts/src/agent-team-model-binding.ts`, its test, `packages/contracts/src/system.ts`, `packages/contracts/src/preload-api.ts`, `packages/contracts/src/renderer.ts`, `apps/desktop/src/main/agent-team-member-models.ts` and test, `apps/desktop/src/main/agent-team-config-store.ts`, `apps/desktop/src/main/ipc/agent-team-commands.ts`, and `apps/desktop/src/preload/agent-teams-api.ts` / `index.ts`.
- **Renderer:** `apps/desktop/src/renderer/src/utils/dualModelWorkflowPreferences.ts` and test, `composables/useDualModelStageRouting.ts` and test, `components/AgentTeamDualModelBar.vue`, `AgentTeamMemberModelSelect.vue`, `AgentTeamCatalogFeature.vue` and test, `AgentTeamModeSelect.vue`, `WebnovelOnboardingDialog.vue` and test, `WebnovelOnboardingBanner.vue`, `ConversationComposer.vue`, `AgentConversation.vue`, `WritingWorkspaceModule.vue`, `LongWorkspaceModule.vue`, `WorkspaceFeatureModules.vue`, `SidebarProfileMenu.vue`, `LeftSidebar.vue`, and `WorkspaceShell.vue`.
- **Localization and verification:** Updated both locales under `apps/desktop/src/renderer/src/i18n/messages/components/` and the workspace settings messages for the batch success toast. Focused tests cover schema compatibility, atomic persistence, stage routing, onboarding payloads, and team authority. The Renderer language-data budget is now 860,000 B to accommodate web-novel polish, dual-model routing, and onboarding translations; the build check's diagnostic uses the same limit.

## Wave 3C: Real Web-Novel Initialization (published in 1.8.6)

- Rebuilt the lazy onboarding dialog as a three-step workspace, track, cloud-team, cloud-skill, and dual-model setup. Its submit path dynamically imports `useWebnovelOnboardingExecution`, creates or opens the real book, persists selected bindings, merges the optional track block into `AGENTS.md`, applies the active model and team mode, and can send the first prompt.
- Added the idempotent `upsertTrackPresetInAgentsMd` contract helper and localized compact composer stage badge. The Renderer still uses the existing lazy feature route for onboarding; long preset bodies remain in TypeScript prompt data.
- Verification coverage: contract upsert tests, onboarding UI tests, execution-pipeline tests, and existing team/model/lazy-feature regressions. Build budget checks remain the gate for the 1,200,000 B app JavaScript and 860,000 B language-data limits.

## Notes
- DeepWrite uses Electron + Vue 3
- Uses electron-vite for building
- Has monorepo structure with pnpm workspace
- Uses zod for schema validation
- AIONUI uses similar stack (Electron + React)

## 2026-12-09 哈吉米空回复恢复（本地修复，未发布）

- **任务契约**：修复哈吉米线路无正文时重复空跑、错误分类不明和无内容截断被当成完成的问题；保留当前模型、思考档位、工具审批与已有文稿。只改共享运行内核和脱敏诊断，不切换供应商、不自动降档、不发布客户端或修改生产服务。验收以真实 SSE 形状的隔离回归、相邻内核测试、类型检查和生产构建为证据；真实线路稳定性仍需安装更新后验证。回滚仅撤本条列出的源码及文档增量。
- **证据**：只读生产审计确认 Hajimi Gemini 返回 HTTP 200、`finish_reason: stop`、空 `delta.content`、0 输出 token；网关原样转发，不是 Renderer 丢字。另有返回工具调用及非零 reasoning token 的正常样本，不能把所有高耗时都归为空回复。截图无法与某条审计请求精确关联，未据此推断全部空回复的上游内部原因。私有正文、凭据、生产地址和请求标识不写入测试夹具。
- **调研与选择**：核对现有 README、AGENTS、Pi 1.1.0 源码、`agent-turn-retry`、`tool-stream`、云端 writing passthrough 和已有空回复/哈吉米测试。文档站访问受限，改为读取官方 [OpenAI SDK 流式响应定义](https://github.com/openai/openai-node/blob/master/src/resources/chat/completions/completions.ts) 和 [Google SDK FinishReason 定义](https://github.com/googleapis/python-genai/blob/main/google/genai/types.py)；前者区分 stop/length/tool_calls/content_filter，后者明确说明安全过滤可以没有内容。复用当前 SDK、共享重试及日志导出投影，避免新增网络层、依赖和供应商切换带来的维护及兼容成本。
- **实现**：`empty-response-recovery.ts` 将空 stop/toolUse、只有思考、无正文 length 分开。`agent-turn-retry.ts` 对空回复仅追加一次临时的最小步骤续接提示，在原有重试与超时预算内运行；不持久化虚构用户消息，不重放已完成工具。无正文截断直接解释输出上限，内容过滤仍不重试。`ai-diagnostic-record.ts` 与 `diagnostic-export-records.ts` 同步保留 `empty_response / thinking_only / output_limit / content_filter` 分类，继续排除原始响应正文。
- **验证**：新增 `hajimi-empty-response.test.ts`，经实际 Pi SSE 解析、毛毛请求封装和 Agent 验证临时请求变化、后续回合清理、工具仅执行一次、连续空回复停止、隐藏 reasoning 用量、空 tool_calls、无正文 length 和内容过滤；现有 `kernel/empty-response.test.ts` 与诊断投影测试同步覆盖新行为。9 个定向测试文件共 63 项通过；运行时和 Main 类型检查、改动文件 ESLint、生产构建及性能预算检查通过。首屏应用 JS 1,188,055 B / 1,200,000 B，i18n 数据 851,980 B。未运行全量测试、未发布、未用真实用户写作请求验证恢复成功率。


## 2026-12-09 正文去 AI 味四项重构（本地工作树）

目标是避免AI首章自我强化和机械句长约束；复用Core写入/CAS、Vue表单和Zod，无新依赖、IPC或上游目录移植。停止验收自动升格，提供人工单章/多章锚点；S1/S3/S5/S8/S9为提示，保留S21/S17；03独占原文短摘录；local-polish允许60%–150%局部重排并保护事实token。用户原有未提交改动保留，本轮不发布云端包、不生成小说正文。

来源、取舍、原文章节证据、验收结果与文件清单统一记在 [现有去AI味改造计划](docs/anti-ai-webnovel-refactor-plan.md)。Web迁移指标见 [迁移基线](docs/migration/web-migration-checklist.md)。撤销时仅恢复本轮差异，勿重置其他工作树改动；书籍可在锚点栏清空或手动重设，旧格式兼容读取。


## 2026-12-09 六类单智能体残留复查（本地未发布）

- 先扫描资源、双语 Prompt、前端旧入口和锚点兼容；文件与命中行号登记到 [既有去 AI 味方案](docs/anti-ai-webnovel-refactor-plan.md#2026-12-09-六类残留复查本轮扫描基线)。保留开始前的全部工作树改动。
- 复用 writingContextRole、运行时工具/提案审批和 Core AGENTS CAS 写入；不新增框架、依赖或存储格式。Vue 官方 computed 文档已核对，外部上下文工程文章访问受限，不据此宣称有实验结论。
- 技能改为规划/写作/自检/修订阶段约束，旧目录/配置 ID 与 schema 保留兼容；修订遵守授权，剧情样例中的团队/工位不改。同步更新短剧改编参考的 adaptedSha256 与适配说明。
- 运行时移除 hasSubagents 默认委派分支，双语自检允许授权修订；明确正文任务且无结构修改要求时精简目录和管理说明，保留完整读取、定位、连续性与提案审批。
- 旧团队编辑器替换为不可编辑的单智能体提示，清理开书翻译死文案；双模型 no-op 兼容保留。旧首章自动锚点醒目标识，清除/手动替换入口不变，各入口同步提示状态。
- 回滚只撤本轮增量，不 reset 工作区、不改真实作品；无发布、云端更新或用户数据迁移。最终测试及范围限制见上述既有方案。

- 最终验证：4 套件/13 包、i18n、完整 typecheck/lint 通过；15 文件147项定向通过。全量8129项为8072通过/56失败/1跳过；50项修改前复现，2项本轮断言已修复，4项I/O串行复跑通过。全仓未全绿，详细失败清单和复测证据见既有方案文档。
