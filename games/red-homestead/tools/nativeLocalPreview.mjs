// SPDX-License-Identifier: GPL-3.0-or-later
// Local developer preview only. No publisher, repository public staging, network acquisition,
// original directory access, browser automation, or automatic launch of the original program.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import { EXTERNAL, WORKSPACE, prepareNativeAssets } from './prepareNativeAssets.mjs';
import { hash, pathName, readBounded } from './nativePreparedSupport.mjs';
import { catalogEntry } from '../../../scripts/build.mjs';
import { gameWorkspace } from '../../../scripts/workspaces.mjs';
import { gameAssetBase, parseCatalog } from '../../../packages/game-sdk/src/catalog.ts';

import { listenLocal, originPort } from './nativeLocalTransport.mjs';
export { listenLocal };
const jsonBytes = value => Buffer.from(JSON.stringify(value) + '\n');
const child = name => { assert(typeof name === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(name) && !name.includes('..'), 'Expected a named input in the external preparation directory'); return name; };
export function previewOptions(argv) {
  const args = new Map();
  for (let i=0;i<argv.length;i++) {
    const k=argv[i]; assert(['--plan','--prepared','--listen','--port'].includes(k) && !args.has(k), 'Unknown or duplicate preview option');
    if(k==='--listen') args.set(k,true);
    else { const v=argv[++i]; assert(typeof v==='string' && !v.startsWith('-'), 'Missing preview option value'); args.set(k,v); }
  }
  const raw=args.get('--port')??String(originPort), port=Number(raw);
  assert(String(port)===raw && Number.isInteger(port) && port>=1024 && port<=65535 && ![3080,8080].includes(port), 'Unsafe preview port');
  return {plan:child(args.get('--plan')), prepared:child(args.get('--prepared')), listen:args.has('--listen'), port};
}

/** Reassemble and verify the prepared source closure BEFORE trusting the files to serve. The
 * returned game JS/CSS comes from the actual public entry in this checkout, not from a mock.
 */
export async function collectPreview({plan,prepared}) {
  const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:WORKSPACE,encoding:'utf8'}).trim(); assert(/^[a-f0-9]{40}$/.test(revision));
  const changed=execFileSync('git',['status','--porcelain','--','apps/shell','packages/game-sdk','packages/lifecycle','packages/ra2-native/src','games/red-homestead/src','games/red-homestead/package.json','games/red-homestead/game.json','games/red-homestead/public','package-lock.json'],{cwd:WORKSPACE,encoding:'utf8'});
  assert(!changed,'Commit local preview input changes on the feature branch first; never publish to preview');
  const planValue=JSON.parse(await readBounded(EXTERNAL,child(plan)));
  const verified=await prepareNativeAssets({plan:planValue,mode:'check',out:join(EXTERNAL,child(prepared))});
  const shellDir=join(WORKSPACE,'dist','shell',revision);
  const shellRaw=await readBounded(shellDir,'manifest.json'), shell=JSON.parse(shellRaw);
  const shellPackage=JSON.parse(await readBounded(WORKSPACE,'apps/shell/package.json'));
  assert(shell.revision===revision && shell.version===shellPackage.version && shell.kind==='shell' && shell.schemaVersion===1 && shell.apiVersions?.includes(1), 'Build this exact local Shell revision first');
  assert(shell.files && typeof shell.files==='object' && Object.keys(shell.files).length<=128, 'Unexpected Shell inventory');
  const routes=new Map(); let total=0;
  const add=(route,bytes)=>{
    assert(route.startsWith('/') && !routes.has(route) && !/\.(?:exe|dll|mix|sav|cgrsav|map|mpr|ini)$/i.test(route),'Duplicate route or forbidden local data');
    total+=bytes.length; assert(total<=256*1024*1024,'Local preview inventory budget exceeded'); routes.set(route,bytes);
  };
  const shellBase=`/shell/${revision}/`;
  for(const [path,digest] of Object.entries(shell.files)) { const data=await readBounded(shellDir,pathName(path));assert.equal(hash(data),digest,`Stale Shell: ${path}`);add(shellBase+path,data); }
  assert(routes.has(shellBase+'index.html'));add('/',routes.get(shellBase+'index.html'));add('/manifest.json',shellRaw);add(shellBase+'manifest.json',shellRaw);
  const game=await gameWorkspace('red-homestead',WORKSPACE), version=game.pkg.version, base=gameAssetBase(game.id,version,revision);
  const output=await build({configFile:false,envFile:false,root:game.dir,base:'./',publicDir:false,logLevel:'error',build:{write:false,emptyOutDir:false,copyPublicDir:false,target:'es2020',sourcemap:false,lib:{entry:join(game.dir,'src/index.ts'),formats:['es'],fileName:()=>'entry.js'},rollupOptions:{output:{entryFileNames:'entry.js',chunkFileNames:'chunks/[name]-[hash].js',assetFileNames:'assets/[name]-[hash][extname]'}}}});
  const files={};const addGame=(path,b)=>{pathName(path);const bytes=Buffer.from(b);add(base+path,bytes);files[path]=hash(bytes);};
  const bundles=Array.isArray(output)?output:[output];assert.equal(bundles.length,1);
  for(const item of bundles[0].output) addGame(item.fileName,item.type==='chunk'?item.code:item.source);
  assert(files['entry.js']);const styles=Object.keys(files).filter(p=>p.endsWith('.css'));assert(styles.length>0);
  for(const p of [game.meta.icon,'CREDITS.md',...(game.meta.cover?[game.meta.cover.src]:[])]) addGame(p,await readBounded(join(game.dir,'public'),p));
  for(const [path,bytes] of verified.files) addGame('native/'+path,bytes);
  const artifact={schemaVersion:1,kind:'game',apiVersion:1,id:game.id,version,revision,entry:'entry.js',styles,files,meta:game.meta};
  add(base+'game.json',jsonBytes(artifact));const catalog={schemaVersion:1,apiVersion:1,generation:0,shell:{version:shell.version,revision,apiVersions:[1],generation:0,sequence:0,handledRevision:null},games:[catalogEntry(artifact)]};
  const parsed=parseCatalog(catalog,'http://127.0.0.1'); assert.deepEqual(parsed.rejected,[]); assert.equal(parsed.catalog.games.length,1);
  add('/games/index.json',jsonBytes(catalog));
  return {routes,summary:{scope:'Private local preview, not a published release',revision,shell:shell.version,runtime:verified.manifest.runtime,sourceArchive:verified.manifest.sourceArchive,gameEntrySha256:files['entry.js'],routes:routes.size}};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const options=previewOptions(process.argv.slice(2));const {routes,summary}=await collectPreview(options);console.log(JSON.stringify(summary));
  if(options.listen){const server=await listenLocal(routes,options.port);console.log(`Native local preview: ${server.origin}/#/red-homestead (use the same port and browser profile to revisit homes). Ctrl-C to close the listener; it does not save a running game.`);
    for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{void server.close().catch(e=>{console.error(e);process.exitCode=1;});});
  }
}
