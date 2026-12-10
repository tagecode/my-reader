# Sprint 8：打包、安全与验收

> **历史文档**：Sprint 8 完成于 v0.3.0，下方 v0.3.0/v0.2.0/v0.1.0 检查项仅作归档。**当前验收基线为 v0.6.1**，以 [`docs/MVP-ACCEPTANCE-CHECKLIST.md`](MVP-ACCEPTANCE-CHECKLIST.md) 与 [`docs/TESTING.md`](TESTING.md) 为准。

## 图标资源

源图：`build/icon-source.png`（完整品牌图，含下方「摸鱼阅读器」文案）

生成命令：

```bash
pnpm icons
```

输出：

| 路径 | 用途 |
|------|------|
| `build/icon.png` | Electron 主图标（1024×1024） |
| `build/icon.icns` | macOS（开发机生成） |
| `build/icon.ico` | Windows 安装包 / 任务栏 |
| `build/icons/*.png` | Linux AppImage |
| `public/favicon*.png` / `favicon.ico` | 开发窗口 / 内嵌页 |

更换图标：替换 `build/icon-source.png` 后重新执行 `pnpm icons`。

## 打包命令

```bash
pnpm run pack:dir  # 当前平台，未压缩目录（快速验证；勿用 `pnpm pack`，那是 npm 发包命令）
pnpm run dist      # 当前平台安装包
pnpm dist:mac      # macOS dmg + zip
pnpm dist:win      # Windows NSIS
pnpm dist:linux    # Linux AppImage
```

产物目录：`release/`

## 安全配置（已核对）

- 渲染进程：`contextIsolation: true`，`nodeIntegration: false`，`sandbox: true`
- 仅通过 `preload` + `contextBridge` 暴露 `electronAPI`
- 本地文件：`myreader://` 协议 + 主进程 IPC 读文件
- 受控访问：IPC 文件读取与 `myreader://` 均只允许 `books` 表中已入库的路径（`electron/services/book-access.ts`），越权返回 `BOOK_ACCESS_DENIED`
- IPC 白名单见 `electron/ipc/handlers.ts`（书籍、进度、设置、TXT/PDF 读取）

## v0.6.1 发布检查（当前）

- [x] 版本号 `0.6.1`，CHANGELOG 归档 `2026-12-10`，Release body 与 `#061---2026-12-10` 链接一致
- [x] 发布前回归：单元 **62 passed** / 集成 **38 passed** / E2E **54 passed + 2 skipped**；`typecheck` / `build` 通过；`lint` 0 errors（1 个已知 TanStack Virtual 警告）
- [x] `scripts/check-release-version.mjs` 在 `GITHUB_REF=refs/tags/v0.6.1` 下通过
- [x] 打 tag `v0.6.1`，Release workflow `48565608690` 五平台构建成功
- [x] Release 产出 12 个二进制产物与 `latest.yml`，版本确认为 `0.6.1`
- [ ] 真实安装包上的人工验收：按 `docs/MVP-ACCEPTANCE-CHECKLIST.md` 执行（安装、PDF 目录、Windows 全库搜索）

## v0.6.0 发布检查（历史）

- [x] 版本号 `0.6.0`，CHANGELOG 归档 `2026-12-10`，Release body 与 `#060---2026-12-10` 链接一致
- [x] 发布前回归：单元 **60 passed** / 集成 **38 passed** / E2E **54 passed + 2 skipped**；`typecheck` / `build` 通过；`lint` 0 errors（1 个已知 TanStack Virtual 警告）
- [x] `scripts/check-release-version.mjs` 在 `GITHUB_REF=refs/tags/v0.6.0` 下通过
- [x] 打 tag `v0.6.0`，Release workflow `48558254642` 五平台构建成功
- [x] Release 产出 12 个二进制产物：macOS arm64/x64 dmg+zip、Windows x64 setup/portable/blockmap、Linux amd64/arm64 AppImage+deb、`latest.yml`
- [x] 已确认 `latest.yml` 版本为 `0.6.0`，Windows 安装版自动更新元数据完整
- [ ] 真实安装包上的人工验收：按 `docs/MVP-ACCEPTANCE-CHECKLIST.md` 执行（安装、真实书籍、大文件、系统拖拽、文件关联、升级迁移）

## v0.5.0 发布检查（历史）

- [x] 版本号 `0.5.0`，CHANGELOG 归档 `2026-12-09`，Release body 与 `#050---2026-12-09` 链接一致
- [x] 发布前回归：单元 **49 passed** / 集成 **26 passed** / E2E **43 passed + 2 skipped**；`typecheck` / `build` 通过；`lint` 0 errors（1 个已知 TanStack Virtual 警告）
- [x] `scripts/check-release-version.mjs` 在 `GITHUB_REF=refs/tags/v0.5.0` 下通过
- [x] 打 tag `v0.5.0`，Release workflow `48101891957` 五平台构建成功
- [x] Release 产出 12 个二进制产物：macOS arm64/x64 dmg+zip、Windows x64 setup/portable/blockmap、Linux amd64/arm64 AppImage+deb、`latest.yml`
- [x] 已确认 `latest.yml` 版本为 `0.5.0`，Windows 安装版自动更新元数据完整
- [x] 不签名、不公证的发行策略已记录在 `docs/KNOWN-ISSUES.md` 与 README
- [ ] 真实安装包上的人工验收：按 `docs/MVP-ACCEPTANCE-CHECKLIST.md` 执行（安装、真实书籍、大文件、系统拖拽、文件关联、升级迁移）

