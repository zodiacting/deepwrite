# 毛毛写作 仓库约定

## 上游更新与本项目边界

- 功能上游为 `https://github.com/swjybky/deepwrite`；采用按功能移植，禁止用上游目录覆盖本地工作区。更新范围、来源、验证和回滚记录统一维护在 `MIGRATION_PLAN.md`。
- **网页端迁移基线同步（硬性约定）**：`docs/migration/web-migration-checklist.md` 是云端 Web 化的活基线账本。每次功能更新、契约/存储/运行时改造或执行版本打包发布前，必须同步更新该文档顶部的「基线版本」（对齐目标版本号）、第 `1.2` 节量化指标（若首屏体积、文件数或 IPC 数变化）、第 `0.4` 节「迁移前变更登记表」及受影响章节；`pnpm release:win:full` 已内置前置校验，基线未同步至目标版本将直接阻断发布。
- 毛毛写作品牌、包命名空间 `@maomaoxiezuo/*`、`window.maomaoxiezuo` 和 `MAOMAOXIEZUO_*` 运行环境约定必须保留；既有作品文件格式和兼容标识不因品牌更新而迁移。
- 登录与令牌以 `maomaoAuthService`、`maomaoAuthBridge`、`MaomaoLogin.vue`、`maomao-auth-token.ts` 为准；云端技能以 `maomaoCloudSkillService`、`maomaoCloudSkillsBridge` 为准。上游功能更新不得替换这些实现、接口、端点、会话或凭据存储。
- 上游新增的云端市场、账号流程、官方模型服务迁移或发布源，不属于常规功能移植范围；没有用户明确指示时不要接入。新增本地资料包功能复用 Core 写入、预览和冲突校验，不影响云端技能服务。
- 曾经明确删除或停用的功能不得因上游更新而恢复；三方合并必须保留本地删除和入口禁用。当前包括赞助入口、独立官方/免费模型入口、上游技能广场（含入口、账号、浏览、发布和安装 IPC）、团队云端广场、旧版直接资料导入，以及云端技能下载、导出、原文展示和自动全选；云端技能继续仅按当前会话的手动选择授权调用。
- 技能与原生智能体团队统一由毛毛云端管理。真实客户端构造 AgentTeamConfigStore 时必须接入云端来源，应用本地只保存启用/绑定 ID；完整提示词、默认包和技能包只在 Main/Agent 内存中使用。不得恢复本地下载、安装、导入、导出、提示词覆盖或离线缓存回退。团队公开 IPC 用 AgentTeamCatalogViewSchema，不能传 AgentTeamProfile 正文；隔离测试可用本地 store。
- 技能来源调整要覆盖开书、作品改绑、模板和实际发送，不能只替换技能库页面。作品 `linkedSkillIdsByKind` 的 `cloud:<skillId>` 只代表用户选择，不代表授权；通过既有云端技能服务在运行时鉴权，不从本地 SkillLibrary 查找或复制正文。相同技能按读取范围与会话补选去重，不能因恢复作品绑定而自动全选云端目录。

按任务读取相关代码与文档；以下是新增或修改代码时需要守住的项目边界。

## 界面默认语言

- 毛毛写作默认简体中文（`zh-CN`），新配置和启动异常兜底不得使用跟随系统语言；保留用户主动选择英文或跟随系统的能力。

## 基础能力介绍

毛毛写作 的基础核心能力是创作空间、素材库、技能库和设置页面；它们共同构成日常写作与管理的主流程。

| 能力 | 作用 |
| --- | --- |
| 创作空间 | 管理短篇、剧本和长篇作品，围绕阶段、章节与正文开展编辑和智能体协作。 |
| 素材库 | 保存可复用的素材条目，并按作品需要关联和读取。 |
| 技能库 | 保存可复用的写作方法与技能条目，供作品和智能体按需使用。 |
| 设置页面 | 管理模型、智能体、正文文本、外观等基础配置。 |

- **支撑机制：**基础能力共用智能体机制（模型与提示词配置、作品上下文、素材与技能读取、受控工具和修改提案）及文本机制（本地 Markdown、编辑与预览、正文格式、差异审阅和版本安全保存）。修改这些机制时，应检查其对四项基础能力的影响。
- **扩展能力：**侧边栏“更多功能”中的聊天、修改分析、短篇/长篇拆书、文风比对、同步与备份等建立在基础能力之上；扩展功能复用既有的智能体、文本、协议和存储机制，不另建平行实现。其中需要智能体的能力统一走下文的扩展智能体服务。

