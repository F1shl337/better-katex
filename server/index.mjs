import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { createStorage, SAMPLE_DOCUMENT } from './storage.mjs';
import { exportDocumentToFile } from './export.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_URI = 'ui://better-katex/app.html';
const APP_MIME = 'text/html;profile=mcp-app';

function parseArgs(argv) {
  let dataDir = process.env.BETTER_KATEX_DATA_DIR || '';
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--data-dir' && argv[i + 1]) {
      dataDir = argv[++i];
    } else if (a.startsWith('--data-dir=')) {
      dataDir = a.slice('--data-dir='.length);
    }
  }
  if (!dataDir || dataDir.includes('${')) dataDir = '';
  return { dataDir };
}

function readAppHtml() {
  const candidates = [
    process.env.BETTER_KATEX_APP_HTML,
    path.join(__dirname, 'app.html'),
    path.resolve(__dirname, '..', 'dist', 'app.html'),
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return fs.readFileSync(p, 'utf8');
    }
  }
  return '<!doctype html><html><body><p>Better KaTeX UI bundle (dist/app.html) not found. Please run npm run build.</p></body></html>';
}

const { dataDir } = parseArgs(process.argv.slice(2));
const storage = createStorage(dataDir);

const server = new McpServer({
  name: 'better-katex',
  version: '1.1.1',
});

server.registerResource(
  'better-katex-app',
  APP_URI,
  {
    title: 'Better KaTeX UI',
    description: 'High-performance, theme-adaptive inline math card and Studio settings UI',
    mimeType: APP_MIME,
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async (uri) => ({
    contents: [
      {
        uri: uri.href,
        mimeType: APP_MIME,
        text: readAppHtml(),
        _meta: {
          ui: {
            prefersBorder: false,
          },
        },
      },
    ],
  })
);

const stepSchema = z.union([
  z.string(),
  z.object({
    title: z.string().optional(),
    content: z.string(),
  }),
]);

const problemSchema = z.object({
  id: z.string().optional(),
  label: z.string().optional(),
  title: z.string().optional(),
  statement: z.string().optional(),
  steps: z.array(stepSchema).optional(),
  answer: z.string().optional(),
  notes: z.string().optional(),
});

// Tool 1: Inline Conversation Card (the sole math rendering surface in chat)
server.registerTool(
  'render_math_inline',
  {
    title: 'Better KaTeX',
    description:
      'Render math derivations inside an isolated, lag-free inline card directly in the conversation using the user Studio typography and engine settings.',
    inputSchema: {
      title: z.string().optional().describe('Document title, e.g. "定积分与特征值详解"'),
      subtitle: z.string().optional().describe('Optional subtitle or summary'),
      problems: z.array(problemSchema).optional().describe('Structured list of math problems with steps and answers'),
      markdown: z.string().optional().describe('Fallback raw Markdown with LaTeX if problems[] is omitted'),
      documentId: z.string().optional().describe('Optional document ID to update'),
      activeIndex: z.number().int().min(0).optional().describe('0-based problem index to focus initially'),
    },
    _meta: {
      ui: { resourceUri: APP_URI },
    },
  },
  async (args) => {
    const safeArgs = args || {};
    const settings = storage.getSettings();
    const doc = storage.upsertDocument(safeArgs);
    const activeIndex =
      typeof safeArgs.activeIndex === 'number' && safeArgs.activeIndex < doc.problems.length
        ? safeArgs.activeIndex
        : 0;

    return {
      content: [
        {
          type: 'text',
          text: `Rendered "${doc.title}" (${doc.problems.length} problem${doc.problems.length === 1 ? '' : 's'}) in Better KaTeX inline card. Keep the chat response concise with plain-text/Unicode final answers only; do not repeat heavy LaTeX derivations in chat.`,
        },
      ],
      structuredContent: {
        version: '1.1.1',
        surface: 'inline',
        defaultTab: 'reader',
        activeIndex,
        settings,
        doc,
        history: storage.listHistorySummaries(),
        sampleDoc: SAMPLE_DOCUMENT,
        dataDir: storage.rootDir,
      },
    };
  }
);

// Tool 2: Global Left-Sidebar Studio Entrypoint (Settings, Live Preview & History — no aux_pane!)
server.registerTool(
  'open_better_katex_studio',
  {
    title: 'Better KaTeX',
    description:
      'Open the full-page Better KaTeX Studio to configure rendering engine, formula typography, language, export preferences, and browse derivation history.',
    inputSchema: {
      tab: z.enum(['studio', 'reader', 'history']).optional().describe('Optional initial tab'),
    },
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [{ type: 'global', title: 'Better KaTeX' }],
      },
    },
  },
  async (args) => {
    const settings = storage.getSettings();
    const doc = storage.getDocument();
    return {
      content: [{ type: 'text', text: 'Opened Better KaTeX Studio.' }],
      structuredContent: {
        version: '1.1.1',
        surface: 'studio',
        defaultTab: args?.tab || 'studio',
        activeIndex: 0,
        settings,
        doc,
        history: storage.listHistorySummaries(),
        sampleDoc: SAMPLE_DOCUMENT,
        dataDir: storage.rootDir,
      },
    };
  }
);

