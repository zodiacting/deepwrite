# Windows COS 发布手册

一个入口：`pnpm release:win:full`

按用户固定约定，每次打包、发布不运行全量测试；只有用户当次明确要求时才使用 `--verify`，不因改动面大自行启用。

默认步骤（通常几分钟）：

0. **前置硬性门禁**：在运行发布命令前，先将 `docs/migration/web-migration-checklist.md` 顶部的「基线版本」更新为本次目标版本（如 `v2.0.2`），并在第 `0.4` 节「迁移前变更登记表」追加本次版本的改动与对 Web 迁移的影响（若触及契约、存储、Preload、首屏预算或运行时，同步修订对应章节）。`release:win:full` 启动时会首先校验该基线，未同步会立即报错退出。
1. 两个 `package.json` 升到下一稳定补丁版本（按字符串排序，`1.7.0` → `1.7.1`）。
2. `pnpm build`：生产构建、Renderer 检查、构建溯源。
3. electron-builder 生成 Windows x64 NSIS 安装包。
4. `release:prepare:win` 生成 `latest.yml`、`update.json`、`releases.json`。
5. `release:verify:assets` 校验 SHA-512、清单、ASAR 内容与构建溯源。
6. 把 `release-assets/update.json` 写回仓库根目录。
7. `release:publish:cos` 先上传安装包和 `.blockmap`，再依次上传 `releases.json`、`latest.yml`、`update.json`，保留最近 5 个安装包，并校验公网安装包 SHA-256。

## 常用参数

| 参数 | 作用 |
| --- | --- |
| `-- --version 1.7.1` | 指定高于当前版本的目标版本 |
| `-- --verify` | 仅在用户当次明确要求全量测试时使用，发布前跑完整 `pnpm verify` |
| `-- --skip-build` | 跳过构建与打包，只重新生成资产并上传 |
| `-- --keep-installers=N` | COS 保留安装包版本数，默认 5 |

发布说明：

```bash
MAOMAO_UPDATE_RELEASE_NOTES_JSON='["修复……","新增……"]' pnpm release:win:full
```

未设置时清单的 `releaseNotes` 为空。

## 凭据与目标

- `COS_SECRET_ID`、`COS_SECRET_KEY`（可选 `COS_SESSION_TOKEN`）。
- 读取顺序：当前 Shell → 项目 `.env` / `.env.local` → `/Users/pangda/Documents/claude/maomaodongman/baobaodongman/MAOMAO/.env`。
- Bucket `baobaomiao-1393578722`，地域 `ap-guangzhou`，前缀 `updates/maomaoxiezuo`。
- 公网更新源：`https://baobaomiao-1393578722.cos.ap-guangzhou.myqcloud.com/updates/maomaoxiezuo`。

## 失败处理

- 构建或校验失败：脚本自动恢复两个 `package.json` 和 `update.json`，修复后重跑。
- 上传中断但构建已完成：用 `-- --skip-build` 重试，不要改源码。
- 每次打包保持默认（只构建），不把全量测试作为发布前置条件；构建、包内容和公网校验仍须通过。
- 发布完成且公网资产可下载前，不提交清单。

## 验收

- `update.json` 版本与两个 `package.json`、`latest.yml` 一致。
- 安装包 URL 返回 200，大小与清单一致。
- `latest.yml` 与本地 `release-assets/latest.yml` 一致。
- `pnpm release:verify:assets` 输出 `RELEASE_INSTALLER_CONTENT_OK`，`sourceDigest` 与当前构建一致。

## 发布后提交

只提交根目录 `update.json`：

```bash
git commit --only -m "chore: update release manifest to v<版本>" -- update.json
```

版本号改动留在工作树，不混入该提交；不推送，除非用户明确要求。

## 注意

- 安装包文件名含 `-test` 是 `electron-builder.yml` 的 `artifactName` 约定，不是测试构建标记。
- macOS 上无法完成 Windows 实机运行验证，报告中注明“仅完成构建与包内容校验”。
- `release-assets/` 每次重建，历史安装包不会重复上传。
- 磁盘紧张时只清理 `apps/desktop/release/` 中确定属于旧版本的安装包。


## 官方融梗创意库（独立更新）

- 官方原创目录源文件：`resources/creative-library/official/catalog.json`。变更内容后递增 `version`（例如 `1.0.0` → `1.0.1`），不可覆盖已发布版本。
- 先运行 `pnpm fusion-library:publish --dry-run` 检查版本、路径与 SHA-256；确认内容和权限后，由发布人单独运行 `pnpm fusion-library:publish`。
- 发布器先写入版本化 JSON 对象，再写稳定 `manifest.json`；两个对象都单独设置 `public-read`，目录以外的桶权限不改。版本化对象设置一年 immutable 缓存，manifest 禁止缓存；上传后公网逐字节回读。
- 发布凭据只用于发布端，应用 Renderer、Main 和 Web Worker 都不含 COS 写入密钥。公开对象只含原创/授权官方卡，不含私人收藏、作品收藏或用户提交。
- COS 桶 ACL 必须保持 `private`、桶策略不得开放匿名写；发布器会先只读检查 Bucket ACL / Policy，检查失败即停止，不会改动桶策略或 ACL。发布后桌面 Main 与 Web Worker 按 manifest、SHA-256、版本和 JSON schema 校验读取，网络失败沿用客户端内置目录。Web 端由 Worker 读取，不需要浏览器到 COS 的 CORS 规则。

## 私有官方参考书库（融梗素材包）

- 线上参考书库由 `scripts/maomao-release/publish-fusion-reference-cos.mjs` 单独发布；它与桌面安装包 `update.json` 分离。只发布到脚本限定的 `private/fusion-reference-library/`，不得把小说正文复制到公开创意目录或公开更新源。
- 发布前必须先运行 `pnpm fusion-reference:publish --dry-run --version <新版本>`。通过后才运行 `pnpm fusion-reference:publish --version <同一版本>`；发布器会沿用当前线上 `releaseSeq`，先上传/回读不可变私有对象、抽查匿名 GET 为 403，再以 manifest 最后切换线上目录。失败不得手改 ACL 或清理既有对象。
- `scripts/maomao-release/fusion-reference-events.json` 只保存编辑核对过的版次、码点范围、SHA-256 与事件梗概；来源版次变化时旧范围必须重核，不能挪用到新版本。`fusion-reference-passages.mjs` 生成的「场景选段」只是受章节边界限制的阅读上下文，不是已验证的事件边界；只有带「事件原文」标记的范围可称完整事件原文。没有把握时保留「原文摘句」。
- 一个跨章官方事件保留为单个剧情块；对其锚点涉及的每个不同章节，范围必须覆盖该章全文（0 至码点长度），并按章节顺序附该章 SHA-256。剧情块标为「整章全文」，不能把每章的短锚点冒充事件原文；Reader 预览和发送应按顺序拼出全部章节。单章场景继续使用经核验事件范围、上下文选段或摘句，不把整章全文泛化给所有单章卡。
- 发布不删除旧版本 blobs、索引或 catalog。回退应保留出错 release 的记录并将 manifest 指回已知良好的旧版，不覆盖用户缓存或删除账号数据。线上旧包切换后仍需用登录桌面客户端验证章节、选区及权限行为。
