import katex from 'katex';
import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import { AllPackages } from 'mathjax-full/js/input/tex/AllPackages.js';
import { latexToPlain } from '../shared/latex-to-plain.mjs';

let mjAdaptor = null;
let mjDoc = null;

function ensureMathJax() {
  if (mjDoc) return { adaptor: mjAdaptor, doc: mjDoc };
  mjAdaptor = liteAdaptor();
  RegisterHTMLHandler(mjAdaptor);
  const tex = new TeX({
    packages: AllPackages.filter((pkg) => pkg !== 'bussproofs'),
    formatError: (_jax, err) => {
      throw err;
    },
  });
  const svg = new SVG({
    fontCache: 'local',
    mtextInheritFont: true,
    merrorInheritFont: true,
  });
  mjDoc = mathjax.document('', { InputJax: tex, OutputJax: svg });
  return { adaptor: mjAdaptor, doc: mjDoc };
}

// LRU formula render cache for instant tab switching & re-mounts
const FORMULA_CACHE = new Map();
const MAX_CACHE = 600;

function cacheGet(key) {
  if (!FORMULA_CACHE.has(key)) return undefined;
  const val = FORMULA_CACHE.get(key);
  FORMULA_CACHE.delete(key);
  FORMULA_CACHE.set(key, val);
  return val;
}

function cacheSet(key, val) {
  if (FORMULA_CACHE.size >= MAX_CACHE) {
    const firstKey = FORMULA_CACHE.keys().next().value;
    FORMULA_CACHE.delete(firstKey);
  }
  FORMULA_CACHE.set(key, val);
}

export function clearFormulaCache() {
  FORMULA_CACHE.clear();
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderSingleFormula(rawLatex, displayMode, engine) {
  const expr = String(rawLatex || '').trim();
  if (!expr) return '';
  const key = `${engine}|${displayMode ? 'D' : 'I'}|${expr}`;
  const cached = cacheGet(key);
  if (cached !== undefined) return cached;

  let html = '';
  if (engine === 'plain') {
    const plain = escapeHtml(latexToPlain(expr));
    html = displayMode
      ? `<span class="bk-plain-display">${plain}</span>`
      : `<span class="bk-plain-inline">${plain}</span>`;
  } else if (engine === 'katex') {
    try {
      html = katex.renderToString(expr, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false,
        output: 'html',
      });
    } catch {
      html = `<code class="bk-fallback-tex">${escapeHtml(expr)}</code>`;
    }
  } else {
    // mathjax_svg (default)
    try {
      const { adaptor, doc } = ensureMathJax();
      const node = doc.convert(expr, { display: displayMode });
      html = adaptor.innerHTML(node);
    } catch {
      // Graceful fallback to KaTeX if MathJax rejects a macro
      try {
        html = katex.renderToString(expr, {
          displayMode,
          throwOnError: false,
          strict: false,
          output: 'html',
        });
      } catch {
        html = `<code class="bk-fallback-tex">${escapeHtml(expr)}</code>`;
      }
    }
  }

  const encoded = escapeHtml(expr);
  const cls = displayMode ? 'bk-math bk-math-display' : 'bk-math bk-math-inline';
  const wrapped = `<span class="${cls}" data-latex="${encoded}" title="Click to copy LaTeX / 单击复制 LaTeX">${html}</span>`;
  cacheSet(key, wrapped);
  return wrapped;
}

function formatTextSegment(text) {
  // Escape HTML, then handle inline code, bold, italic, and newlines
  const codePlaceholders = [];
  let safe = escapeHtml(text).replace(/`([^`]+)`/g, (_, code) => {
    const idx = codePlaceholders.length;
    codePlaceholders.push(`<code class="bk-inline-code">${code}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  safe = safe.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  safe = safe.replace(/(^|[\s(（])\*([^*\n]+)\*(?=[\s)），。.,:;!?]|$)/g, '$1<em>$2</em>');
  safe = safe.replace(/\n/g, '<br/>');
  safe = safe.replace(/\u0000CODE(\d+)\u0000/g, (_, i) => codePlaceholders[Number(i)]);
  return safe;
}

/**
 * Tokenizes mixed Markdown text + math delimiters ($$...$$, \[...\], $...$, \(...\))
 * while preserving fenced code blocks and escaped \$ literals.
 */
export function renderRichMath(input, engine) {
  if (!input) return '';
  const src = String(input);

  // Extract fenced code blocks first so math inside ```...``` is untouched
  const fencedBlocks = [];
  const withoutFences = src.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = fencedBlocks.length;
    fencedBlocks.push(
      `<pre class="bk-code-block"><code data-lang="${escapeHtml(lang)}">${escapeHtml(code.trimEnd())}</code></pre>`
    );
    return `\n\u0000FENCE${idx}\u0000\n`;
  });

  // Tokenize display math, inline math, and prose
  const pattern = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$(?!\$)(?:\\.|[^$\n])+?(?<!\\)\$)/g;
  let result = '';
  let lastIdx = 0;
  let match;

  while ((match = pattern.exec(withoutFences)) !== null) {
    if (match.index > lastIdx) {
      result += formatTextSegment(withoutFences.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('$$') && token.endsWith('$$')) {
      result += renderSingleFormula(token.slice(2, -2), true, engine);
    } else if (token.startsWith('\\[') && token.endsWith('\\]')) {
      result += renderSingleFormula(token.slice(2, -2), true, engine);
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      result += renderSingleFormula(token.slice(2, -2), false, engine);
    } else if (token.startsWith('$') && token.endsWith('$')) {
      result += renderSingleFormula(token.slice(1, -1), false, engine);
    }
    lastIdx = match.index + token.length;
  }

  if (lastIdx < withoutFences.length) {
    result += formatTextSegment(withoutFences.slice(lastIdx));
  }

  // Restore escaped dollar signs and fenced code blocks
  result = result.replace(/\\\$/g, '$');
  result = result.replace(/\u0000FENCE(\d+)\u0000/g, (_, i) => fencedBlocks[Number(i)]);
  return result;
}
