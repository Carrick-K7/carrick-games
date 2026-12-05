// SPDX-License-Identifier: GPL-3.0-or-later
// All fixtures are invented text, with no EA resource payloads.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {deriveSingleHouse,deriveLandMapCandidate,parseMap,createSingleHouseScenario,sha256} from './create-single-house-scenario.mjs';
const sections={Basic:'MultiplayerOnly=1\nIgnoreGlobalAITriggers=no',Map:'Theater=SYNTHETIC\nSize=0,0,100,100',Waypoints:'0=80135\n1=120050',IsoMapPack5:'1=SYNTHETICPACK',Preview:'Size=0,0,1,1',PreviewPack:'1=INVENTED',Lighting:'Ambient=1',Terrain:'80050=TESTTREE',OverlayPack:'1=TESTOVERLAY',OverlayDataPack:'1=TESTDATA',Smudge:'0=TESTSMUDGE,1,2,0',Units:'0=Neutral,TESTCAR,256,1,2,0,Guard,None,0,-1,0,-1,1,0',Structures:'0=Neutral,TESTHOUSE,256,1,2,0,None,0,0,1,0,0,None,None,None,0,0',AITriggerTypesEnable:'SYNTHETIC-A=yes\nSYNTHETIC-B=yes',Triggers:'SOUND=Americans,<none>,Synthetic,0,1,1,1,0',Events:'SOUND=1,8,0,0',Actions:'SOUND=1,99,7,TESTSOUND,0,0,0,0,AA',Tags:'TAG=0,Synthetic,SOUND',Digest:'1=STALE_SYNTHETIC'};
function fixture(change={},eol='\r\n'){return Buffer.from(Object.entries({...sections,...change}).map(([k,v])=>`[${k}]\n${v}\n\n`).join('').replaceAll('\n',eol));}
test('derives one house and one standard 14-field MCV, preserving every terrain byte',()=>{const source=fixture(),before=Buffer.from(source),{bytes,manifest}=deriveSingleHouse(source),a=parseMap(bytes);assert.deepEqual(source,before);for(const s of ['map','waypoints','isomappack5','preview','previewpack','terrain','overlaypack','overlaydatapack','smudge','lighting','actions','events','triggers','tags','structures'])assert.deepEqual(a.get(s).bytes,parseMap(source).get(s).bytes);assert.equal(a.get('basic').entries.get('homecell').value,'0');assert.equal(a.get('units').entries.get('1').value,'Americans,AMCV,256,135,80,64,Guard,None,0,-1,0,-1,1,0');assert.equal(a.get('houses').entries.size,3);assert.equal(a.get('americans').entries.get('credits').value,'100');assert.equal(manifest.globalAIEntriesDisabled,2);assert.match(manifest.digestNotice,/NOT integrity/);});
test('zero-assets candidate changes no neutral objects and adds no dummy',()=>{const {bytes}=deriveSingleHouse(fixture(),{zeroAssets:true});assert.deepEqual(parseMap(bytes).get('units').bytes,parseMap(fixture()).get('units').bytes);assert(!bytes.includes(Buffer.from('AMCV')));});
test('authored digest omission is explicit, never an engine change',()=>{const r=deriveSingleHouse(fixture(),{digestPolicy:'omit-authored'});assert(!parseMap(r.bytes).has('digest'));assert.equal(r.manifest.digestPolicy,'omit-authored');});
test('accepts LF and preserves authored preamble without recoding sections',()=>{const prefix=Buffer.from('; Invented synthetic fixture preamble\n\n'),f=Buffer.concat([prefix,fixture({},'\n')]),r=deriveSingleHouse(f);assert.deepEqual(r.bytes.subarray(0,prefix.length),prefix);assert.deepEqual(parseMap(f).get('terrain').bytes,parseMap(r.bytes).get('terrain').bytes);});
test('rejects duplicate sections and case-insensitive duplicate keys',()=>{assert.throws(()=>parseMap(Buffer.from('[A]\nx=1\n[a]\ny=2\n')),/Duplicate section/);assert.throws(()=>parseMap(Buffer.from('[A]\nx=1\nX=2\n')),/Duplicate key/);});
test('rejects malformed, non-ASCII, oversized or unsectioned inputs',()=>{for(const b of [Buffer.alloc(0),Buffer.alloc(4*1024*1024+1),Buffer.from('[A]\nx=\0'),Buffer.from('x=1'),Buffer.from('[A]\nwrong')])assert.throws(()=>parseMap(b));});
test('rejects missing packs, unexpected owners and custom house/script sections',()=>{assert.throws(()=>deriveSingleHouse(fixture({Units:'0=Enemy,TESTCAR,256,1,2,0,Guard,None,0,-1,0,-1,1,0'})),/owner/);for(const k of ['Houses','Countries','Scripts','Infantry','Victory','Reinforcements','AMCV'])assert.throws(()=>deriveSingleHouse(fixture({[k]:'0=unexpected'})),/Unexpected/);assert.throws(()=>deriveSingleHouse(Buffer.from('[Basic]\nMultiplayerOnly=1\n')),/Missing section/);});
test('rejects battle, victory, reinforcement or malformed actions/events',()=>{for(const n of [1,2,3,7,80])assert.throws(()=>deriveSingleHouse(fixture({Actions:`SOUND=1,${n},7,TEST,0,0,0,0,AA`})),/Non-ambient/);assert.throws(()=>deriveSingleHouse(fixture({Actions:'SOUND=2,99,7,TEST,0,0,0,0,AA'})),/Action size/);assert.throws(()=>deriveSingleHouse(fixture({Events:'SOUND=1,1,0,0'})),/Non-ambient/);});
test('rejects bad coordinates, object width and AI flags',()=>{assert.throws(()=>deriveSingleHouse(fixture({Waypoints:'0=999999'})),/Waypoint bounds/);assert.throws(()=>deriveSingleHouse(fixture({Units:'0=Neutral,TEST'})),/field count/);assert.throws(()=>deriveSingleHouse(fixture({AITriggerTypesEnable:'A=maybe'})),/Invalid AI/);});
test('private land recipes do not relax the original single-house shape or accept caller-supplied pins',()=>{
  const partial=Buffer.from(fixture().toString('ascii').replace(/\[Smudge\]\r\n[^\[]+/,''),'ascii');
  assert.throws(()=>deriveSingleHouse(partial),/Missing section Smudge/);
  assert.throws(()=>deriveSingleHouse(partial,{requireSmudge:false}),/Missing section Smudge/);
  for(const id of ['MP08T2.MAP','../mp08t2.map','mp02t2.map','__proto__',{},null]) assert.throws(()=>deriveLandMapCandidate(id,partial),/Unreviewed/);
  for(const [id,n] of [['mp08t2.map',81181],['mp33u4.map',142650]]) {
    assert.throws(()=>deriveLandMapCandidate(id,partial),/source size/);
    const invented=Buffer.alloc(n,64),prior=sha256(invented);
    assert.throws(()=>deriveLandMapCandidate(id,invented,{expectedSha256:prior}),/original digest/);
    assert.equal(sha256(invented),prior);
  }
});
// Optional read-only check on user-supplied original MAPs. No downloader, browser, installation writes or EA fixture.
const privateMapDir=process.env.CG_RA2_EXTRACTED_LAND_MAPS;
test('matches both reviewed original MAPs and preserves every non-policy section', {skip:!privateMapDir},async()=>{
  for(const [name,expected] of [['mp08t2.map','d7c21cfd6d89fe5a76dac319217dba937bce1d373875b2f484723148fff7d4f3'],['mp33u4.map','d2b4f40e43915e41d0b2c8e661d91035f525db6cc1cd09707a208db931517afc']]) {
    const original=await readFile(join(privateMapDir,name)),before=sha256(original),{bytes,manifest}=deriveLandMapCandidate(name,original),after=parseMap(bytes);
    assert.equal(sha256(bytes),expected);assert.equal(manifest.source.sha256,before);assert.notEqual(manifest.staged.sha256,before);
    assert.equal(manifest.status,'private-candidate-not-playtested');assert(!after.has('digest'));assert.equal(after.get('units').entries.size,1);
    for(const [n,s] of parseMap(original)) if(!['basic','aitriggertypesenable','digest'].includes(n))assert.deepEqual(after.get(n).bytes,s.bytes);
    assert.equal(manifest.disabledAIFlags,511);assert.equal(manifest.placement.units,1);assert.equal(after.get('aitriggertypesenable').entries.size,511);
    assert([...after.get('aitriggertypesenable').entries.values()].every(x=>x.value==='no'));
    const corrupt=Buffer.from(original);corrupt[corrupt.length-3]^=1;assert.throws(()=>deriveLandMapCandidate(name,corrupt),/original digest/);assert.equal(sha256(original),before);
  }
});
test('exclusive output, source integrity and input SHA/size are enforced',async()=>{const root=await mkdtemp(join(tmpdir(),'peace-synthetic-')),inputs=join(root,'inputs');await mkdir(inputs);const sourcePath=join(inputs,'source.map'),source=fixture();await writeFile(sourcePath,source);const options={sourcePath,out:join(root,'out'),expectedSha256:sha256(source),expectedBytes:source.length};const m=await createSingleHouseScenario(options);assert(m.sourceUnchanged);assert.deepEqual(await readFile(sourcePath),source);await assert.rejects(createSingleHouseScenario(options),/EEXIST/);await assert.rejects(createSingleHouseScenario({...options,out:join(root,'bad'),expectedSha256:'0'.repeat(64)}),/Source SHA/);await assert.rejects(createSingleHouseScenario({...options,out:join(root,'bad'),expectedBytes:1}),/Source size/);await assert.rejects(createSingleHouseScenario({...options,out:join(inputs,'bad')}),/outside/);});
test('rejects symlink source and output-parent redirection',async()=>{const root=await mkdtemp(join(tmpdir(),'peace-synthetic-link-')),source=fixture(),sourcePath=join(root,'source.map');await writeFile(sourcePath,source);await symlink(sourcePath,join(root,'linked.map'));await symlink(root,join(root,'redirect'));const opt={sourcePath,out:join(root,'redirect','out'),expectedSha256:sha256(source),expectedBytes:source.length};await assert.rejects(createSingleHouseScenario(opt),/redirected output/);await assert.rejects(createSingleHouseScenario({...opt,sourcePath:join(root,'linked.map'),out:join(root,'out')}),/redirected source/);});
