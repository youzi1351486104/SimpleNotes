# 简记

简记是一款桌面悬浮 Markdown 速记工具。它适合在浏览网页、阅读资料、处理多窗口任务时快速记录想法：点击悬浮图标展开编辑框，写下内容后自动保存，之后可以从悬浮列表或主窗口继续整理。

## 功能特点

- 桌面悬浮编辑框：点击悬浮图标展开，支持收起、拖动、调整大小，并记住上次位置和尺寸。
- 持续草稿：内容自动保存，新建、切换、删除草稿时保持数据同步。
- 草稿列表：悬浮列表和主窗口列表都可管理草稿，支持置顶、搜索和删除提示。
- 回收站：删除后的草稿进入回收站，可恢复、单项彻底删除或清空回收站。
- 全局操作：支持任务栏托盘菜单、开机自启动、全局快捷键显示或隐藏悬浮图标。
- 保存位置：可在设置中选择保存目录；修改后新增草稿保存到新位置，已有草稿继续关联原文件路径。
- Windows 打包：支持生成绿色版目录和 NSIS 安装包。

## 技术栈

- Electron
- React
- TypeScript
- Vite / electron-vite
- Vitest
- electron-builder

## 本地开发

建议使用 Node.js 22.12 或更高版本。

```bash
npm install
npm run dev
```

常用命令：

```bash
npm run typecheck
npm test
npm run build
```

## 打包发布

生成绿色版：

```bash
npm run pack
```

产物位置：

```text
release/win-unpacked/简记.exe
```

给别人使用绿色版时，需要分发整个 `release/win-unpacked` 文件夹。

生成 Windows 安装包：

```bash
npm run dist
```

产物位置：

```text
release/简记 Setup 0.1.0.exe
```

打包脚本已配置 Electron 和 electron-builder 的国内镜像，减少下载 Electron、NSIS 等依赖时的超时问题。

## 数据说明

简记以本地文件方式保存数据。草稿内容保存为 Markdown 文件，索引和设置保存为 JSON 文件。保存位置可以在设置界面中修改；为了避免误迁移或覆盖，已有草稿会继续使用它们已关联的文件路径，新的草稿会写入新的保存位置。

## 项目状态

当前版本是 `0.1.0`，主要面向 Windows 桌面端。项目仍在持续迭代中，重点围绕悬浮记录体验、草稿管理、托盘操作和本地数据稳定性优化。
