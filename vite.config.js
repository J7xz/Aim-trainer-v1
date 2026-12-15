import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // Three.js is one ~550 kB chunk (~140 kB gzipped); the budget is 1 MB total.
  build: { chunkSizeWarningLimit: 700 },
});
