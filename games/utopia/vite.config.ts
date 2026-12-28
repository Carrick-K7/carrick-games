import { defineConfig } from 'vite'
export default defineConfig(({ mode }) => ({
  base: './',
  build: {
    target: 'es2022',
    // Online, keep the catalog and optional scene artwork out of the blocking
    // stylesheet. The standalone HTML must still work entirely from disk.
    assetsInlineLimit: mode === 'offline' ? Number.MAX_SAFE_INTEGER : 4096,
    chunkSizeWarningLimit: 1200,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
}))