## 项目布局与职责

毛毛写作 是 pnpm workspace，`apps/desktop/` 是唯一桌面客户端。根目录 `package.json` 提供开发、检查和打包入口，依赖版本由 `pnpm-workspace.yaml` 的 catalog 管理。新增能力先放入现有分层，不另建平行应用、协议或打包入口。

| 位置 | 职责 |
| --- | --- |
| `apps/desktop/src/main/` | Electron 窗口、配置与密钥、安全 IPC、Utility 监管 |
| `apps/desktop/src/preload/` | `window.maomaoxiezuo` 专用 API 与请求、响应校验 |
| `apps/desktop/src/utilities/` | Core 本地存储、Agent 运行、Tool 受控执行 |
| `apps/desktop/src/renderer/` | Vue 工作台、界面状态与会话编排 |
| `apps/desktop/src/extras/` | 由 Main 注册的可选能力，含扩展智能体服务 `extras/agents/`；对应界面放在 Renderer 的 `extras/` |
| `apps/desktop/scripts/` | Electron 冒烟、安装包验证与构建钩子 |
| `packages/contracts/` | 命令、事件和领域模型的 Zod 契约 |
| `packages/pi-runtime-adapter/` | Pi 运行时、工具 schema 与受控工具适配；`kernel/` 为共享运行内核，`extras/` 为扩展智能体定义 |
| `packages/shared/` | 无业务语义的共用工具 |
| `tools/` | 边界检查、运行时与打包编排 |

## 进程、协议与写入边界

- **IPC 与凭据：**Renderer 只从 `@maomaoxiezuo/contracts/renderer` 引入契约运行时值；不得直接引入 `electron`、`node:`、Pi SDK 或 `@maomaoxiezuo/pi-runtime-adapter`。Provider 凭据和模型密钥只留在 Main / Agent。跨进程通信使用 `@maomaoxiezuo/contracts` 的 Envelope 命令与事件，不开放任意 IPC 通道。
- **契约变更：**新增命令、事件、清单字段或 Preload API 时，先更新 `packages/contracts` 的类型与 schema，再接通 Preload、Main 路由和相应 Utility；Renderer 所需的契约运行时值还要从 `packages/contracts/src/renderer.ts` 导出。Preload 只暴露经过双向校验的专用方法。
- **本地写入：**Core Utility 是本地项目与路径注册表的唯一写入者，写入须保持原子性。本地作品以文件夹存放，清单为 `deepwrite.json`，正文与设定为 UTF-8 Markdown；短篇、剧本、素材库和技能库由 `folder-catalog-store` 管理，长篇由 `long-project-store` / `long-workspace-service` 管理。Agent 读取作品须经 Main 授权的 Core 只读桥；修改文稿须先展示 proposal 差异，用户接受后才由 Core 落盘，并处理版本冲突。
- **界面组织：**`WorkspaceShell.vue` 是工作台壳，默认三栏写作面留在入口，其他领域界面按现有 `lazyAppComponents` 按需加载。界面状态放 `stores/`，跨组件流程放 `composables/`，领域页面放 `features/` 或 `extras/`；业务写入留在 coordinator / Utility handler。可选能力沿用 Main `extras/`、Renderer `extras/` 和同一套 contracts。
- **智能体运行分域：**所有智能体共用 `pi-runtime-adapter/src/kernel/` 的运行内核（模型接入、重试、超时、工具流、用量事件、中止）。创作空间和资料库经 `session.prompt` 进入创作域（`workspace-run-plan.ts`）；“更多功能”的智能体（聊天与各类分析）经 `extrasAgent.run` 进入扩展域，不得再向 `session.prompt` 载荷或 `WorkspaceRuntimeContext` 添加扩展功能字段。
- **扩展智能体服务：**
  - **协议：**contracts 的 `extras-agent/` 定义智能体 ID、档案、任务输入、结果和命令。Renderer 只传 `profileId`，档案由 Main 的 `ExtrasAgentConfigStore`（`config/extras-agents/<agentId>.json`）权威解析，聊天所需的作品、模型和用量快照也只由 Main 的 `resolveExtrasTask` 读取；预算经 `assertExtrasAgentBudget` 在 Renderer 预检、Main 与 Agent 复核。
  - **两种交互：**分析类是一次性任务（`ExtrasTaskAgentDefinition`），每次运行由任务生成用户消息；聊天是对话（`ExtrasConversationAgentDefinition`，ID 见 `EXTRAS_CONVERSATION_AGENT_IDS`），运行请求必须携带 `conversation` 轮次（消息、历史、附件），Agent Utility 按 `conversationKey` 缓存对话。
  - **定义：**每个智能体在 `pi-runtime-adapter/src/extras/agents/` 有一份定义。系统提示词统一为“档案提示词 + 不可编辑的 `【名称运行边界】`”；工具只能由开发者在定义里从 `extras/tools/` 组合，不向用户开放。分析结果经结果工具或 `finalOutput` 统一发出 `extras_agent.output_updated`。
  - **界面：**分析页面用 `extras/agent-runtime/startExtrasAgentTask` 运行任务，不在页面里重复会话、事件过滤、停止与销毁逻辑；聊天复用 `useAgentConversation`，由 `sendAssistantMessage(task)` 经 `send-transport.ts` 发往扩展域。
  - **新增步骤：**依次补 contracts 的 ID、档案与输入 schema、结果类型和用量模块映射，`profile-catalogs.ts` 的内置档案（需要 Main 权威数据时再补 `task-resolver.ts`），`extras/agents/` 的定义与 Faux 响应，`resolveExtrasAgent` 注册，最后接页面。
