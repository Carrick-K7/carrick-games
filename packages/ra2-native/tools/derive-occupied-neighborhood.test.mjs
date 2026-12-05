// SPDX-License-Identifier: GPL-3.0-or-later
import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {inspectPlacedGarrisonSlots,deriveOccupiedNeighborhood} from './derive-occupied-neighborhood.mjs';
import {parseMap,sha256} from './create-single-house-scenario.mjs';

const buf=s=>Buffer.from(s.replaceAll('\n','\r\n'),'ascii');
const row=(id,i)=>`${i}=Neutral,${id},128,${5+i},7,0,None,1,0,0,0,0,None,None,None,0,1`;
const town=buf('[Structures]\n'+['HOUSE','HUT','HOUSE','TOWER','PARK'].map(row).join('\n')+'\n\n');
const stock=buf('[BuildingTypes]\n0=HOUSE\n1=HUT\n2=TOWER\n3=PARK\n4=ABSENT\n\n[HOUSE]\nCanBeOccupied=yes\nMaxNumberOccupants=10\nPrimary=AlliedOccupyW\nSecondary=SovietOccupyW\n\n[HUT]\nCanBeOccupied=yes\nMaxNumberOccupants=6\nPrimary=AlliedOccupyW ; no secondary\n\n[TOWER]\nPrimary=OtherService\n\n[PARK]\nCanBeOccupied=yes\nMaxNumberOccupants=5\n\n[ABSENT]\nCanBeOccupied=yes\nMaxNumberOccupants=8\nPrimary=AlliedOccupyW\n');
const change=(b,oldv,newv)=>{assert(b.includes(Buffer.from(oldv)));return Buffer.from(b.toString('ascii').replace(oldv,newv));};

test('only actual placed and registered garrison types count; repeated houses share slots; single-slot huts do not gain a Soviet gun',()=>{
  assert.deepEqual(inspectPlacedGarrisonSlots(town,stock),{structures:5,affected:[{id:'HOUSE',placements:2,capacity:10,slots:['Primary','Secondary']},{id:'HUT',placements:1,capacity:6,slots:['Primary']}]});
});
test('refuses existing map overrides, malformed placements, and mixed or unreviewed weapon roles',()=>{
  for(const b of [change(town,'Neutral','Russians'),change(town,',TOWER,',',OTHER,'),change(town,'0=Neutral','x=Neutral'),change(town,'None,1,0','None,1'),Buffer.concat([town,buf('[HOUSE]\nPrimary=OtherService\n')])])assert.throws(()=>inspectPlacedGarrisonSlots(b,stock));
  for(const r of [change(stock,'MaxNumberOccupants=10','MaxNumberOccupants=0'),change(stock,'Secondary=SovietOccupyW','Secondary=NotAnOccupant'),change(stock,'CanBeOccupied=yes','CanBeOccupied=no'),change(stock,'Secondary=SovietOccupyW','Weapon3=Extra\r\nSecondary=SovietOccupyW'),change(stock,'[HOUSE]','[HOUSE]\r\nElitePrimary=Other'),change(stock,'[PARK]','[TOWER]\r\n[PARK]')])assert.throws(()=>inspectPlacedGarrisonSlots(town,r));
});
test('derivation will not accept foreign scenarios or a user-selected ruleset, even with a plausible same-sized file',()=>{
  assert.throws(()=>deriveOccupiedNeighborhood('other',town,stock),/Unknown/);assert.throws(()=>deriveOccupiedNeighborhood('allied-isle',town,stock),/Wrong local inputs/);assert.throws(()=>deriveOccupiedNeighborhood('allied-isle',Buffer.alloc(204438),Buffer.alloc(541915)),/Wrong original home recipe/);
});

// Opt-in for an owner with the exact original and independently reviewed base files. Never embed, fetch, or write them in unit tests.
for(const [id,env,affected,types,slots] of [['allied-isle','CG_RA2_ALLIED_ISLE',22,16,32],['soviet-isle','CG_RA2_SOVIET_ISLE',22,16,32],['allied-paris','CG_RA2_ALLIED_PARIS',31,14,28]]){
  test(`actual ${id}: typed append-only changes preserve all original sections including placements`,{skip:!(process.env[env]&&process.env.CG_RA2_STOCK_RULES)},async()=>{
    const base=await readFile(process.env[env]),rules=await readFile(process.env.CG_RA2_STOCK_RULES),before=sha256(base),beforeRules=sha256(rules);const {bytes,manifest}=deriveOccupiedNeighborhood(id,base,rules);
    assert.equal(manifest.affectedPlacements,affected);assert.equal(manifest.affected.length,types);assert.equal(manifest.editedSlots,slots);assert(bytes.subarray(0,base.length).equals(base));assert.equal(sha256(base),before);assert.equal(sha256(rules),beforeRules);
    const added=parseMap(bytes.subarray(base.length));assert.deepEqual([...added.keys()],manifest.affected.map(b=>b.id.toLowerCase()));assert(!added.has('e1')&&!added.has('e2')&&!added.has('alliedoccupyw')&&!added.has('sovietoccupyw')&&!added.has('structures'));
    const changed=Buffer.from(rules);changed[7]^=1;assert.throws(()=>deriveOccupiedNeighborhood(id,base,changed),/Wrong original 1.006 rules/);
  });
}
