import './styles.css';
import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
  applyHostFonts,
} from '@modelcontextprotocol/ext-apps';
import { renderRichMath, escapeHtml } from './math-engine.js';
import { I18N, SAMPLE_DOC_EN, resolveLang } from './i18n.js';

const DEFAULT_SETTINGS = {
  language: 'auto',
  engine: 'mathjax_svg',
  browseMode: 'paged',
  fontScale: 100,
  lineSpacing: 'normal',
  wideFormulaMode: 'scroll',
  stepExpand: 'all',
  clickCopyLatex: true,
  showAskStepBtn: true,
  showPerfBar: true,
  exportFormat: 'md',
  exportDir: '',
};

const state = {
  connected: false,
  canMessage: false,
  canServerTools: true,
  hostTheme: 'dark',
  hostLocale: '',
  surface: 'studio', // 'studio' | 'inline'
  tab: 'studio',     // 'studio' | 'reader' | 'history'
  settings: { ...DEFAULT_SETTINGS },
  doc: null,
  sampleDoc: null,
  history: { activeId: null, items: [] },
  activeIndex: 0,
  collapsedSteps: new Set(),
  studioSearch: '',
  historySearch: '',
  lastRenderMs: 0,
  mountedSlots: new Set(),
  slotHeights: new Map(),
  loadingText: '',
  dataDir: '',
};

let toastTimer = null;
let ioObserver = null;

const app = new App({ name: 'Better KaTeX', version: '1.1.1' }, {});

function getLang() {
  return resolveLang(state.settings.language, state.hostLocale);
}

function L() {
  return I18N[getLang()] || I18N.en;
}

function getEngineLabel(engine) {
  const l = L();
  if (engine === 'katex') return 'KaTeX';
  if (engine === 'plain') return l.enginePlain;
  return 'MathJax SVG';
}

function getActiveSampleDoc() {
  return getLang() === 'en' ? SAMPLE_DOC_EN : state.sampleDoc || SAMPLE_DOC_EN;
}

function syncHostContext(ctx) {
  if (!ctx) return;
  if (ctx.theme) {
    state.hostTheme = ctx.theme;
    applyDocumentTheme(ctx.theme);
  }
  if (ctx.locale) {
    state.hostLocale = ctx.locale;
  }
  if (ctx.styles?.variables) {
    applyHostStyleVariables(ctx.styles.variables);
  }
  if (ctx.styles?.css?.fonts) {
    applyHostFonts(ctx.styles.css.fonts);
  }
}

function applyTypographyVars() {
  const root = document.documentElement;
  root.lang = getLang() === 'zh' ? 'zh-CN' : 'en';
  root.style.setProperty('--bk-math-scale', String((state.settings.fontScale || 100) / 100));
  const spacingMap = {
    compact: { gap: '8px', lh: '1.52' },
    normal: { gap: '12px', lh: '1.72' },
    relaxed: { gap: '16px', lh: '1.92' },
  };
  const sp = spacingMap[state.settings.lineSpacing] || spacingMap.normal;
  root.style.setProperty('--bk-step-gap', sp.gap);
  root.style.setProperty('--bk-line-height', sp.lh);
}

