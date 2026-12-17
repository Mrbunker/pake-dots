# Dots · 小红书 AI

使用 [Pake](https://pake.run/zh) 3.20.0 将 `https://www.xiaohongshu.com/ai_chat` 封装为 macOS 桌面应用。

- **⌥Space**：从其他应用唤起 Dots，聚焦 AI 输入框。窗口已经显示时也会聚焦，不会切换为隐藏。
- **⌘B**：展开或收起 AI 历史对话侧栏。
- **⌘N**：新建对话。
- **⌘K**：打开页面原生的对话搜索。
- **⌘,**：打开 Dots 设置，点击快捷键输入框录入新组合，录入后立即生效并在重启后保留。
- macOS 顶部菜单栏的 **Dots → 设置…** 和 **对话** 菜单提供同样的功能，并显示当前自定义快捷键。
- **Dots → 关于 Dots** 打开 macOS 原生关于窗口，显示可点击的开源地址：https://github.com/mrbunker/pake-dots。
- 通过 **⌘,** 或 macOS 菜单的 **设置…** 打开 Dots 设置。
- 设置面板的深色模式下方提供 **退出登录**，清除 Dots 内的网站登录数据并重新打开登录入口，保留快捷键、语言和外观设置。
- 设置首页直接展示键盘快捷键、语言、深色模式和退出登录，省去标题、分组及分隔线；快捷键进入独立编辑页，支持中文 / English，以及跟随系统、浅色和深色外观。
- 语言切换同步到原生菜单和固定网页操作标签，保留用户输入及 AI 回复内容。
- 关闭窗口或 **⌘W** 后仍在后台运行，可以继续使用快捷键唤起。**⌘Q** 完全退出；退出后需要先打开应用。
- 隐藏小红书站点侧栏、顶部导航和移动端底部导航，保留 AI 的新对话、历史记录与结果面板。
- 打开参考资料或笔记详情时继续隐藏站点导航，保留详情弹层、关闭操作与评论输入；参考资料改变路由时仍保留背后的 AI 布局。小窗口的全屏笔记填满网页区域。
- 默认窗口为 **860 × 680**，最小为 **400 × 320**。AI 页面祖先分支使用白名单保留，移动布局的底部导航也始终隐藏。
- 窄窗口下对话与输入框的左右边距缩至 **24 px**，宽度不超过 **640 px** 时进一步缩至 **12 px**。
- 使用 Pake 的原生标题栏，由 macOS 提供窗口按钮和拖动区域；网页位于标题栏下方，AI 内容铺满网页区域。
- 展开的 AI 侧栏、遮罩、折叠图标完全使用网站原样式，不注入侧栏设置按钮。输入区底边距从移动端预留的 72px 恢复为 8px。收起侧栏时，对话标题行的左侧两个图标与会话名在 68px 行内垂直居中，按钮左边缘跟随聊天正文对齐。宽窗口展开侧栏后的收起按钮也在同一标题行垂直居中。
- 首次登录使用完整引导页展示网站原生登录表单，无关闭按钮、遮罩和卡片边框，点击空白或按 Esc 不会退出；二维码刷新、手机号验证等由小红书原有流程处理。引导页记录登录意图，整页跳回首页后首次确认已登录即进入 AI 对话，避免等待新的登录状态变化。
- 快速唤起在首页或其他页面时返回 AI 对话页；在 AI 页面时先关闭设置、搜索等弹层并收起侧栏，然后聚焦输入框并保留草稿。原生导航不可用时通过网页导航返回 AI 入口。
- 小红书在未登录或账号未开放 AI 功能时会将 AI 页重定向到首页。首页保留网站登录入口，登录状态变为已登录后自动重试一次，避免无限跳转；也可以使用快速唤起重新进入 AI 页面。
- Dock 图标在启动和唤起时从应用中的 `dots.icns` 重新设置，安装时刷新 LaunchServices 注册。
- 布局标记仅在分支变化时更新；hover、消息流式更新和已保留参考资料的评论新增不触发整页同步。窗口缩放只更新标题按钮与设置面板位置。英文增量内容只翻译新增或修改的标签，默认中文跳过翻译扫描。
- 主题设置仅在实际变化时更新原生外观；固定浅色/深色忽略系统主题事件。Dots 接管主题管理，移除 Pake 的重复主题监听。失焦或用户点击会取消等待中的自动聚焦。
- 聚焦保留草稿和光标选择；登录弹窗出现时保留弹窗焦点。
- 应用独立保存登录状态，首次使用需要登录小红书。

## 构建

需要 macOS、Node.js ≥ 22.12、Rust ≥ 1.85、Xcode Command Line Tools。

```sh
npm ci
npm run check
npm run build
open Dots.app
```

Paseo 项目的 `paseo.json` 提供 **build&install** 脚本：构建后安装至 `/Applications/Dots.app` 并打开。原来的 build 脚本保留。

配置文件位于项目根目录 `/Users/bytedance/codes/lz/pake-dots/paseo.json`，可在 Paseo 的项目脚本列表选择 `build&install`。

```sh
bash scripts/install-macos.sh
# 可指定用户应用目录
bash scripts/install-macos.sh --destination "$HOME/Applications"
```

安装器校验应用标识和签名，替换前保留上一版本至安装目录的 `.Dots.previous`；`--no-build --no-open` 可用于安装已生成的应用而不启动。

构建结果为当前目录的 `Dots.app`，可拖入“应用程序”文件夹。当前配置生成 Apple Silicon 应用。

`pake.json` 配置网址、窗口和快捷键。页面适配位于 `inject/dots.css`、`inject/dots.js`。
`scripts/patch-pake.mjs` 将 `native/dots.rs` 接入固定版本的 Pake，提供全局唤起、快捷键持久化及 macOS 原生菜单。每次构建会自动应用，重复执行安全。

快捷键配置保存在 `~/Library/Application Support/com.pake.dots/dots-shortcuts.json`。应用会检查重复、保留的编辑快捷键和全局快捷键占用；应用失败时保留原配置。快捷键中的 `Super` 表示 macOS 的 Command，`Alt` 表示 Option。

语言和外观保存在同目录的 `dots-preferences.json`。

图标使用指定的 [Dots SVG](https://fe-platform-s8.rednotecdn.com/dots-for-pc/dist/assets/dots-jbIiXUMx.svg)，原件在 `assets/dots.svg`，构建使用由原件转换的 `assets/dots.png`。

应用使用系统 WebView；小红书的登录、安全验证与网络限制仍由网站控制。页面结构变更时可能需要更新注入选择器。
