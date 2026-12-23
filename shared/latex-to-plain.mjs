const GREEK = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', varpi: 'ϖ',
  rho: 'ρ', varrho: 'ϱ', sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ',
  phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π',
  Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
};

const SYMBOLS = {
  cdot: '·', cdotp: '·', cdots: '⋯', ldots: '…', vdots: '⋮', ddots: '⋱',
  times: '×', div: '÷', pm: '±', mp: '∓', ast: '∗', star: '⋆', circ: '∘', bullet: '•',
  le: '≤', leq: '≤', leqslant: '≤', ge: '≥', geq: '≥', geqslant: '≥',
  ne: '≠', neq: '≠', approx: '≈', equiv: '≡', sim: '∼', simeq: '≃', cong: '≅', propto: '∝',
  infty: '∞', partial: '∂', nabla: '∇',
  to: '→', rightarrow: '→', longrightarrow: '⟶', leftarrow: '←', leftrightarrow: '↔',
  implies: '⇒', Rightarrow: '⇒', Leftarrow: '⇐', iff: '⇔', Leftrightarrow: '⇔', mapsto: '↦',
  in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇',
  cup: '∪', cap: '∩', setminus: '∖', emptyset: '∅', varnothing: '∅',
  forall: '∀', exists: '∃', nexists: '∄', neg: '¬', land: '∧', lor: '∨',
  perp: '⊥', parallel: '∥', angle: '∠', triangle: '△', square: '□',
  int: '∫', iint: '∬', iiint: '∭', oint: '∮', sum: '∑', prod: '∏',
  degree: '°', prime: '′', hbar: 'ℏ', ell: 'ℓ', Re: 'Re', Im: 'Im',
  quad: '  ', qquad: '    ',
};

const SUP_MAP = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', 'n': 'ⁿ', 'i': 'ⁱ',
};

const SUB_MAP = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
  'a': 'ₐ', 'e': 'ₑ', 'h': 'ₕ', 'i': 'ᵢ', 'j': 'ⱼ', 'k': 'ₖ', 'l': 'ₗ', 'm': 'ₘ',
  'n': 'ₙ', 'o': 'ₒ', 'p': 'ₚ', 'r': 'ᵣ', 's': 'ₛ', 't': 'ₜ', 'u': 'ᵤ', 'v': 'ᵥ', 'x': 'ₓ',
};

function readGroup(str, start) {
  let i = start;
  while (i < str.length && /\s/.test(str[i])) i++;
  if (i >= str.length) return { content: '', end: i };
  if (str[i] !== '{') {
    if (str[i] === '\\') {
      const m = str.slice(i).match(/^\\[a-zA-Z]+/);
      if (m) return { content: m[0], end: i + m[0].length };
    }
    return { content: str[i], end: i + 1 };
  }
  let depth = 0;
  let j = i;
  for (; j < str.length; j++) {
    if (str[j] === '{' && str[j - 1] !== '\\') depth++;
    else if (str[j] === '}' && str[j - 1] !== '\\') {
      depth--;
      if (depth === 0) {
        return { content: str.slice(i + 1, j), end: j + 1 };
      }
    }
  }
  return { content: str.slice(i + 1), end: str.length };
}

function replaceCommandWithArg(input, cmdRegex, replacer) {
  let s = input;
  let guard = 0;
  while (guard++ < 64) {
    const m = cmdRegex.exec(s);
    if (!m) break;
    const afterCmd = m.index + m[0].length;
    let opt = null;
    let cursor = afterCmd;
    if (s[cursor] === '[') {
      const closeBracket = s.indexOf(']', cursor + 1);
      if (closeBracket !== -1) {
        opt = s.slice(cursor + 1, closeBracket);
        cursor = closeBracket + 1;
      }
    }
    const g1 = readGroup(s, cursor);
    const out = replacer(g1.content, opt, g1.end, s);
    if (typeof out === 'string') {
      s = s.slice(0, m.index) + out + s.slice(g1.end);
    } else {
      s = s.slice(0, m.index) + out.text + s.slice(out.end);
    }
  }
  return s;
}

function toSup(expr) {
  const clean = expr.trim();
  if (!clean) return '';
  if ([...clean].every((ch) => SUP_MAP[ch])) {
    return [...clean].map((ch) => SUP_MAP[ch]).join('');
  }
  return clean.length === 1 ? `^${clean}` : `^(${clean})`;
}

function toSub(expr) {
  const clean = expr.trim();
  if (!clean) return '';
  if ([...clean].every((ch) => SUB_MAP[ch])) {
    return [...clean].map((ch) => SUB_MAP[ch]).join('');
  }
  return clean.length === 1 ? `_${clean}` : `_(${clean})`;
}

