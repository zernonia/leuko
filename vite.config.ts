import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `base: './'` keeps every asset path relative, so the build runs from any
// folder as plain static files with index.html at the root (jam requirement).
// SINGLE=1 inlines everything into one index.html for quick sharing.
export default defineConfig({
  base: './',
  plugins: [vue(), ...(process.env.SINGLE ? [viteSingleFile()] : [])],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
