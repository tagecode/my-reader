# 摸鱼阅读器 — 已知问题（v0.5.0）

最后更新：2026-12-09

## 打包与平台

| 问题 | 影响 | 说明 |
|------|------|------|
| Windows 安装包验证有限 | 低 | 已在 Windows x64 本机验证 `pnpm dist:win` 与 NSIS 安装；Release CI 产物建议再冒烟测试。 |
| Linux / macOS 安装包待 Release 实机确认 | 中 | CI 已配置多平台矩阵；首次公开发布后需从 GitHub Releases 下载验证。 |
| 安装包未代码签名 | 中 | 开源项目无预算购买 Apple Developer Program 或 Windows 代码签名证书，**不计划签名与公证**；macOS / Windows 首次打开的安全提示属预期行为，放行方式见 README。 |
| 文件关联需安装后手动确认 | 低 | `electron-builder` 已声明 `.epub` / `.txt` / `.pdf`；系统是否设为默认打开方式取决于用户授权。 |
| 自动更新仅 Windows 安装版可用 | 中 | 绿色版从临时目录运行、无法替换自身；macOS 构建未签名；Linux 的 AppImage/deb 由多个矩阵任务产出，`latest-linux.yml` 会互相覆盖。以上场景请手动下载新版本。 |
| 自动更新依赖 Release 元数据 | 低 | `latest.yml` 与 `.blockmap` 必须随 Release 上传；缺失时客户端检查更新会失败并在设置页显示错误信息。 |
| `better-sqlite3` 原生模块 | 中 | 打包依赖 `npmRebuild`；若目标平台缺少编译工具链，需在 CI 使用对应 runner 预编译。 |

## 阅读体验

| 问题 | 影响 | 说明 |
|------|------|------|
| 超大 PDF 仍可能卡顿 | 中 | 已用 Worker + 按需渲染；极端页数/扫描件仍受机器性能限制。 |
| 部分 EPUB 复杂排版 | 低 | `foliate-js` 覆盖常见 EPUB；极少数固定版式或脚本书可能显示异常。 |
| MOBI / AZW3 等格式 | — | 尚未支持，不在当前 0.5.0 范围。 |

## 书库与数据

| 问题 | 影响 | 说明 |
|------|------|------|
| 书籍源文件仅存路径 | 低 | 移动/删除原文件会导致无法打开；移除书库记录不删除磁盘文件。 |
| PDF 封面生成耗时 | 低 | 首次进入书库会为缺封面 PDF 批量渲染第一页，大库可能短暂 loading。 |

## 图标

| 问题 | 影响 | 说明 |
|------|------|------|
| 品牌源图含下方文案 | — | 使用 `pnpm icons` 从 `build/icon-source.png` 自动检测图标区域裁剪；若布局变化可调整 `WHITE_ROW_RATIO` / `MIN_GAP_HEIGHT`。 |

## 发行签名

本项目为开源项目，不承担 Apple Developer Program、Windows Authenticode 等证书成本，因此**不提供代码签名与 macOS 公证**。

- macOS：首次打开可能提示「无法验证开发者」，请在「系统设置 → 隐私与安全性」中点击「仍要打开」，或右键应用选择「打开」。
- Windows：SmartScreen 可能提示「未知发布者」，点击「更多信息 → 仍要运行」即可。
- 这是预期发行方式，不列入后续计划；Release 说明与 README 已同步告知用户。

## 后续计划

- TXT 章节识别与自动目录（下一优先级）
- 字体族、行距、段距、边距、多主题与按书排版
- SQLite FTS5 全库全文搜索
- PDF 大纲与单页/双页/适读模式
- 阅读统计、快捷键与命令面板
- MOBI、AZW3、FB2、CBZ 等扩展格式
