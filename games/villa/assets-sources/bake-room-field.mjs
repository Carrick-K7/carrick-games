/** Rebuild only the indoor optical study. No listener, renderer or file watcher. */
import { createServer } from 'vite';
import assert from 'node:assert/strict';

assert(process.argv.length===3&&['--check-room-field','--write-room-field'].includes(process.argv[2]));
const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false,ws:false},
  appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});
try{
  await vite.ssrLoadModule('/games/villa/tests/villaInteriorDaylightBake.ts');
}finally{await vite.close();}
