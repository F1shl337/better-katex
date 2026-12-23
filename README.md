<div align="center">
  <img src="assets/logo.svg" width="72" height="72" alt="Better KaTeX Logo" />
  <h1>Better KaTeX</h1>
  <p><strong>Google Antigravity 流畅、美观、主题自适应的数学公式渲染插件</strong></p>
  <p>告别长数学对话卡顿 · MathJax SVG / KaTeX / 纯文本三模式 · Formula Typography Studio · 一键本地导出</p>
  <p><strong>简体中文</strong> | <a href="README_EN.md">English</a> · <a href="https://github.com/F1shl337/better-katex/releases">Releases 下载</a></p>
</div>

---

## 界面预览

### 1. 对话内嵌数学小窗（零主聊天流卡顿）
<p align="center">
  <img src="docs/images/inline-card-preview.png" alt="Better KaTeX 对话内嵌数学小窗预览" width="100%" />
</p>

### 2. Formula Typography Studio 设置工作台
<p align="center">
  <img src="docs/images/studio-preview.png" alt="Better KaTeX Studio 设置面板预览" width="100%" />
</p>

---

## 为什么做这个插件？

在 Antigravity 里直接让模型写长篇数学推导或多道大题时，主聊天流会反复解析并堆积成千上万个 KaTeX DOM 节点，导致滚动和继续提问明显卡顿。

**Better KaTeX** 基于 Antigravity 官方 **MCP Apps (SEP-1865)** 规范实现（零宿主进程注入、不修改客户端文件、升级不失效）：
- 对话中的复杂数学推导会渲染在**独立隔离的内嵌小窗卡片**中，主聊天区仅保留简短纯文本结论，彻底告别卡顿；
- 左侧导航栏提供专属 **Better KaTeX Studio**，可实时预览公式排版并自由调节引擎、字号、行距、语言与导出选项。

## 核心特性

- **100% 论文级美观 + 60fps 流畅**：
  - **MathJax SVG**：矢量 `<svg>` 渲染，不挑 Windows 缩放比例，支持丰富 LaTeX 语法；
  - **KaTeX**：离线内嵌 `.woff2` 字体，与原生 KaTeX 排版完全一致；
  - **极速纯文本**：自动转为高可读 Unicode 数学符号（`∫, ∑, √, ≤, ≥, x², λ₁`）。
- **视口懒渲染 & 按题分页**：多道大题支持「按题号分页（每次仅挂载 1 题）」或「连续滚动（`IntersectionObserver` 懒挂载 + 离屏等高回收）」，配合公式 LRU 缓存。
- **全自适应宿主主题色**：通过 `@modelcontextprotocol/ext-apps` 实时同步宿主主题变量与深/浅色切换，原生融入 Default、Claude Style、Nord、Catppuccin 等任意主题。
- **Formula Typography Studio**：实时公式排版预览、90%–125% 字号缩放、行距与超宽公式处理（横向滚动 / 等比自适应）、中英文界面切换（默认自动跟随宿主语言）。
- **实用学习工具**：单击任意公式复制 LaTeX 源码、步骤自由折叠展开、单步「追问」直接发回聊天框、历史推导记录管理、一键导出本地 `.md` / `.txt`。

---

## 安装方式

> 环境要求：Google Antigravity 桌面端 + Node.js `>= 20`（从 [Releases](https://github.com/F1shl337/better-katex/releases) 下载预构建 ZIP 时无需 `npm install`，解压后直接运行安装脚本即可）。

### 方式一：发给 Antigravity 自动安装（推荐）
直接把下面这段话发给 Antigravity：

> 请帮我安装 Better KaTeX 插件：https://github.com/F1shl337/better-katex 。下载或克隆仓库后运行 `./install.ps1`（macOS/Linux 运行 `sh ./install.sh`），安装完成后核对结果并提醒我刷新或重启 Antigravity。

### 方式二：命令行安装

**Windows (PowerShell)**：
```powershell
git clone https://github.com/F1shl337/better-katex.git
cd better-katex
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

**macOS / Linux**：
```sh
git clone https://github.com/F1shl337/better-katex.git
cd better-katex
sh ./install.sh
```

安装完成后**刷新界面或重启一次 Antigravity**：
1. 左侧栏出现 **Better KaTeX**，点开即可进入 **Studio** 调整公式字体、引擎与语言；
2. 新开对话提出多步数学题，插件规则会自动以内嵌卡片渲染完整推导，聊天框保持丝滑流畅。

### 卸载

- **Windows**：`powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1`（加 `-KeepData` 可保留设置与历史）
- **macOS / Linux**：`sh ./uninstall.sh`（加 `--keep-data` 可保留设置与历史）

---

## 本地开发与验证

```powershell
npm install
npm run build
powershell -ExecutionPolicy Bypass -File .\install.ps1
node .\scripts\verify-mcp.mjs
```

## License

[MIT](./LICENSE)
