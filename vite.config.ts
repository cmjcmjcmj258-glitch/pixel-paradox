import { copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

function standaloneSingleFilePlugin(): Plugin {
  return {
    name: 'standalone-single-file',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const htmlAsset = bundle['index.html'];
      if (!htmlAsset || htmlAsset.type !== 'asset') return;

      let html =
        typeof htmlAsset.source === 'string'
          ? htmlAsset.source
          : Buffer.from(htmlAsset.source).toString('utf-8');

      const cssChunks: string[] = [];
      const jsChunks: string[] = [];
      const toDelete: string[] = [];

      for (const [fileName, item] of Object.entries(bundle)) {
        if (item.type === 'asset' && fileName.endsWith('.css')) {
          const css =
            typeof item.source === 'string'
              ? item.source
              : Buffer.from(item.source).toString('utf-8');
          cssChunks.push(css);
          toDelete.push(fileName);
        } else if (item.type === 'chunk' && item.isEntry) {
          jsChunks.push(item.code);
          toDelete.push(fileName);
        }
      }

      // Remove external script, stylesheet, and modulepreload tags
      html = html.replace(
        /<script\b[^>]*\bsrc=["'][^"']+["'][^>]*>\s*<\/script>\s*/gi,
        ''
      );
      html = html.replace(
        /<link\b[^>]*\brel=["'](?:stylesheet|modulepreload)["'][^>]*>\s*/gi,
        ''
      );

      if (cssChunks.length > 0) {
        const cssText = cssChunks.join('\n').replace(/<\/style/gi, '<\\/style');
        html = html.replace('</head>', () => `  <style>\n${cssText}\n  </style>\n  </head>`);
      }

      if (jsChunks.length > 0) {
        const jsText = jsChunks.join('\n').replace(/<\/script/gi, '<\\/script');
        html = html.replace('</body>', () => `  <script>\n${jsText}\n  </script>\n  </body>`);
      }

      htmlAsset.source = html;
      for (const key of toDelete) {
        delete bundle[key];
      }
    },
    closeBundle() {
      const distHtml = resolve(__dirname, 'dist', 'index.html');
      const playHtml = resolve(__dirname, 'play.html');
      if (existsSync(distHtml)) {
        copyFileSync(distHtml, playHtml);
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [standaloneSingleFilePlugin()],
  server: {
    port: 5173,
    strictPort: false,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
    rollupOptions: {
      output: {
        format: 'iife',
        name: 'PixelParadoxApp',
        inlineDynamicImports: true,
      },
    },
  },
});