function showToast(msg) {
  let el = document.getElementById('bk-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'bk-toast';
    el.className = 'bk-toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('is-show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-show'), 2400);
}

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function initCollapsedStepsForDoc(doc) {
  state.collapsedSteps.clear();
  if (!doc || state.settings.stepExpand !== 'first_only') return;
  for (const p of doc.problems || []) {
    (p.steps || []).forEach((_, idx) => {
      if (idx > 0) state.collapsedSteps.add(`${p.id}:${idx}`);
    });
  }
}

function applyPayload(sc) {
  if (!sc) return;
  if (sc.settings) state.settings = { ...DEFAULT_SETTINGS, ...sc.settings };
  if (sc.surface) state.surface = sc.surface;
  if (sc.defaultTab) state.tab = sc.defaultTab;
  if (sc.sampleDoc) state.sampleDoc = sc.sampleDoc;
  if (sc.history) state.history = sc.history;
  if (sc.doc) {
    state.doc = sc.doc;
    initCollapsedStepsForDoc(sc.doc);
  }
  if (typeof sc.activeIndex === 'number') state.activeIndex = sc.activeIndex;
  if (sc.dataDir) state.dataDir = sc.dataDir;

  state.loadingText = '';
  state.mountedSlots.clear();
  state.slotHeights.clear();
  applyTypographyVars();
  renderApp();
}

async function persistSettings(patch, silent = false) {
  state.settings = { ...state.settings, ...patch };
  applyTypographyVars();
  if ('stepExpand' in patch && state.doc) {
    initCollapsedStepsForDoc(state.doc);
  }
  renderApp();
  if (!state.canServerTools) return;
  try {
    const res = await app.callServerTool({
      name: 'app_save_settings',
      arguments: patch,
    });
    if (res?.structuredContent?.settings) {
      state.settings = { ...DEFAULT_SETTINGS, ...res.structuredContent.settings };
    }
    if (!silent) showToast(L().toastSaved);
  } catch (err) {
    showToast(L().toastSaveFail(err?.message || err));
  }
}

async function handleExport(format, docId) {
  const targetId = docId || state.doc?.id;
  if (!targetId) return;
  if (!state.canServerTools) {
    showToast(L().toastExportNoSupport);
    return;
  }
  try {
    const res = await app.callServerTool({
      name: 'app_export_document',
      arguments: {
        documentId: targetId,
        format,
        customDir: state.settings.exportDir || undefined,
      },
    });
    const out = res?.structuredContent;
    if (out?.filePath) {
      showToast(L().toastExported(out.filePath));
    } else {
      showToast(L().toastExportDone);
    }
  } catch (err) {
    showToast(L().toastExportFail(err?.message || err));
  }
}

async function handleAskStep(problem, step, stepIdx) {
  const l = L();
  const label = problem.label || l.defaultProbLabel(1);
  const prompt = l.askPrompt(label, problem.title, stepIdx + 1, step.title, step.content);
  if (!state.canMessage) {
    showToast(l.toastAskGlobal);
    return;
  }
  try {
    await app.sendMessage({
      role: 'user',
      content: [{ type: 'text', text: prompt }],
    });
    showToast(l.toastAskSent(label, stepIdx + 1));
  } catch (err) {
    const ok = await copyText(prompt);
    showToast(ok ? l.toastAskCopied : String(err?.message || err));
  }
}

async function loadDocumentById(id, switchToReader = true) {
  if (id === 'sample_welcome') {
    state.doc = getActiveSampleDoc();
    state.activeIndex = 0;
    initCollapsedStepsForDoc(state.doc);
    if (switchToReader) state.tab = 'reader';
    renderApp();
    return;
  }
  if (!state.canServerTools) return;
  try {
    const res = await app.callServerTool({
      name: 'app_get_document',
      arguments: { id },
    });
    if (res?.structuredContent?.doc) {
      state.doc = res.structuredContent.doc;
      state.activeIndex = 0;
      initCollapsedStepsForDoc(state.doc);
      if (switchToReader) state.tab = 'reader';
      state.mountedSlots.clear();
      state.slotHeights.clear();
      renderApp();
    }
  } catch (err) {
    showToast(String(err?.message || err));
  }
}

async function deleteDocumentById(id) {
  if (!state.canServerTools) return;
  try {
    const res = await app.callServerTool({
      name: 'app_delete_document',
      arguments: { id },
    });
    const sc = res?.structuredContent;
    if (sc?.history) state.history = sc.history;
    if (sc?.doc) {
      state.doc = sc.doc;
      state.activeIndex = 0;
    }
    showToast(id === '__ALL__' ? L().toastCleared : L().toastDeleted);
    renderApp();
  } catch (err) {
    showToast(String(err?.message || err));
  }
}

function buildProblemCardHtml(problem, probIdx) {
  const l = L();
  const engine = state.settings.engine;
  const statementHtml = problem.statement
    ? `<div class="bk-statement">${renderRichMath(problem.statement, engine)}</div>`
    : '';

  const stepsHtml = (problem.steps || [])
    .map((st, sIdx) => {
      const key = `${problem.id}:${sIdx}`;
      const collapsed = state.collapsedSteps.has(key);
      const askBtn =
        state.settings.showAskStepBtn && state.canMessage
          ? `<button type="button" class="bk-btn bk-btn-ghost" data-ask-step="${probIdx}:${sIdx}" title="${escapeHtml(l.askStepTitle)}">${escapeHtml(l.btnAskStep)}</button>`
          : '';
      return `
        <div class="bk-step ${collapsed ? 'is-collapsed' : ''}" data-step-key="${escapeHtml(key)}">
          <div class="bk-step-head" data-toggle-step="${escapeHtml(key)}">
            <div class="bk-step-head-left">
              <span class="bk-step-num">${escapeHtml(l.stepNum(sIdx + 1))}</span>
              <span class="bk-step-title">${escapeHtml(st.title || l.stepDefaultTitle(sIdx + 1))}</span>
            </div>
            <div class="bk-step-actions">
              <button type="button" class="bk-btn bk-btn-ghost" data-copy-step="${probIdx}:${sIdx}">${escapeHtml(l.btnCopyStep)}</button>
              ${askBtn}
              <span class="bk-pill-meta">${collapsed ? '▸' : '▾'}</span>
            </div>
          </div>
          <div class="bk-step-body">${renderRichMath(st.content || '', engine)}</div>
        </div>
      `;
    })
    .join('');

  const answerHtml = problem.answer
    ? `<div class="bk-answer-box"><span class="bk-answer-tag">${escapeHtml(l.answerTag)}</span><div>${renderRichMath(problem.answer, engine)}</div></div>`
    : '';

  const notesHtml = problem.notes
    ? `<div class="bk-notes-box">${renderRichMath(problem.notes, engine)}</div>`
    : '';

  return `
    <div class="bk-problem-card">
      <div class="bk-problem-header">
        <div class="bk-problem-heading">
          <span class="bk-prob-label">${escapeHtml(problem.label || l.defaultProbLabel(probIdx + 1))}</span>
          <span class="bk-prob-title">${escapeHtml(problem.title || '')}</span>
        </div>
        <button type="button" class="bk-btn bk-btn-ghost" data-copy-problem="${probIdx}">${escapeHtml(l.btnCopyProb)}</button>
      </div>
      ${statementHtml}
      <div class="bk-steps">${stepsHtml}</div>
      ${answerHtml}
      ${notesHtml}
    </div>
  `;
}

function renderTopNav() {
  if (state.surface === 'inline' && state.tab === 'reader') {
    return '';
  }
  const l = L();
  const histCount = state.history?.items?.length || 0;
  const activeDoc = state.doc?.isSample ? getActiveSampleDoc() : state.doc;
  const probCount = activeDoc?.problems?.length || 0;
  return `
    <nav class="bk-seg-nav" role="tablist">
      <button type="button" class="bk-seg-btn ${state.tab === 'studio' ? 'is-active' : ''}" data-nav="studio">
        ${escapeHtml(l.navStudio)}
      </button>
      <button type="button" class="bk-seg-btn ${state.tab === 'reader' ? 'is-active' : ''}" data-nav="reader">
        ${escapeHtml(l.navReader)} ${probCount > 0 ? `<span class="bk-badge-count">${probCount}</span>` : ''}
      </button>
      <button type="button" class="bk-seg-btn ${state.tab === 'history' ? 'is-active' : ''}" data-nav="history">
        ${escapeHtml(l.navHistory)} ${histCount > 0 ? `<span class="bk-badge-count">${histCount}</span>` : ''}
      </button>
    </nav>
  `;
}

function matchesSearch(keywords) {
  const q = state.studioSearch.trim().toLowerCase();
  if (!q) return true;
  return keywords.toLowerCase().includes(q);
}

function renderStudioView() {
  const l = L();
  const s = state.settings;
  const t0 = performance.now();
  const previewHtml = renderRichMath(l.previewSample, s.engine);
  const previewMs = (performance.now() - t0).toFixed(1);

  const showTypoSec = matchesSearch('排版 预览 引擎 katex mathjax svg 纯文本 字号 缩放 行距 宽公式 engine font size scale typography spacing');
  const showBehaviorSec = matchesSearch('语言 英文 中文 浏览 分页 滚动 懒加载 步骤 展开 复制 latex 追问 性能 导出 md txt 目录 language english chinese browse export copy ask');

  return `
    <div class="bk-status-bar">
      <div class="bk-status-left">
        <span class="bk-pill-status"><span class="bk-dot"></span>${escapeHtml(l.hostReady)}</span>
        <span class="bk-pill-accent">${escapeHtml(l.inlineModePill)}</span>
        <span class="bk-pill-meta">${escapeHtml(l.enginePrefix)}${escapeHtml(getEngineLabel(s.engine))} · ${escapeHtml(l.themeAdaptive(state.hostTheme === 'light'))}</span>
      </div>
      <div class="bk-toolbar-actions">
        <button type="button" class="bk-btn" id="bk-open-sample">${escapeHtml(l.openSample)}</button>
      </div>
    </div>

    <div class="bk-search-wrap">
      <span class="bk-search-icon">⌕</span>
      <input id="bk-studio-search" class="bk-search-input" type="text"
        placeholder="${escapeHtml(l.searchStudioPlaceholder)}"
        value="${escapeHtml(state.studioSearch)}" />
    </div>

    ${
      showTypoSec
        ? `
      <section class="bk-card">
        <div class="bk-sec-head">
          <h3 class="bk-sec-title">${escapeHtml(l.secTypoTitle)}</h3>
          <span class="bk-sec-desc">${escapeHtml(l.secTypoDesc)}</span>
        </div>

        <div class="bk-preview-box ${s.wideFormulaMode === 'fit' ? 'bk-wide-fit' : ''}">
          <div class="bk-preview-top">
            <div class="bk-preview-badges">
              <span class="bk-chip">${escapeHtml(l.chipEngine)} ${escapeHtml(getEngineLabel(s.engine))}</span>
              <span class="bk-chip">${escapeHtml(l.chipScale)} ${s.fontScale}%</span>
              <span class="bk-chip">${escapeHtml(l.chipLatency)} ${previewMs} ms</span>
            </div>
            <span class="bk-pill-accent">${s.engine === 'mathjax_svg' ? 'Vector SVG' : s.engine === 'katex' ? 'Native KaTeX' : 'Unicode Text'}</span>
          </div>
          <div class="bk-preview-math">${previewHtml}</div>
        </div>

        <div class="bk-field-label">${escapeHtml(l.fieldEngine)}</div>
        <div class="bk-btn-grid cols-3">
          <button type="button" class="bk-choice-btn ${s.engine === 'mathjax_svg' ? 'is-active' : ''}" data-set-engine="mathjax_svg">
            <span>MathJax SVG</span><span class="bk-choice-sub">${escapeHtml(l.engineMathjaxSub)}</span>
          </button>
          <button type="button" class="bk-choice-btn ${s.engine === 'katex' ? 'is-active' : ''}" data-set-engine="katex">
            <span>KaTeX</span><span class="bk-choice-sub">${escapeHtml(l.engineKatexSub)}</span>
          </button>
          <button type="button" class="bk-choice-btn ${s.engine === 'plain' ? 'is-active' : ''}" data-set-engine="plain">
            <span>${escapeHtml(l.enginePlain)}</span><span class="bk-choice-sub">${escapeHtml(l.enginePlainSub)}</span>
          </button>
        </div>

        <div class="bk-field-label">${escapeHtml(l.fieldScale)}</div>
        <div class="bk-btn-grid cols-4">
          ${l.scales
            .map(
              ([val, label]) => `
            <button type="button" class="bk-choice-btn ${s.fontScale === val ? 'is-active' : ''}" data-set-scale="${val}">
              ${escapeHtml(label)}
            </button>`
            )
            .join('')}
        </div>

        <div class="bk-field-label">${escapeHtml(l.fieldSpacing)}</div>
        <div class="bk-pill-row">
          ${l.spacings
            .map(
              ([val, label]) => `
            <button type="button" class="bk-pill-btn ${s.lineSpacing === val ? 'is-active' : ''}" data-set-spacing="${val}">
              ${escapeHtml(label)}
            </button>`
            )
            .join('')}
          <button type="button" class="bk-pill-btn ${s.wideFormulaMode === 'scroll' ? 'is-active' : ''}" data-set-wide="scroll">
            ${escapeHtml(l.wideScroll)}
          </button>
          <button type="button" class="bk-pill-btn ${s.wideFormulaMode === 'fit' ? 'is-active' : ''}" data-set-wide="fit">
            ${escapeHtml(l.wideFit)}
          </button>
        </div>
      </section>
      `
        : ''
    }

    ${
      showBehaviorSec
        ? `
      <section class="bk-card">
        <div class="bk-sec-head">
          <h3 class="bk-sec-title">${escapeHtml(l.secBehaviorTitle)}</h3>
          <span class="bk-sec-desc">${escapeHtml(l.secBehaviorDesc)}</span>
        </div>
        <div class="bk-settings-list">
          <div class="bk-setting-row">
            <div class="bk-setting-info">
              <div class="bk-setting-title">${escapeHtml(l.rowLangTitle)}</div>
              <div class="bk-setting-hint">${escapeHtml(l.rowLangHint)}</div>
            </div>
            <select id="bk-sel-lang" class="bk-select">
              <option value="auto" ${s.language === 'auto' ? 'selected' : ''}>${escapeHtml(l.langAuto)}</option>
              <option value="zh" ${s.language === 'zh' ? 'selected' : ''}>${escapeHtml(l.langZh)}</option>
              <option value="en" ${s.language === 'en' ? 'selected' : ''}>${escapeHtml(l.langEn)}</option>
            </select>
          </div>

          <div class="bk-setting-row">
            <div class="bk-setting-info">
              <div class="bk-setting-title">${escapeHtml(l.rowBrowseTitle)}</div>
              <div class="bk-setting-hint">${escapeHtml(l.rowBrowseHint)}</div>
            </div>
            <select id="bk-sel-browse" class="bk-select">
              <option value="paged" ${s.browseMode === 'paged' ? 'selected' : ''}>${escapeHtml(l.browsePaged)}</option>
              <option value="continuous" ${s.browseMode === 'continuous' ? 'selected' : ''}>${escapeHtml(l.browseContinuous)}</option>
            </select>
          </div>

          <div class="bk-setting-row">
            <div class="bk-setting-info">
              <div class="bk-setting-title">${escapeHtml(l.rowExpandTitle)}</div>
              <div class="bk-setting-hint">${escapeHtml(l.rowExpandHint)}</div>
            </div>
            <select id="bk-sel-expand" class="bk-select">
              <option value="all" ${s.stepExpand === 'all' ? 'selected' : ''}>${escapeHtml(l.expandAll)}</option>
              <option value="first_only" ${s.stepExpand === 'first_only' ? 'selected' : ''}>${escapeHtml(l.expandFirst)}</option>
            </select>
          </div>

          <div class="bk-setting-row">
            <div class="bk-setting-info">
              <div class="bk-setting-title">${escapeHtml(l.rowCopyTitle)}</div>
              <div class="bk-setting-hint">${escapeHtml(l.rowCopyHint)}</div>
            </div>
            <button type="button" class="bk-switch ${s.clickCopyLatex ? 'is-on' : ''}" data-toggle-bool="clickCopyLatex" aria-label="${escapeHtml(l.rowCopyTitle)}"></button>
          </div>

          <div class="bk-setting-row">
            <div class="bk-setting-info">
              <div class="bk-setting-title">${escapeHtml(l.rowAskTitle)}</div>
              <div class="bk-setting-hint">${escapeHtml(l.rowAskHint)}</div>
            </div>
            <button type="button" class="bk-switch ${s.showAskStepBtn ? 'is-on' : ''}" data-toggle-bool="showAskStepBtn" aria-label="${escapeHtml(l.rowAskTitle)}"></button>
          </div>

          <div class="bk-setting-row">
            <div class="bk-setting-info">
              <div class="bk-setting-title">${escapeHtml(l.rowPerfTitle)}</div>
              <div class="bk-setting-hint">${escapeHtml(l.rowPerfHint)}</div>
            </div>
            <button type="button" class="bk-switch ${s.showPerfBar ? 'is-on' : ''}" data-toggle-bool="showPerfBar" aria-label="${escapeHtml(l.rowPerfTitle)}"></button>
          </div>

          <div class="bk-setting-row">
            <div class="bk-setting-info">
              <div class="bk-setting-title">${escapeHtml(l.rowExportFmtTitle)}</div>
              <div class="bk-setting-hint">${escapeHtml(l.rowExportFmtHint)}</div>
            </div>
            <select id="bk-sel-export-fmt" class="bk-select">
              <option value="md" ${s.exportFormat === 'md' ? 'selected' : ''}>${escapeHtml(l.exportMdOpt)}</option>
              <option value="txt" ${s.exportFormat === 'txt' ? 'selected' : ''}>${escapeHtml(l.exportTxtOpt)}</option>
            </select>
          </div>

          <div class="bk-setting-row">
            <div class="bk-setting-info">
              <div class="bk-setting-title">${escapeHtml(l.rowExportDirTitle)}</div>
              <div class="bk-setting-hint">${escapeHtml(l.rowExportDirHint)}</div>
            </div>
            <div class="bk-toolbar-actions">
              <input id="bk-input-export-dir" class="bk-input-sm" type="text" placeholder="${escapeHtml(l.exportDirPlaceholder)}" value="${escapeHtml(s.exportDir || '')}" />
              <button type="button" class="bk-btn" id="bk-save-export-dir">${escapeHtml(l.btnSave)}</button>
            </div>
          </div>
        </div>
      </section>
      `
        : ''
    }
  `;
}

function renderReaderView() {
  const l = L();
  const s = state.settings;
  const doc = state.doc?.isSample ? getActiveSampleDoc() : state.doc || getActiveSampleDoc();
  if (!doc || !Array.isArray(doc.problems) || doc.problems.length === 0) {
    return `
      <div class="bk-card" style="text-align:center;padding:28px 16px;">
        <div class="bk-sec-title" style="margin-bottom:6px;">${escapeHtml(l.emptyTitle)}</div>
        <div class="bk-sec-desc" style="margin-bottom:14px;">${escapeHtml(l.emptyDesc)}</div>
        <button type="button" class="bk-btn bk-btn-primary" id="bk-open-sample">${escapeHtml(l.loadSample)}</button>
      </div>
    `;
  }

  const total = doc.problems.length;
  const safeIdx = Math.min(Math.max(0, state.activeIndex), total - 1);
  state.activeIndex = safeIdx;

  const t0 = performance.now();
  let bodyHtml = '';
  let mountedCount = 0;

  if (s.browseMode === 'paged' || total === 1) {
    mountedCount = 1;
    bodyHtml = `<div class="bk-problem-slot">${buildProblemCardHtml(doc.problems[safeIdx], safeIdx)}</div>`;
  } else {
    const initialMount = new Set([safeIdx, Math.max(0, safeIdx - 1), Math.min(total - 1, safeIdx + 1)]);
    bodyHtml = doc.problems
      .map((p, idx) => {
        const shouldMount = initialMount.has(idx) || state.mountedSlots.has(idx);
        if (shouldMount) {
          state.mountedSlots.add(idx);
          mountedCount++;
        }
        const savedH = state.slotHeights.get(idx) || 260;
        const lbl = p.label || l.defaultProbLabel(idx + 1);
        return `
          <div class="bk-problem-slot" data-slot-idx="${idx}" id="bk-slot-${idx}" style="${shouldMount ? '' : `min-height:${savedH}px`}">
            ${
              shouldMount
                ? buildProblemCardHtml(p, idx)
                : `<div class="bk-skeleton" style="min-height:${savedH}px">${escapeHtml(l.skeletonScroll(lbl, p.title))}</div>`
            }
          </div>
        `;
      })
      .join('');
  }
  state.lastRenderMs = Number((performance.now() - t0).toFixed(1));

  const tabsHtml =
    total > 1
      ? `<div class="bk-prob-tabs">
          ${doc.problems
            .map(
              (p, idx) => `
            <button type="button" class="bk-prob-tab ${idx === safeIdx ? 'is-active' : ''}" data-prob-idx="${idx}">
              ${escapeHtml(p.label || l.defaultProbLabel(idx + 1))}
            </button>`
            )
            .join('')}
        </div>`
      : '';

  return `
    <div class="bk-reader-head">
      <div class="bk-reader-title-wrap">
        <h2 class="bk-reader-title">${escapeHtml(doc.title || l.defaultDocTitle)}</h2>
        <div class="bk-reader-sub">${escapeHtml(doc.subtitle || l.probCount(total))}${doc.isSample ? escapeHtml(l.sampleTag) : ''}</div>
      </div>
      <div class="bk-toolbar-actions">
        <button type="button" class="bk-btn" id="bk-quick-engine">
          ${escapeHtml(getEngineLabel(s.engine))} ↻
        </button>
        ${total > 1 ? `<button type="button" class="bk-btn" id="bk-quick-browse">${escapeHtml(s.browseMode === 'paged' ? l.quickPaged : l.quickContinuous)}</button>` : ''}
        <button type="button" class="bk-btn" data-export-fmt="md">${escapeHtml(l.btnExportMd)}</button>
        <button type="button" class="bk-btn" data-export-fmt="txt">${escapeHtml(l.btnExportTxt)}</button>
        ${state.surface === 'inline' ? `<button type="button" class="bk-btn" data-nav="studio">${escapeHtml(l.btnSettings)}</button>` : ''}
      </div>
    </div>

    ${tabsHtml}

    <div class="bk-reader-body ${s.clickCopyLatex ? 'bk-copy-enabled' : ''} ${s.wideFormulaMode === 'fit' ? 'bk-wide-fit' : ''}" style="display:flex;flex-direction:column;gap:12px;">
      ${bodyHtml}
    </div>

    ${
      s.showPerfBar
        ? `
      <div class="bk-perf-bar" id="bk-perf-bar">
        <span>${escapeHtml(l.perfSummary(getEngineLabel(s.engine), state.lastRenderMs, mountedCount, total))}</span>
        <span style="color:var(--bk-success)">${escapeHtml(l.perfBadgeRight)}</span>
      </div>`
        : ''
    }
  `;
}

function renderHistoryView() {
  const l = L();
  const localeStr = getLang() === 'zh' ? 'zh-CN' : 'en-US';
  const items = state.history?.items || [];
  const q = state.historySearch.trim().toLowerCase();
  const filtered = q
    ? items.filter((it) => `${it.title} ${it.subtitle}`.toLowerCase().includes(q))
    : items;

  const listHtml =
    filtered.length > 0
      ? filtered
          .map((it) => {
            const isCurrent = state.doc?.id === it.id;
            const dateText = it.updatedAt
              ? new Date(it.updatedAt).toLocaleString(localeStr, {
                  month: '2-digit',
                  day: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '';
            return `
              <div class="bk-history-item ${isCurrent ? 'is-current' : ''}">
                <div class="bk-setting-info">
                  <div class="bk-setting-title">${escapeHtml(it.title)}</div>
                  <div class="bk-setting-hint">${escapeHtml(l.historyMeta(it.problemCount, dateText))}</div>
                </div>
                <div class="bk-toolbar-actions">
                  <button type="button" class="bk-btn bk-btn-primary" data-open-doc="${escapeHtml(it.id)}">${escapeHtml(l.btnOpen)}</button>
                  <button type="button" class="bk-btn" data-export-doc="${escapeHtml(it.id)}:md">.md</button>
                  <button type="button" class="bk-btn" data-export-doc="${escapeHtml(it.id)}:txt">.txt</button>
                  <button type="button" class="bk-btn bk-btn-danger" data-del-doc="${escapeHtml(it.id)}">${escapeHtml(l.btnDelete)}</button>
                </div>
              </div>
            `;
          })
          .join('')
      : `<div class="bk-card" style="text-align:center;color:var(--bk-text-muted);padding:22px;">${escapeHtml(l.historyEmpty)}</div>`;

  return `
    <div class="bk-status-bar">
      <div class="bk-status-left">
        <span class="bk-sec-title">${escapeHtml(l.historyTitle(items.length))}</span>
      </div>
      <div class="bk-toolbar-actions">
        <button type="button" class="bk-btn" id="bk-open-sample">${escapeHtml(l.openSample)}</button>
        ${items.length > 0 ? `<button type="button" class="bk-btn bk-btn-danger" data-del-doc="__ALL__">${escapeHtml(l.clearAll)}</button>` : ''}
      </div>
    </div>

    <div class="bk-search-wrap">
      <span class="bk-search-icon">⌕</span>
      <input id="bk-history-search" class="bk-search-input" type="text"
        placeholder="${escapeHtml(l.searchHistoryPlaceholder)}"
        value="${escapeHtml(state.historySearch)}" />
    </div>

    <div class="bk-history-list">${listHtml}</div>
  `;
}

function setupVirtualObserver() {
  if (ioObserver) {
    ioObserver.disconnect();
    ioObserver = null;
  }
  if (state.tab !== 'reader' || state.settings.browseMode !== 'continuous') return;
  const doc = state.doc?.isSample ? getActiveSampleDoc() : state.doc || getActiveSampleDoc();
  if (!doc || !doc.problems || doc.problems.length <= 3) return;

  const slots = document.querySelectorAll('.bk-problem-slot[data-slot-idx]');
  if (!slots.length || typeof IntersectionObserver === 'undefined') return;

  ioObserver = new IntersectionObserver(
    (entries) => {
      const l = L();
      let changed = false;
      for (const entry of entries) {
        const el = entry.target;
        const idx = Number(el.dataset.slotIdx);
        const prob = doc.problems[idx];
        if (!prob) continue;

        if (entry.isIntersecting) {
          if (!state.mountedSlots.has(idx)) {
            state.mountedSlots.add(idx);
            el.style.minHeight = '';
            el.innerHTML = buildProblemCardHtml(prob, idx);
            changed = true;
          }
        } else if (state.mountedSlots.has(idx) && state.mountedSlots.size > 4) {
          const rect = entry.boundingClientRect;
          const farAway = rect.bottom < -1100 || rect.top > window.innerHeight + 1100;
          if (farAway) {
            const h = Math.max(140, Math.round(rect.height || 260));
            state.slotHeights.set(idx, h);
            state.mountedSlots.delete(idx);
            el.style.minHeight = `${h}px`;
            const lbl = prob.label || l.defaultProbLabel(idx + 1);
            el.innerHTML = `<div class="bk-skeleton" style="min-height:${h}px">${escapeHtml(l.skeletonRestore(lbl))}</div>`;
            changed = true;
          }
        }
      }
      if (changed) {
        const bar = document.getElementById('bk-perf-bar');
        if (bar) {
          bar.firstElementChild.textContent = l.perfLazy(
            getEngineLabel(state.settings.engine),
            state.mountedSlots.size,
            doc.problems.length
          );
        }
      }
    },
    { rootMargin: '360px 0px' }
  );

  slots.forEach((slot) => ioObserver.observe(slot));
}

function bindEvents(root) {
  const l = L();

  root.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tab = btn.dataset.nav;
      renderApp();
    });
  });

  root.querySelectorAll('#bk-open-sample').forEach((btn) => {
    btn.addEventListener('click', () => loadDocumentById('sample_welcome', true));
  });

  const studioSearch = root.querySelector('#bk-studio-search');
  if (studioSearch) {
    studioSearch.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      state.studioSearch = e.target.value;
      renderApp();
      const again = document.getElementById('bk-studio-search');
      if (again) {
        again.focus();
        again.setSelectionRange(pos, pos);
      }
    });
  }

  root.querySelectorAll('[data-set-engine]').forEach((btn) => {
    btn.addEventListener('click', () => persistSettings({ engine: btn.dataset.setEngine }));
  });
  root.querySelectorAll('[data-set-scale]').forEach((btn) => {
    btn.addEventListener('click', () => persistSettings({ fontScale: Number(btn.dataset.setScale) }));
  });
  root.querySelectorAll('[data-set-spacing]').forEach((btn) => {
    btn.addEventListener('click', () => persistSettings({ lineSpacing: btn.dataset.setSpacing }));
  });
  root.querySelectorAll('[data-set-wide]').forEach((btn) => {
    btn.addEventListener('click', () => persistSettings({ wideFormulaMode: btn.dataset.setWide }));
  });
  root.querySelectorAll('[data-toggle-bool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.toggleBool;
      persistSettings({ [key]: !state.settings[key] });
    });
  });

  const selLang = root.querySelector('#bk-sel-lang');
  if (selLang) {
    selLang.addEventListener('change', (e) => persistSettings({ language: e.target.value }));
  }
  const selBrowse = root.querySelector('#bk-sel-browse');
  if (selBrowse) {
    selBrowse.addEventListener('change', (e) => persistSettings({ browseMode: e.target.value }));
  }
  const selExpand = root.querySelector('#bk-sel-expand');
  if (selExpand) {
    selExpand.addEventListener('change', (e) => persistSettings({ stepExpand: e.target.value }));
  }
  const selExportFmt = root.querySelector('#bk-sel-export-fmt');
  if (selExportFmt) {
    selExportFmt.addEventListener('change', (e) => persistSettings({ exportFormat: e.target.value }));
  }
  const saveDirBtn = root.querySelector('#bk-save-export-dir');
  if (saveDirBtn) {
    saveDirBtn.addEventListener('click', () => {
      const val = document.getElementById('bk-input-export-dir')?.value || '';
      persistSettings({ exportDir: val });
    });
  }

  const quickEngine = root.querySelector('#bk-quick-engine');
  if (quickEngine) {
    quickEngine.addEventListener('click', () => {
      const order = ['mathjax_svg', 'katex', 'plain'];
      const next = order[(order.indexOf(state.settings.engine) + 1) % order.length];
      persistSettings({ engine: next }, true);
      showToast(L().toastSwitchedEngine(getEngineLabel(next)));
    });
  }

  const quickBrowse = root.querySelector('#bk-quick-browse');
  if (quickBrowse) {
    quickBrowse.addEventListener('click', () => {
      const next = state.settings.browseMode === 'paged' ? 'continuous' : 'paged';
      persistSettings({ browseMode: next }, true);
      showToast(next === 'paged' ? L().toastSwitchedPaged : L().toastSwitchedContinuous);
    });
  }

  root.querySelectorAll('[data-export-fmt]').forEach((btn) => {
    btn.addEventListener('click', () => handleExport(btn.dataset.exportFmt));
  });

  root.querySelectorAll('[data-prob-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.probIdx);
      state.activeIndex = idx;
      if (state.settings.browseMode === 'paged') {
        renderApp();
      } else {
        document.getElementById(`bk-slot-${idx}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        root.querySelectorAll('[data-prob-idx]').forEach((b) =>
          b.classList.toggle('is-active', Number(b.dataset.probIdx) === idx)
        );
      }
    });
  });

  const readerBody = root.querySelector('.bk-reader-body');
  if (readerBody) {
    readerBody.addEventListener('click', async (e) => {
      const doc = state.doc?.isSample ? getActiveSampleDoc() : state.doc || getActiveSampleDoc();
      if (!doc) return;

      const askBtn = e.target.closest('[data-ask-step]');
      if (askBtn) {
        e.stopPropagation();
        const [pIdx, sIdx] = askBtn.dataset.askStep.split(':').map(Number);
        const prob = doc.problems[pIdx];
        const step = prob?.steps?.[sIdx];
        if (prob && step) await handleAskStep(prob, step, sIdx);
        return;
      }

      const copyStepBtn = e.target.closest('[data-copy-step]');
      if (copyStepBtn) {
        e.stopPropagation();
        const [pIdx, sIdx] = copyStepBtn.dataset.copyStep.split(':').map(Number);
        const step = doc.problems[pIdx]?.steps?.[sIdx];
        if (step) {
          const ok = await copyText(step.content || '');
          showToast(ok ? l.toastCopiedStep(sIdx + 1) : l.toastCopyFail);
        }
        return;
      }

      const copyProbBtn = e.target.closest('[data-copy-problem]');
      if (copyProbBtn) {
        e.stopPropagation();
        const pIdx = Number(copyProbBtn.dataset.copyProblem);
        const p = doc.problems[pIdx];
        if (p) {
          const lbl = p.label || l.defaultProbLabel(pIdx + 1);
          const lines = [
            `## ${lbl} ${p.title || ''}`.trim(),
            p.statement || '',
            ...(p.steps || []).map((st, i) => `### ${i + 1}. ${st.title || ''}\n${st.content || ''}`),
            p.answer ? `**${l.answerTag}**: ${p.answer}` : '',
          ].filter(Boolean);
          const ok = await copyText(lines.join('\n\n'));
          showToast(ok ? l.toastCopiedProb(lbl) : l.toastCopyFail);
        }
        return;
      }

      const toggleHead = e.target.closest('[data-toggle-step]');
      if (toggleHead) {
        const key = toggleHead.dataset.toggleStep;
        const stepEl = toggleHead.closest('.bk-step');
        if (state.collapsedSteps.has(key)) {
          state.collapsedSteps.delete(key);
          stepEl?.classList.remove('is-collapsed');
        } else {
          state.collapsedSteps.add(key);
          stepEl?.classList.add('is-collapsed');
        }
        return;
      }

      if (state.settings.clickCopyLatex) {
        const mathEl = e.target.closest('.bk-math[data-latex]');
        if (mathEl) {
          const tex = mathEl.getAttribute('data-latex') || '';
          const ok = await copyText(tex);
          showToast(ok ? l.toastCopiedLatex : l.toastCopyFail);
        }
      }
    });
  }

  const histSearch = root.querySelector('#bk-history-search');
  if (histSearch) {
    histSearch.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      state.historySearch = e.target.value;
      renderApp();
      const again = document.getElementById('bk-history-search');
      if (again) {
        again.focus();
        again.setSelectionRange(pos, pos);
      }
    });
  }
  root.querySelectorAll('[data-open-doc]').forEach((btn) => {
    btn.addEventListener('click', () => loadDocumentById(btn.dataset.openDoc, true));
  });
  root.querySelectorAll('[data-export-doc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [id, fmt] = btn.dataset.exportDoc.split(':');
      handleExport(fmt, id);
    });
  });
  root.querySelectorAll('[data-del-doc]').forEach((btn) => {
    btn.addEventListener('click', () => deleteDocumentById(btn.dataset.delDoc));
  });
}

