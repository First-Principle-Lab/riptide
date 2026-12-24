import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  server: { port: 5199, strictPort: true, hmr: false },
  preview: { port: 5198 },
  build: { target: 'es2023', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 },
  worker: { format: 'es' },
});