export function latexToPlain(rawLatex) {
  if (!rawLatex) return '';
  let s = String(rawLatex).trim();

  // Handle matrices cleanly
  s = s.replace(/\\begin\{[pbBvV]?matrix\}([\s\S]*?)\\end\{[pbBvV]?matrix\}/g, (_, body) => {
    const rows = body
      .trim()
      .split(/\\\\/)
      .map((row) =>
        row
          .split('&')
          .map((cell) => latexToPlain(cell))
          .join(', ')
      )
      .filter(Boolean);
    return '[' + rows.map((r) => `[${r}]`).join('; ') + ']';
  });

  // Handle cases / aligned / gathered environments
  s = s.replace(/\\begin\{(aligned|align\*?|gather\*?|cases)\}([\s\S]*?)\\end\{\1\}/g, (_, env, body) => {
    const lines = body
      .trim()
      .split(/\\\\/)
      .map((line) => latexToPlain(line.replace(/&/g, ' ')))
      .filter(Boolean);
    return env === 'cases' ? '{ ' + lines.join(' ; ') + ' }' : lines.join('\n');
  });

  // Strip sizing & spacing decorators
  s = s.replace(/\\(left|right|big|Big|bigg|Bigg|displaystyle|textstyle|limits|nolimits)\b/g, '');
  s = s.replace(/\\[,;:! ]/g, ' ');
  s = s.replace(/\\(text|textrm|mathrm|mathbf|boldsymbol|operatorname|boxed)\s*/g, '\\__UNWRAP__');
  s = replaceCommandWithArg(s, /\\__UNWRAP__/, (arg) => arg);

  // Fractions: \frac{a}{b}, \dfrac{a}{b}, \tfrac{a}{b}
  s = replaceCommandWithArg(s, /\\[dt]?frac\b/, (num, _opt, end1, full) => {
    const g2 = readGroup(full, end1);
    const a = latexToPlain(num);
    const b = latexToPlain(g2.content);
    const wrapA = /[+\-\s]/.test(a) ? `(${a})` : a;
    const wrapB = /[+\-\s*/]/.test(b) ? `(${b})` : b;
    return { text: `${wrapA}/${wrapB}`, end: g2.end };
  });

  // Roots: \sqrt[n]{x} or \sqrt{x}
  s = replaceCommandWithArg(s, /\\sqrt\b/, (arg, opt) => {
    const inner = latexToPlain(arg);
    const prefix = opt ? `${toSup(latexToPlain(opt))}√` : '√';
    return inner.length <= 2 && !/\s/.test(inner) ? `${prefix}${inner}` : `${prefix}(${inner})`;
  });

  // Integrals / sums / limits with bounds
  s = s.replace(/\\int_\{([^}]+)\}\^\{([^}]+)\}/g, (_, a, b) => `∫[${latexToPlain(a)}→${latexToPlain(b)}] `);
  s = s.replace(/\\int_([^\s^]+)\^([^\s]+)/g, (_, a, b) => `∫[${latexToPlain(a)}→${latexToPlain(b)}] `);
  s = s.replace(/\\sum_\{([^}]+)\}\^\{([^}]+)\}/g, (_, a, b) => `∑(${latexToPlain(a)}..${latexToPlain(b)}) `);
  s = s.replace(/\\lim_\{([^}]+)\}/g, (_, a) => `lim(${latexToPlain(a)}) `);

  // Blackboard bold / calligraphic
  s = replaceCommandWithArg(s, /\\mathbb\b/, (arg) => {
    const bb = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', E: '𝔼', P: 'ℙ' };
    return bb[arg.trim()] || arg;
  });
  s = replaceCommandWithArg(s, /\\(mathcal|mathscr|mathfrak)\b/, (arg) => arg);

  // Common named functions
  s = s.replace(/\\(sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|ln|log|exp|det|tr|rank|dim|ker|max|min|sup|inf|arg|gcd|lcm|mod)\b/g, '$1');

  // Greek and symbols
  s = s.replace(/\\([a-zA-Z]+)/g, (match, name) => {
    if (GREEK[name]) return GREEK[name];
    if (SYMBOLS[name]) return SYMBOLS[name];
    return match;
  });

  // Escaped braces / percent
  s = s.replace(/\\([{}%&_#$])/g, '$1');

  // Superscripts & subscripts
  s = s.replace(/\^\{([^}]+)\}/g, (_, e) => toSup(e));
  s = s.replace(/\^([a-zA-Z0-9+-])/g, (_, e) => toSup(e));
  s = s.replace(/_\{([^}]+)\}/g, (_, e) => toSub(e));
  s = s.replace(/_([a-zA-Z0-9+-])/g, (_, e) => toSub(e));

  // Cleanup stray braces & whitespace
  s = s.replace(/[{}]/g, '');
  s = s.replace(/[ \t]{2,}/g, ' ').trim();
  return s;
}

export function markdownMathToPlain(text) {
  if (!text) return '';
  let out = String(text);
  // Display math $$...$$ and \[...\]
  out = out.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => `\n  ${latexToPlain(expr)}\n`);
  out = out.replace(/\\\[([\s\S]+?)\\\]/g, (_, expr) => `\n  ${latexToPlain(expr)}\n`);
  // Inline math $...$ and \(...\)
  out = out.replace(/\\\(([\s\S]+?)\\\)/g, (_, expr) => latexToPlain(expr));
  out = out.replace(/(?<!\\)\$([^$\n]+?)(?<!\\)\$/g, (_, expr) => latexToPlain(expr));
  return out.replace(/\n{3,}/g, '\n\n').trim();
}
