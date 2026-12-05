// SPDX-License-Identifier: GPL-3.0-or-later
// Version picker for the owner's *private* retained original-program previews. No upgrades, downloads, save migration or guest start.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat,open,realpath} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const ROOT=dirname(fileURLToPath(import.meta.url));
// Replaced only by the private kit assembler, using integrity digests of four explicitly named local inputs.
const pins=Object.freeze(/* retained-file-digests */ null);
const sha=b=>createHash('sha256').update(b).digest('hex');
const usage='Use --list, --version NAME [--listen], or --config FILE [--backup FILE] [--listen]. No listener is started by default.';
function args(argv){
  if(!argv.length||(argv.length===1&&argv[0]==='--list'))return {list:true};
  const a=new Map();for(let i=0;i<argv.length;i++){const k=argv[i];assert(['--version','--config','--backup','--check','--listen'].includes(k)&&!a.has(k),usage);
    if(k==='--check'||k==='--listen')a.set(k,true);else{const v=argv[++i];assert(v&&!v.startsWith('--'),usage);a.set(k,v);}}
  assert(a.has('--version')!==a.has('--config')&&(!a.has('--backup')||a.has('--config'))&&!(a.has('--check')&&a.has('--listen')),usage);
  return {version:a.get('--version'),config:a.get('--config'),backup:a.get('--backup'),listen:a.has('--listen')};
}
async function bounded(path,limit){
  const filename=resolve(path);assert.equal(await realpath(filename),filename,'Use the actual file, not a redirected path');
  const before=await lstat(filename);assert(before.isFile()&&before.size>0&&before.size<=limit,'Use a regular file within the supported size');
  const f=await open(filename,constants.O_RDONLY|(constants.O_NOFOLLOW??0)|(constants.O_NONBLOCK??0));
  try{const st=await f.stat();assert(st.isFile()&&st.ino===before.ino&&st.dev===before.dev&&st.size===before.size,'Input changed before opening');const bytes=Buffer.alloc(st.size);let at=0;
    while(at<bytes.length){const r=await f.read(bytes,at,bytes.length-at,at);assert(r.bytesRead>0,'Incomplete input');at+=r.bytesRead;}
    const after=await f.stat();assert(after.size===st.size&&after.mtimeMs===st.mtimeMs&&after.ctimeMs===st.ctimeMs,'Input changed while being checked');return bytes;
  }finally{await f.close();}
}
async function known(){
  assert(pins && Object.keys(pins).sort().join('|')==='home-codec.mjs|known-builds.json|nativeLocalTransport.mjs|retainedNativePreview.mjs','This is a template, not an assembled preview');
  assert.equal(await realpath(ROOT),ROOT,'Use a trusted extracted directory');let catalog;
  for(const [name,hash] of Object.entries(pins)){const b=await bounded(join(ROOT,name),512*1024);assert.equal(sha(b),hash,'Unrecognized local preview tooling: '+name);if(name==='known-builds.json')catalog=JSON.parse(b);}
  assert(catalog.schema===1&&Array.isArray(catalog.versions)&&catalog.versions.length>0&&catalog.versions.length<=8);
  const seen=new Set();for(const v of catalog.versions){assert(/^prepared-[1-9][0-9]{0,3}$/.test(v.version)&&v.version===v.subdirectory&&v.version===v.runtime.version&&/^[0-9a-f]{64}$/.test(v.runtime.sha256)&&!seen.has(v.version));seen.add(v.version);}
  return catalog.versions;
}
const same=(a,b)=>a.id===b.id&&a.version===b.version&&a.sha256===b.sha256;
async function main(){
  const opt=args(process.argv.slice(2)),versions=await known();
  if(opt.list){console.log('可信的本地快照 / Retained builds:');for(const v of versions)console.log(`  ${v.version}  ${v.runtime.sha256}`);console.log(usage);return;}
  let version,identityChecked=false,session;
  if(opt.config){
    assert(!opt.listen||opt.backup,'只读配置可以查询版本；要据此启动，请同时提供 --backup 核对完整身份。 A configuration alone is only a version hint.');
    // Only these fixed local codecs are loaded. No path, URL, JS or launch parameters from the user metadata are executed.
    const {decodeNativeHomeConfiguration,matchNativeHomeConfiguration,NATIVE_HOME_CONFIGURATION_LIMITS,decodeNativeSaveBackup,NATIVE_BACKUP_LIMITS}=await import('./home-codec.mjs');
    const config=await decodeNativeHomeConfiguration(await bounded(opt.config,NATIVE_HOME_CONFIGURATION_LIMITS.bytes));
    if(opt.backup){const backup=await decodeNativeSaveBackup(await bounded(opt.backup,NATIVE_BACKUP_LIMITS.bytes));
      assert(await matchNativeHomeConfiguration(config,backup.metadata.identity),'备份与配置的运行身份不同。没有启动或改写任何家园。 Backup/config identity mismatch.');
      identityChecked=true;session={id:backup.metadata.sessionId,revision:backup.metadata.revision};}
    version=versions.find(v=>same(v.runtime,config.identity.runtime));
    assert(version,`没有保留这个确切版本：${config.identity.runtime.version} / ${config.identity.runtime.sha256}。不回退到新版本，不改写存档。`);
  }else{version=versions.find(v=>v.version===opt.version);assert(version,'Unknown build. No fallback. '+usage);}
  const {readRetained}=await import('./retainedNativePreview.mjs');const {listenLocal,originPort}=await import('./nativeLocalTransport.mjs');
  const {routes,summary}=await readRetained(join(ROOT,version.subdirectory),version.inventorySha256);
  assert(summary.revision===version.revision&&same(summary.runtime,version.runtime));
  console.log(JSON.stringify({selected:version.version,runtime:summary.runtime.sha256,revision:summary.revision,checkedRoutes:routes.size,backupConfigIdentityChecked:identityChecked,session},null,2));
  console.log('检查只用于选择对应的本地版本；不会导入文件、获取存档写入权或启动原游戏。游戏内仍需选择有权使用的匹配安装并使用原版 Load。');
  if(!opt.listen)return;
  const server=await listenLocal(routes,originPort);console.log(`本机试玩 / Private local preview: ${server.origin}/#/red-homestead\n先在原版菜单保存并结束会话，再用 Ctrl+C 关终端。已有监听不会被替换。`);
  for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{void server.close().catch(e=>{console.error(e.message);process.exitCode=1;});});
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error(e.message);process.exitCode=1;});
