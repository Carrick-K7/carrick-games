// SPDX-License-Identifier: GPL-3.0-or-later
// Development tool: assembles independently retained local previews. Its output is a private runtime kit,
// not a public artifact, an original installation, a save repository or a claim that gameplay passed.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstat,mkdir,readFile,realpath,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readRetained} from './retainedNativePreview.mjs';

const self=dirname(fileURLToPath(import.meta.url)),repo=resolve(self,'../../..');
const hash=b=>createHash('sha256').update(b).digest('hex'),wx={flag:'wx',mode:0o600};
const nameOk=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(s);
const rName=s=>typeof s==='string'&&/^prepared-[1-9][0-9]{0,3}$/.test(s);
const isHash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const json=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const names=['home-codec.mjs','known-builds.json','nativeLocalTransport.mjs','retainedNativePreview.mjs'];
export function renderLauncher(template,digests){
  assert.deepEqual(Object.keys(digests).sort(),names);assert(Object.values(digests).every(isHash));
  const marker='/* retained-file-digests */ null';assert.equal(template.split(marker).length,2,'Invalid template');
  return template.replace(marker,JSON.stringify(Object.fromEntries(names.map(n=>[n,digests[n]]))));
}
// Build the production metadata codecs only. Never link the emulator, a session, a writer, or the legacy city.
async function metadataReader(){
  const {build}=await import('vite');const entry=join(self,'retainedHomeCodecs.ts');
  const result=await build({root:repo,configFile:false,envFile:false,publicDir:false,logLevel:'error',
    resolve:{alias:[{find:/^@carrick\/ra2-native$/,replacement:join(repo,'packages/ra2-native/src/modPlan.ts')}]},
    build:{write:false,copyPublicDir:false,target:'es2020',sourcemap:false,minify:false,lib:{entry,formats:['es'],fileName:()=>'home-codec.mjs'},rollupOptions:{output:{banner:'// SPDX-License-Identifier: GPL-3.0-or-later\n// Local read-only home metadata/checksum helpers. No original game or VM.'}}}});
  const bundles=Array.isArray(result)?result:[result];assert.equal(bundles.length,1);const chunks=bundles[0].output;assert.equal(chunks.length,1);const c=chunks[0];assert(c.type==='chunk'&&!c.imports.length&&!c.dynamicImports.length);
  const allowed=['games/red-homestead/src/nativeHomeConfiguration.ts',...['saveBackup','modPlan','artifacts','files','installation','nativeWriteError'].map(p=>'packages/ra2-native/src/'+p+'.ts'),'games/red-homestead/tools/retainedHomeCodecs.ts'];
  const modules=Object.entries(c.modules).filter(([,m])=>m.renderedLength>0).map(([id])=>id);
  assert(modules.every(p=>allowed.some(a=>join(repo,a)===p))&&modules.includes(join(repo,allowed[0]))&&modules.includes(join(repo,allowed[1])),'Unexpected local codec dependency');
  return {bytes:Buffer.from(c.code),sources:await Promise.all(allowed.map(async path=>({path,sha256:hash(await readFile(join(repo,path)))})))};
}
export async function assembleHomeVersions({parent,name,builds}){
  assert.equal(await realpath(parent),parent);assert((await lstat(parent)).isDirectory()&&nameOk(name));
  assert(Array.isArray(builds)&&builds.length>=1&&builds.length<=8,'Expected 1–8 retained inventories');
  const unique=new Set();for(const b of builds){assert(nameOk(b.name)&&isHash(b.inventorySha256)&&!unique.has(b.name)&&b.name!==name,'Invalid or repeated retained inventory');unique.add(b.name);}
  const dest=join(parent,name),codec=await metadataReader(),versions=[],known=new Set();let total=0;
  await mkdir(dest,{mode:0o700}); // An existing or incomplete kit is never silently reused.
  for(const spec of builds){
    const dir=join(parent,spec.name),{routes,summary}=await readRetained(dir,spec.inventorySha256),version=summary.runtime.version;
    assert(rName(version)&&!known.has(version),'Ambiguous retained name');known.add(version);
    const bytes=await readFile(join(dir,'inventory.json'));assert.equal(hash(bytes),spec.inventorySha256);const inv=JSON.parse(bytes);
    const perVersion=join(dest,version),objects=join(perVersion,'objects');await mkdir(perVersion,{mode:0o700});await mkdir(objects,{mode:0o700});
    const seen=new Set();for(const r of inv.objects){if(seen.has(r.sha256))continue;seen.add(r.sha256);const b=routes.get(r.url);assert(b?.length===r.bytes&&hash(b)===r.sha256);total+=b.length;assert(total<=320*1024*1024,'Local kit exceeds 320 MiB');await writeFile(join(objects,r.sha256),b,wx);}
    await writeFile(join(perVersion,'inventory.json'),bytes,wx);await readRetained(perVersion,spec.inventorySha256);
    versions.push({version,subdirectory:version,revision:summary.revision,runtime:summary.runtime,inventorySha256:spec.inventorySha256,sourceArchive:summary.sourceArchive});
  }
  const ordering=(a,b)=>Number(a.version.slice(9))-Number(b.version.slice(9));versions.sort(ordering);const files=new Map([['home-codec.mjs',codec.bytes],['known-builds.json',json({schema:1,versions})]]);
  for(const n of ['retainedNativePreview.mjs','nativeLocalTransport.mjs'])files.set(n,await readFile(join(self,n)));
  const digests={};for(const [n,b] of files){await writeFile(join(dest,n),b,wx);assert.equal(hash(await readFile(join(dest,n))),hash(b));digests[n]=hash(b);}
  await writeFile(join(dest,'codec-provenance.json'),json({scope:'Production read-only backup and sidecar codecs; does not instate a game, storage writer, or network client',sources:codec.sources,bytes:codec.bytes.length,sha256:digests['home-codec.mjs']}),wx);
  // Launcher is written last, after all retained objects/source archives and emitted modules are verified.
  await writeFile(join(dest,'play-local.mjs'),renderLauncher(await readFile(join(self,'playRetainedHome.template.mjs'),'utf8'),digests),wx);
  return {directory:dest,versions:versions.map(v=>({name:v.version,R:v.runtime.sha256,inventory:v.inventorySha256})),knownBuildsSha256:digests['known-builds.json'],copiedPayloadBytes:total};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [name,...inputs]=process.argv.slice(2);assert(nameOk(name)&&inputs.length,'Usage: NEW-KIT-NAME RETAINED-DIRECTORY:SHA256 [RETAINED-DIRECTORY:SHA256 …]');
  const builds=inputs.map(s=>{const i=s.split(':');assert.equal(i.length,2);return {name:i[0],inventorySha256:i[1]};});
  const {EXTERNAL}=await import('./prepareNativeAssets.mjs');console.log(JSON.stringify(await assembleHomeVersions({parent:EXTERNAL,name,builds})));
}