- **进程与打包：**打包入口包括 Main `src/main/index.ts`、`core-entry` / `agent-entry` / `tool-entry`、Preload 和 Renderer。改动进程入口、Utility 或安装包 `files` 时，同步检查 `apps/desktop/electron.vite.config.ts`、supervisor 启动路径、冒烟脚本和 `pnpm lint:boundary`；改变运行时依赖的打包方式时还要检查 before-build 钩子与安装包内运行。

## macOS Codex 下的桌面启动与验收

- macOS 的 Codex Seatbelt 沙盒拒绝 Electron 对 WindowServer 和 LaunchServices 的访问，进程可能在业务代码执行前以 `SIGABRT` 崩溃。隐藏窗口、`detached: true`、复制二进制到临时目录和 Electron 的 `--no-sandbox` 参数都不能解除这个外层限制。
- 开发、预览、桌面冒烟和视觉探针入口必须在创建临时工作区、启动服务或拉起 Electron 之前调用 `tools/electron-launch-environment.mjs` 的 `assertElectronLaunchAllowed()`。新增桌面启动脚本时沿用这个检测；纯校验工具只在真正需要原生运行时检查，不影响跨平台静态检查。
- 收到 `MAOMAOXIEZUO_ELECTRON_SANDBOX` 后，不在沙盒内重复启动或尝试用环境变量隐藏沙盒状态。桌面验收需为具体命令申请沙盒外执行，或由用户在系统终端启动；保留通常的项目沙盒设置。
- 不直接从沙盒运行 `pnpm exec electron`、`electron-vite dev/preview` 或 Electron 二进制绕过启动检测。静态检查、单元测试和构建可以继续在沙盒内完成，不能把受拦截的桌面验收报告为通过。

## 代码质量与验证

- 用户固定发布约定：每次打包、发布默认不运行全量测试，不使用 `pnpm verify` 或 `release:win:full --verify`；使用 `pnpm release:win:full` 完成生产构建、性能预算、包内容/构建溯源及 COS 公网校验。只有用户当次明确要求全量测试才启用；不得因“改动面大”自行升级到全量验证。
- `.editorconfig`、`prettier.config.mjs`、`eslint.config.js` 是格式与静态检查的统一来源。只格式化任务涉及的文件，不因功能修改带入无关的大面积格式变化。按改动运行相关检查；根目录可用 `pnpm format:check`、`pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build` 和完整的 `pnpm verify`。
- 文件行数是评审提示，不是机械硬门槛。以下建议上限用于新文件及本次实质修改的模块；按格式化后的手写物理行计数，空行、注释和 Vue 的各区块均计入，生成代码与大型静态数据除外：

  | 文件 | 建议上限 |
  | --- | ---: |
  | Vue 页面或工作台壳 | 400 行 |
  | 可复用或局部 Vue 组件 | 300 行 |
  | store、composable、service、handler、Pi adapter | 300 行 |
  | contracts 类型与 schema | 350 行 |
  | Main / Utility 入口、Preload 白名单 | 200 行 |
  | `shared` 纯工具、构建配置与 `tools/` 脚本 | 250 行 |
  | 独立 CSS | 300 行 |
  | 测试文件 | 500 行 |

