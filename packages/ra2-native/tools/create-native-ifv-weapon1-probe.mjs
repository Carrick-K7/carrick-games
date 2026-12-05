// SPDX-License-Identifier: GPL-3.0-or-later
// M4c data-only repair isolation. Restores normal-mode weapon references; NOT a peaceful candidate.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname,join,relative,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseMap,sha256} from './create-single-house-scenario.mjs';
import {keyDiff} from './create-peace-weapon-probe.mjs';
import {stockSection} from './create-native-ifv-probe.mjs';
import {deriveIfvIsolation,IFV_BASE_KEYS} from './create-native-ifv-isolation-probe.mjs';
const workspace=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
export const IFV_FIRST_INDEXED_KEYS=Object.freeze(['Weapon1','EliteWeapon1']);
function replaceFvValues(source,changes){
  const fv=parseMap(source).get('fv');assert(fv,'Missing FV section');
  const edits=changes.map(c=>{const e=fv.entries.get(c.key.toLowerCase());assert(e,`Missing ${c.key}`);assert.equal(e.value,c.before,`Unexpected ${c.key} input`);const raw=source.subarray(e.start,e.end).toString('ascii'),match=/^([^=]+=[\t ]*)([A-Za-z0-9_]+)([\t ]*(?:\r?\n)?)$/.exec(raw);assert(match&&match[2]===c.before,'Noncanonical FV value line');return {start:e.start,end:e.end,bytes:Buffer.from(match[1]+c.after+match[3],'ascii')};}).sort((a,b)=>b.start-a.start);
  let bytes=Buffer.from(source);for(const e of edits)bytes=Buffer.concat([bytes.subarray(0,e.start),e.bytes,bytes.subarray(e.end)]);return bytes;
}
export function deriveIfvWeapon1Probe(source,rules){
  const stock=stockSection(rules,'FV');
  const base=IFV_BASE_KEYS.map(key=>({section:'FV',key,before:stock.get(key.toLowerCase())?.value,after:'none'}));
  assert.deepEqual(base.map(x=>x.before),['HoverMissile','HoverMissileE'],'Reviewed base P/EP must remain stock');
  // Pure in-memory validation only: reconstruct the prior control, then demand that
  // the existing M4b validator produces byte-for-byte exactly this input. No prior file is written.
  const priorControl=replaceFvValues(source,base),parent=deriveIfvIsolation(priorControl,rules);
  assert.deepEqual(parent.candidate,source,'Input must be the exact M4b shape with only base P/EP restored');
  const changes=IFV_FIRST_INDEXED_KEYS.map(key=>({section:'FV',key,before:'none',after:stock.get(key.toLowerCase())?.value}));
  assert.deepEqual(changes.map(x=>x.after),['HoverMissile','HoverMissileE'],'Reviewed original Weapon1 pair required');
  const candidate=replaceFvValues(source,changes),control=Buffer.from(source),diff=keyDiff(source,candidate);
  assert.deepEqual(diff,changes,'Only W1/EW1 restoration is authorized');assert.equal(candidate.length-source.length,17,'Unexpected two-slot byte delta');
  const before=parseMap(source),after=parseMap(candidate);assert.deepEqual([...after.keys()],[...before.keys()]);
  for(const [name,s]of before)if(name!=='fv')assert.deepEqual(after.get(name).bytes,s.bytes,`Changed preserved section ${name}`);
  for(const row of base)assert.equal(after.get('fv').entries.get(row.key.toLowerCase()).value,row.before,'Base P/EP changed');
  const none=parent.manifest.indexedNoneSlots.filter(x=>!IFV_FIRST_INDEXED_KEYS.includes(x.key));assert.equal(none.length,22);
  for(const x of none)assert.equal(after.get('fv').entries.get(x.key.toLowerCase()).value,'none',`Remaining indexed slot changed: ${x.key}`);
  assert.equal(after.get('fv').entries.size,26,'No added mode/count/repair/death/other flag');
  return {control,candidate,manifest:{schemaVersion:1,scope:'M4c preparation only: restore first indexed weapon pair to isolate Engineer repair behavior; normal-mode guns are referenced again, NOT a peaceful candidate',source:{role:'M4b P/EP retained and 24 indexed NONE; NOT stock baseline',bytes:source.length,sha256:sha256(source)},rules:{bytes:rules.length,sha256:sha256(rules)},exactDiff:diff,byteDelta:candidate.length-source.length,retainedBaseWeaponReferences:base.map(x=>({section:'FV',key:x.key,value:x.before})),restoredIndexedWeaponReferences:changes,indexedNoneSlots:none,indexedNoneCount:22,totalFvMapEntries:26,preservedFields:parent.manifest.preservedFields,registrations:parent.manifest.registrations,deathRisk:parent.manifest.deathRisk,probes:parent.manifest.probes,preservedSections:[...before].filter(([n])=>n!=='fv').map(([section,s])=>({section,sha256:s.sha256})),outputs:Object.fromEntries(Object.entries({control,candidate}).map(([name,b])=>[name,{name:'ALL01T.MAP',bytes:b.length,sha256:sha256(b)}])),vmStarted:false,notPeacefulCandidate:true,normalModeWeaponReferencesRestored:true,claimsNotEstablished:['Actual repair after W1/EW1 restoration','Actual empty or other passenger firing behavior','Cold Save/Load behavior'],approvalRequired:'New map-bound approval before any VM; previous M4b candidate SHA cannot authorize this input',noScannerDamageZeroCountsOrModeEdits:true,digestNotice:'Inherited Digest remains stale; new whole-file SHA is the authored input identity'}};
}
export async function createIfvWeapon1Probe({sourcePath,rulesPath,out,expectedSourceSha256,expectedRulesSha256,expectedSourceBytes,expectedRulesBytes}){
  sourcePath=resolve(sourcePath);rulesPath=resolve(rulesPath);out=resolve(out);assert.equal(await realpath(dirname(out)),dirname(out),'Redirected output parent');
  for(const root of [workspace,dirname(sourcePath),dirname(rulesPath)]){const r=relative(root,out);assert(r==='..'||r.startsWith('../')||isAbsolute(r),'Output must be external and separate from inputs');}
  const specs=[{path:sourcePath,sha256:expectedSourceSha256,bytes:expectedSourceBytes},{path:rulesPath,sha256:expectedRulesSha256,bytes:expectedRulesBytes}],inputs=[];
  for(const s of specs){assert(/^[a-f0-9]{64}$/.test(s.sha256),'Input SHA required');assert(Number.isSafeInteger(s.bytes)&&s.bytes>0&&s.bytes<=4*1024*1024,'Input size budget');assert.equal(await realpath(s.path),s.path,'Redirected input');const stat=await lstat(s.path);assert(stat.isFile()&&!stat.isSymbolicLink(),'Regular input required');assert.equal(stat.size,s.bytes,'Input size');const bytes=await readFile(s.path);assert.equal(sha256(bytes),s.sha256,'Input SHA');inputs.push({stat,bytes});}
  const result=deriveIfvWeapon1Probe(inputs[0].bytes,inputs[1].bytes);await mkdir(out,{mode:0o700});
  for(const name of ['control','candidate']){await mkdir(join(out,name),{mode:0o700});await writeFile(join(out,name,'ALL01T.MAP'),result[name],{flag:'wx',mode:0o600});}
  for(let i=0;i<specs.length;i++){const stat=await lstat(specs[i].path);assert.equal(sha256(await readFile(specs[i].path)),specs[i].sha256,'Input changed');for(const k of ['size','ino','dev','mtimeMs','ctimeMs'])assert.equal(stat[k],inputs[i].stat[k],`Input ${k} changed`);}
  Object.assign(result.manifest,{sourcePath,rulesPath,outputDirectory:out,inputsUnchanged:true,toolSha256:sha256(await readFile(fileURLToPath(import.meta.url))),parentGeneratorSha256:sha256(await readFile(new URL('./create-native-ifv-isolation-probe.mjs',import.meta.url)))});
  await writeFile(join(out,'map-manifest.json'),JSON.stringify(result.manifest,null,2)+'\n',{flag:'wx',mode:0o600});return result.manifest;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const args=process.argv.slice(2),o={};for(let i=0;i<args.length;i++){const key=args[i];assert(['--source','--rules','--out','--source-sha256','--rules-sha256','--source-bytes','--rules-bytes'].includes(key),'Unknown argument');assert(!(key in o),'Duplicate argument');assert(args[i+1]&&!args[i+1].startsWith('--'),'Missing argument');o[key]=args[++i];}console.log(JSON.stringify(await createIfvWeapon1Probe({sourcePath:o['--source'],rulesPath:o['--rules'],out:o['--out'],expectedSourceSha256:o['--source-sha256'],expectedRulesSha256:o['--rules-sha256'],expectedSourceBytes:Number(o['--source-bytes']),expectedRulesBytes:Number(o['--rules-bytes'])}),null,2));}
