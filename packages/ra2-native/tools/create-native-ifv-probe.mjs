// SPDX-License-Identifier: GPL-3.0-or-later
// Private M4 IFV-slot probe. Authored rules deltas and placements only; no EA payloads embedded.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname,join,relative,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseMap,sha256} from './create-single-house-scenario.mjs';
import {keyDiff} from './create-peace-weapon-probe.mjs';
const workspace=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
export const IFV_WEAPONS=Object.freeze(['HoverMissile','RepairBullet','CRM60','CRFlakGuyGun','CRMP5','AWPE','CRElectricBolt','CRNuke','CRMindControl','CRRadBeamWeapon','CRNeutronRifle','CRTerrorBomb','CowShot']);
export const IFV_MODES=Object.freeze(['Normal','Repair','MachineGun','Flak','Pistol','Sniper','Shock','Explode','BrainBlast','RadCannon','Chrono','TerroristExplode','Cow']);
export const IFV_TURRETS=Object.freeze([0,2,1,1,1,1,3,3,3,3,3,3,3]);
export const IFV_REMOVALS=Object.freeze([{key:'Primary',original:'HoverMissile'},{key:'ElitePrimary',original:'HoverMissileE'},...IFV_WEAPONS.flatMap((weapon,i)=>i===1?[]:[{key:`Weapon${i+1}`,original:weapon},{key:`EliteWeapon${i+1}`,original:i===0?'HoverMissileE':weapon}])]);
export const IFV_PROBES=Object.freeze([
  {role:'empty-IFV',section:'Units',type:'FV',x:133,y:84,strength:256},
  {role:'empty-mode-target',section:'Units',type:'MTNK',x:131,y:82,strength:256},
  {role:'GI-mode-target',section:'Units',type:'MTNK',x:135,y:82,strength:256},
  {role:'repair-patient',section:'Units',type:'MTNK',x:135,y:85,strength:128},
  {role:'GI-passenger',section:'Infantry',type:'E1',x:132,y:84,strength:256},
  {role:'engineer-passenger',section:'Infantry',type:'ENGINEER',x:134,y:84,strength:256},
]);
export function stockSection(bytes,name){
  assert(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=4*1024*1024&&!bytes.includes(0),'Stock rules budget/encoding');
  let active=false,found=false;const entries=new Map();
  for(const original of bytes.toString('latin1').split(/\r?\n/)){assert(original.length<=16384,'Rules line budget');const line=original.split(';',1)[0].trim(),header=/^\[([A-Za-z0-9_]+)\]$/.exec(line);if(header){active=header[1].toLowerCase()===name.toLowerCase();if(active){assert(!found,'Duplicate stock section');found=true;}}else if(active&&line){const eq=line.indexOf('=');assert(eq>0,'Malformed stock entry');const key=line.slice(0,eq).trim().toLowerCase();assert(!entries.has(key),'Duplicate stock key');entries.set(key,{key:line.slice(0,eq).trim(),value:line.slice(eq+1).trim()});}}
  assert(found,`Missing stock section ${name}`);return entries;
}
export function auditIfvRules(rules){
  const names=['FV','ENGINEER','E1','RepairBullet','VehicleTypes','DeathDummy','HoverMissile','CRM60'],sections=new Map(names.map(n=>[n,stockSection(rules,n)]));
  const get=(s,k)=>sections.get(s)?.get(k.toLowerCase())?.value;
  for(const x of IFV_REMOVALS)assert.equal(get('FV',x.key),x.original,`Unexpected FV slot ${x.key}`);
  const preserved=[['FV','Weapon2','RepairBullet'],['FV','EliteWeapon2','RepairBullet'],['FV','WeaponCount','13'],['FV','TurretCount','4'],['FV','Gunner','yes'],['FV','Passengers','1'],['FV','SizeLimit','1'],['FV','DeployTime','.022'],['FV','DeathWeapon','CRNuke'],['FV','Locomotor','{4A582741-9839-11d1-B709-00A024DDAFD1}'],['FV','MovementZone','Normal'],['FV','EnterTransportSound','IFVTransform'],['FV','LeaveTransportSound','IFVTransform'],['ENGINEER','Primary','DefuseKit'],['ENGINEER','Secondary','VirtualScanner'],['ENGINEER','IFVMode','1'],['E1','IFVMode','2'],['RepairBullet','Damage','-50'],['RepairBullet','Warhead','Mechanical'],['DeathDummy','Primary','DefaultDeathWeapon'],['HoverMissile','Range','6'],['HoverMissile','MinimumRange','1'],['CRM60','Range','6']];
  IFV_MODES.forEach((mode,i)=>{preserved.push(['FV',mode+'TurretWeapon',String(i)],['FV',mode+'TurretIndex',String(IFV_TURRETS[i])]);});
  for(const [s,k,v]of preserved)assert.equal(get(s,k),v,`Unexpected preserved ${s}.${k}`);
  const registered=[...sections.get('VehicleTypes').values()];for(const type of ['FV','DeathDummy'])assert(registered.some(e=>e.value===type),`Missing registered ${type}; do not delete placeholders`);
  assert.equal(get('FV','Secondary'),undefined,'Unexpected FV Secondary');assert.equal(get('FV','EliteSecondary'),undefined,'Unexpected FV EliteSecondary');
  return {removedSlots:IFV_REMOVALS.map(x=>({section:'FV',...x,candidate:'none'})),preservedFields:preserved.map(([section,key,value])=>({section,key,value})),registrations:registered.filter(e=>['FV','DeathDummy'].includes(e.value)),deathRisk:'DeathWeapon=CRNuke remains stock and is an independent death/Ivan-mode risk, NOT resolved by this probe.'};
}
export function deriveIfvPair(source,rules){
  const audit=auditIfvRules(rules),sections=parseMap(source),required=n=>{const s=sections.get(n.toLowerCase());assert(s,`Missing map section ${n}`);return s;};
  const allowed=new Set(['SpecialFlags','Ranking','Basic','Lighting','Preview','PreviewPack','Map','Waypoints','IsoMapPack5','Terrain','Units','Structures','OverlayPack','OverlayDataPack','Smudge','AITriggerTypesEnable','Triggers','Events','Actions','Tags','Digest','Houses','Americans','Neutral','Special'].map(n=>n.toLowerCase()));
  for(const name of sections.keys())assert(allowed.has(name),`Unexpected M0 override ${name}`);
  for(const name of ['IsoMapPack5','Terrain','Structures','OverlayPack','OverlayDataPack','Actions','Events','Triggers','Tags'])required(name);
  assert.equal(required('Basic').entries.get('player')?.value,'Americans');assert.equal(required('Basic').entries.get('multiplayeronly')?.value,'0');assert.equal(required('Waypoints').entries.get('0')?.value,'80135');assert.deepEqual([...required('Houses').entries.values()].map(e=>e.value),['Americans','Neutral','Special']);
  const units=required('Units'),owned=[...units.entries.values()].filter(e=>e.value.split(',')[0]!=='Neutral');assert.deepEqual(owned.map(e=>e.value),['Americans,AMCV,256,135,80,64,Guard,None,0,-1,0,-1,1,0'],'Requires original M0 single AMCV only');
  assert([...units.entries.keys()].every(k=>/^\d+$/.test(k)),'Non-numeric unit key');const eol=source.includes(Buffer.from('\r\n'))?'\r\n':'\n';let n=Math.max(-1,...[...units.entries.keys()].map(Number))+1;
  const rows=IFV_PROBES.filter(p=>p.section==='Units').map(p=>`${n++}=Americans,${p.type},${p.strength},${p.x},${p.y},64,Guard,None,0,-1,0,-1,1,0`).join(eol);
  const unitBytes=Buffer.from(units.bytes.toString('ascii').trimEnd()+eol+rows+eol+eol),infantry=Buffer.from('[Infantry]'+eol+IFV_PROBES.filter(p=>p.section==='Infantry').map((p,i)=>`${i}=Americans,${p.type},${p.strength},${p.x},${p.y},0,Guard,64,None,0,-1,0,0,0`).join(eol)+eol+eol);
  const baseline=Buffer.concat([source.subarray(0,units.start),unitBytes,source.subarray(units.end),infantry]),candidate=Buffer.concat([baseline,Buffer.from('[FV]'+eol+IFV_REMOVALS.map(x=>`${x.key}=none${eol}`).join('')+eol)]);
  const diff=keyDiff(baseline,candidate);assert.deepEqual(diff,IFV_REMOVALS.map(x=>({section:'FV',key:x.key,before:null,after:'none'})));assert.equal(diff.length,26);assert(candidate.length-baseline.length<=1024,'FV override budget');
  const a=parseMap(baseline),b=parseMap(candidate);for(const [name,s]of a)assert.deepEqual(b.get(name).bytes,s.bytes,`Candidate changed ${name}`);for(const [name,s]of sections)if(name!=='units')assert.deepEqual(a.get(name).bytes,s.bytes,`Changed preserved M0 ${name}`);
  return {baseline,candidate,manifest:{schemaVersion:1,scope:'M4 independent FV weapon-slot/repair/passenger probe; stock outside GI/MTNK weapons remain; no complete peace claim',source:{bytes:source.length,sha256:sha256(source)},rules:{bytes:rules.length,sha256:sha256(rules)},...audit,probes:IFV_PROBES,placementBasis:'M0 verified (135,80) neighborhood; FV/patient/first target use M2-tested cells, adjacent GI/engineer/second target use the same visible grass area. Real UI walkability still required.',baselineDiff:keyDiff(source,baseline),pairDiff:diff,byteDelta:candidate.length-baseline.length,preservedSections:[...sections].filter(([n])=>n!=='units').map(([section,s])=>({section,sha256:s.sha256})),outputs:Object.fromEntries(Object.entries({baseline,candidate}).map(([name,b])=>[name,{name:'ALL01T.MAP',bytes:b.length,sha256:sha256(b)}])),coldLoadPlan:'Save with Engineer inside FV and original map-authored half-health patient still damaged, then repair. Fresh browser/context loads that real backup under identical R/profile/source; repair and movement repeated, then verified original UI exit restores empty mode.',digestNotice:'Inherited stale source Digest is not integrity evidence; whole-file SHA defines authored input.',failureRule:'If NONE holes crash or break passenger/repair modes, falsify and stop; no array compaction, runtime patch or Damage=0 fallback'}};
}
export async function createIfvPair({sourcePath,rulesPath,out,expectedSourceSha256,expectedRulesSha256,expectedSourceBytes,expectedRulesBytes}){
  sourcePath=resolve(sourcePath);rulesPath=resolve(rulesPath);out=resolve(out);assert.equal(await realpath(dirname(out)),dirname(out),'Redirected output parent');for(const root of [workspace,dirname(sourcePath),dirname(rulesPath)]){const r=relative(root,out);assert(r==='..'||r.startsWith('../')||isAbsolute(r),'Output must be external and separate');}
  const specs=[{path:sourcePath,sha256:expectedSourceSha256,bytes:expectedSourceBytes},{path:rulesPath,sha256:expectedRulesSha256,bytes:expectedRulesBytes}],inputs=[];
  for(const s of specs){assert(/^[a-f0-9]{64}$/.test(s.sha256));assert(Number.isSafeInteger(s.bytes)&&s.bytes>0&&s.bytes<=4*1024*1024);assert.equal(await realpath(s.path),s.path,'Redirected input');const stat=await lstat(s.path);assert(stat.isFile()&&!stat.isSymbolicLink());const bytes=await readFile(s.path);assert.equal(bytes.length,s.bytes,'Input size');assert.equal(sha256(bytes),s.sha256,'Input SHA');inputs.push({stat,bytes});}
  const result=deriveIfvPair(inputs[0].bytes,inputs[1].bytes);await mkdir(out,{mode:0o700});for(const k of ['baseline','candidate']){await mkdir(join(out,k),{mode:0o700});await writeFile(join(out,k,'ALL01T.MAP'),result[k],{flag:'wx',mode:0o600});}
  for(let i=0;i<specs.length;i++){const s=specs[i],stat=await lstat(s.path);assert.equal(sha256(await readFile(s.path)),s.sha256,'Input changed');for(const k of ['size','ino','dev','mtimeMs','ctimeMs'])assert.equal(stat[k],inputs[i].stat[k]);}
  Object.assign(result.manifest,{sourcePath,rulesPath,inputsUnchanged:true,toolSha256:sha256(await readFile(fileURLToPath(import.meta.url)))});await writeFile(join(out,'map-manifest.json'),JSON.stringify(result.manifest,null,2)+'\n',{flag:'wx',mode:0o600});return result.manifest;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const a=process.argv.slice(2),o={};for(let i=0;i<a.length;i++){const k=a[i];assert(['--source','--rules','--out','--source-sha256','--rules-sha256','--source-bytes','--rules-bytes'].includes(k));assert(!(k in o));assert(a[i+1]&&!a[i+1].startsWith('--'));o[k]=a[++i];}console.log(JSON.stringify(await createIfvPair({sourcePath:o['--source'],rulesPath:o['--rules'],out:o['--out'],expectedSourceSha256:o['--source-sha256'],expectedRulesSha256:o['--rules-sha256'],expectedSourceBytes:Number(o['--source-bytes']),expectedRulesBytes:Number(o['--rules-bytes'])}),null,2));}