- 超出建议上限或出现职责混杂时，先去除重复，再按 UI、状态流程、协议、特权操作等真实职责拆分，保持明确接口和单向依赖。不要为了凑行数压缩代码或制造转发层；较长但内聚的模块可以保留，并在评审时说明原因。测试优先验证可观察行为与失败路径；跨进程、安装包等改动还需相应的集成或桌面验证，不能以类型检查或构建代替运行验证。

## 测试数据中的敏感信息

- 登录与技能运行验收优先复用当前 Main 的专用 API；自动化回归使用隔离 profile 和测试凭据。不要用第二个 Electron/AuthService 实例读写正在使用的真实 `userData` 登录文件或刷新真实令牌，避免轮换冲突导致主窗口会话失效；只读验收也不得隐式调用真实刷新流程。
- 测试代码、夹具、快照、示例请求、Mock 数据和日志不得包含真实接口地址、服务器 IP、生产域名或可用凭据。示例地址使用 `example.test` 等保留测试域名，凭据使用明显无效的占位值；确需读取本地值时，只能在运行时从已被 Git 忽略的环境文件获取，不能把值写进快照或输出。
- 检查本次新增或修改的测试材料是否泄露信息；发现泄露时先移除明文，并轮换已经暴露的凭据。

## 前端反馈与布局

- 表单校验、操作错误、成功和普通提示使用不占布局空间的 toast、message 或 notification；无需用户处理的提示自动消失。临时错误或警告不得插入表单、弹窗和按钮之间，避免高度变化与按钮跳动。
- 只有必须由用户确认才能继续的风险操作使用模态确认。字段说明可作为稳定辅助文案，但不承载临时错误或警告。

## 前端视觉、主题与控件

- 新页面和弹窗沿用现有容器层级、间距、圆角与控件样式；拆书分析等复杂页面以设置页为参照。颜色优先使用 `--surface-main`、`--surface-raised`、`--surface-muted`、`--surface-hover`、`--surface-selected`、`--theme-line`、`--theme-line-soft`、`--text-primary`、`--text-secondary`、`--text-tertiary`、`--accent`、`--accent-soft`，避免给普通容器另设固定色板。
- 与“设置 → 外观”实时联动：主题模式、强调色、背景色、前景色、UI 字号和可读性设置变化后应即时生效。`Teleport` 弹层同样使用根节点主题变量；检查浅色、深色和自定义强调色下的对比度，以及紧凑窗口和允许的字号范围，避免固定高度导致裁切。
- 业务表单中的列表选择框复用 Renderer 的 `PopupSelect`，保持尺寸、焦点、禁用态和交互一致，不混用原生 `<select>`；弹窗中的菜单须高于弹窗且不被裁切。
- 保存、创建、确认等主操作使用现有中性深色实心按钮；红色危险按钮只用于删除持久数据或不可恢复的覆盖；只清空临时内容的操作（如重新开始一次分析）使用普通主按钮。

## 常见 Bug 注意

- **初始文风只有一句说明，正文没有读真实样章：**初始锚点使用固定受鉴权来源的专用单片段投影，独立于技能复选框，展示书名/作者/章节和原文；完整技能与片段库仍不下发 Renderer。复用 Core CAS 和锚点串行化保存，发送前回读最新作者选择。正文在首个模型请求前必须实际读取真实片段，缺失/损坏/失败停止；风格描述、统计指纹与自动首章不能充当真实样章。手选章节/真实片段优先，不以云端初始值覆盖。回归覆盖窄投影、模型可见片段、缺失阻断、手选覆盖和并发；源码/构建通过与已发布/进程生效分别报告。


