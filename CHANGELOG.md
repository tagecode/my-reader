# Changelog

本文件记录各版本的 notable 变更。版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [0.5.0] - 2026-12-09

书内搜索与书库整理：阅读器内检索，以及元数据编辑、文件夹导入和标签。

### 新增

- **书内搜索** —— 阅读器工具栏新增搜索入口，支持 `Ctrl/⌘ + F` 快捷键；EPUB 按章节、PDF 按页、TXT 按行返回命中结果，展示上下文与章节/页码/行号，点击即可跳转并高亮命中词
- **大文件 TXT 检索** —— 主进程按字节偏移扫描，GBK / Big5 / GB18030 等编码无需先整体解码；结果上限 200 条并提示截断
- **元数据编辑** —— 书库卡片进入编辑弹窗，可修改书名、作者、简介、标签并更换封面（自动压缩为 JPEG）；简介同时纳入书库搜索
- **文件夹导入** —— 支持选择整个文件夹递归导入 EPUB / TXT / PDF，自动跳过隐藏文件与不支持格式，并逐条报告重复或失败原因；拖入文件夹同样可用
- **标签** —— 为书籍添加最多 20 个标签，书库按标签筛选；标签管理弹窗支持重命名与删除，删除后自动清理筛选状态

### 改进

- **阅读器侧栏改为停靠式** —— 目录、书签、搜索与阅读设置不再覆盖正文而是占据侧边空间，避免 EPUB iframe 内容透过侧栏绘制的问题，也方便边调字号边看正文
- **书库卡片信息层级** —— 卡片展示标签与简介入口，无封面书籍使用排版化占位封面；文件夹导入与文件导入分列为主次操作

### 修复

- 重新打开 PDF 时优先按保存的页码恢复；即使上次记录的滚动位置为 0，也不会停在上一页

### 测试

- 新增 `tests/e2e/search.spec.ts`（TXT / EPUB / PDF 搜索与跳转）与 `tests/integration/txt-search.spec.ts`（编码、行号、字节偏移、结果上限）
- 新增 `tests/e2e/p2-library.spec.ts`（元数据与标签编辑、标签筛选与管理、文件夹入口）以及 `tests/integration/metadata.spec.ts`、`tests/integration/folder-import.spec.ts`（递归扫描、重复与错误码、标签增删改查）

## [0.4.0] - 2026-12-07

全新桌面界面：统一窗口外壳、重绘书库 / 阅读器 / 设置页，并让筛选与滑杆在各平台保持一致。

### 改进

- **桌面 UI 全面重绘** —— 统一无边框窗口与标题栏、侧边导航，重做书库、阅读器抽屉与设置页；保留奶油纸张与陶土红主色，内置中文字体保证三平台排版一致
- **跨平台控件统一** —— 书库排序 / 格式 / 状态筛选改为自绘下拉菜单，阅读字号 / 宽度改为统一视觉滑杆，移除原生 `select` 与 `range` 在各平台的外观差异，同时保留键盘操作和读屏语义

### 测试

- **三层 Playwright 测试体系** —— 新增 `pnpm test:unit`（49 个纯逻辑用例：语言解析、格式化、目录工具、TXT 编码、三语资源一致性）与 `pnpm test:integration`（16 个 electronAPI/IPC/数据库用例：导入、进度、书签、设置）；`pnpm test:e2e` 扩到 38 个 Electron UI 用例，三层由 `pnpm test` 一次跑完
- **E2E 覆盖面扩展** —— 新增书签全流程、TXT 编码切换、启动参数打开文件、设置重置、PDF 键盘翻页与 Ctrl+滚轮缩放、60 章 EPUB 目录搜索；测试书籍（TXT/EPUB/PDF，含 GBK）改为运行时生成，不依赖仓库内二进制样本
- 组件补充稳定的 `data-testid` 选择器，测试不再依赖界面文案；新增 `docs/TESTING.md` 说明三层职责与命令

### 修复

- **启动参数/文件关联打开失效** —— 主进程在渲染层订阅前发送事件导致消息丢失；改为 `app:consumeOpenFiles` 拉取式消费，加载中则排队
- **macOS 命令行启动不打开文件** —— 启动参数原先只在 Windows / Linux 入队；现在所有平台都会将文件参数加入待打开队列
- **PDF 键盘翻页失灵** —— 键盘监听在 `isReadyRef` 置位前注册时会被跳过；改为依赖 `docReady`
- **PDF 跳页被滚动事件覆盖** —— 输入页码时不再被滚动进度回写
- **PDF 跳页与缩放重渲染并发** —— 缩放后立即跳页不再回退到页间；页码改为按页面实际位置判断
- **缺失文件导入错误码** —— `ENOENT` / `EACCES` / `EISDIR` 统一映射为 `NOT_A_FILE`

[0.5.0]: https://github.com/tagecode/my-reader/releases/tag/v0.5.0
[0.4.0]: https://github.com/tagecode/my-reader/releases/tag/v0.4.0

## [0.3.0] - 2026-12-06

自动更新、Windows 双产物与安全加固。

### 新增

- **自动更新** — 接入 `electron-updater`：Windows 安装版启动 15 秒后静默检查 GitHub Releases，也可在「设置 → 通用 → 版本更新」手动检查、下载并重启安装；绿色版 / macOS / Linux 会明确提示不支持自动更新的原因
- **Windows 绿色版** — 发布产物同时提供 `-setup.exe`（NSIS 安装版）与 `-portable.exe`（免安装绿色版）

### 改进

