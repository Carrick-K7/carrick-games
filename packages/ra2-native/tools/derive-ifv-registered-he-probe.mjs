// SPDX-License-Identifier: GPL-3.0-or-later
// Private data-only control: test one registered HE armor entry, with an unaffected target in the same world.
import assert from 'node:assert/strict';
import {parseMap,sha256} from './create-single-house-scenario.mjs';
import {keyDiff} from './create-peace-weapon-probe.mjs';
import {stockSection} from './create-native-ifv-probe.mjs';
import {deriveIfvNeverUseProbe} from './create-native-ifv-neveruse-probe.mjs';

const stockVerses='100%,90%,80%,70%,35%,35%,75%,40%,20%,80%,100%';
const blockedNone='0%'+stockVerses.slice('100%'.length);
const stockDigest='95d370589adc5fb9bbd70b1da36aa3d781c49d074172812753826a32557716ad';
const rulesDigest='fd1e95cea0306ea78049dc81c8cd816e18c28c496872a1ff02edd50bd082062f';
const inputs=(b,n,h)=>{assert(b instanceof Uint8Array&&b.buffer instanceof ArrayBuffer&&b.byteLength===n,'Probe input size');const copy=Buffer.from(b);assert.equal(sha256(copy),h,'Probe input digest');return copy;};
const summary=b=>({bytes:b.length,sha256:sha256(b)});
export function deriveRegisteredHeProbe(donor,stockRules){
  const source=inputs(donor,204744,stockDigest),rules=inputs(stockRules,541915,rulesDigest);
  // Validates exact seven friendly objects, an ordinary empty FV, half-health MTNK, unmodified stock missiles,
  // 13 indexed modes, repair slot, absent CAOUTP, no enemy house, and only stock ambient map triggers.
  const {manifest:existing}=deriveIfvNeverUseProbe(source,rules);
  const get=(s,k)=>stockSection(rules,s).get(k.toLowerCase())?.value;
  assert.equal(get('Warheads','5'),'HE');assert.equal(get('Warheads','16'),'Mechanical');assert.equal(get('HE','Verses'),stockVerses);
  assert.equal(get('RepairBullet','Warhead'),'Mechanical');assert.equal(get('RepairBullet','Damage'),'-50');
  assert.equal(get('HoverMissile','Warhead'),'HE');assert.equal(get('HoverMissileE','Warhead'),'HE');
  const bus=stockSection(rules,'BUS');assert.equal(bus.get('armor')?.value,'light');assert.equal(bus.get('strength')?.value,'100');
  assert.equal(get('VehicleTypes','7'),'BUS');assert(![...bus.keys()].some(k=>/^(?:primary|secondary|eliteprimary|elitesecondary|deathweapon)$/.test(k)));
  const users=new Set();let id='';for(const line of rules.toString('latin1').split(/\r?\n/)){
    const text=line.split(';')[0].trim(),header=/^\[([^\]]+)\]$/.exec(text);if(header)id=header[1];else if(/^Warhead\s*=\s*HE$/i.test(text))users.add(id);
  }
  assert.deepEqual([...users].sort(),['Grenade','HoverMissile','HoverMissileE','MammothTusk','Proton','SquidPunch','SquidPunchE']);
  const before=parseMap(source),units=before.get('units').entries;
  const referenceRow=[...units.values()].filter(x=>x.value.startsWith('Americans,CAR,256,135,82,'));assert.equal(referenceRow.length,1);
  assert(![...units.values()].some(x=>x.value.split(',')[1]==='BUS'));assert(!before.has('bus')&&!before.has('he'));
  const row=referenceRow[0],at=row.start+Buffer.byteLength(row.key+'=Americans,');assert.equal(source.subarray(at,at+4).toString('ascii'),'CAR,');
  const common=Buffer.from(source);common.write('BUS',at,3,'ascii');
  const prefix=Buffer.concat([common,Buffer.from('[BUS]\r\nStrength=1\r\n\r\n[HE]\r\nVerses=','ascii')]);
  const make=value=>Buffer.concat([prefix,Buffer.from(value+'\r\n\r\n','ascii')]);
  const control=make(stockVerses),candidate=make(blockedNone);
  assert.equal(sha256(control),'0867a7441855e03a8ffdcbd09c170f37036274c6d80365e4cd00282e12c78cf7');
  assert.equal(sha256(candidate),'2f0ec2a34d8462e71f490100f782c95382c605ebb45237ebe72f349cc6e18a41');
  assert.deepEqual(keyDiff(control,candidate),[{section:'HE',key:'Verses',before:stockVerses,after:blockedNone}]);
  for(const out of [control,candidate]){
    const after=parseMap(out);for(const [s,v] of before)if(s!=='units')assert.deepEqual(v.bytes,after.get(s).bytes);
    const diff=keyDiff(source,out);assert.deepEqual(diff.map(x=>[x.section,x.key]),[['Units',row.key],['BUS','Strength'],['HE','Verses']]);
    assert(!after.has('warheads')&&!after.has('dummywarhead')&&!after.has('repairbullet')&&!after.has('fv')&&!after.has('hovermissile'));
  }
  return {outputs:{'stock-he-verses':control,'none-armor-only':candidate},manifest:{scope:'registered-he-armor-selectivity',status:'data-preparation-only',
    source:summary(source),rules:summary(rules),outputs:{'stock-he-verses':summary(control),'none-armor-only':summary(candidate)},
    sharedWeaponReferences:[...users].sort(),sharedRows:existing.commonFixture.playerObjects,
    designatedTarget:{type:'CAR',owner:'Americans',cell:[131,82],armor:'none',strength:1,slot:0,before:'100%',after:'0%'},
    sameWorldCalibration:{type:'BUS',owner:'Americans',cell:[135,82],armor:'light',strength:1,slot:3,before:'70%',after:'70%'},
    unchanged:'All other armor entries, native HE impact graphics, projectile, Report, Damage and FV modes/repair remain stock. Blast/collateral and veterancy must be observed in any actual session.',
    limits:'Seven visible friendly diagnostic objects, no hidden enemy. This intentionally leaves fire on light armor enabled. Not a peaceful profile, not gameplay or repair evidence, never a durable home overlay.'}};
}