- **开书提问后一直处理，十分钟后失败：**模型已进入 `ask_user_question` / 写入审批时，人工等待不能消耗执行预算。复用 `RunLifecycle` 暂停并保留剩余时间，全部排队问题结束后再恢复；停止、取消和终态清理仍有效，准备阶段及实际模型/工具执行仍有截止。Renderer 在等待卡片时也不得因迟到工具事件重启空闲超时。沿用 `kernel/run-drain.test.ts`、`kernel/write-approval-gate.test.ts` 及 `useAgentConversation.user-input.test.ts` 回归；必须验证卡片出现、超出预算后可回答及完整完成，不能用“已开始请求”冒充成功，诊断只记脱敏事件标识。

- **开发服务退出后重载白屏，恢复服务仍停在错误页：**首次`loadWindowRenderer`兜底不能覆盖后续重载失败。复用`recoverDevelopmentRenderer`在开发页首次成功后监听主文档`did-fail-load`，实际失败才回本地界面；过滤取消、子页和其他URL，合并事件并防递归，恢复失败不得调用会退出Main的启动失败流程。用隔离Electron验证先成功、断开开发服务、再重载及后台进程保留；旧Main需要重启才能启用补丁，不因Renderer状态陈旧就认定真实任务已经结束。
- **已选技能却未加载，仍输出完整剧本：**
  - **根源：**把所选技能仅作为可发现的工具候选，模型可以跳过；加载失败又静默降级。固定正文格式独立存在，不能用格式正确证明技能或团队实际执行。
  - **守则：**复用`workspace-selected-skills.ts`与共享内核，在首个模型请求前真实加载所选云端入口并记录脱敏工具事件，参考保持按需读取；Renderer/Main准备失败停止本轮。每轮重建私有技能上下文，普通/只读成员显式接收同批方法，pure-bare保持隔离；不把正文暴露给Renderer或写入本地缓存。
  - **验证：**覆盖不主动调工具的模型也先加载、取消选择不残留、部分失败不创作、日志脱敏与成员交接。构建通过不等于旧Main/Agent进程已生效，切换前核实正在运行的任务并保护已有稿件。
  - **角色工具边界：**加载校验忽略正文首尾空白，不能把规划/审稿工具的 trim 当成挂载失败；正文中间缺失仍须阻断。题材方法/语流摘录经过筛选后保留 `【技能：…】` 或 `[Skill:…]` 标头，确保公开工具摘要继续脱敏。回归使用带末尾换行的真实参考卡，贯穿预载、角色工具与事件摘要，不只测试匹配器。
  - **会话恢复：**补选不能仅留在内存Map；只把技能ID写入现有会话元数据与增量journal，覆盖快照、异步历史详情和会话切换恢复。显式取消不能被迟到恢复覆盖，新对话不继承补选；恢复选择不等于恢复授权，每次发送仍由Main鉴权。认证烟测分别按调用ID核对准备加载与模型工具，不能用旧工具总数误判重复执行。
- **开发更新后原书消失、点击长篇白屏：**页面销毁不等于 Pinia 共享 store 销毁。组件/session coordinator 的清理只停止本实例的重试、编辑器引用与回调，不能调用共享长篇 store 的终态 `dispose()`；终态清理由 store 的 `onScopeDispose` 随 Pinia scope 执行。修改 Shell 依赖后须验证旧协调器销毁、同一 Pinia 下重新挂载、原书/关联剧本往返，以及旧请求迟到不覆盖新状态。仅单测新建 Pinia 不能覆盖该回归。选书归属也不能直接用侧栏的递归包含关系：关联剧本虽嵌套在原书下，仍是独立作品；`composerContextNavigation` 的当前作品、阶段及默认跳转须在嵌套作品边界停止。
- **进入剧本了，但人物/情节点/伏笔只在原著，规划只留聊天：**
  - **根源：**仅保存来源关联和大纲交接，把“能查询来源”误当成完整资料承接/保存流程。
  - **守则：**复用`script-adaptation-preparation.ts`和Core的`transactManagedBook`，一次事务承接原生人物卡、原著资料/映射及进度；承接副本不算作者确认。两个保留改编阶段只属于关联剧本，不得合并进全局阶段定义，防止下一部作品继承空资料并冲突。`SCRIPT_ADAPTATION_WORKFLOW`同源传给主写者、pure-read成员及云端包生成器；确认结果经既有提案写入原生人物/剧情/大纲/剧集文件，进度只记实际保存证据。旧稿幂等补齐、不重复同名卡、不覆盖手改；来源变化回读比较后更新，不静默刷新副本。
  - **验证：**隔离新建/旧稿、重复/并发/重启、长人物档案分页、同名手改、来源缺失/变化、文件占用/容量失败回退，以及Main读桥只授权关联剧本资料。桌面验证沿用`electron-smoke.mjs --decomposition-only`，自动保存证据不替代人工连续改编和连读。

