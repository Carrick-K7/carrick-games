// SPDX-License-Identifier: GPL-3.0-or-later
// Retain one already verified private preview, not user files or a distribution build. No npm at playback time.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listenLocal, originPort } from './nativeLocalTransport.mjs';

const self=dirname(fileURLToPath(import.meta.url)), hex=/^[0-9a-f]{64}$/;
const digest=b=>createHash('sha256').update(b).digest('hex'), exclusive={flag:'wx',mode:0o600};
const json=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const maxBytes=256*1024*1024, maxFile=32*1024*1024;
const plainName=s=>typeof s==='string'&&/^[A-Za-z0-9_@+-][A-Za-z0-9_@.+-]{0,179}$/.test(s)&&!s.includes('..')&&!s.endsWith('.');
function inventoryCheck(value) {
  const {summary,objects}=value??{};
  assert(value.format==='carrick-private-native-preview-1'&&Array.isArray(objects)&&objects.length>0&&objects.length<=256,'Invalid private inventory');
  assert(summary?.scope==='Private local preview, not a published release'&&/^[0-9a-f]{40}$/.test(summary.revision)&&hex.test(summary.gameEntrySha256)&&
    summary.runtime?.id==='red-homestead-native'&&hex.test(summary.runtime.sha256)&&hex.test(summary.sourceArchive?.sha256)&&summary.routes===objects.length,'Invalid preview identity');
  assert.equal(summary.sourceArchive.path,`corresponding-source-${summary.runtime.sha256}.tar`);
  const shell=`/shell/${summary.revision}/`, allowedRoot=new Set(['/','/manifest.json','/games/index.json']);
  const seen=new Set();let total=0,game=null;
  for(const r of objects){
    const u=r.url;assert(typeof u==='string'&&u.length<=350&&u.startsWith('/')&&(u==='/'||u.slice(1).split('/').every(plainName))&&!seen.has(u.toLowerCase()),'Unsafe or duplicate route');seen.add(u.toLowerCase());
    if(!allowedRoot.has(u)&&!u.startsWith(shell)){
      const m=/^(\/games\/red-homestead\/\d+\.\d+\.\d+\/([0-9a-f]{40})\/)/.exec(u);
      assert(m&&m[2]===summary.revision&&(game===null||game===m[1]),'Unexpected component route');game=m[1];
    }
    assert(!/\.(?:exe|dll|mix|map|mpr|sav|cgrsav|ini|yrm|iso)$/i.test(u)&&(!u.endsWith('.tar')||u===game+'native/'+summary.sourceArchive.path),'Original data or unexpected archive');
    assert(hex.test(r.sha256)&&Number.isSafeInteger(r.bytes)&&r.bytes>=0&&r.bytes<=maxFile&&(total+=r.bytes)<=maxBytes,'Invalid route data budget');
  }
  assert(game,'No original-program host module');
  const byUrl=new Map(objects.map(r=>[r.url,r]));
  const required=['game.json','CREDITS.md','native/identity.json','native/prepared-manifest.json','native/artifact-manifest.json','native/cpu.wasm','native/boot.bin','native/pcmStreamWorklet.js','native/licenses/NOTICE.txt'];
  for(const url of [...allowedRoot,shell+'index.html',shell+'manifest.json',...required.map(p=>game+p)])assert(byUrl.has(url),`Missing ${url}`);
  assert.equal(byUrl.get(game+'entry.js')?.sha256,summary.gameEntrySha256);const source=byUrl.get(game+'native/'+summary.sourceArchive.path);
  assert.equal(source?.bytes,summary.sourceArchive.bytes);assert.equal(source.sha256,summary.sourceArchive.sha256);
}
/** Refuse redirections, truncation and oversized allocations; bytes are checked before serving any route. */
async function readRegular(path,limit,expectedBytes){
  assert.equal(await realpath(path),path,'Redirected retained file');const pre=await lstat(path);
  assert(pre.isFile()&&pre.nlink===1&&pre.size<=limit&&(expectedBytes===undefined||pre.size===expectedBytes),'Invalid retained file');
  const file=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0)|(constants.O_NONBLOCK??0));
  try{const s=await file.stat();assert(s.isFile()&&s.ino===pre.ino&&s.dev===pre.dev&&s.nlink===1&&s.size===pre.size,'Retained file changed before opening');
    const b=Buffer.alloc(s.size);let n=0;while(n<b.length){const r=await file.read(b,n,b.length-n,n);assert(r.bytesRead>0,'Truncated retained file');n+=r.bytesRead;}
    assert.equal((await file.stat()).size,s.size);return b;
  }finally{await file.close();}
}
export async function readRetained(dir,pin){
  assert(hex.test(pin));assert.equal(await realpath(dir),dir);const raw=await readRegular(join(dir,'inventory.json'),1024*1024);
  assert.equal(digest(raw),pin,'Wrong retained inventory');const m=JSON.parse(raw);inventoryCheck(m);
  const objectsDir=join(dir,'objects');assert.equal(await realpath(objectsDir),objectsDir);const expected=new Set(m.objects.map(x=>x.sha256));
  assert.deepEqual((await readdir(objectsDir)).sort(),[...expected].sort(),'Unexpected retained object');
  const cache=new Map(),routes=new Map();for(const r of m.objects){let b=cache.get(r.sha256);if(b===undefined){b=await readRegular(join(objectsDir,r.sha256),maxFile,r.bytes);assert.equal(digest(b),r.sha256,'Corrupt retained object');cache.set(r.sha256,b);}assert.equal(b.length,r.bytes);routes.set(r.url,b);}
  return {routes,summary:m.summary};
}
/** `receipt` is from an independent completed local build/verification, not a save, directory handle or runtime override. */
export async function freezeRetained(parent,name,preview,receipt){
  assert(plainName(name),'Invalid snapshot name');assert.equal(await realpath(parent),parent);assert((await lstat(parent)).isDirectory());
  const {routes,summary}=preview;assert(routes instanceof Map&&routes.size<=256);assert.equal(summary.revision,receipt.revision);assert.deepEqual(summary.runtime,receipt.runtime);
  assert.equal(summary.shell,receipt.shell);assert.equal(summary.gameEntrySha256,receipt.entrySha256);assert.deepEqual(summary.sourceArchive,receipt.sourceArchive);
  assert(Array.isArray(receipt.routes)&&receipt.routes.length===routes.size,'Unexpected observed route count');
  const order=(a,b)=>a.url<b.url?-1:a.url>b.url?1:0;
  const objects=[...routes].map(([url,b])=>{assert(Buffer.isBuffer(b)&&b.length<=maxFile);return {url,bytes:b.length,sha256:digest(b)};}).sort(order);
  const inventory={format:'carrick-private-native-preview-1',summary,objects};inventoryCheck(inventory);
  assert.deepEqual(objects,[...receipt.routes].sort(order),'Preview differs from the independently observed inventory');
  const raw=json(inventory),pin=digest(raw),dir=join(parent,name);await mkdir(dir,{mode:0o700}); // Never repair or overwrite an incomplete or different snapshot.
  const payload=join(dir,'objects');await mkdir(payload,{mode:0o700});const saved=new Set();for(const f of objects){if(saved.has(f.sha256))continue;const b=routes.get(f.url);assert.equal(digest(b),f.sha256);await writeFile(join(payload,f.sha256),b,exclusive);saved.add(f.sha256);}
  for(const file of ['retainedNativePreview.mjs','nativeLocalTransport.mjs'])await writeFile(join(dir,file),await readFile(join(self,file)),exclusive);
  await writeFile(join(dir,'inventory.json'),raw,exclusive);
  // No exclusive data becomes runnable until the full just-written inventory passes an independent read-back.
  await readRetained(dir,pin);
  const archiveRoute=objects.find(x=>x.url.endsWith('/native/'+summary.sourceArchive.path)).url;
  await writeFile(join(dir,'READ-ME.txt'),[
    '红色家园 · 原版 RA2 私有开发快照，不是正式发行版。',
    '本目录只包含本地宿主、开源执行工件、源码归档及通知；不含 EA 原程序、地图、截图、个人家园或存档。',
    '在此目录打开终端，使用 Node.js 22 或更新版本。无需 npm 安装、Git 仓库或开发机的源码路径。',
    '  node start.mjs --check    检查固定内容，不启动服务。',
    '  node start.mjs --listen   仅监听本机；手动打开 http://127.0.0.1:43730/#/red-homestead 。',
    '在页面选择自己有权使用的完整原版安装。要保留家园，运行前选持久存储。先用原 Save 确认成功，再结束会话，分别下载备份与配套配置。关闭终端不会代为存档。',
    '同一浏览器配置和站点地址才能直接看见原有本地家园；换设备或配置需导入两份导出文件，并选择相同安装、配方与运行版本。不要更改存档里的身份。',
    '美国大兵/灰熊的局部建设选项并不禁止所有单位攻击。请勿当作成品发布或把服务器暴露到公网。',
    '', `Runtime: ${summary.runtime.version} / ${summary.runtime.sha256}`, `Source revision: ${summary.revision}`, `Inventory SHA-256: ${pin}`,
    `Corresponding source (tar): ${archiveRoute}`, `Offline source archive bytes: objects/${summary.sourceArchive.sha256}`, `Notices: ${archiveRoute.slice(0,archiveRoute.lastIndexOf('/')+1)}licenses/NOTICE.txt`,
    'These hashes check retained content, not publisher authenticity. Only run your own trusted local snapshot.', ''
  ].join('\n'),exclusive);
  await writeFile(join(dir,'start.mjs'),`// SPDX-License-Identifier: GPL-3.0-or-later\nimport { startRetained } from './retainedNativePreview.mjs';\nawait startRetained(new URL('.',import.meta.url), '${pin}', process.argv.slice(2));\n`,exclusive);
  return {dir,inventorySha256:pin,revision:summary.revision,runtime:summary.runtime.sha256,routes:objects.length,distinctObjects:saved.size};
}
export async function startRetained(url,pin,args){
  assert(args.length===0||args.length===1&&['--check','--listen'].includes(args[0]),'Use --check or --listen');
  const {routes,summary}=await readRetained(resolve(fileURLToPath(url)),pin);console.log(`Checked private preview ${summary.revision} / ${summary.runtime.version} (${summary.runtime.sha256}). No original game files are supplied.`);
  if(args[0]!=='--listen')return;
  const server=await listenLocal(routes,originPort);console.log(`Private local original-game preview: ${server.origin}/#/red-homestead\nUse your own installation. Save inside the original game and stop the session before closing this terminal.`);
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{void server.close().catch(e=>{console.error(e);process.exitCode=1;});});
}
