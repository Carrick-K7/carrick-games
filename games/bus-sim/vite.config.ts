import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const root = import.meta.dirname;
const busEntry = {
  name: 'carrick-bus-entry',
  configureServer(server: any) { server.middlewares.use(rewriteBusEntry); },
  configurePreviewServer(server: any) { server.middlewares.use(rewriteBusEntry); },
};
function rewriteBusEntry(req: any, _res: any, next: () => void) {
  const path = new URL(req.url || '/', 'http://localhost').pathname.replace(/\/$/, '');
  // /bus/<combo> deep links (m288, m198-inbound, …) all boot the same preview; the
  // runtime reads the path and picks that line+direction from the registry.
  if (path === '/bus' || /^\/bus\/[a-z0-9-]+$/.test(path)) req.url = '/bus/';
  next();
}
export default defineConfig({
  root,
  plugins: [busEntry],
  base: '/bus/',
  publicDir: resolve(root, 'public'),
  server: { fs: { allow: [resolve(root, '../..')] } },
  build: { outDir: resolve(root, 'dist'), emptyOutDir: true, sourcemap: false },
});