// App-only Tools (hidden from model, callable by the MCP App UI)
const APP_ONLY_META = { ui: { visibility: ['app'] } };

server.registerTool(
  'app_get_state',
  {
    title: 'Get App State',
    description: 'Load persisted Better KaTeX settings, active document, and history summaries.',
    inputSchema: {
      documentId: z.string().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    const settings = storage.getSettings();
    const doc = storage.getDocument(args?.documentId);
    const history = storage.listHistorySummaries();
    return {
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: {
        settings,
        doc,
        history,
        sampleDoc: SAMPLE_DOCUMENT,
        dataDir: storage.rootDir,
      },
    };
  }
);

server.registerTool(
  'app_save_settings',
  {
    title: 'Save Better KaTeX Settings',
    description: 'Persist user settings to local plugin storage.',
    inputSchema: {
      language: z.enum(['auto', 'zh', 'en']).optional(),
      engine: z.enum(['mathjax_svg', 'katex', 'plain']).optional(),
      browseMode: z.enum(['paged', 'continuous']).optional(),
      fontScale: z.number().optional(),
      lineSpacing: z.enum(['compact', 'normal', 'relaxed']).optional(),
      wideFormulaMode: z.enum(['scroll', 'fit']).optional(),
      stepExpand: z.enum(['all', 'first_only']).optional(),
      clickCopyLatex: z.boolean().optional(),
      showAskStepBtn: z.boolean().optional(),
      showPerfBar: z.boolean().optional(),
      exportFormat: z.enum(['md', 'txt']).optional(),
      exportDir: z.string().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    const settings = storage.saveSettings(args || {});
    return {
      content: [{ type: 'text', text: 'Settings saved' }],
      structuredContent: { settings },
    };
  }
);

server.registerTool(
  'app_get_document',
  {
    title: 'Get Document',
    description: 'Load a full document by ID from Better KaTeX history.',
    inputSchema: {
      id: z.string(),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    const doc = storage.getDocument(args.id);
    return {
      content: [{ type: 'text', text: doc.title }],
      structuredContent: { doc },
    };
  }
);

server.registerTool(
  'app_delete_document',
  {
    title: 'Delete Document',
    description: 'Delete one document (or __ALL__) from Better KaTeX history.',
    inputSchema: {
      id: z.string(),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    const deleted = storage.deleteDocument(args.id);
    const history = storage.listHistorySummaries();
    const doc = storage.getDocument();
    return {
      content: [{ type: 'text', text: deleted ? 'Deleted' : 'Not found' }],
      structuredContent: { deleted, history, doc },
    };
  }
);

server.registerTool(
  'app_export_document',
  {
    title: 'Export Document',
    description: 'Export a math document as Markdown (.md) or plain Unicode text (.txt) to disk.',
    inputSchema: {
      documentId: z.string().optional(),
      format: z.enum(['md', 'txt']).optional(),
      customDir: z.string().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    const settings = storage.getSettings();
    const doc = storage.getDocument(args?.documentId);
    const fmt = args?.format || settings.exportFormat || 'md';
    const dir = args?.customDir ?? settings.exportDir;
    const result = exportDocumentToFile(doc, fmt, dir, storage.rootDir);
    return {
      content: [{ type: 'text', text: `Exported to ${result.filePath}` }],
      structuredContent: result,
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
