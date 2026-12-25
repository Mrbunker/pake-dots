# Dots · 小红书 AI

基于 [Pake](https://pake.run/zh) 的小红书 AI 桌面应用，支持全局唤起、原生菜单、自定义快捷键、中英文和深浅色外观。

## 使用

首次使用需登录小红书，账号需具备 AI 功能权限。macOS 下不显示 Dock 图标；关闭窗口后应用保留在后台，使用 `⌥Space` 随时唤起。窗口激活时仍可使用左上角菜单栏，`⌘Q` 完全退出。

| 快捷键 | 功能 |
| --- | --- |
| `⌥Space` | 唤起应用并聚焦输入框 |
| `⌘B` | 展开或收起历史对话 |
| `⌘N` | 新建对话 |
| `⌘K` | 搜索对话 |
| `⌘,` | 打开设置 |

快捷键、语言和外观可在设置中调整。

点击回答操作栏中“复制”右侧的截图按钮，将这一轮提问和回答生成完整图片并复制到剪贴板，可直接粘贴到聊天或文档。截图保留当前回答版本及深浅色外观，不包含操作按钮。

全局唤起保留固定展示的侧栏；检测到侧栏浮层及其可见遮罩时，才收起浮层并聚焦输入框。
在侧栏浮层中选择历史会话、主对话或新建会话后，浮层会自动收起；固定侧栏保持原状态。

## 构建与安装

需要 macOS、Node.js ≥ 22.12、Rust ≥ 1.85 和 Xcode Command Line Tools。当前构建面向 Apple Silicon。

```sh
npm ci
npm run check
npm run build
open Dots.app
```

构建并安装至“应用程序”：

```sh
bash scripts/install-macos.sh
```

也可在 Paseo 中运行 `build&install`，或手动将 `Dots.app` 拖入“应用程序”。

窗口与应用配置见 `pake.json`，网页适配见 `inject/`，原生功能见 `native/dots.rs`。

## 自动构建

GitHub Actions 在推送 `main`、`v*` 标签、提交 PR 或手动触发时构建 Windows x64 和 macOS Apple Silicon 应用。完成后在运行页面的 **Artifacts** 下载 Windows MSI 安装包或 macOS ZIP（解压得到 `Dots.app`）。产物保留 14 天，未配置开发者证书签名或公证。