- **改编有原文，但短信漏句、原对白被概述或人物无依据下判断：**
  - **根源：**将plan/章卡/团队摘要当作写作事实源；原著工具可用但写前未核对，审稿只看主线功能等价。
  - **守则：**复用 `adaptationSourceRequirements` 向主写者及pure-read成员传递来源要求；目标段落及必要上下文按同版逐字原文核对，摘要只导航。完整保留信息载体和可演原句，用户批准改编优先；判断强度不得超过角色已知来源，不为闭环造证据。正文与核验记录分开，17号独立监督最终同版稿。
  - **验证：**见 `script-adaptation-tools.test.ts` 的跨页原文和共享提示测试、云端包授权加载测试及审稿技能行为案例；这些检查不代表真实模型持续遵守或人工连读质量通过。

按“现象 → 根源 → 守则”记录已经出过、容易重犯的问题；新增条目沿用这个格式，并附上可复用的实现位置。

- **长对话中途 401，前面的工具已经完成：**
  - **现象：**任务开始可调用模型，多轮工具调用后报 `UNAUTHORIZED/AUTH`，手动重新登录才能继续。
  - **根源：**把启动时 access token 固定在 Agent runtime；Main 后来续期，运行中的主/子智能体、摘要和搜索仍用旧凭证。
  - **守则：**云请求经 `maomao-authenticated-fetch.ts` 每次从 Main 取当前凭证，提前续期并仅对账号 401 恢复一次；沿用 `maomaoAuthService` 的单次并发刷新，迟到 401 比较被拒令牌，账号切换以每次登录的内存 capability 隔离。刷新结果不得覆盖重登/退出；不得重放已完成工具或已开始输出的流，也不得用定时器或重新登录掩盖逐请求取证缺口。refresh token 不进入 Agent、Renderer 或日志。
  - **验证：**用隔离 profile/假凭据推进多次有效期并覆盖并发、迟到 401、刷新拒绝、取消与登出/重登竞态；真实 Electron `cloud-skills-smoke.mjs` 验证 Main/Agent 桥和工具完成后恢复，不触碰正在使用的真实登录。模拟时间不能冒充真实多日稳定性。
- **操作一次，整页闪烁：**
  - **现象：**智能体团队切换启用时，列表与编辑器里所有开关、按钮同时降到 50% 透明再恢复；同类型还会短暂出现两个“已启用”。
  - **根源：**把一次几十毫秒的请求提升成页面级 pending 标志（`agentTeamSaving`），再让每个控件都把它绑到 `disabled`，往返期间整页变灰又恢复。开关又靠原生 checkbox 自己翻转，显示值与数据脱节，失败时也不回滚。
  - **页面级状态：**`saving` / `loading` 只留给确需阻断的显式操作（保存、创建、安装、删除），且只影响触发它的按钮；不得借它改动无关控件的 `disabled`、透明度，也不得用 `v-if="loading"` 整块替换已有内容。
  - **即时操作：**开关、勾选这类可逆操作先乐观更新，再用 Main 返回的快照收敛，失败时提示并从权威数据恢复，不拉起页面级 `saving`；并发请求用序号丢弃过期回复。参考 `useAgentTeamCatalogCoordinator.setAgentTeamEnabled`。
  - **受控控件：**显示值只来自数据（`:checked="modelValue"`），变更事件只上报请求，随后把 DOM 对齐回数据。不要用 `preventDefault` 抢回状态，Vue 在微任务里的更新会被浏览器的取消激活覆盖。参考 `AgentTeamSwitch.vue`。
  - **共用规则：**像“每种类型只启用一个团队”这类业务规则，放 contracts 的纯函数（`withAgentTeamEnabled`），Main 落盘与 Renderer 预览共用，避免两侧漂移。
  - **验证：**闪烁不能靠肉眼、类型检查或源码断言确认。在 Browser 窗格用临时 harness（真实组件、真实 store 与 coordinator、带延迟的假 api），用 `setInterval` 或 `requestAnimationFrame` 逐帧采样关键控件的 `checked`、`opacity`、`disabled` 与布局高度；点击后应只有一次状态变化，没有中间态。harness 放在 scratchpad，用完删除。
