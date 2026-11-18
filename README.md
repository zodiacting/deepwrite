# 毛毛写作

技能与智能体团队由毛毛云端统一管理，联网鉴权后读取使用；客户端只保存启用与绑定 ID，不提供本地下载、导入或导出。团队成员与提示词的默认配置通过现有云端技能管理发布，模型与外观设置独立保留。

在“智能体团队”打开团队详情，可为每个成员选择调用模型。默认“继承当前模型”，也可指定当前可用的云端模型；选择自动保存到本机，下次运行生效。指定模型使用自身默认参数，模型失效时需重新选择或切回继承。成员模型绑定适用于该团队参与的作品，不会修改云端提示词。

开书或修改作品绑定时，可按用途多选当前账号的云端技能。作品保存技能引用，各阶段按读取范围使用；对话框还可补选当前会话的技能，调用时重新检查云端授权。

上游技能广场已停用，技能入口统一使用毛毛云端技能库；旧版广场设置会自动移除，旧接口请求也会拒绝。

短剧编剧室与4个配套技能已发布云端，17个编剧岗位可在剧本工作区调用；新配置默认启用，已有团队选择保留。2026-11-16已发布AI剧正文模板及原著来源忠实性内容1.2.1与Windows x64 1.8.2，统一第13项正文格式，每集不夹简介、人设或审稿说明；1.8.1修复四技能同选资源超限，1.8.2补上写前原文对照、原句保留和独立因果核验。详情及发布回执见[短剧编剧团队](./docs/短剧编剧团队.md)。源码仅供云端维护，不作为客户端本地技能来源。

改编资料承接：新建或首次打开旧关联剧本时，将原著人物档案承接为剧本人设条目，并在现有剧情目录保存“原著资料与改编映射”和“改编进度”。原著仍是事实源，承接副本标待确认；编剧室把确认的人物调整、主线、伏笔集场安排和分集映射经原有提案保存，再继续剧集写作。重复进入不重复资料，已有同名人设、手改及正文保留。运行时与云端团队/技能共享同一流程契约；1.2.4技能内容与Windows客户端1.8.3均已发布，详情见现有迁移记录。