- **导入错误国际化** — 主进程改为返回稳定错误码（`UNSUPPORTED_FORMAT` / `NOT_A_FILE` / `DUPLICATE` / `UNKNOWN`），由渲染层按当前语言翻译，英文 / 繁中界面不再漏出中文报错
- **进度不再丢失** — 阅读器卸载时立即 flush 未到防抖时间的进度（`useReadingProgress` 统一处理，EPUB / TXT / PDF 均生效）
- **受控文件访问** — IPC 文件读取与 `myreader://` 协议仅允许书库内路径，越权返回 `BOOK_ACCESS_DENIED`

### 其他

- 发布流程：Windows 构建上传 `latest.yml` 与 blockmap 供自动更新使用；Release 说明区分安装版 / 绿色版，并补充自动更新适用范围
- **Electron E2E** — 新增 `pnpm test:e2e`（Playwright 驱动真实 Electron），CI 在 Windows / Ubuntu 双平台运行；替换原先的 playwright.dev 示例脚手架
- 修复 Electron E2E 工作流中 pnpm 版本冲突（`packageManager` 与 action 配置不一致导致 `ERR_PNPM_BAD_PM_VERSION`）
- 文档：README / README.en / KNOWN-ISSUES 同步产物命名与自动更新限制

### 已知限制

- 自动更新仅 Windows 安装版可用；绿色版 / macOS / Linux 请手动下载新版本
- 安装包仍未代码签名（macOS / Windows 首次运行可能有安全提示）
- 书籍源文件仅存本地路径；移动或删除原文件后将无法打开
- 超大 PDF 或复杂 EPUB 在低端设备上可能卡顿

[0.3.0]: https://github.com/tagecode/my-reader/releases/tag/v0.3.0

## [0.2.0] - 2026-06-07

Phase 2 功能与阅读体验增强。

### 新增

- **书签** — 阅读页添加书签，侧栏「目录 / 书签」Tab 管理，支持跳转与删除（EPUB / TXT / PDF）
- **书库增强** — 「最近阅读」区块；按格式、阅读状态筛选；多种排序（最近阅读、标题、导入时间等）
- **EPUB 目录** — 虚拟列表 + 搜索（大书目录更流畅）

### 改进

- **大文件 EPUB** — 导入 metadata 轻量解析（yauzl）；加载过程显示大文件 / 慢加载提示
- **PDF** — 协议层 Range 按需读取，避免整文件进内存
- **TXT** — 编码检测仅读取文件头 64KB，加快大文件打开
- **阅读页布局** — 目录 / 设置改为浮层，不再挤压正文区（修复 PDF 变形）
- **夜间模式** — EPUB 正文注入主题样式，修复深色背景下文字不可见；TXT 阅读区同步主题色

### 其他

- 应用图标资源更新
- 修复 ESLint 阻塞项（`useBookmarks`、`electron.d.ts` 类型导出）

### 已知限制

- 安装包仍未代码签名（macOS / Windows 首次运行可能有安全提示）
- 书籍源文件仅存本地路径；移动或删除原文件后将无法打开
- 超大 PDF 或复杂 EPUB 在低端设备上可能卡顿

[0.2.0]: https://github.com/tagecode/my-reader/releases/tag/v0.2.0

## [0.1.0] - 2026-06-06

首个 MVP 公开发布。

### 功能

- 纯本地桌面阅读器，支持导入与阅读 EPUB、TXT、PDF
- 书库管理：导入、搜索、封面展示；**横排（列表）/ 竖排（网格）** 两种布局，可在设置中切换，默认横排
- 书库封面支持点击阅读，悬停显示阅读提示
- 阅读进度自动保存与恢复
- 日间 / 夜间主题，字号与阅读宽度调节
- EPUB 目录跳转、PDF 页码跳转
- TXT 常见中文编码自动识别（UTF-8、GBK、Big5、GB18030 等）
- 界面国际化：简体中文、繁体中文、英文；默认跟随系统语言
- 隐藏系统菜单栏，界面更简洁（Windows / Linux 彻底隐藏菜单栏）

### 体验与界面

- 设置页内容区居中限宽，操作按钮不再铺满整行
- 窗口标题与页面 `lang` 随界面语言同步

### 开源与发布

- MIT 许可证，`README.md` / `README.en.md` 产品文档
- GitHub Actions：CI + 多平台 Release 流水线
- 安装包未代码签名（macOS / Windows 首次运行可能有安全提示）

### 平台

- macOS（Apple Silicon / Intel）、Windows x64、Linux x64 / arm64

### 安装说明

产物命名：`MyReader-v{version}-{os}-{arch}.{ext}`

| 平台 | 架构 | 格式 |
|------|------|------|
| macOS | arm64 / x64 | `.dmg`、`.zip` |
| Windows | x64 | `.exe`（NSIS 安装包） |
| Linux | x64 / arm64 | `.AppImage`、`.deb` |

### 已知限制

- **macOS 未签名**：当前 CI 构建未进行 Apple 代码签名与公证。首次打开时，系统可能提示「无法验证开发者」；请在「系统设置 → 隐私与安全性」中点击「仍要打开」，或右键应用选择「打开」。
- **Windows SmartScreen**：未购买代码签名证书时，安装程序可能显示未知发布者警告，属正常现象。
- 书籍源文件仅存本地路径；移动或删除原文件后将无法打开。
- 超大 PDF 或复杂 EPUB 在低端设备上可能卡顿。

[0.1.0]: https://github.com/tagecode/my-reader/releases/tag/v0.1.0
