import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Identifies this build. The server reads the emitted build-id.txt, so both sides always agree.
const buildId = process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || process.env.COMMIT_SHA || Date.now().toString(36);

export default defineConfig({
  cacheDir: './.vite',
  define: { __BUILD_ID__: JSON.stringify(buildId) },
  plugins: [react(), tailwindcss(), {
    name: 'emit-build-id',
    apply: 'build',
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'build-id.txt', source: buildId }); },
  }],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: process.env.VITE_HOST || '127.0.0.1',
    watch: {
      ignored: ['**/private/**', '**/.data/**', '**/preview/**', '**/node_modules/**'],
    },
    proxy: {
      '/api': 'http://127.0.0.1:3001',
    },
  },
});
