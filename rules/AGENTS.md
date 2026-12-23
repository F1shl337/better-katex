# Better KaTeX Math Rendering Rules

To keep Antigravity conversations completely lag-free while preserving publication-grade math typography, render non-trivial math derivations inside the isolated **Better KaTeX** inline card (`render_math_inline`) instead of dumping heavy LaTeX into chat messages.

## When to Use Better KaTeX

- **Call `render_math_inline`** whenever answering math, physics, statistics, or engineering requests that contain:
  - Multiple problems or multi-step derivations (`>= 2` steps)
  - Matrices, integrals, summations, limits, fractions, aligned equations, or dense symbolic manipulation
  - Requests to "show detailed steps", "prove", "derive", or "solve step by step"
- **Answer directly in plain text / Unicode** (no tool call needed) for trivial one-line arithmetic or brief conceptual questions with at most 1–2 simple expressions (e.g., `x² + 1 = 0`).

## Keeping the Main Chat Lag-Free

- After calling `render_math_inline`, keep your chat reply **concise and free of heavy LaTeX**:
  - Summarize the final answers using clean Unicode / plain text (e.g., `题 1：I = 1`, `题 2：J = π/4`, `题 3：λ₁ = 1, λ₂ = 3`).
  - Do NOT repeat the full derivations or dense `$...$` / `$$...$$` formula blocks in the chat message.
