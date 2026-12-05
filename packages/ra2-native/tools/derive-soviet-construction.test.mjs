// SPDX-License-Identifier: GPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {deriveSovietIsleCandidate} from './derive-soviet-construction.mjs';
import {parseMap,deriveSingleHouse,sha256} from './create-single-house-scenario.mjs';

const paths=Object.fromEntries(['map','rules','battle'].map(k=>[k,process.env[`CG_RA2_SOVIET_${k.toUpperCase()}`]]));
const local=Object.values(paths).every(Boolean);
const load=async()=>Object.fromEntries(await Promise.all(Object.entries(paths).map(async ([k,p])=>[k,await readFile(p)])));
test('rejects other modes and unpinned or oversized original bytes without a launcher or IO',()=>{
  assert.throws(()=>deriveSovietIsleCandidate({},'arbitrary'),/Select stock-slots or four-slots/);
  for(const mode of ['stock-slots','four-slots']) {
    assert.throws(()=>deriveSovietIsleCandidate({map:Buffer.alloc(204049)},mode),/Wrong map size/);
    assert.throws(()=>deriveSovietIsleCandidate({map:Buffer.alloc(204050)},mode),/Wrong map digest/);
  }
});
test('genuine original inputs: choose Soviet slot and keep all non-player map objects and scenery untouched',{skip:!local},async()=>{
  const data=await load(),before=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,sha256(v)]));
  const source=parseMap(deriveSingleHouse(data.map,{digestPolicy:'omit-authored'}).bytes);
  const base=deriveSovietIsleCandidate(data,'stock-slots'),limited=deriveSovietIsleCandidate(data,'four-slots');
  assert.equal(base.manifest.output.path,'SOV01T.MAP');assert.equal(limited.manifest.status,'private-candidate-not-playtested');
  assert.equal(sha256(base.bytes),'438d90312cad5f399440e11cd589ca5021c5316bcf20e7353280484b2e3d5ba7');
  assert.equal(sha256(limited.bytes),'1c80609c4c0cc57e58a69a03783fc817513db73f47f27db8686672cb272b20a8');
  assert.deepEqual(base.bytes,limited.bytes.subarray(0,base.bytes.length));assert.equal(limited.bytes.length-base.bytes.length,84);
  const result=parseMap(limited.bytes),human=result.get('russians');
  assert.equal(result.get('basic').entries.get('player').value,'Russians'); assert.equal(human.entries.get('playercontrol').value,'yes');
  assert.equal(human.entries.get('credits').value,'100');assert(!result.has('americans'));
  assert.deepEqual([...result.get('houses').entries.values()].map(e=>e.value),['Russians','Neutral','Special']);
  const units=result.get('units').entries;const player=[...units.values()].filter(r=>r.value.startsWith('Russians,SMCV,'));assert.equal(player.length,1);
  for(const [k,v] of source.get('units').entries)if(v.value.startsWith('Neutral,'))assert.equal(units.get(k).value,v.value);
  assert.equal(units.size,source.get('units').entries.size);assert(!result.has('infantry'));
  for(const [k,s] of source)if(!['basic','houses','americans','units','triggers'].includes(k))assert.deepEqual(result.get(k).bytes,s.bytes);
  for(const [k,v] of source.get('triggers').entries)assert.equal(result.get('triggers').entries.get(k).value.replace(/^Russians,/, 'Americans,'),v.value);
  assert.equal(result.get('triggers').entries.size,4);
  for(const key of ['e2','htnk'])assert.deepEqual([...result.get(key).entries.values()].map(e=>[e.key,e.value]),[['Primary','none'],['ElitePrimary','none']]);
  for(const [k,v] of Object.entries(data))assert.equal(sha256(v),before[k]);
});
test('genuine original inputs: tampering with rules, campaign selection or one source byte cannot opt in',{skip:!local},async()=>{
  const data=await load();for(const k of ['map','rules','battle']){
    const edited=Buffer.from(data[k]);edited[edited.length-3]^=1;assert.throws(()=>deriveSovietIsleCandidate({...data,[k]:edited},'stock-slots'),new RegExp(`Wrong ${k} digest`));
  }
});
