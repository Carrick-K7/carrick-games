// SPDX-License-Identifier: GPL-3.0-or-later
// M4b data-only isolation: restore only FV base P/EP, retaining 24 indexed NONE slots.
// This retains stock weapon references and is NOT proof of a peaceful or working IFV.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname,join,relative,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseMap,sha256} from './create-single-house-scenario.mjs';
import {keyDiff} from './create-peace-weapon-probe.mjs';
import {IFV_REMOVALS,IFV_PROBES,auditIfvRules,stockSection} from './create-native-ifv-probe.mjs';
const workspace=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
export const IFV_BASE_KEYS=Object.freeze(['Primary','ElitePrimary']);
const unitRow=p=>`Americans,${p.type},${p.strength},${p.x},${p.y},64,Guard,None,0,-1,0,-1,1,0`;
const infantryRow=p=>`Americans,${p.type},${p.strength},${p.x},${p.y},0,Guard,64,None,0,-1,0,0,0`;
export function deriveIfvIsolation(source,rules){
  const stock=auditIfvRules(rules),fvRules=stockSection(rules,'FV'),sections=parseMap(source);
  const required=name=>{const value=sections.get(name.toLowerCase());assert(value,`Missing original M4 section ${name}`);return value;};
  const allowed=new Set(['SpecialFlags','Ranking','Basic','Lighting','Preview','PreviewPack','Map','Waypoints','IsoMapPack5','Terrain','Units','Structures','OverlayPack','OverlayDataPack','Smudge','AITriggerTypesEnable','Triggers','Events','Actions','Tags','Digest','Houses','Americans','Neutral','Special','Infantry','FV'].map(s=>s.toLowerCase()));
  for(const name of sections.keys())assert(allowed.has(name),`Unreviewed M4 section ${name}`);
  for(const name of ['Terrain','IsoMapPack5','Structures','OverlayPack','OverlayDataPack','Triggers','Events','Actions','Tags'])required(name);
  assert.equal(required('Basic').entries.get('player')?.value,'Americans');
  assert.equal(required('Basic').entries.get('multiplayeronly')?.value,'0');
  assert.equal(required('Waypoints').entries.get('0')?.value,'80135');
  assert.deepEqual([...required('Houses').entries.values()].map(e=>e.value),['Americans','Neutral','Special']);
  const units=[...required('Units').entries.values()].map(e=>e.value);
  assert(units.every(v=>v.split(',').length===14),'Invalid M4 unit field count');
  assert.deepEqual(units.filter(v=>!v.startsWith('Neutral,')),['Americans,AMCV,256,135,80,64,Guard,None,0,-1,0,-1,1,0',...IFV_PROBES.filter(p=>p.section==='Units').map(unitRow)],'M4 seven-object layout changed');
  assert.deepEqual([...required('Infantry').entries.values()].map(e=>e.value),IFV_PROBES.filter(p=>p.section==='Infantry').map(infantryRow),'M4 passengers/layout changed');
  const fv=required('FV');assert.equal(fv.entries.size,26,'Requires exactly original 26-slot NONE control');
  assert.deepEqual(new Set(fv.entries.keys()),new Set(IFV_REMOVALS.map(x=>x.key.toLowerCase())),'Unreviewed FV keys');
  for(const entry of fv.entries.values())assert.equal(entry.value,'none',`Control slot must remain NONE: ${entry.key}`);
  const restored=IFV_BASE_KEYS.map(key=>({section:'FV',key,before:'none',after:fvRules.get(key.toLowerCase()).value}));
  assert.deepEqual(restored.map(x=>x.after),['HoverMissile','HoverMissileE'],'Original base slots differ from reviewed rules');
  const edits=restored.map(change=>{const e=fv.entries.get(change.key.toLowerCase()),raw=source.subarray(e.start,e.end).toString('ascii');const match=/^([^=]+=[\t ]*)none([\t ]*(?:\r?\n)?)$/.exec(raw);assert(match,'Noncanonical control slot line');return {start:e.start,end:e.end,bytes:Buffer.from(match[1]+change.after+match[2],'ascii')};}).sort((a,b)=>b.start-a.start);
  let candidate=Buffer.from(source);for(const edit of edits)candidate=Buffer.concat([candidate.subarray(0,edit.start),edit.bytes,candidate.subarray(edit.end)]);
  const diff=keyDiff(source,candidate);assert.deepEqual(diff,restored,'Only base P/EP restoration is authorized');
  assert.equal(candidate.length-source.length,17,'Unexpected isolation byte delta');
  const after=parseMap(candidate);assert.deepEqual([...after.keys()],[...sections.keys()]);
  for(const [name,s]of sections)if(name!=='fv')assert.deepEqual(after.get(name).bytes,s.bytes,`Changed preserved section ${name}`);
  const indexed=IFV_REMOVALS.filter(x=>!IFV_BASE_KEYS.includes(x.key));assert.equal(indexed.length,24);
  for(const slot of indexed)assert.equal(after.get('fv').entries.get(slot.key.toLowerCase()).value,'none',`Indexed slot changed: ${slot.key}`);
  assert.equal(after.get('fv').entries.size,26,'No new flags, tools, count or death-weapon override permitted');
  const control=Buffer.from(source);
  return {control,candidate,manifest:{schemaVersion:1,scope:'M4b preparation only: isolate stock base Primary/ElitePrimary while 24 indexed attacking slots stay NONE; not validated as peaceful or repair-capable',source:{role:'falsified M4 26-slot NONE candidate, NOT original-stock baseline',bytes:source.length,sha256:sha256(source)},rules:{bytes:rules.length,sha256:sha256(rules)},exactDiff:diff,byteDelta:candidate.length-source.length,restoredBaseWeaponReferences:restored,indexedNoneSlots:indexed.map(x=>({section:'FV',key:x.key,value:'none'})),indexedNoneCount:24,totalFvMapEntries:26,preservedFields:stock.preservedFields,registrations:stock.registrations,deathRisk:stock.deathRisk,probes:IFV_PROBES,preservedSections:[...sections].filter(([n])=>n!=='fv').map(([section,s])=>({section,sha256:s.sha256})),outputs:Object.fromEntries(Object.entries({control,candidate}).map(([name,b])=>[name,{name:'ALL01T.MAP',bytes:b.length,sha256:sha256(b)}])),vmStarted:false,claimsNotEstablished:['Repair behavior after restoring P/EP','Empty/GI actual non-firing','Full absence of offensive references: base HoverMissile/HoverMissileE are explicitly retained','Cold Save/Load utility'],approvalRequired:'Separate source-bound approval for new map SHA; prior M4 candidate digest does not authorize this input',noOtherWeaponOrFlagChanges:true,noDamageZeroOrVirtualScannerAdded:true,digestNotice:'Inherited Digest remains stale; whole-file SHA is the authored input identity'}};
}
export async function createIfvIsolation({sourcePath,rulesPath,out,expectedSourceSha256,expectedRulesSha256,expectedSourceBytes,expectedRulesBytes}){
  sourcePath=resolve(sourcePath);rulesPath=resolve(rulesPath);out=resolve(out);assert.equal(await realpath(dirname(out)),dirname(out),'Redirected output parent');
  for(const root of [workspace,dirname(sourcePath),dirname(rulesPath)]){const r=relative(root,out);assert(r==='..'||r.startsWith('../')||isAbsolute(r),'Output must be external and separate from inputs');}
  const specs=[{path:sourcePath,sha256:expectedSourceSha256,bytes:expectedSourceBytes},{path:rulesPath,sha256:expectedRulesSha256,bytes:expectedRulesBytes}],inputs=[];
  for(const spec of specs){assert(/^[a-f0-9]{64}$/.test(spec.sha256),'Input SHA required');assert(Number.isSafeInteger(spec.bytes)&&spec.bytes>0&&spec.bytes<=4*1024*1024,'Input size budget');assert.equal(await realpath(spec.path),spec.path,'Redirected input');const stat=await lstat(spec.path);assert(stat.isFile()&&!stat.isSymbolicLink(),'Regular input required');assert.equal(stat.size,spec.bytes,'Input size');const bytes=await readFile(spec.path);assert.equal(sha256(bytes),spec.sha256,'Input SHA');inputs.push({stat,bytes});}
  const result=deriveIfvIsolation(inputs[0].bytes,inputs[1].bytes);await mkdir(out,{mode:0o700});
  for(const name of ['control','candidate']){await mkdir(join(out,name),{mode:0o700});await writeFile(join(out,name,'ALL01T.MAP'),result[name],{flag:'wx',mode:0o600});}
  for(let i=0;i<specs.length;i++){const stat=await lstat(specs[i].path);assert.equal(sha256(await readFile(specs[i].path)),specs[i].sha256,'Input changed');for(const key of ['size','ino','dev','mtimeMs','ctimeMs'])assert.equal(stat[key],inputs[i].stat[key],`Input ${key} changed`);}
  Object.assign(result.manifest,{sourcePath,rulesPath,outputDirectory:out,inputsUnchanged:true,toolSha256:sha256(await readFile(fileURLToPath(import.meta.url))),sourceGeneratorSha256:sha256(await readFile(new URL('./create-native-ifv-probe.mjs',import.meta.url)))});
  await writeFile(join(out,'map-manifest.json'),JSON.stringify(result.manifest,null,2)+'\n',{flag:'wx',mode:0o600});return result.manifest;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const args=process.argv.slice(2),o={};for(let i=0;i<args.length;i++){const key=args[i];assert(['--source','--rules','--out','--source-sha256','--rules-sha256','--source-bytes','--rules-bytes'].includes(key),'Unknown argument');assert(!(key in o),'Duplicate argument');assert(args[i+1]&&!args[i+1].startsWith('--'),'Missing argument');o[key]=args[++i];}console.log(JSON.stringify(await createIfvIsolation({sourcePath:o['--source'],rulesPath:o['--rules'],out:o['--out'],expectedSourceSha256:o['--source-sha256'],expectedRulesSha256:o['--rules-sha256'],expectedSourceBytes:Number(o['--source-bytes']),expectedRulesBytes:Number(o['--rules-bytes'])}),null,2));}