## v0.3.0 MVP 验收清单（历史）

自动化：
- `pnpm test:mvp`（主进程/数据层，10 通过 / 5 部分 / 0 失败）
- `pnpm test:e2e`（Electron UI，7 通过，含打包应用启动/版本校验；CI 在 Windows + Ubuntu 双平台运行，见 `.github/workflows/playwright.yml`）

打包应用上请对仍标「待人工」的项逐项人工勾选（完整可勾选清单：[`docs/MVP-ACCEPTANCE-CHECKLIST.md`](MVP-ACCEPTANCE-CHECKLIST.md)）：

| 编号 | 验收项 | 状态 | 备注 |
|------|--------|------|------|
| ACC-001 | 导入 EPUB、TXT、PDF | 自动化通过 | `test:mvp` + `test:e2e`（IPC 导入与错误码） |
| ACC-002 | 书库展示 | 自动化通过 | `test:mvp` + `test:e2e` |
| ACC-003 | 打开并阅读 | 自动化通过（TXT）；EPUB/PDF 待人工 | `test:e2e` 打开 TXT 并滚动 |
| ACC-004 | 进度恢复 | 自动化通过 | `test:mvp` + `test:e2e`（含退出前 flush） |
| ACC-005 | 日夜主题 | 自动化通过 | `test:e2e` 校验 DOM 与持久化 |
| ACC-006 | 字号与阅读宽度 | 持久化自动化通过；即时生效待人工 | 设置键由 `test:mvp` 覆盖 |
| ACC-007 | EPUB 目录跳转 | 待人工 | 组件已实现，E2E 未覆盖 |
| ACC-008 | PDF 页码跳转 | 待人工 | 组件已实现，E2E 未覆盖 |
| ACC-009 | TXT 中文编码 | 自动化通过 | `test:mvp` |
| ACC-010 | 普通文件不卡死 | 自动化通过 | `test:mvp` |
| ACC-011 | 数据仅存本机 | 自动化通过 | `test:mvp` |
| ACC-012 | 界面语言：简中/繁中/英文；默认跟随系统；设置可切换；未支持系统语言时显示英文 | 自动化通过 | `test:mvp` + `test:e2e`（切换与 `lang`） |

### v0.3.0 发布检查（历史归档）

- [x] 版本号 `0.3.0`、CHANGELOG 归档（2026-12-06）
- [x] 本机回归：`pnpm typecheck` / `pnpm lint` / `pnpm test:mvp`（10 通过 / 5 部分 / 0 失败）/ `pnpm test:e2e`（8 通过）
- [x] Windows 本机构建：`release/MyReader-v0.3.0-win-x64-setup.exe` 与 `-portable.exe`，`latest.yml` 指向安装版、`app-update.yml` 指向仓库
- [x] 打 tag `v0.3.0` 并确认 Release workflow 五平台构建成功（mac arm64/x64、win x64、linux x64/arm64 全部成功，Release 含 12 个产物与 `latest.yml`）

### v0.2.0 发布前额外检查（非 ACC 编号）

- [x] Windows 安装包构建：`release/MyReader-v0.2.0-win-x64.exe`（265.2 MB，2026-12-05），打包应用经 `tests/e2e/packaged.spec.ts` 验证可启动、版本为 0.2.0、数据目录指向 `MYREADER_TEST_DATA`
- [ ] 书签：添加、列表、删除、跳转（EPUB / TXT / PDF 各测一本）
- [ ] 书库：最近阅读、筛选、排序
- [ ] EPUB 大书（如 9MB+）：加载提示、目录搜索、翻页流畅
- [ ] 阅读页：打开目录/设置浮层时 PDF 不变形
- [ ] 夜间模式：EPUB / TXT 正文清晰可读
- [ ] 从 v0.1.0 升级：数据库 v3 迁移、旧进度与书签正常
- [ ] 打 tag `v0.2.0` 并确认 Release workflow 五平台构建成功

### v0.1.0 发布前额外检查（非 ACC 编号）

- [ ] 书库横排/竖排切换与设置页同步
- [ ] 书库封面悬停提示与点击阅读
- [ ] Windows NSIS 安装包安装与启动（本机 `dist:win` 已验证构建）
- [ ] 打 tag `v0.1.0` 并确认 Release workflow 五平台构建成功

### ACC-012 验证要点

- 首次安装、未手动设置时，界面语言与系统语言一致（简中/繁中/英文）。
- 系统语言为日语、法语等未支持语言时，界面显示英文。
- 设置 → 界面语言可切换：跟随系统、简体中文、繁体中文、英文；切换后立即生效。
- 重启应用后，语言选择与「跟随系统」设置仍保持。

详细已知问题：`docs/KNOWN-ISSUES.md`
