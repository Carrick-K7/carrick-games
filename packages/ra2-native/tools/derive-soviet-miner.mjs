// SPDX-License-Identifier: GPL-3.0-or-later
// Private map data only: can the standard Soviet refinery's own War Miner stay a working miner without its weapons?
import assert from 'node:assert/strict';
import {parseMap,sha256} from './create-single-house-scenario.mjs';
import {stockSection} from './create-native-ifv-probe.mjs';

const baseSha='1c80609c4c0cc57e58a69a03783fc817513db73f47f27db8686672cb272b20a8';
const rulesSha='fd1e95cea0306ea78049dc81c8cd816e18c28c496872a1ff02edd50bd082062f';
const outputs=new Map([['gun-slots','033bab9ef52c7313c20c0f4800d7ffd9510ffa58e96b9b3aca2b574f1d23987d'],['gun-and-crush','210aa16a4f5c7cfad39651ec9820d0e03e857fae655184bcd422d597e5cc2c0e']]);
const slots=[['HARV','Primary','20mmRapid','none'],['HARV','ElitePrimary','20mmRapidE','none']];
const crush=[['HARV','Crusher','yes','no'],['HARV','AutoCrush','yes','no'],['HORV','Crusher','yes','no']];
const trackedMover='{4A582741-9839-11d1-B709-00A024DDAFD1}';
const jobs={NAREFN:{FreeUnit:'HARV',DockUnload:'yes',Refinery:'yes',NumberOfDocks:'1',Storage:'200',Cost:'2000',Prerequisite:'POWER,NACNST'},
  HARV:{Harvester:'yes',Dock:'NAREFN,GAREFN',UnloadingClass:'HORV',Storage:'40',PipScale:'Tiberium',SelfHealing:'yes',Turret:'yes',OpportunityFire:'yes',Speed:'4',Cost:'1400',MovementZone:'Crusher',Locomotor:trackedMover},
  HORV:{Harvester:'yes',Dock:'NAREFN,GAREFN',MovementZone:'Crusher',Locomotor:trackedMover,TechLevel:'-1'},
  AudioVisual:{UnloadingHarvester:'HORV'},IQ:{AutoCrush:'2'},GAREFN:{FreeUnit:'CMIN'},CMIN:{Primary:'none',Harvester:'yes',UnloadingClass:'CMON',Storage:'20'}};

export function deriveSovietMiner(base,rules,mode){
  assert(outputs.has(mode),'Unreviewed Soviet miner variant');assert(Buffer.isBuffer(base)&&base.length===204392&&Buffer.isBuffer(rules)&&rules.length===541915,'Unexpected original input size');
  base=Buffer.from(base);rules=Buffer.from(rules);assert.equal(sha256(base),baseSha,'Wrong Soviet four-slot baseline');assert.equal(sha256(rules),rulesSha,'Wrong original rules');
  const map=parseMap(base);assert(!map.has('harv')&&!map.has('horv')&&!map.has('narefn')&&map.get('basic').entries.get('player').value==='Russians');
  const defs=new Map(Object.keys(jobs).map(id=>[id,stockSection(rules,id)]));const get=(s,k)=>defs.get(s).get(k.toLowerCase())?.value;
  const registered=[...stockSection(rules,'VehicleTypes').values()].map(e=>e.value);for(const id of ['HARV','HORV','CMIN','CMON'])assert(registered.includes(id));
  for(const [id,fields] of Object.entries(jobs))for(const [key,v] of Object.entries(fields))assert.equal(get(id,key),v,`Unexpected stock ${id}.${key}`);
  for(const [id,key,from] of [...slots,...crush])assert.equal(get(id,key),from,`Wrong original value for ${id}.${key}`);
  for(const [id,keys] of [['HARV',['Secondary','EliteSecondary']],['HORV',['Primary','Secondary','ElitePrimary','EliteSecondary','AutoCrush']]])for(const key of keys)assert.equal(get(id,key),undefined,`Do not synthesize a stock ${id}.${key}`);
  const edits=mode==='gun-slots'?slots:[...slots,...crush],ids=[...new Set(edits.map(x=>x[0]))];const suffix=Buffer.from(ids.map(s=>`[${s}]\r\n`+edits.filter(x=>x[0]===s).map(([,k,,v])=>`${k}=${v}\r\n`).join('')+'\r\n').join(''),'ascii');
  const bytes=Buffer.concat([base,suffix]);assert.equal(sha256(bytes),outputs.get(mode));const after=parseMap(bytes);assert.equal(after.size,map.size+ids.length);
  for(const [s,v] of map)assert(v.bytes.equals(after.get(s).bytes));
  return {bytes,manifest:{scope:'Unlaunched, data-only Soviet miner candidate. Not a save upgrade, full peace, non-crushing or continued ore income result.',mode,
    baseSha256:baseSha,rulesSha256:rulesSha,output:{path:'SOV01T.MAP',bytes:bytes.length,sha256:outputs.get(mode)},
    changes:edits.map(([id,key,from,to])=>({id,key,from,to})),preservedOreService:structuredClone(jobs),stockMapPrefixUnchanged:true}};
}
