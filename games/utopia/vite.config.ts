import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    assetsInlineLimit: 1000000,
    chunkSizeWarningLimit: 1200,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
