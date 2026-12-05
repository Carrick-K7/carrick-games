// SPDX-License-Identifier: GPL-3.0-or-later
import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {deriveRegisteredHeProbe} from './derive-ifv-registered-he-probe.mjs';
import {parseMap,sha256} from './create-single-house-scenario.mjs';

const src=process.env.CG_RA2_HE_PROBE_DONOR,ru=process.env.CG_RA2_HE_PROBE_RULES;
test('does not accept caller-selected maps, existing legality overlays or invented original inputs',()=>{
  assert.throws(()=>deriveRegisteredHeProbe(Buffer.from('invented'),Buffer.alloc(10)),/input size/);
  assert.throws(()=>deriveRegisteredHeProbe(Buffer.alloc(204744),Buffer.alloc(541915)),/input digest/);
});
test('verified private donor: both ordinary FV weapons and repair stay stock; only the none armor index differs',{skip:!src||!ru},async()=>{
  const a=await readFile(src),r=await readFile(ru),a0=sha256(a),r0=sha256(r),{outputs,manifest}=deriveRegisteredHeProbe(a,r),blank=parseMap(a);
  const o=outputs['stock-he-verses'],c=outputs['none-armor-only'];assert.equal(manifest.status,'data-preparation-only');
  assert.equal(sha256(o),'0867a7441855e03a8ffdcbd09c170f37036274c6d80365e4cd00282e12c78cf7');assert.equal(sha256(c),'2f0ec2a34d8462e71f490100f782c95382c605ebb45237ebe72f349cc6e18a41');
  const tag=Buffer.from('[HE]\r\nVerses='),at=o.indexOf(tag)+tag.length;assert.deepEqual(o.subarray(0,at),c.subarray(0,at));assert.deepEqual(o.subarray(at+4),c.subarray(at+2));
  for(const x of [o,c]){
    const s=parseMap(x),units=[...s.get('units').entries.values()].map(e=>e.value.split(','));
    assert.equal(units.filter(v=>v[0]==='Americans').length,5);assert.equal(units.filter(v=>v[1]==='CAR').length,1);assert.equal(units.filter(v=>v[1]==='BUS').length,1);
    for(const name of ['fv','engineer','repairbullet','hovermissile','hovermissilee','warheads','dummywarhead','mechanical'])assert(!s.has(name));
    for(const [n,v] of blank)if(n!=='units')assert.deepEqual(s.get(n).bytes,v.bytes);
    assert.deepEqual([...s.get('bus').entries.keys()],['strength']);assert.equal(s.get('he').entries.get('verses').value.split(',')[3],'70%');
  }
  assert.equal(sha256(a),a0);assert.equal(sha256(r),r0);const tampered=Buffer.from(r);tampered[tampered.length-2]^=1;assert.throws(()=>deriveRegisteredHeProbe(a,tampered),/input digest/);
});
