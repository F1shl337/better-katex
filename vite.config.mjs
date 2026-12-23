import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Keep only modern .woff2 in katex.min.css so singlefile HTML drops ~1.5MB of legacy .woff/.ttf */
function stripLegacyKatexFonts() {
  return {
    name: 'strip-legacy-katex-fonts',
    transform(code, id) {
      if (id.replace(/\\/g, '/').endsWith('katex/dist/katex.min.css')) {
        const cleaned = code.replace(
          /,url\(fonts\/[^)]+\.(?:woff|ttf)\) format\("(?:woff|truetype)"\)/g,
          ''
        );
        return { code: cleaned, map: null };
      }
      return null;
    },
  };
}

export default defineConfig({
  root: path.resolve(__dirname, 'ui'),
  plugins: [stripLegacyKatexFonts(), viteSingleFile()],
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: false,
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    minify: 'esbuild',
    rollupOptions: {
      input: path.resolve(__dirname, 'ui/app.html'),
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
