// SPDX-License-Identifier: GPL-3.0-or-later
// Local original-map experiment. In RA2 1.006 the occupied BUILDING owns these two attack slots,
// not the GI or Conscript inside it. Change only placed, registered building types; never the weapon registry.
import assert from 'node:assert/strict';
import {parseMap, sha256} from './create-single-house-scenario.mjs';
import {stockSection} from './create-native-ifv-probe.mjs';

const rulesSha='fd1e95cea0306ea78049dc81c8cd816e18c28c496872a1ff02edd50bd082062f';
const maps=new Map([
  ['allied-isle',{slot:'ALL01T.MAP',size:204438,sha:'9712d9797a749735869ce7c5c6c71c7aeedfc4b42805d0ebfdf768fa139ad5fe',result:'2e6654c0b2a026d8d3d7de9fb8dba43347ec0971823f869c7b04ce8661d5d7e2'}],
  ['soviet-isle',{slot:'SOV01T.MAP',size:204392,sha:'1c80609c4c0cc57e58a69a03783fc817513db73f47f27db8686672cb272b20a8',result:'b1f86642fda264dc883a8be92223721d6e290a2fa951ef47e951f97ca8a5e1f8'}],
  ['allied-paris',{slot:'ALL01T.MAP',size:142524,sha:'d2b4f40e43915e41d0b2c8e661d91035f525db6cc1cd09707a208db931517afc',result:'586b605b5f34c83af552da81b6d6120cf62c03a48852dcc9917337821b11cb3c'}],
]);
const slots=[['Primary','AlliedOccupyW'],['Secondary','SovietOccupyW']];
const field=(section,key)=>section.get(key.toLowerCase())?.value;

/** Data-only analysis, not admission to a product ModPlan. See deriveOccupiedNeighborhood for the byte-pinned transform. */
export function inspectPlacedGarrisonSlots(base,rules){
  const sections=parseMap(base),placed=sections.get('structures'),registrations=stockSection(rules,'BuildingTypes');
  assert(placed&&placed.entries.size<=1024,'Missing or oversized original building table');
  const registry=new Set([...registrations.values()].map(e=>e.value));const counts=new Map();
  for(const [row,{value}] of placed.entries){
    const v=value.split(','),id=v[1];assert(/^\d+$/.test(row)&&v.length===17&&v[0]==='Neutral'&&/^[A-Z][A-Z0-9_]{0,30}$/.test(id)&&registry.has(id),'Unexpected building placement or registration');
    counts.set(id,(counts.get(id)??0)+1);
  }
  // A pre-existing per-map override need not have original slot/occupancy semantics. Do not stack unreviewed rules.
  const affected=[];
  for(const id of [...counts.keys()].sort()){
    assert(!sections.has(id.toLowerCase()),'Existing per-map building override: '+id);
    const r=stockSection(rules,id),matches=slots.filter(([k,w])=>field(r,k)===w);
    if(!matches.length)continue; // Includes unarmed props and non-garrison special facilities: leave both untouched.
    assert(field(r,'CanBeOccupied')?.toLowerCase()==='yes'&&/^[1-9]\d?$/.test(field(r,'MaxNumberOccupants')??''),'Unexpected garrison capacity: '+id);
    assert(slots.every(([k,w])=>field(r,k)===undefined||field(r,k)===w),'Mixed building weapon roles: '+id);
    assert(![...r.keys()].some(k=>/^(?:eliteprimary|elitesecondary|weaponcount|(?:elite)?weapon\d+)$/.test(k)),'Unexpected indexed or elite building slot: '+id);
    affected.push({id,placements:counts.get(id),capacity:Number(field(r,'MaxNumberOccupants')),slots:matches.map(([k])=>k)});
  }
  return {structures:placed.entries.size,affected};
}

export function deriveOccupiedNeighborhood(name,input,originalRules){
  const spec=maps.get(name);assert(spec,'Unknown neighborhood baseline');
  assert(Buffer.isBuffer(input)&&input.length===spec.size&&Buffer.isBuffer(originalRules)&&originalRules.length===541915,'Wrong local inputs');
  const base=Buffer.from(input),rules=Buffer.from(originalRules);assert.equal(sha256(base),spec.sha,'Wrong original home recipe');assert.equal(sha256(rules),rulesSha,'Wrong original 1.006 rules');
  assert(base.subarray(-4).equals(Buffer.from('\r\n\r\n')),'Refuse concatenating into a live section');
  const {structures,affected}=inspectPlacedGarrisonSlots(base,rules);
  for(const id of ['E1','E2'])assert.equal(field(stockSection(rules,id),'Occupier'),'yes','Original infantry must still be occupiers');
  const suffix=Buffer.from(affected.map(b=>`[${b.id}]\r\n${b.slots.map(k=>k+'=none\r\n').join('')}\r\n`).join(''),'ascii');
  const bytes=Buffer.concat([base,suffix]);assert.equal(sha256(bytes),spec.result,'Unreviewed resulting map');
  const before=parseMap(base),after=parseMap(bytes);assert.equal(after.size,before.size+affected.length);
  for(const [id,s] of before)assert(s.bytes.equals(after.get(id).bytes),'Existing section changed: '+id);
  for(const k of affected){const derived=after.get(k.id.toLowerCase());assert.deepEqual([...derived.entries.values()].map(e=>[e.key,e.value]),k.slots.map(s=>[s,'none']));}
  return {bytes,manifest:{scope:'private-data-only: original program has not verified garrison entry, exit, appearance, or firing on this candidate',
    name,baselineSha256:spec.sha,rulesSha256:rulesSha,output:{path:spec.slot,bytes:bytes.length,sha256:spec.result},originalSections:before.size,
    structures,affectedPlacements:affected.reduce((n,b)=>n+b.placements,0),editedSlots:affected.reduce((n,b)=>n+b.slots.length,0),affected,
    unchanged:['entire input map prefix including placed objects, health, positions, AI and terrain','occupancy, capacities, infantry and original weapon definitions']}};
}
