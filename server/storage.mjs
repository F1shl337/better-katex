import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

export const DEFAULT_SETTINGS = {
  language: 'auto',           // 'auto' | 'zh' | 'en'
  engine: 'mathjax_svg',      // 'mathjax_svg' | 'katex' | 'plain'
  browseMode: 'paged',        // 'paged' | 'continuous'
  fontScale: 100,             // 90 | 100 | 112 | 125
  lineSpacing: 'normal',      // 'compact' | 'normal' | 'relaxed'
  wideFormulaMode: 'scroll',  // 'scroll' | 'fit'
  stepExpand: 'all',          // 'all' | 'first_only'
  clickCopyLatex: true,
  showAskStepBtn: true,
  showPerfBar: true,
  exportFormat: 'md',         // 'md' | 'txt'
  exportDir: '',
};

export const SAMPLE_DOCUMENT = {
  id: 'sample_welcome',
  title: 'Better KaTeX 示例题集（微积分与线性代数）',
  subtitle: '切换上方引擎或设置，可实时对比渲染效果与流畅度',
  isSample: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  problems: [
    {
      id: 'sample_p1',
      label: '题 1',
      title: '分部积分求定积分',
      statement: '计算定积分 $$I = \\int_{0}^{1} x e^{x}\\,dx$$',
      steps: [
        {
          title: '选取分部积分变量',
          content: '令 $u = x$，$dv = e^{x}\\,dx$，则 $du = dx$，$v = e^{x}$。',
        },
        {
          title: '代入牛顿-莱布尼茨公式化简',
          content: '$$I = \\left[x e^{x}\\right]_{0}^{1} - \\int_{0}^{1} e^{x}\\,dx = e - \\left[e^{x}\\right]_{0}^{1} = e - (e - 1) = 1$$',
        },
      ],
      answer: '$I = 1$',
      notes: '一般地，对于 $\\int x^n e^x\\,dx$ 可连续应用分部积分（表格法）快速展开。',
    },
    {
      id: 'sample_p2',
      label: '题 2',
      title: '三角换元求有理函数积分',
      statement: '求定积分 $$J = \\int_{0}^{1} \\frac{1}{1 + x^{2}}\\,dx$$',
      steps: [
        {
          title: '构造正切换元并同步替换上下限',
          content: '令 $x = \\tan\\theta$，则 $dx = \\sec^{2}\\theta\\,d\\theta$。当 $x = 0$ 时 $\\theta = 0$；当 $x = 1$ 时 $\\theta = \\frac{\\pi}{4}$。',
        },
        {
          title: '利用恒等式消去分母',
          content: '由 $1 + \\tan^{2}\\theta = \\sec^{2}\\theta$ 得：$$J = \\int_{0}^{\\pi/4} \\frac{\\sec^{2}\\theta}{\\sec^{2}\\theta}\\,d\\theta = \\int_{0}^{\\pi/4} 1\\,d\\theta = \\frac{\\pi}{4}$$',
        },
      ],
      answer: '$J = \\dfrac{\\pi}{4}$',
    },
    {
      id: 'sample_p3',
      label: '题 3',
      title: '求实对称矩阵的特征值与特征向量',
      statement: '求矩阵 $$A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}$$ 的全部特征值。',
      steps: [
        {
          title: '写出特征多项式',
          content: '$$\\det(\\lambda I - A) = \\begin{vmatrix} \\lambda - 2 & -1 \\\\ -1 & \\lambda - 2 \\end{vmatrix} = (\\lambda - 2)^{2} - 1 = (\\lambda - 1)(\\lambda - 3)$$',
        },
        {
          title: '解特征方程',
          content: '令 $\\det(\\lambda I - A) = 0$，解得两个互异实特征值 $\\lambda_{1} = 1$，$\\lambda_{2} = 3$。',
        },
      ],
      answer: '$\\lambda_{1} = 1,\\; \\lambda_{2} = 3$',
      notes: '实对称矩阵属于不同特征值的特征向量必正交：可验证 $v_1 = (1,-1)^T$ 与 $v_2 = (1,1)^T$ 满足 $v_1^T v_2 = 0$。',
    },
  ],
};

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath, value) {
  ensureDir(path.dirname(filePath));
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

export function createStorage(dataDir) {
  const rootDir =
    dataDir && !String(dataDir).includes('${')
      ? dataDir
      : path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'better-katex');
  ensureDir(rootDir);
  const settingsPath = path.join(rootDir, 'settings.json');
  const historyPath = path.join(rootDir, 'history.json');

  function getSettings() {
    const saved = readJsonSafe(settingsPath, {});
    return { ...DEFAULT_SETTINGS, ...saved };
  }

  function saveSettings(partial) {
    const next = getSettings();
    const allowedLang = ['auto', 'zh', 'en'];
    const allowedEngine = ['mathjax_svg', 'katex', 'plain'];
    const allowedBrowse = ['paged', 'continuous'];
    const allowedScale = [90, 100, 112, 125];
    const allowedSpacing = ['compact', 'normal', 'relaxed'];
    const allowedWide = ['scroll', 'fit'];
    const allowedExpand = ['all', 'first_only'];
    const allowedExport = ['md', 'txt'];

    if (allowedLang.includes(partial.language)) next.language = partial.language;
    if (allowedEngine.includes(partial.engine)) next.engine = partial.engine;
    if (allowedBrowse.includes(partial.browseMode)) next.browseMode = partial.browseMode;
    if (allowedScale.includes(Number(partial.fontScale))) next.fontScale = Number(partial.fontScale);
    if (allowedSpacing.includes(partial.lineSpacing)) next.lineSpacing = partial.lineSpacing;
    if (allowedWide.includes(partial.wideFormulaMode)) next.wideFormulaMode = partial.wideFormulaMode;
    if (allowedExpand.includes(partial.stepExpand)) next.stepExpand = partial.stepExpand;
    if (typeof partial.clickCopyLatex === 'boolean') next.clickCopyLatex = partial.clickCopyLatex;
    if (typeof partial.showAskStepBtn === 'boolean') next.showAskStepBtn = partial.showAskStepBtn;
    if (typeof partial.showPerfBar === 'boolean') next.showPerfBar = partial.showPerfBar;
    if (allowedExport.includes(partial.exportFormat)) next.exportFormat = partial.exportFormat;
    if (typeof partial.exportDir === 'string') next.exportDir = partial.exportDir.trim();

    writeJsonAtomic(settingsPath, next);
    return next;
  }

  function loadHistoryRaw() {
    const data = readJsonSafe(historyPath, { activeId: null, docs: [] });
    if (!Array.isArray(data.docs)) return { activeId: null, docs: [] };
    return data;
  }

  function saveHistoryRaw(data) {
    if (data.docs.length > 50) {
      data.docs = data.docs.slice(0, 50);
    }
    writeJsonAtomic(historyPath, data);
  }

  function listHistorySummaries() {
    const { activeId, docs } = loadHistoryRaw();
    return {
      activeId,
      items: docs.map((d) => ({
        id: d.id,
        title: d.title,
        subtitle: d.subtitle || '',
        problemCount: Array.isArray(d.problems) ? d.problems.length : 0,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
      })),
    };
  }

  function getDocument(id) {
    const { activeId, docs } = loadHistoryRaw();
    if (id === 'sample_welcome') return SAMPLE_DOCUMENT;
    const targetId = id || activeId;
    if (targetId) {
      const found = docs.find((d) => d.id === targetId);
      if (found) return found;
    }
    return docs[0] || SAMPLE_DOCUMENT;
  }

  function normalizeProblems(input) {
    if (Array.isArray(input.problems) && input.problems.length > 0) {
      return input.problems.map((p, idx) => ({
        id: p.id || `p_${idx + 1}_${crypto.randomBytes(2).toString('hex')}`,
        label: p.label || `题 ${idx + 1}`,
        title: p.title || `第 ${idx + 1} 题`,
        statement: p.statement || '',
        steps: Array.isArray(p.steps)
          ? p.steps.map((st, sIdx) =>
              typeof st === 'string'
                ? { title: `步骤 ${sIdx + 1}`, content: st }
                : { title: st.title || `步骤 ${sIdx + 1}`, content: st.content || '' }
            )
          : [],
        answer: p.answer || '',
        notes: p.notes || '',
      }));
    }

    if (typeof input.markdown === 'string' && input.markdown.trim()) {
      const raw = input.markdown.trim();
      const sections = raw.split(/\n(?=##\s+)/).filter((s) => s.trim());
      return sections.map((sec, idx) => {
        const lines = sec.trim().split('\n');
        let title = `第 ${idx + 1} 部分`;
        let body = sec.trim();
        if (/^#{1,3}\s+/.test(lines[0])) {
          title = lines[0].replace(/^#{1,3}\s+/, '').trim();
          body = lines.slice(1).join('\n').trim();
        }
        return {
          id: `md_${idx + 1}_${crypto.randomBytes(2).toString('hex')}`,
          label: `题 ${idx + 1}`,
          title,
          statement: '',
          steps: [{ title: '详细推导', content: body }],
          answer: '',
          notes: '',
        };
      });
    }

    return [];
  }

  function upsertDocument(input) {
    const history = loadHistoryRaw();
    const now = new Date().toISOString();
    const incomingProblems = normalizeProblems(input);

    const doc = {
      id: input.documentId || `doc_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      title: input.title || '数学推导笔记',
      subtitle: input.subtitle || `共 ${incomingProblems.length} 题`,
      createdAt: now,
      updatedAt: now,
      problems: incomingProblems,
    };

    const existingIdx = history.docs.findIndex((d) => d.id === doc.id);
    if (existingIdx >= 0) {
      history.docs[existingIdx] = doc;
    } else {
      history.docs.unshift(doc);
    }
    history.activeId = doc.id;
    saveHistoryRaw(history);
    return doc;
  }

  function deleteDocument(id) {
    const history = loadHistoryRaw();
    if (id === '__ALL__') {
      history.docs = [];
      history.activeId = null;
      saveHistoryRaw(history);
      return true;
    }
    const before = history.docs.length;
    history.docs = history.docs.filter((d) => d.id !== id);
    if (history.activeId === id) {
      history.activeId = history.docs[0]?.id || null;
    }
    saveHistoryRaw(history);
    return history.docs.length !== before;
  }

  return {
    rootDir,
    getSettings,
    saveSettings,
    listHistorySummaries,
    getDocument,
    upsertDocument,
    deleteDocument,
  };
}