- **一次输出超限，重试也一样失败：**
  - **现象：**整书拆解的名册员思考两分钟后结束，工具调用 0 次，报“子智能体没有生成可交接的摘要”；同一分片重派时用量一模一样，反复失败。
  - **根源：**名册分片固定 1000 个名字，且要求一次工具调用交出整片名册（数万 token 的 JSON），超出模型单次输出上限（思考与正文共用 `maxTokens`）。回复在思考中被截断（`stopReason: "length"`），子智能体生命周期却当作正常结束并误报原因；重派时输入不变，失败必然重演。
  - **输出定额：**凡是一次调用交出的内容会随书变长的单元，都按阶段模型的配置动态定额：`decompositionCallOutputTokens`（`maxTokens` 扣除思考档位份额后封顶），以及由它派生的 `decompositionBatchLimit`、`decompositionProseCharacters`，不写死条数。列表型成品（编年、主线分卷、伏笔线、设定条目）用 `more` 分批，由 Core 暂存在任务目录 `drafts/`，重试时从暂存处续交。名册只让模型输出编号决定（`registry-plan`），次数、章号、别名和合并由 Core 计算；跨分片合并先由程序完成，只把候选簇交给模型。
  - **截断处理：**`stopReason: "length"` 不是正常结束。子智能体由 `createSubagentReplyGuard` 提示“拆小批次”后继续，次数用尽时明确报“超过模型单次输出上限”；不要原样重发同一请求。
  - **验证：**用小 `maxTokens` 加高思考档位的模型配置跑 Core 流程测试（参考 `registry-flow.test.ts`），并用 Faux 截断回复覆盖子智能体（参考 `subagent-reply-guard.test.ts`），确认分片变小、分批暂存可续交、截断时报出真实原因。
- **全部单元完成，最后却报完成记录超限：**
  - **现象：**拆书进度达到 100%，收尾时报“完成记录超过大小限制”，随后又出现 `[object Object]`，继续任务也无法读取。
  - **根源：**`completion.json` 复制所有单元的输出引用，写入允许 32 MB，读取却只允许 1 MB；账本已提交后回读失败。Renderer 收尾检查又直接 `String(cause)`，丢失跨进程错误载荷中的消息。
  - **守则：**任务状态和完成日志的写入、读取及事务恢复共用大小上限；完成日志仅保存账本改变的单元引用，同时兼容旧版完整引用日志。界面使用 `getErrorPayload` 读取结构化错误。参考 `job-state-store.ts`、`completion-ledger.ts` 和 `useLongBookDecomposition.ts`。
  - **验证：**用 1910 个单元生成超过 1 MB 的旧完成日志，验证重启读取、完成保存和超限拒绝；模拟账本提交后、回执刷新前中断，确认继续只补齐收尾、所有单元仍已完成且账本只有一条。参考 `job-state-store.test.ts`、`completion-recovery.test.ts` 和 `process-recovery.test.ts`。
- **改编刚启动就报来源变化，导入来源通过而拆解来源失败：**
  - **现象：**同一拆解成果未被修改，新建或继续改编仍报“来源正文或结构已改变”。
  - **根源：**读取名册时重新生成的 `updatedAt` 被纳入来源内容指纹；仅测试 TXT 导入没有覆盖这条来源链路。
  - **守则：**内容指纹排除读取时生成的时间等瞬态元数据，保留实际名册、章节、正文及版本变化校验；Core 与 Agent 使用同一证据预算函数。参考 `long-book-transformation/source.ts`、`commands.ts` 与 Agent 的 `longMaterialGuideEvidenceTokens()`。
  - **验证：**覆盖每种来源与改编/精编模式，至少验证连续读取、服务重启、方案审批、正文落盘回读和真实来源变化拒绝；参考 `decomposition-source.test.ts` 与 `smoke-long-book-transformation-renderer.ts`。源码通过不得等同安装包通过，报告时核对安装包构建来源。

