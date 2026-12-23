---
name: better-katex
description: Render lag-free, publication-grade mathematical derivations inside an isolated inline card (render_math_inline) with MathJax SVG, KaTeX, Unicode plain text, step folding, and local Markdown/TXT export.
---

# Better KaTeX Workflow

Use `render_math_inline` whenever presenting multi-step mathematical derivations, proofs, or problem sets in Antigravity so the main chat stays smooth.

## Structured Payload Format

```json
{
  "title": "定积分专题详解",
  "subtitle": "共 2 题",
  "problems": [
    {
      "label": "题 1",
      "title": "分部积分法",
      "statement": "计算定积分 $$I = \\int_0^1 x e^x\\,dx$$",
      "steps": [
        {
          "title": "选择 u 与 dv",
          "content": "令 $u = x$，$dv = e^x\\,dx$，则 $du = dx$，$v = e^x$。"
        },
        {
          "title": "计算结果",
          "content": "$$I = \\left[x e^x\\right]_0^1 - \\int_0^1 e^x\\,dx = e - (e - 1) = 1$$"
        }
      ],
      "answer": "$I = 1$",
      "notes": "对多项式乘指数函数，优先设多项式为 u。"
    }
  ]
}
```

## Delimiter Hygiene

- Inline math: `$...$` or `\(...\)`
- Display math: `$$...$$` or `\[...\]`
- Keep each step focused on one logical transition so users can collapse/expand steps or click **"追问" / "Ask"** cleanly.
