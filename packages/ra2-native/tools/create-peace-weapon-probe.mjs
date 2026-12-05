// SPDX-License-Identifier: GPL-3.0-or-later
// Authored object placement and three map-local weapon scalars only. No EA payloads embedded.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname,join,relative,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseMap,sha256} from './create-single-house-scenario.mjs';
const workspace=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
export const PROBES=Object.freeze([
  {role:'standing-GI',section:'Infantry',type:'E1',x:135,y:77,strength:256},
  {role:'deployed-GI',section:'Infantry',type:'E1',x:131,y:80,strength:256},
  {role:'engineer',section:'Infantry',type:'ENGINEER',x:134,y:84,strength:256},
  {role:'M60-target',section:'Units',type:'MTNK',x:133,y:77,strength:256},
  {role:'Para-target',section:'Units',type:'MTNK',x:131,y:82,strength:256},
  {role:'105mm-attacker',section:'Units',type:'MTNK',x:139,y:80,strength:256},
  {role:'105mm-target',section:'Units',type:'MTNK',x:139,y:83,strength:256},
  {role:'repair-FV',section:'Units',type:'FV',x:133,y:84,strength:256},
  {role:'repair-patient',section:'Units',type:'MTNK',x:135,y:85,strength:128},
]);
export function keyDiff(a,b){const before=parseMap(a),after=parseMap(b),out=[];for(const name of new Set([...before.keys(),...after.keys()])){const s=before.get(name),t=after.get(name);for(const k of new Set([...(s?.entries.keys()??[]),...(t?.entries.keys()??[])])){const x=s?.entries.get(k),y=t?.entries.get(k);if(x?.value!==y?.value)out.push({section:t?.name??s.name,key:y?.key??x.key,before:x?.value??null,after:y?.value??null});}}return out;}
export function deriveWeaponProbes(source){
  const sections=parseMap(source),basic=sections.get('basic');
  assert.equal(basic?.entries.get('player')?.value,'Americans');assert.equal(basic.entries.get('multiplayeronly')?.value,'0');
  assert.equal(sections.get('waypoints')?.entries.get('0')?.value,'80135','Probe layout requires verified M0 spawn');
  assert.equal(sections.get('americans')?.entries.get('playercontrol')?.value,'yes');
  assert.equal(sections.get('houses')?.entries.size,3);
  assert(!sections.has('infantry'),'Unexpected starting infantry');
  for(const n of ['M60','Para','105mm','RepairBullet','FV','E1','MTNK','ENGINEER','CMIN','GAREFN','SA','AP','SSA','Mechanical'])assert(!sections.has(n.toLowerCase()),'Unexpected type override');
  const units=sections.get('units');assert(units);const owned=[...units.entries.values()].filter(e=>e.value.split(',')[0]!=='Neutral');
  assert.equal(owned.length,1);assert.equal(owned[0].value,'Americans,AMCV,256,135,80,64,Guard,None,0,-1,0,-1,1,0');
  const eol=source.includes(Buffer.from('\r\n'))?'\r\n':'\n';let next=Math.max(...[...units.entries.keys()].map(Number))+1;
  const rows=PROBES.filter(x=>x.section==='Units').map(p=>`${next++}=Americans,${p.type},${p.strength},${p.x},${p.y},64,Guard,None,0,-1,0,-1,1,0`).join(eol);
  const unitBytes=Buffer.from(units.bytes.toString('ascii').trimEnd()+eol+rows+eol+eol);
  const infantry=Buffer.from('[Infantry]'+eol+PROBES.filter(x=>x.section==='Infantry').map((p,i)=>`${i}=Americans,${p.type},${p.strength},${p.x},${p.y},0,Guard,64,None,0,-1,0,0,0`).join(eol)+eol+eol);
  const baseline=Buffer.concat([source.subarray(0,units.start),unitBytes,source.subarray(units.end),infantry]);
  const candidate=Buffer.concat([baseline,Buffer.from(['M60','Para','105mm'].map(n=>`[${n}]${eol}Damage=0${eol}${eol}`).join(''))]);
  const pairDiff=keyDiff(baseline,candidate);assert.deepEqual(pairDiff.map(x=>[x.section,x.key,x.before,x.after]),['M60','Para','105mm'].map(n=>[n,'Damage',null,'0']));
  for(const [name,s] of sections)if(name!=='units')assert.deepEqual(parseMap(baseline).get(name).bytes,s.bytes,`Changed ${name}`);
  const manifest={schemaVersion:1,scope:'Private M60/Para/105mm direct-fire falsification probe; not complete peace',source:{bytes:source.length,sha256:sha256(source)},placementBasis:'M0 waypoint0 (135,80), nearby visually verified grass; each object still requires real UI existence/path check',probes:PROBES,pairDiff,baselineDiff:keyDiff(source,baseline),preservedSections:[...sections].filter(([n])=>n!=='units').map(([n,s])=>({section:n,sha256:s.sha256})),digestNotice:'Retains stale source Digest, not integrity evidence; paired SHA-256 is the authored identity',outputs:Object.fromEntries(Object.entries({baseline,candidate}).map(([k,b])=>[k,{name:'ALL01T.MAP',bytes:b.length,sha256:sha256(b)}]))};
  return {baseline,candidate,manifest};
}
export async function createWeaponProbes({sourcePath,out,expectedSha256,expectedBytes}){
  sourcePath=resolve(sourcePath);out=resolve(out);assert(/^[0-9a-f]{64}$/.test(expectedSha256));assert(Number.isSafeInteger(expectedBytes));
  assert.equal(await realpath(sourcePath),sourcePath,'Redirected source');assert.equal(await realpath(dirname(out)),dirname(out),'Redirected output');
  for(const root of [workspace,dirname(sourcePath)]){const r=relative(root,out);assert(r==='..'||r.startsWith('../')||isAbsolute(r),'Output must be external and separate');}
  const before=await lstat(sourcePath);assert(before.isFile()&&!before.isSymbolicLink());const source=await readFile(sourcePath);assert.equal(source.length,expectedBytes);assert.equal(sha256(source),expectedSha256);
  const result=deriveWeaponProbes(source);await mkdir(out,{mode:0o700});
  for(const kind of ['baseline','candidate']){await mkdir(join(out,kind),{mode:0o700});await writeFile(join(out,kind,'ALL01T.MAP'),result[kind],{flag:'wx',mode:0o600});}
  const after=await lstat(sourcePath);assert.equal(sha256(await readFile(sourcePath)),expectedSha256);for(const k of ['size','ino','dev','mtimeMs','ctimeMs'])assert.equal(before[k],after[k]);
  Object.assign(result.manifest,{sourcePath,sourceUnchanged:true,toolSha256:sha256(await readFile(fileURLToPath(import.meta.url)))});
  await writeFile(join(out,'map-manifest.json'),JSON.stringify(result.manifest,null,2)+'\n',{flag:'wx',mode:0o600});return result.manifest;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const args=process.argv.slice(2),o={};for(let i=0;i<args.length;i++){assert(['--source','--out','--sha256','--bytes'].includes(args[i]));assert(!(args[i] in o));o[args[i]]=args[++i];}console.log(JSON.stringify(await createWeaponProbes({sourcePath:o['--source'],out:o['--out'],expectedSha256:o['--sha256'],expectedBytes:Number(o['--bytes'])}),null,2));}
