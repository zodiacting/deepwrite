# DeepWrite to 毛毛写作 Migration Plan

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

## Notes
- DeepWrite uses Electron + Vue 3
- Uses electron-vite for building
- Has monorepo structure with pnpm workspace
- Uses zod for schema validation
- AIONUI uses similar stack (Electron + React)
