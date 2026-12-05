// SPDX-License-Identifier: GPL-3.0-or-later
// Private, data-only campaign-slot candidates. No game data, installer, EXE patch, disc-check override or UI switch.
import assert from 'node:assert/strict';
import {deriveSingleHouse,parseMap,sha256} from './create-single-house-scenario.mjs';
import {stockSection} from './create-native-ifv-probe.mjs';

const inputs = Object.freeze({
  map: [204050,'9ffad3f52a777452a4803b58011d5bc13f6468069092cb4889139a3b1fd85c9f'],
  rules: [541915,'fd1e95cea0306ea78049dc81c8cd816e18c28c496872a1ff02edd50bd082062f'],
  battle: [4054,'a5752a8d49e1c3823fe01a55e0057f91f2996d8b4a78804f197251a79b552a1d'],
});
const outputs = new Map([
  ['stock-slots',[204308,'438d90312cad5f399440e11cd589ca5021c5316bcf20e7353280484b2e3d5ba7']],
  ['four-slots',[204392,'1c80609c4c0cc57e58a69a03783fc817513db73f47f27db8686672cb272b20a8']],
]);
const fourSlots=Buffer.from('[E2]\r\nPrimary=none\r\nElitePrimary=none\r\n\r\n[HTNK]\r\nPrimary=none\r\nElitePrimary=none\r\n\r\n','ascii');
function verified(bytes, name) {
  const [size,digest]=inputs[name];
  assert(bytes instanceof Uint8Array && bytes.buffer instanceof ArrayBuffer && bytes.byteLength===size, `Wrong ${name} size`);
  const copy=Buffer.from(bytes); assert.equal(sha256(copy),digest,`Wrong ${name} digest`); return copy;
}
function assertFields(ini,id,expected) {
  const s=stockSection(ini,id);
  for(const [key,value] of Object.entries(expected))assert.equal(s.get(key.toLowerCase())?.value,value,`Unexpected ${id}.${key}`);
  return s;
}
/** Preserve the actual start slot defined in the user's battle.ini; never edit that file or license checks. */
export function deriveSovietIsleCandidate({map,rules,battle},mode) {
  const expected=outputs.get(mode); assert(expected,'Select stock-slots or four-slots');
  map=verified(map,'map');rules=verified(rules,'rules');battle=verified(battle,'battle');
  assertFields(battle,'SOV1',{CD:'1',Scenario:'SOV01t.MAP'});
  assertFields(rules,'Russians',{Side:'Nod',Suffix:'Soviet'});
  assertFields(rules,'SMCV',{DeploysInto:'NACNST',Crusher:'yes'});
  assertFields(rules,'NACNST',{ConstructionYard:'yes',Factory:'BuildingType',UndeploysInto:'SMCV'});
  for(const [name,w,elite] of [['E2','M1Carbine','M1CarbineE'],['HTNK','120mm','120mmE']]) {
    const stock=assertFields(rules,name,{Primary:w,ElitePrimary:elite});
    assert(!stock.has('secondary')&&!stock.has('elitesecondary'),`Unexpected ${name} secondary`);
  }
  const {bytes:base}=deriveSingleHouse(map,{digestPolicy:'omit-authored'});
  assert.equal(sha256(base),'a85adcec508f3297b1b5587b2dd63ce9e3ef8ec8e5b0e1817099640556649b5e','Unexpected single-house source');
  const sections=parseMap(base), edits=[];
  const swap=(at,from,to)=>{
    const b=Buffer.from(from,'ascii'); assert(at>=0&&base.subarray(at,at+b.length).equals(b),'Unexpected token at original offset');
    edits.push({at,end:at+b.length,replacement:Buffer.from(to,'ascii')});
  };
  const field=(s,key,from,to)=>{
    const item=sections.get(s)?.entries.get(key);assert(item&&item.value.startsWith(from),`Missing ${s}.${key} prefix`);
    const prefix=Buffer.from(`${item.key}=`,'ascii');assert(base.subarray(item.start,item.start+prefix.length).equals(prefix));
    swap(item.start+prefix.length,from,to);
  };
  field('basic','player','Americans','Russians');
  field('houses','0','Americans','Russians');field('americans','country','Americans','Russians');
  swap(sections.get('americans').start,'[Americans]\r\n','[Russians]\r\n');
  const playerUnits=[...sections.get('units').entries].filter(([,e])=>e.value.startsWith('Americans,AMCV,'));assert.equal(playerUnits.length,1);
  field('units',playerUnits[0][0],'Americans,AMCV,','Russians,SMCV,');
  // The stock ambient triggers belong to the human house. Retain their IDs, events, actions and tags.
  const triggers=sections.get('triggers').entries;assert.equal(triggers.size,4);
  for(const key of triggers.keys())field('triggers',key,'Americans,<none>,','Russians,<none>,');
  const pieces=[];let end=0;for(const edit of edits.sort((a,b)=>a.at-b.at)){
    assert(edit.at>=end,'Overlapping substitutions');pieces.push(base.subarray(end,edit.at),edit.replacement);end=edit.end;
  }
  const stock=Buffer.concat([...pieces,base.subarray(end)]);assert.equal(sha256(stock),outputs.get('stock-slots')[1]);
  const bytes=mode==='stock-slots'?stock:Buffer.concat([stock,fourSlots]);assert.equal(bytes.length,expected[0]);assert.equal(sha256(bytes),expected[1]);
  const after=parseMap(bytes);for(const [name,s] of sections){
    if(!['basic','houses','americans','units','triggers'].includes(name))assert(after.get(name)?.bytes.equals(s.bytes),`Unexpected change to ${name}`);
  }
  assert.equal(after.get('units').entries.size,sections.get('units').entries.size);assert(!after.has('americans'));
  return {bytes,manifest:{status:'private-candidate-not-playtested',recipe:'soviet-isle-construction-v1',mode,
    source:{map:inputs.map[1],rules:inputs.rules[1],battle:inputs.battle[1]},baseSha256:sha256(base),
    output:{path:'SOV01T.MAP',bytes:bytes.length,sha256:expected[1]},player:'Russians',mcv:'SMCV',yard:'NACNST',
    ambientHouseLinks:triggers.size,editedWeaponSlots:mode==='stock-slots'?0:4,
    notTested:['native Soviet menu, disc and map load','construction, economy and native saves','manual/automatic fire, elite, crushing and other independent attack paths']}};
}