function renderApp() {
  const mount = document.getElementById('app');
  if (!mount) return;
  applyTypographyVars();

  let contentHtml = '';
  if (state.loadingText) {
    contentHtml = `<div class="bk-card" style="text-align:center;padding:26px;">${escapeHtml(state.loadingText)}</div>`;
  } else if (state.tab === 'studio') {
    contentHtml = renderStudioView();
  } else if (state.tab === 'history') {
    contentHtml = renderHistoryView();
  } else {
    contentHtml = renderReaderView();
  }

  mount.innerHTML = `
    <div class="bk-shell ${state.surface === 'inline' ? 'is-inline' : ''}">
      ${renderTopNav()}
      ${contentHtml}
    </div>
  `;

  bindEvents(mount);
  setupVirtualObserver();
}

app.ontoolinput = ({ arguments: args }) => {
  if (args && (args.problems?.length || args.markdown)) {
    state.loadingText = L().loadingDoc(args.title || L().defaultDocTitle);
    state.tab = 'reader';
    renderApp();
  }
};

app.ontoolresult = (result) => {
  if (result?.structuredContent) {
    applyPayload(result.structuredContent);
  }
};

app.ontoolcancelled = () => {
  state.loadingText = '';
  renderApp();
};

app.onhostcontextchanged = (ctx) => {
  const prevLang = getLang();
  syncHostContext(ctx);
  if (getLang() !== prevLang) renderApp();
};

async function boot() {
  renderApp();
  try {
    await app.connect();
    state.connected = true;
    syncHostContext(app.getHostContext());
    const caps = app.getHostCapabilities();
    state.canMessage = Boolean(caps?.message);
    state.canServerTools = caps?.serverTools !== false;

    if (!state.doc && state.canServerTools) {
      const res = await app.callServerTool({ name: 'app_get_state', arguments: {} });
      if (res?.structuredContent) {
        applyPayload({ ...res.structuredContent, defaultTab: state.tab });
      }
    } else {
      renderApp();
    }
  } catch {
    state.connected = false;
    state.canServerTools = false;
    renderApp();
  }
}

boot();
