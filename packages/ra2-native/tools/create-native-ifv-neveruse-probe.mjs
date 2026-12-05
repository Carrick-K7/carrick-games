// SPDX-License-Identifier: GPL-3.0-or-later
// Two-role private missile NeverUse diagnostic. No VM, HP edits or peace claim.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname,join,relative,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseMap,sha256} from './create-single-house-scenario.mjs';
import {keyDiff} from './create-peace-weapon-probe.mjs';
import {auditIfvRules,stockSection} from './create-native-ifv-probe.mjs';
export const NEVERUSE_VARIANTS=Object.freeze(['stock-control','candidate']);
export const NEVERUSE_SCOPE='ifv-missile-neveruse-target-probe';
export const NEVERUSE_COVERAGE='empty-target-repair-only';
const workspace=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
const unitRows=['Americans,AMCV,256,135,80,64,Guard,None,0,-1,0,-1,1,0','Americans,FV,256,133,84,64,Guard,None,0,-1,0,-1,1,0','Americans,CAR,256,131,82,64,Guard,None,0,-1,0,-1,1,0','Americans,CAR,256,135,82,64,Guard,None,0,-1,0,-1,1,0','Americans,MTNK,128,135,85,64,Guard,None,0,-1,0,-1,1,0'];
const infantryRows=['Americans,E1,256,132,84,0,Guard,64,None,0,-1,0,0,0','Americans,ENGINEER,256,134,84,0,Guard,64,None,0,-1,0,0,0'];
export function deriveIfvNeverUseProbe(source,rules){
  const audit=auditIfvRules(rules),p=parseMap(source),required=n=>{const s=p.get(n.toLowerCase());assert(s,`Missing ${n}`);return s;};
  const allowed='SpecialFlags Ranking Basic Lighting Preview PreviewPack Map Waypoints IsoMapPack5 Terrain Units Structures OverlayPack OverlayDataPack Smudge AITriggerTypesEnable Triggers Events Actions Tags Digest Houses Americans Neutral Special Infantry CAR'.toLowerCase().split(' ');
  for(const n of p.keys())assert(allowed.includes(n),`Unexpected stock override ${n}`);
  for(const n of ['IsoMapPack5','Terrain','Structures','OverlayPack','OverlayDataPack','Actions','Events','Triggers','Tags'])required(n);
  assert.equal(required('Basic').entries.get('player')?.value,'Americans');
  assert.equal(required('Basic').entries.get('multiplayeronly')?.value,'0');
  assert.equal(required('Waypoints').entries.get('0')?.value,'80135');
  assert.deepEqual([...required('Houses').entries.values()].map(e=>e.value),['Americans','Neutral','Special']);
  assert.equal(required('Americans').entries.get('playercontrol')?.value,'yes');
  const objects=['Units','Infantry','Structures'].flatMap(n=>[...required(n).entries.values()].map(e=>({section:n,value:e.value,fields:e.value.split(',')})));
  assert(!objects.some(o=>o.fields[1]?.toUpperCase()==='CAOUTP'),'CAOUTP shares HoverMissile and must be absent');
  const units=objects.filter(o=>o.section==='Units');
  assert.deepEqual(units.filter(o=>o.fields[0]!=='Neutral').map(o=>o.value),unitRows,'Exact seven-object sensitive layout required');
  assert.deepEqual(objects.filter(o=>o.section==='Infantry').map(o=>o.value),infantryRows);
  assert(objects.filter(o=>o.section==='Structures').every(o=>o.fields[0]==='Neutral'),'No added friendly structures');
  assert.equal(units.filter(o=>o.fields[1]==='CAR').length,2,'Only the two approved CAR sentinels');
  assert.deepEqual([...required('CAR').entries.values()].map(e=>[e.key,e.value]),[['Strength','1'],['Armor','none']]);
  for(const e of required('AITriggerTypesEnable').entries.values())assert.equal(e.value.toLowerCase(),'no','Autonomous AI trigger enabled');
  for(const e of required('Events').entries.values())assert.equal(e.value,'1,8,0,0','Non-ambient event');
  for(const e of required('Actions').entries.values()){const a=e.value.split(','),n=Number(a[0]);assert(Number.isSafeInteger(n)&&n>0&&n<=64&&a.length===1+8*n);for(let i=1;i<a.length;i+=8){assert.equal(a[i],'99');assert.equal(a[i+1],'7');}}
  const weapons={};
  for(const [name,damage,burst] of [['HoverMissile','25','2'],['HoverMissileE','80','4']]){
    const w=stockSection(rules,name),expected={Damage:damage,ROF:'50',Range:'6',Burst:burst,Projectile:'AAHeatSeeker2',Speed:'40',Warhead:'HE',Report:'SeawolfAttack',MinimumRange:'1'};
    assert.equal(w.size,Object.keys(expected).length,'Unexpected original weapon fields, including NeverUse');
    for(const[k,v]of Object.entries(expected))assert.equal(w.get(k.toLowerCase())?.value,v,`Changed ${name}.${k}`);
    weapons[name]=Object.fromEntries([...w.values()].map(e=>[e.key,e.value]));
  }
  assert.equal(stockSection(rules,'CAOUTP').get('primary')?.value,'HoverMissile');
  const references=[];let section='';
  for(const raw of rules.toString('latin1').split(/\r?\n/)){const line=raw.split(';',1)[0].trim(),header=/^\[([^\]]+)\]$/.exec(line);if(header)section=header[1];else{const entry=/^([^=]+)=(HoverMissileE?)$/i.exec(line);if(entry)references.push({section,key:entry[1].trim(),weapon:entry[2]});}}
  const expectedRefs=[['FV','Primary','HoverMissile'],['FV','Weapon1','HoverMissile'],['FV','EliteWeapon1','HoverMissileE'],['FV','ElitePrimary','HoverMissileE'],['CAOUTP','Primary','HoverMissile']];
  assert.deepEqual(references.map(r=>[r.section,r.key,r.weapon]).sort(),expectedRefs.sort(),'Weapon sharing changed');
  const nl=source.includes(Buffer.from('\r\n'))?'\r\n':'\n';assert.equal(source.at(-1),10,'Source must end with newline');
  const candidate=Buffer.concat([source,Buffer.from(`[HoverMissile]${nl}NeverUse=yes${nl}${nl}[HoverMissileE]${nl}NeverUse=yes${nl}${nl}`)]);
  const exactDiff=keyDiff(source,candidate);assert.deepEqual(exactDiff,['HoverMissile','HoverMissileE'].map(section=>({section,key:'NeverUse',before:null,after:'yes'})));
  const after=parseMap(candidate);for(const[n,s]of p)assert.deepEqual(after.get(n).bytes,s.bytes,`Changed original section ${n}`);
  const describe=b=>({bytes:b.length,sha256:sha256(b)}),outputs={'stock-control':Buffer.from(source),candidate};
  return {outputs,manifest:{schemaVersion:1,scope:NEVERUSE_SCOPE,coverage:NEVERUSE_COVERAGE,roles:NEVERUSE_VARIANTS,maxRuns:2,source:describe(source),rules:describe(rules),exactDiff,unchangedPrefixBytes:source.length,appendedBytes:candidate.length-source.length,stockBytesUnchanged:true,originalWeapons:weapons,sharedReferences:references,CAOUTPAbsent:true,globalWeaponChangeNotFvExclusive:true,commonFixture:{playerObjects:7,units:unitRows,infantry:infantryRows,CAR:{Strength:'1',Armor:'none'},patientUnchanged:unitRows.at(-1)},preservedFv:Object.fromEntries([...stockSection(rules,'FV').values()].map(e=>[e.key,e.value])),preservedFields:audit.preservedFields,deathRisk:audit.deathRisk,preservedSections:[...p].map(([section,s])=>({section,sha256:s.sha256})),outputs:Object.fromEntries(Object.entries(outputs).map(([name,b])=>[name,{name:'ALL01T.MAP',...describe(b)}])),vmStarted:false,notAFullPeaceAcceptance:true,untested:['GI and other passengers','Elite behavior','DeathWeapon/debris','ground firing','autonomous enemy acquisition','Cold/Save'],interpretation:'Stock lethal missile positive then bounded empty-FV manual Ctrl-target test; firing/death falsifies suppression, survival only supports the reviewed finite window. No Scanner one-damage calibration.'}};
}
export async function createIfvNeverUseProbe({sourcePath,rulesPath,out,expectedSourceSha256,expectedRulesSha256,expectedSourceBytes,expectedRulesBytes}){
  sourcePath=resolve(sourcePath);rulesPath=resolve(rulesPath);out=resolve(out);assert.equal(await realpath(dirname(out)),dirname(out),'Redirected output parent');
  for(const root of [workspace,dirname(sourcePath),dirname(rulesPath)]){const r=relative(root,out);assert(r==='..'||r.startsWith('../')||isAbsolute(r),'Output must be external and separate');}
  const specs=[{path:sourcePath,sha256:expectedSourceSha256,bytes:expectedSourceBytes},{path:rulesPath,sha256:expectedRulesSha256,bytes:expectedRulesBytes}],inputs=[];
  for(const s of specs){assert(/^[a-f0-9]{64}$/.test(s.sha256));assert(Number.isSafeInteger(s.bytes)&&s.bytes>0&&s.bytes<=4*1024*1024);assert.equal(await realpath(s.path),s.path,'Redirected input');const stat=await lstat(s.path);assert(stat.isFile()&&!stat.isSymbolicLink());const bytes=await readFile(s.path);assert.equal(bytes.length,s.bytes,'Input size');assert.equal(sha256(bytes),s.sha256,'Input SHA');inputs.push({stat,bytes});}
  const result=deriveIfvNeverUseProbe(inputs[0].bytes,inputs[1].bytes);await mkdir(out,{mode:0o700});
  for(const[name,b]of Object.entries(result.outputs)){await mkdir(join(out,name),{mode:0o700});await writeFile(join(out,name,'ALL01T.MAP'),b,{flag:'wx',mode:0o600});}
  for(let i=0;i<specs.length;i++){const s=specs[i],stat=await lstat(s.path);assert.equal(sha256(await readFile(s.path)),s.sha256);for(const k of ['size','ino','dev','mtimeMs','ctimeMs'])assert.equal(stat[k],inputs[i].stat[k]);}
  Object.assign(result.manifest,{sourcePath,rulesPath,outputDirectory:out,inputsUnchanged:true,toolSha256:sha256(await readFile(fileURLToPath(import.meta.url)))});
  await writeFile(join(out,'map-manifest.json'),JSON.stringify(result.manifest,null,2)+'\n',{flag:'wx',mode:0o600});return result.manifest;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const args=process.argv.slice(2),o={};for(let i=0;i<args.length;i++){const k=args[i];assert(['--source','--rules','--out','--source-sha256','--rules-sha256','--source-bytes','--rules-bytes'].includes(k));assert(!(k in o));assert(args[i+1]&&!args[i+1].startsWith('--'));o[k]=args[++i];}console.log(JSON.stringify(await createIfvNeverUseProbe({sourcePath:o['--source'],rulesPath:o['--rules'],out:o['--out'],expectedSourceSha256:o['--source-sha256'],expectedRulesSha256:o['--rules-sha256'],expectedSourceBytes:Number(o['--source-bytes']),expectedRulesBytes:Number(o['--rules-bytes'])}),null,2));}
