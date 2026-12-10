# 测试指南

本项目使用 [Playwright](https://playwright.dev/) 承担三层测试：纯逻辑单元测试、Electron 主进程/数据库集成测试、真实 Electron 界面的 E2E 测试。三层共用一份配置与工具，`pnpm test:e2e` 启动的也是打包产物所用的同一个 Electron 主进程。

## 当前发布基线（v0.6.1）

| 层级 | 数量 | 结果 |
|------|------|------|
| 单元 `tests/unit` | 62 | **62 passed** |
| 集成 `tests/integration` | 38 | **38 passed** |
| E2E `tests/e2e` | 56 | **54 passed / 2 skipped**（`packaged`、`portable` 需要发布产物/便携环境） |

> v0.5.0 发布时为单元 49、集成 26、E2E 43 + 2 skipped；v0.6.0 起包含 TXT 目录、排版主题、全库搜索、PDF 大纲/统计与扩展格式；v0.6.1 增加 PDF 资源路径测试。

验收结论见 [`docs/MVP-ACCEPTANCE-CHECKLIST.md`](MVP-ACCEPTANCE-CHECKLIST.md)，发布状态见 [`docs/MVP.md` §6](MVP.md)。

## 命令

| 命令 | 范围 | 说明 |
| --- | --- | --- |
| `pnpm test:unit` | `tests/unit` | 纯 Node 环境，不启动 Electron；毫秒级 |
| `pnpm test:integration` | `tests/integration` | 启动 Electron 但只用 `window.electronAPI`，不点界面；需先 `pnpm build` |
| `pnpm test:e2e` | `tests/e2e` | 真实窗口 + 点击/键盘；需先 `pnpm build` |
| `pnpm test` | 三层 | 先 `pnpm build`，再依次跑全部 project |
| `pnpm test:mvp` | `scripts/test-mvp.mts` | 早期自研数据层冒烟测试（10 通过 / 5 部分），保留作为主进程快速检查 |

Playwright 配置在 `playwright.config.ts`，三个 project 分别对应三个目录；E2E 串行（`workers: 1`），失败时保留 trace。

## 三层职责

### 单元测试 `tests/unit`

只测不依赖 Electron/DOM 的模块：

- `src/lib/i18n/locale.ts`：语言标签归一化、系统语言回退
- `src/lib/utils.ts`、`src/lib/book-url.ts`：文件大小/百分比格式化、`myreader://` URL 编码
- `src/lib/toc-utils.ts`：目录扁平化 key、搜索过滤、搜索阈值
- `src/lib/txt-encoding.ts`：编码检测（UTF-8/GBK/Big5/GB18030）与解码回退
- `electron/services/search-tokens.ts`：中文单字/二元分词、英文单词、FTS 查询拼装与片段提取
- `src/lib/i18n/resources/*`：三语 key 集合完全一致，源码里 `t('...')` 字面量 key 全部存在

### 集成测试 `tests/integration`

启动 Electron（不显示窗口交互），在页面上下文里调用 preload 暴露的 `window.electronAPI`，验证 IPC 与 SQLite 的真实行为：

- 导入：三种格式、错误码（`UNSUPPORTED_FORMAT` / `NOT_A_FILE` / `DUPLICATE`）、受控文件访问（`BOOK_ACCESS_DENIED`）、TXT 分块与编码检测
- 进度：百分比夹取 0–100、position 往返、`touchLastRead` / `clearRecentReading`
- 书签：创建、倒序列表、删除、删书级联
- 设置：默认值、跨重启持久化、重置
- 元数据与标签：简介写入与搜索、空白标题校验、标签去重/计数/筛选/重命名冲突/删除级联
- 文件夹导入：递归扫描、隐藏文件跳过、重复错误码、非文件夹错误
- TXT 搜索：编码、行号、字节偏移、结果上限
- 全库索引：索引状态、TXT/EPUB/PDF 命中位置、中文分词命中、删书清理
- 阅读统计：时长累计与夹取、完成书籍计数、删书级联

每个测试用独立的临时 `MYREADER_TEST_DATA` 目录，结束后删除。

### E2E 测试 `tests/e2e`

真实 Electron 窗口、真实鼠标/键盘操作，覆盖用户可见路径：

- 导入与书库：对话框桩、搜索、排序、筛选、收藏、最近阅读、移除、布局切换
- 书库整理：元数据编辑弹窗、标签添加与筛选、标签重命名/删除、文件夹导入入口
- 阅读器：TXT 滚动与进度恢复、TXT 编码切换、EPUB 正文/目录/键盘翻页、PDF 页码跳页/缩放/键盘翻页
- 书内搜索：TXT / EPUB / PDF 的检索、上下文展示、跳转与空结果状态
- 全库搜索：跨书结果分组、中文关键词、TXT 章节 / EPUB 章节 / PDF 页码跳转、空状态
- PDF：内置大纲跳转与当前章节高亮、适合宽度/适合页面/原始大小缩放
- 阅读统计：设置页展示累计/今日时长、阅读天数与读完书籍数
- 扩展格式：FB2 元数据与正文、CBZ 漫画页渲染、卡片格式标识
- 通用：主题、语言、阅读字号/宽度即时生效、Esc 返回、重启持久化、设置重置
- 系统集成：启动参数打开文件、绿色版更新提示、打包应用启动与版本号

## 测试数据

`tests/e2e/fixtures.ts` 在运行时生成样书，不向仓库提交二进制：

- `writeTxtFixture`：UTF-8 长文本
- `writeGbkTxtFixture`：iconv 生成的 GBK 文本
- `writeEpubFixture`：jszip 生成的最小 EPUB3，可指定章节数（≥3 时用于目录搜索）
- `writePdfFixture`：手写的最小多页 PDF

组件上使用 `data-testid` 作为稳定选择器，避免三种语言下文案变化导致测试脆弱。

## 环境注意

- Electron 的 ABI 与 Node 不同：集成/E2E 必须用 `pnpm build` 后的产物启动，不要直接用 Node 跑渲染进程代码
- CI 的 Linux job 需要 `xvfb-run`（见 `.github/workflows/playwright.yml`）
- 如果本机设置了 `ELECTRON_RUN_AS_NODE` 或 `NODE_OPTIONS`，Playwright 启动 Electron 会失败；`tests/e2e/support.ts` 的 `testEnv` 已过滤这些变量
- 本机 `pnpm` 命令把 stderr 当错误时（PowerShell），以 `$LASTEXITCODE` 或日志中的 `passed` 为准
