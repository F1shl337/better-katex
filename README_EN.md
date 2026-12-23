<div align="center">
  <img src="assets/logo.svg" width="72" height="72" alt="Better KaTeX Logo" />
  <h1>Better KaTeX</h1>
  <p><strong>Lag-free, theme-adaptive math rendering plugin for Google Antigravity</strong></p>
  <p>Zero Chat Lag · MathJax SVG / KaTeX / Plain Unicode · Formula Typography Studio · One-Click Export</p>
  <p><a href="README.md">简体中文</a> | <strong>English</strong></p>
</div>

---

## Why Better KaTeX?

Long mathematical proofs and multi-problem solutions in Antigravity can accumulate tens of thousands of live KaTeX DOM nodes inside the main chat stream, causing noticeable scroll and streaming lag.

**Better KaTeX** is built 100% on Antigravity's official **MCP Apps (SEP-1865)** specification—no host patching, no CDP injection, and resilient across client updates:
- Heavy multi-step math derivations render inside an **isolated inline math card** (`render_math_inline`), keeping the main conversation featherlight and smooth.
- A dedicated **Better KaTeX Studio** in the left sidebar lets you preview typography live and customize engine, scale, spacing, language, and export behavior.

## Features

- **Publication-Grade Typography + Smooth Performance**:
  - **MathJax SVG**: crisp vector `<svg>` formulas, DPI-scaling safe, broad LaTeX macro support.
  - **KaTeX**: native KaTeX typography with offline bundled `.woff2` fonts.
  - **Plain Unicode**: instant zero-overhead readable Unicode math (`∫, ∑, √, ≤, ≥, x², λ₁`).
- **Paged Tabs & Lazy Continuous Scroll**: Mount only 1 problem at a time in Paged mode, or scroll continuously with `IntersectionObserver` lazy mounting, offscreen height-preserving eviction, and an LRU formula cache.
- **100% Host-Theme Adaptive**: Dynamically inherits Antigravity's active theme tokens via `@modelcontextprotocol/ext-apps` and updates live on theme changes.
- **Formula Typography Studio**: Live integral & matrix preview, 90%–125% formula scaling, line spacing, wide-formula handling (horizontal scroll / auto-fit), and automatic EN/ZH localization.
- **Study Utilities**: Click any formula to copy raw LaTeX, collapsible derivation steps, per-step **Ask** follow-up back into chat, derivation history, and one-click local `.md` / `.txt` export.

---

## Installation

> Requirements: Google Antigravity Desktop + Node.js `>= 20`.

### Windows (PowerShell)
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

### macOS / Linux
```sh
sh ./install.sh
```

Restart or refresh Antigravity after installing:
1. Click **Better KaTeX** in the left sidebar to open **Formula Typography Studio** and preview/customize settings.
2. Ask any multi-step math question in a conversation—Better KaTeX automatically renders the derivation in an isolated inline card while keeping the chat stream responsive.

### Uninstall

- **Windows**: `powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1` (pass `-KeepData` to keep settings & history)
- **macOS / Linux**: `sh ./uninstall.sh` (pass `--keep-data` to keep settings & history)

---

## Development & Verification

```bash
npm install
npm run build
node ./scripts/verify-mcp.mjs
```

## License

[MIT](./LICENSE)