Windows x64 1.8.4 已发布改编流程引导、保存确认和入口收拢。小说改编从哪里开始、每一步做什么、如何确认保存及中断后继续，见[小说改编剧本：逐步操作指南](./docs/短剧编剧团队.md#novel-to-screenplay-guide)。

本项目的品牌、登录与云端技能体系由毛毛写作维护。上游功能移植范围与验收记录见 [MIGRATION_PLAN.md](./MIGRATION_PLAN.md)。

[中文](./README.md) · [English](./README.en.md) · [下载安装包](https://github.com/swjybky/deepwrite/releases)

> 面向创作者的本地优先 AI 写作智能体工作台。

DeepWrite 将模型、提示词、写作技能、素材、文稿和工具组织在同一个桌面应用中。智能体可以理解当前作品的上下文，参与人物、剧情、大纲和正文创作，调用受控工具修改真实文稿，并将每一次变更交给你审阅。

![DeepWrite 主工作台：左侧资源树、中间智能体对话、右侧内容编辑器](./docs/images/workspace-overview.png)

## 主要特性

- **三栏写作工作台**：在同一界面管理项目与上下文、和智能体协作、阅读或编辑实际内容。
- **面向流程的专业智能体**：按人物、剧情、大纲、正文和分节写作等阶段组织不同职责。
- **可审阅的文稿修改**：所有写入先展示差异，接受后才保存，避免智能体静默覆盖正文。
- **本地优先的数据管理**：作品以 `deepwrite.json` 和 UTF-8 Markdown 文件保存，可使用 Git、同步盘或其他文本工具继续管理。
- **自选模型与服务**：支持添加自己的模型服务，并按智能体或任务切换模型与思考等级。
- **素材库、技能库与子智能体**：按作品绑定所需资料与能力，也可以组建子智能体团队处理复杂任务。
- **拆书与写作分析**：短篇与长篇拆书、修改分析和文风比对，把分析结果沉淀为可复用的素材或技能。

## 工作方式

### 在一个视野内完成创作

DeepWrite 参考 Codex 的交互方式，将写作过程中最常用的内容放进清晰的三栏布局：

- 左侧：作品、章节、素材库、技能库与常用功能
- 中间：智能体对话、思考过程、工具执行与修改建议
- 右侧：人物、剧情、大纲、正文、素材或技能的实际内容

选择不同的创作阶段或章节时，DeepWrite 会切换对应的智能体和上下文。浏览素材与技能不会打断当前文稿，章节也可以通过独立标签快速切换。

![智能体协作写作与正文编辑](./docs/images/agent-manuscript.png)

### 让专业智能体参与写作流程

短篇创作提供多种职责明确的智能体：

- 人物智能体：设计人物、关系、动机与人物弧光
- 剧情智能体：规划主线、导语钩子、冲突、转折与结局
- 大纲智能体：将人物和剧情整理为可执行的分节大纲
- 正文专家：统筹正文结构、审阅成稿并完成润色修改
- 分节写手：围绕当前章节写作，保持情节、人物与文风连续

每个智能体都可以配置系统提示词、欢迎快捷指令和模型。短篇与剧本智能体还可以配置资料读取范围；长篇各阶段共享设定、剧情、正文与连续性账本，并可分别控制可读取的素材和技能类型。主智能体也可以带领子智能体团队协作。

### 审阅后再写入文稿

智能体不会直接覆盖你的文本。每次写入都会先生成差异对比，你可以查看新增和删除内容，再决定接受或拒绝。只有接受后的修改才会保存到本地；如果文稿已被其他操作更新，DeepWrite 会保留较新的版本，避免静默覆盖。

![智能体修改 Diff 与接受或拒绝操作](./docs/images/edit-diff.png)

### 管理本地作品与知识库

DeepWrite 支持：

- 新建或打开本地作品
- 管理人物、剧情、大纲与多个正文小节
- 创建素材库和技能库，并维护 Markdown 条目
- 将指定素材库、技能库或资料分组绑定到作品
- 导入旧版书籍 ZIP，并转换为当前文件夹结构
- 自动恢复未保存草稿和最近的智能体会话

数据使用开放的本地文件格式保存，不会被锁定在应用内部。

### 使用自己的模型

你可以在模型配置中添加自己的 API 服务。当前支持：

- OpenAI Completions
- OpenAI Responses
- Anthropic Messages
- Google Generative AI

模型密钥不会暴露给页面渲染层。不同模型可以设置默认思考等级，也可以在对话过程中按任务切换。

## 安装与使用

### 使用安装包

前往 [GitHub Releases](https://github.com/swjybky/deepwrite/releases)，下载与你的系统和处理器匹配的测试安装包：

| 系统 | 安装包 |
| --- | --- |
| Windows x64 | `DeepWrite-<version>-win-x64-test.exe` |
| macOS Apple Silicon | `DeepWrite-<version>-mac-arm64-test.dmg` |
| macOS Intel | `DeepWrite-<version>-mac-x64-test.dmg` |

Windows 用户运行 `.exe` 并按安装向导完成安装。

macOS 用户打开 `.dmg`，将 DeepWrite 拖入“应用程序”文件夹。当前测试包使用 ad-hoc 签名且未经过 Apple 公证；通过浏览器、微信等渠道下载后，macOS 可能显示安全提醒。请先确认文件来源可信，再右键应用选择“打开”，或前往“系统设置 → 隐私与安全性”允许打开。

首次启动后，建议按以下顺序完成配置：

1. 选择本地工作目录。
2. 在“模型配置”中添加 API 服务并测试连接。
3. 新建作品，或打开已有的 DeepWrite 项目文件夹。
4. 按需创建并绑定素材库、技能库。

工作目录、用户数据目录必须与应用安装目录独立：不能是同一个目录，也不能互为任意层级的父子目录。可以放在同一父文件夹下，例如 `毛毛/程序/` 和 `毛毛/作品/`。默认作品保存在系统“文档”目录下的 `DeepWriteBooks`，用户数据使用系统应用数据目录，可在“设置 → 存储”查看或更改。

选择位置和启动时都会检查实际路径（含父级符号链接）。旧工作目录如果与安装目录重叠，会保留原文件、提示原位置并切换到安全的默认工作目录；旧用户数据目录重叠时会停止启动并提示，避免继续写入危险位置。用户数据迁移会保留原目录，Windows 卸载配置也保留用户数据。本规则用于防止安装更新覆盖数据，已有危险位置中的作品仍须另行备份并迁出。

### 从源码运行

环境要求：

- Node.js 24 或更高版本
- pnpm 11 或更高版本
- Windows x64，或 macOS Apple Silicon / Intel

```bash
git clone https://github.com/swjybky/deepwrite.git
cd deepwrite
pnpm install
pnpm dev
```

常用开发命令：

```bash
pnpm dev       # 启动桌面端开发环境
pnpm build     # 构建生产版本
pnpm verify    # 运行格式、类型、边界、测试与构建校验
```

### macOS Codex 的桌面启动限制

开发、预览、桌面冒烟、视觉探针和本机安装包运行验证会先检测 Codex 的 macOS Seatbelt 沙盒。处于该沙盒时，入口以 `DEEPWRITE_ELECTRON_SANDBOX` 提前退出并给出处理提示，避免 Electron 在访问窗口服务或 LaunchServices 时中止并弹出系统崩溃报告。

需要运行桌面窗口时，从系统终端执行 `pnpm dev`、`pnpm --filter @deepwrite/desktop preview` 或相应验收命令；Codex 中则为具体启动命令申请沙盒外执行。常规单元测试、构建、Electron 安装文件检查和跨平台静态安装包检查仍可在沙盒内运行。`--no-sandbox` 只控制 Chromium 的内部沙盒，无法解除 Codex 的系统限制。

## 构建测试安装包

测试安装包必须在对应平台构建，并从仓库根目录运行：

```bash
pnpm pack:test             # 当前主机支持的全部测试包
pnpm pack:test:win         # Windows x64
pnpm pack:test:mac:arm64   # macOS Apple Silicon
pnpm pack:test:mac:x64     # macOS Intel
pnpm pack:test:mac         # 两种 macOS 架构
```

产物保存在 `apps/desktop/release/`。打包流程会先执行完整校验和生产构建，再生成并验证安装包。

生产构建会记录编译输入指纹与全部构建文件哈希；打包前检查源码是否变化，打包后核对实际 ASAR 内容。Windows 发布验收还会解开最终 EXE 核对其内嵌文件与本次构建一致。源码改动后须重新执行 `pnpm build`；`--skip-build` 仅用于重试发布已核验且未变化的产物。安装版始终加载包内页面，忽略开发页面地址。

## 发布 Windows 更新到 COS

一条命令完成版本递增、生产构建、Windows 安装包、更新清单、内容校验与 COS 上传：

```bash
pnpm release:win:full
```

默认按客户端版本生成下一个稳定补丁版本（`1.7.0` → `1.7.1`），只执行生产构建、打包、产物校验和上传，通常几分钟内完成。按用户固定约定，每次打包不运行全量测试；仅当用户当次明确要求时才加 `--verify`（格式、类型、Lint、全部测试、构建），不能因改动面大自行启用。也可指定更高版本或只重试上传：

```bash
pnpm release:win:full -- --version 1.7.1
pnpm release:win:full -- --skip-build
```

发布说明通过 `MAOMAO_UPDATE_RELEASE_NOTES_JSON` 传入字符串数组：

```bash
MAOMAO_UPDATE_RELEASE_NOTES_JSON='["修复……","新增……"]' pnpm release:win:full
```

流程默认在 COS 保留最近 5 个安装包，可用 `--keep-installers=N` 调整。更新地址为 `https://baobaomiao-1393578722.cos.ap-guangzhou.myqcloud.com/updates/maomaoxiezuo`，COS 凭据从当前 Shell、项目 `.env` / `.env.local` 或毛毛工作台兼容的外部环境文件读取。

发布成功且公网安装包可下载后，只提交根目录 `update.json`：

```bash
git commit --only -m "chore: update release manifest to v1.7.1" -- update.json
```

版本号改动保持在工作树，不混入该提交。完整操作手册见 [`scripts/maomao-release/README.md`](scripts/maomao-release/README.md)。

## 项目结构

```text
deepwrite/
├── apps/desktop/              # Electron 桌面客户端
├── packages/contracts/        # 进程间命令与事件契约
├── packages/pi-runtime-adapter/
│                              # Agent Runtime 适配层
├── packages/shared/           # 共享类型与工具
├── tools/                     # 校验、运行与打包脚本
└── docs/images/               # README 与项目文档图片
```

DeepWrite 采用 Electron 多进程架构：Renderer 负责界面，Main 管理窗口与安全 IPC，Core Utility 负责本地项目读写，Agent Utility 负责模型和智能体运行，Tool Utility 为受控工具执行提供边界。

## 许可证

DeepWrite 基于 [Apache License 2.0](./LICENSE) 开源。