- **补了新入口，用户原来的按钮仍回旧任务页：**
  - **现象：**原书菜单能对话改编，但拆书完成页“继续改编 / 精编”、素材模式历史任务或更多功能仍打开批量进度页，规划与写作再次断链。
  - **根源：**只验证新入口或续写模式，未追踪用户实际点击按钮的组件事件、Shell 路由和历史来源类型。
  - **守则：**所有对话接续复用 `decompositionWritingContinuation.ts`；素材任务复用 Core `writing-source.ts` 保留原文及成果，不重跑模型、不覆盖原素材或原任务。旧批量任务显式停止后再用 `conversation-handoff.ts` 携带规划及已有目标，不丢稿、不重复建稿。
  - **显式改编用途：**界面“改编模式”复用续写拆书引擎，用可选 `writingIntent` 单独保存后续目的，不能通过聊天文字或素材写入类型猜测。Core 返回权威用途；改编完成按钮直接进入原书下剧本，先用现有会话 registry 恢复来源规划，避免导航到原书才能取到上下文。已完成历史任务只改用途，不重拆或修改回执；完成区仍恰好两个按钮。复用 `smoke-decomposition-adaptation-renderer.ts` 验证三种来源、重开、重复进入及不开写。
  - **验证：**必须点击真实的素材任务完成页按钮并覆盖重复进入、更多功能及旧任务；源码断言或单独测试原书菜单不能替代入口验收。复用 `smoke-writing-continuation-renderer.ts` 和现有拆书/改编桌面冒烟，人工连续创作判断仍由作者完成。
  - **对话交接：**仅接通菜单不能算原书到剧本闭环。主智能体必须能用 `open_adaptation_workspace` 交接，`scriptAdaptationRequests.ts` 只在成功工具和原回合完成后复用 `scriptAdaptationHandoff.ts`；停止、错误、切换作品不误跳。追加规划校验版本并防重复，正文仍走普通提案。用 `smoke-script-adaptation-renderer.ts` 验证真实对话工具、原书下的剧本、规划回读、重复进入和等待命令，不能让模型的“已创建”文字冒充落盘。
  - **跨会话与正文：**关联剧本按原书复用，不能用当前规划会话 ID 决定再建一部；菜单与工具交接都要保存新增规划，保留前后会话成果的授权关联。作者明确要求开写时用 `writing_task` 接续既有消息队列，要求等待则省略。复用 `smoke-script-adaptation-writing-renderer.ts` 实际验证创建分集、接受/拒绝、Core 回读及重载续写，并显式设置夹具的审批模式；进入空间或聊天里有正文不等于已保存。

- **单智能体界面收口后仍冒出双模型：**
  - **现象：**开书移除了团队配置，对话徽标、写作引导、侧栏或润色仍显示双模型，旧启用偏好又在切阶段时替换当前模型。
  - **根源：**按用户指出的单个页面修补，未沿控件事件、Shell/composable、偏好恢复与隐式动作追踪全链路。
  - **守则：**创作空间只使用当前会话模型；同类入口下线须核对开书、短篇/剧本/长篇对话、侧栏/个人菜单、引导、五步操作、润色、旧会话/偏好和旧组件。旧双模型存储仅作反序列化兼容，`enabled` 归一为 false，禁止经阶段、readiness、引导或润色重选模型。普通模型选择器和内部局部校验 Pass 保留。
  - **验证：**复用 `ConversationViewBehavior.test.ts`、`AgentTeamDualModelBar.test.ts` 的入口边界，以及 `WebnovelOnboardingDialog.test.ts`、`AgentConversation.webnovel-starter.test.ts`、`useWebnovelPolishActions.test.ts`、`useDualModelStageRouting.test.ts` 的实际操作/旧启用偏好回归。报告源码、运行中版本和发布产物各自的验证范围，禁止把源码修改等同已安装版本已更新。
