import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { fileURLToPath } from 'url';

// Vorschau-Build ohne Service Worker, mit Beispieldaten
export default defineConfig({
  base: './',
  plugins: [preact()],
  define: { 'import.meta.env.VITE_PREVIEW': JSON.stringify('1') },
  resolve: { alias: { 'virtual:pwa-register': fileURLToPath(new URL('./src/lib/pwa-stub.js', import.meta.url)) } },
  build: { outDir: 'dist-preview', target: 'es2020', chunkSizeWarningLimit: 1500 }
});
