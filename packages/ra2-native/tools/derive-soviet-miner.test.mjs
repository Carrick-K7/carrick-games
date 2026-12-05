// SPDX-License-Identifier: GPL-3.0-or-later
import test from 'node:test';import assert from 'node:assert/strict';import{readFile}from'node:fs/promises';
import{deriveSovietMiner}from'./derive-soviet-miner.mjs';import{parseMap,sha256}from'./create-single-house-scenario.mjs';

test('only two reviewed miner recipes; no arbitrary map, injected transform, or same-sized substitute',()=>{
  assert.throws(()=>deriveSovietMiner(Buffer.from(''),Buffer.from(''),'my-profile'),/Unreviewed/);
  assert.throws(()=>deriveSovietMiner(Buffer.from(''),Buffer.from(''),'gun-slots'),/Unexpected original input size/);
  assert.throws(()=>deriveSovietMiner(Buffer.alloc(204392),Buffer.alloc(541915),'gun-and-crush'),/Wrong Soviet four-slot baseline/);
});
const enabled=process.env.CG_RA2_SOVIET_ISLE&&process.env.CG_RA2_STOCK_RULES;
test('real game data: guns only versus guns and both miner bodies’ crush flags, without changing refinery services, terrain or locomotion',{skip:!enabled},async()=>{
  const base=await readFile(process.env.CG_RA2_SOVIET_ISLE),rules=await readFile(process.env.CG_RA2_STOCK_RULES);const bh=sha256(base),rh=sha256(rules);
  const g=deriveSovietMiner(base,rules,'gun-slots'),c=deriveSovietMiner(base,rules,'gun-and-crush');
  assert.equal(g.manifest.changes.length,2);assert.equal(c.manifest.changes.length,5);assert.deepEqual(g.manifest.changes,c.manifest.changes.slice(0,2));
  assert.equal(g.bytes.length-base.length,43);assert.equal(c.bytes.length-base.length,91);assert.notEqual(g.manifest.output.sha256,c.manifest.output.sha256);
  for(const t of [g,c]){assert(t.bytes.subarray(0,base.length).equals(base));const d=parseMap(t.bytes.subarray(base.length));assert.deepEqual([...d.keys()],t===g?['harv']:['harv','horv']);
    assert.deepEqual([...d].flatMap(([id,s])=>[...s.entries.values()].map(e=>({id:id.toUpperCase(),key:e.key,to:e.value}))),t.manifest.changes.map(({id,key,to})=>({id,key,to})));
    const j=t.manifest.preservedOreService;assert.equal(j.NAREFN.FreeUnit,'HARV');assert.equal(j.HARV.UnloadingClass,'HORV');assert.equal(j.HARV.Storage,'40');assert.equal(j.HARV.MovementZone,j.HORV.MovementZone);assert.equal(j.HARV.MovementZone,'Crusher');assert.equal(j.AudioVisual.UnloadingHarvester,'HORV');assert.equal(j.IQ.AutoCrush,'2');assert.equal(j.GAREFN.FreeUnit,'CMIN');
  }
  const mutated=Buffer.from(rules);mutated[5]^=1;assert.throws(()=>deriveSovietMiner(base,mutated,'gun-slots'),/Wrong original rules/);assert.equal(sha256(base),bh);assert.equal(sha256(rules),rh);
});
