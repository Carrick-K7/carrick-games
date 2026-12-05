// SPDX-License-Identifier: GPL-3.0-or-later
// M3 NONE-slot falsification input. Authored deltas only; no original payload is embedded.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname,join,relative,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseMap,sha256} from './create-single-house-scenario.mjs';
import {PROBES,keyDiff} from './create-peace-weapon-probe.mjs';
const workspace=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
export const SLOT_REMOVALS=Object.freeze([
  {section:'E1',key:'Primary',original:'M60'},
  {section:'E1',key:'Secondary',original:'Para'},
  {section:'E1',key:'ElitePrimary',original:'M60E'},
  {section:'E1',key:'EliteSecondary',original:'ParaE'},
  {section:'MTNK',key:'Primary',original:'105mm'},
  {section:'MTNK',key:'ElitePrimary',original:'105mmE'},
]);
const selectedSections=new Set(['e1','mtnk','fv','engineer','repairbullet','cmin','garefn']);
export function inspectStockSlots(bytes){
  assert(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=4*1024*1024,'Rules input outside byte budget');
  assert(!bytes.includes(0),'Rules input contains NUL');
  const sections=new Map();let section=null;
  for(const original of bytes.toString('latin1').split(/\r?\n/)){
    assert(original.length<=16384,'Rules line outside budget');
    const line=original.split(';',1)[0].trim(),header=/^\[([A-Za-z0-9_]+)\]$/.exec(line);
    if(header){const name=header[1].toLowerCase();section=null;if(selectedSections.has(name)){assert(!sections.has(name),'Duplicate stock section');section=new Map();sections.set(name,section);}}
    else if(section&&line){const eq=line.indexOf('=');assert(eq>0,'Malformed selected rules section');const key=line.slice(0,eq).trim().toLowerCase();assert(!section.has(key),'Duplicate stock key');section.set(key,line.slice(eq+1).trim());}
  }
  const get=(s,k)=>sections.get(s.toLowerCase())?.get(k.toLowerCase());
  for(const x of SLOT_REMOVALS)assert.equal(get(x.section,x.key),x.original,`Unexpected stock slot ${x.section}.${x.key}`);
  for(const key of ['Secondary','EliteSecondary'])assert.equal(get('MTNK',key),undefined,`Unexpected MTNK ${key}; do not invent or silently expand slot scope`);
  const preserved=[['E1','Deployer','yes'],['E1','DeployFire','yes'],['E1','Locomotor','{4A582744-9839-11d1-B709-00A024DDAFD1}'],['MTNK','Locomotor','{4A582741-9839-11d1-B709-00A024DDAFD1}'],['FV','Weapon2','RepairBullet'],['FV','EliteWeapon2','RepairBullet'],['ENGINEER','IFVMode','1'],['RepairBullet','Damage','-50'],['RepairBullet','Warhead','Mechanical'],['CMIN','Primary','none'],['CMIN','Harvester','yes'],['GAREFN','FreeUnit','CMIN']];
  for(const [s,k,v] of preserved)assert.equal(get(s,k),v,`Unexpected preserved stock field ${s}.${k}`);
  return {removedSlots:SLOT_REMOVALS.map(x=>({...x,candidate:'none'})),preservedFields:preserved.map(([section,key,value])=>({section,key,value})),mtnkAbsentSlots:['Secondary','EliteSecondary']};
}
export function deriveUnarmedPair(source,rules){
  const stock=inspectStockSlots(rules),sections=parseMap(source);
  const required=['basic','waypoints','units','infantry','houses','americans','terrain','structures','isomappack5','overlaypack','overlaydatapack','triggers','events','actions','tags'];
  for(const n of required)assert(sections.has(n),`Missing baseline section ${n}`);
  const allowed=new Set(['SpecialFlags','Ranking','Basic','Lighting','Preview','PreviewPack','Map','Waypoints','IsoMapPack5','Terrain','Units','Structures','OverlayPack','OverlayDataPack','Smudge','AITriggerTypesEnable','Triggers','Events','Actions','Tags','Digest','Houses','Americans','Neutral','Special','Infantry'].map(x=>x.toLowerCase()));
  for(const n of sections.keys())assert(allowed.has(n),`Unexpected baseline override/section ${n}`);
  assert.equal(sections.get('basic').entries.get('player')?.value,'Americans');assert.equal(sections.get('basic').entries.get('multiplayeronly')?.value,'0');
  assert.equal(sections.get('waypoints').entries.get('0')?.value,'80135','Requires verified M0 spawn');
  assert.deepEqual([...sections.get('houses').entries.values()].map(e=>e.value),['Americans','Neutral','Special'],'Unexpected houses');
  assert.equal(sections.get('americans').entries.get('playercontrol')?.value,'yes');
  const expected=[{section:'Units',value:'Americans,AMCV,256,135,80,64,Guard,None,0,-1,0,-1,1,0'},...PROBES.map(p=>({section:p.section,value:p.section==='Units'?`Americans,${p.type},${p.strength},${p.x},${p.y},64,Guard,None,0,-1,0,-1,1,0`:`Americans,${p.type},${p.strength},${p.x},${p.y},0,Guard,64,None,0,-1,0,0,0`}))];
  for(const name of ['Units','Infantry']){const actual=[...sections.get(name.toLowerCase()).entries.values()].map(e=>e.value);for(const v of actual)assert(['Neutral','Americans'].includes(v.split(',')[0]),'Unexpected object owner');assert.deepEqual(actual.filter(v=>v.startsWith('Americans,')).sort(),expected.filter(e=>e.section===name).map(e=>e.value).sort(),'Probe layout changed');}
  const eol=source.includes(Buffer.from('\r\n'))?'\r\n':'\n';assert(source[source.length-1]===10,'Baseline must end with newline');
  const append=['E1','MTNK'].map(section=>`[${section}]${eol}`+SLOT_REMOVALS.filter(x=>x.section===section).map(x=>`${x.key}=none${eol}`).join('')+eol).join('');
  const baseline=Buffer.from(source),candidate=Buffer.concat([baseline,Buffer.from(append,'ascii')]);assert(candidate.length-source.length<=256,'Authored diff exceeds byte budget');
  const after=parseMap(candidate),diff=keyDiff(baseline,candidate);assert.deepEqual(diff,SLOT_REMOVALS.map(x=>({section:x.section,key:x.key,before:null,after:'none'})));
  for(const [n,s] of sections)assert.deepEqual(after.get(n).bytes,s.bytes,`Unexpected changed baseline section ${n}`);
  return {baseline,candidate,manifest:{schemaVersion:1,scope:'M3 E1/MTNK NONE weapon-slot probe; not zero damage, not complete peace, not an engine acceptance result',source:{bytes:source.length,sha256:sha256(source)},rules:{bytes:rules.length,sha256:sha256(rules)},...stock,probes:PROBES,byteDelta:candidate.length-baseline.length,pairDiff:diff,preservedSections:[...sections].map(([name,s])=>({section:name,bytes:s.bytes.length,sha256:s.sha256})),outputs:Object.fromEntries(Object.entries({baseline,candidate}).map(([name,b])=>[name,{name:'ALL01T.MAP',bytes:b.length,sha256:sha256(b)}])),failureRule:'If native GI D deployment/undeployment fails or candidate crashes, falsify and stop NONE; never repair through runtime or a hidden weapon replacement',digestNotice:'Inherited stale Digest is not integrity evidence. Whole-file SHA-256 defines each authored input.'}};
}
export async function createUnarmedPair({sourcePath,rulesPath,out,expectedSourceSha256,expectedRulesSha256,expectedSourceBytes,expectedRulesBytes}){
  sourcePath=resolve(sourcePath);rulesPath=resolve(rulesPath);out=resolve(out);
  const paths=[{path:sourcePath,sha256:expectedSourceSha256,bytes:expectedSourceBytes},{path:rulesPath,sha256:expectedRulesSha256,bytes:expectedRulesBytes}];
  assert.equal(await realpath(dirname(out)),dirname(out),'Redirected output parent');
  for(const root of [workspace,dirname(sourcePath),dirname(rulesPath)]){const r=relative(root,out);assert(r==='..'||r.startsWith('../')||isAbsolute(r),'Output must be external and separate');}
  const inputs=[];for(const p of paths){assert(/^[a-f0-9]{64}$/.test(p.sha256),'Expected SHA required');assert(Number.isSafeInteger(p.bytes)&&p.bytes>0&&p.bytes<=4*1024*1024,'Expected byte budget');assert.equal(await realpath(p.path),p.path,'Redirected input');const stat=await lstat(p.path);assert(stat.isFile()&&!stat.isSymbolicLink());const bytes=await readFile(p.path);assert.equal(bytes.length,p.bytes,'Input size mismatch');assert.equal(sha256(bytes),p.sha256,'Input SHA mismatch');inputs.push({stat,bytes});}
  const result=deriveUnarmedPair(inputs[0].bytes,inputs[1].bytes);await mkdir(out,{mode:0o700});
  for(const k of ['baseline','candidate']){await mkdir(join(out,k),{mode:0o700});await writeFile(join(out,k,'ALL01T.MAP'),result[k],{flag:'wx',mode:0o600});}
  for(let i=0;i<paths.length;i++){const p=paths[i],stat=await lstat(p.path);assert.equal(sha256(await readFile(p.path)),p.sha256,'Input changed');for(const k of ['size','ino','dev','mtimeMs','ctimeMs'])assert.equal(stat[k],inputs[i].stat[k]);}
  Object.assign(result.manifest,{sourcePath,rulesPath,inputsUnchanged:true,toolSha256:sha256(await readFile(fileURLToPath(import.meta.url)))});await writeFile(join(out,'map-manifest.json'),JSON.stringify(result.manifest,null,2)+'\n',{flag:'wx',mode:0o600});return result.manifest;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const a=process.argv.slice(2),o={};for(let i=0;i<a.length;i++){const k=a[i];assert(['--source','--rules','--out','--source-sha256','--rules-sha256','--source-bytes','--rules-bytes'].includes(k),'Unknown argument');assert(!(k in o),'Duplicate argument');assert(a[i+1]&&!a[i+1].startsWith('--'),'Missing argument');o[k]=a[++i];}console.log(JSON.stringify(await createUnarmedPair({sourcePath:o['--source'],rulesPath:o['--rules'],out:o['--out'],expectedSourceSha256:o['--source-sha256'],expectedRulesSha256:o['--rules-sha256'],expectedSourceBytes:Number(o['--source-bytes']),expectedRulesBytes:Number(o['--rules-bytes'])}),null,2));}
