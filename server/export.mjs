import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { markdownMathToPlain } from '../shared/latex-to-plain.mjs';

function sanitizeFileName(name) {
  const cleaned = String(name || 'math_steps')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 64)
    .replace(/^_+|_+$/g, '');
  return cleaned || 'math_steps';
}

export function formatDocumentAsMarkdown(doc) {
  const lines = [];
  lines.push(`# ${doc.title || '数学推导笔记'}`);
  if (doc.subtitle) lines.push(`> ${doc.subtitle}`);
  lines.push('');

  for (const [idx, p] of (doc.problems || []).entries()) {
    lines.push(`## ${p.label || `题 ${idx + 1}`}${p.title ? ` · ${p.title}` : ''}`);
    lines.push('');
    if (p.statement) {
      lines.push('**题目**');
      lines.push('');
      lines.push(p.statement);
      lines.push('');
    }
    if (Array.isArray(p.steps) && p.steps.length > 0) {
      lines.push('**详细步骤**');
      lines.push('');
      p.steps.forEach((st, sIdx) => {
        lines.push(`### ${sIdx + 1}. ${st.title || `步骤 ${sIdx + 1}`}`);
        lines.push('');
        lines.push(st.content || '');
        lines.push('');
      });
    }
    if (p.answer) {
      lines.push(`**答案 / 结论**：${p.answer}`);
      lines.push('');
    }
    if (p.notes) {
      lines.push(`> 备注：${p.notes}`);
      lines.push('');
    }
    lines.push('---');
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

export function formatDocumentAsPlainText(doc) {
  const lines = [];
  const bar = '='.repeat(48);
  lines.push(bar);
  lines.push(doc.title || '数学推导笔记');
  if (doc.subtitle) lines.push(doc.subtitle);
  lines.push(bar);
  lines.push('');

  for (const [idx, p] of (doc.problems || []).entries()) {
    lines.push(`[${p.label || `题 ${idx + 1}`}] ${p.title || ''}`.trim());
    lines.push('-'.repeat(36));
    if (p.statement) {
      lines.push('题目：');
      lines.push(markdownMathToPlain(p.statement));
      lines.push('');
    }
    if (Array.isArray(p.steps) && p.steps.length > 0) {
      p.steps.forEach((st, sIdx) => {
        lines.push(`步骤 ${sIdx + 1}：${st.title || ''}`.trim());
        lines.push(markdownMathToPlain(st.content || ''));
        lines.push('');
      });
    }
    if (p.answer) {
      lines.push(`答案 / 结论：${markdownMathToPlain(p.answer)}`);
      lines.push('');
    }
    if (p.notes) {
      lines.push(`备注：${markdownMathToPlain(p.notes)}`);
      lines.push('');
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

export function exportDocumentToFile(doc, format, customDir, fallbackRootDir) {
  const ext = format === 'txt' ? 'txt' : 'md';
  const content = ext === 'txt' ? formatDocumentAsPlainText(doc) : formatDocumentAsMarkdown(doc);

  let targetDir = customDir;
  if (!targetDir) {
    const docsDir = path.join(os.homedir(), 'Documents');
    targetDir = fs.existsSync(docsDir)
      ? path.join(docsDir, 'BetterKaTeX')
      : path.join(fallbackRootDir, 'exports');
  }
  fs.mkdirSync(targetDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
  const base = sanitizeFileName(doc.title);
  const filePath = path.join(targetDir, `${base}_${stamp}.${ext}`);
  fs.writeFileSync(filePath, content, 'utf8');
  return { filePath, format: ext, bytes: Buffer.byteLength(content, 'utf8') };
}
