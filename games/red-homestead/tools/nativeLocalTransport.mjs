// SPDX-License-Identifier: GPL-3.0-or-later
// Shared by the development build and a retained private snapshot. No npm dependency or access to local installations.
import { createServer } from 'node:http';
import { extname } from 'node:path';

export const originPort = 43730;
const mime = { '.css':'text/css', '.js':'text/javascript', '.json':'application/json', '.html':'text/html', '.webmanifest':'application/manifest+json', '.png':'image/png', '.svg':'image/svg+xml', '.webp':'image/webp', '.ttf':'font/ttf', '.wasm':'application/wasm', '.bin':'application/octet-stream', '.tar':'application/x-tar', '.txt':'text/plain', '.md':'text/plain' };
const csp = "default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
/** Only in-memory GET/HEAD payloads; no filesystem fallback, wildcard host, Vite HMR or proxy. */
export async function listenLocal(routes,port=originPort) {
  let origin;
  const server=createServer((req,res)=>{
    const raw=req.url??'';
    const deny=(code,msg)=>{res.writeHead(code,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end(msg);};
    if(!['GET','HEAD'].includes(req.method))return deny(405,'Read only');
    if(req.headers.host!==new URL(origin).host || (req.headers.origin&&req.headers.origin!==origin) || req.headers['sec-fetch-site']==='cross-site')return deny(403,'Local origin only');
    const bytes=routes.get(raw);if(!bytes)return deny(404,'Not in this local inventory');
    const type=raw==='/'?'text/html':mime[extname(raw)]??'application/octet-stream';
    res.writeHead(200,{'Content-Type':type,'Content-Length':bytes.length,'X-Content-Type-Options':'nosniff','Content-Security-Policy':csp,'Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer','Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:bytes);
  });
  await new Promise((yes,no)=>{server.once('error',no);server.listen({host:'127.0.0.1',port,exclusive:true},yes);});
  origin=`http://127.0.0.1:${server.address().port}`;
  let closing;return {origin,close(){return closing??=new Promise((yes,no)=>{server.close(e=>e?no(e):yes());server.closeAllConnections();});}};
}
