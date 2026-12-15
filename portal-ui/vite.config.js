import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  root,
  base: './',
  plugins: [react()],
  build: {
    outDir: path.resolve(root, '../dist-portal'),
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    fs: { allow: [path.resolve(root, '..')] },
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
});
