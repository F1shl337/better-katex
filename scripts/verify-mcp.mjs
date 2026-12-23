import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const pluginRoot = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'better-katex');
const serverPath = path.join(pluginRoot, 'dist', 'server.mjs');
const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-verify-'));
const tempExportDir = path.join(tempDataDir, 'out');

const child = spawn(process.execPath, [serverPath, '--data-dir', tempDataDir], {
  stdio: ['pipe', 'pipe', 'pipe'],
});

let buf = '';
let stderrText = '';
const pending = new Map();
let nextId = 1;

child.stderr.on('data', (d) => {
  stderrText += d.toString();
});

child.stdout.on('data', (chunk) => {
  buf += chunk.toString('utf8');
  let nl;
  while ((nl = buf.indexOf('\n')) !== -1) {
    const line = buf.slice(0, nl).trim();
    buf = buf.slice(nl + 1);
    if (!line) continue;
    const msg = JSON.parse(line);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  }
});

function rpc(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout on ${method}`)), 8000);
    pending.set(id, {
      resolve: (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      reject: (e) => {
        clearTimeout(timer);
        reject(e);
      },
    });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

try {
  const init = await rpc('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'verify-client', version: '1.1.1' },
  });
  assert(init.serverInfo?.name === 'better-katex', 'serverInfo.name mismatch');
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

  const resList = await rpc('resources/list');
  const appRes = resList.resources?.find((r) => r.uri === 'ui://better-katex/app.html');
  assert(appRes && appRes.mimeType === 'text/html;profile=mcp-app', 'UI resource missing or wrong MIME');

  const resRead = await rpc('resources/read', { uri: 'ui://better-katex/app.html' });
  const html = resRead.contents?.[0]?.text || '';
  assert(html.includes('<!DOCTYPE html>') && html.length > 50000 && html.length < 10 * 1024 * 1024, 'HTML size invalid');

  const toolList = await rpc('tools/list');
  const byName = Object.fromEntries((toolList.tools || []).map((t) => [t.name, t]));
  assert(byName.render_math_inline?._meta?.ui?.resourceUri === 'ui://better-katex/app.html', 'render_math_inline missing');
  assert(!byName.render_math_inline?._meta?.['com.google.antigravity/ui']?.entrypoints, 'render_math_inline must stay inline-only');
  const studioEps = byName.open_better_katex_studio?._meta?.['com.google.antigravity/ui']?.entrypoints || [];
  assert(studioEps.length === 1 && studioEps[0].type === 'global', 'Studio must expose global left-sidebar entrypoint only');

  const studioRes = await rpc('tools/call', { name: 'open_better_katex_studio', arguments: {} });
  assert(studioRes.structuredContent?.surface === 'studio' && studioRes.structuredContent?.defaultTab === 'studio', 'Studio launch mismatch');

  await rpc('tools/call', {
    name: 'app_save_settings',
    arguments: { language: 'en', engine: 'katex', fontScale: 112, lineSpacing: 'relaxed' },
  });

  const renderRes = await rpc('tools/call', {
    name: 'render_math_inline',
    arguments: {
      title: '内嵌测试题',
      problems: [
        {
          label: '题 1',
          title: '定积分',
          statement: '计算 $$\\int_0^1 x^2\\,dx$$',
          steps: [{ title: '求原函数', content: '$$\\left[\\frac{x^3}{3}\\right]_0^1 = \\frac{1}{3}$$' }],
          answer: '$\\frac{1}{3}$',
        },
      ],
    },
  });
  assert(renderRes.structuredContent?.surface === 'inline', 'render_math_inline must return inline surface');
  assert(renderRes.structuredContent?.settings?.fontScale === 112, 'Studio settings must flow into inline card');

  const expRes = await rpc('tools/call', {
    name: 'app_export_document',
    arguments: { format: 'txt', customDir: tempExportDir },
  });
  const txtPath = expRes.structuredContent?.filePath;
  assert(txtPath && fs.existsSync(txtPath), 'txt export file not created');
  const txtContent = fs.readFileSync(txtPath, 'utf8');
  assert(txtContent.includes('∫[0→1]') && txtContent.includes('x²'), 'Unicode plain text conversion failed');

  console.log(
    JSON.stringify(
      {
        ok: true,
        htmlKB: Math.round(html.length / 1024),
        tools: Object.keys(byName),
        stderrText: stderrText.trim(),
      },
      null,
      2
    )
  );
} finally {
  child.kill();
  fs.rmSync(tempDataDir, { recursive: true, force: true });
}
