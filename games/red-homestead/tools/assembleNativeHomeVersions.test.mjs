// SPDX-License-Identifier: GPL-3.0-or-later
import test from 'node:test';import assert from 'node:assert/strict';import{mkdtemp,writeFile,readFile,access}from'node:fs/promises';
import{join}from'node:path';import{tmpdir}from'node:os';import{createHash}from'node:crypto';import{spawnSync}from'node:child_process';
import{assembleHomeVersions,renderLauncher}from'./assembleNativeHomeVersions.mjs';import{freezeRetained}from'./retainedNativePreview.mjs';import{invented}from'./retainedNativeFixture.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const fakeSide=(runtime)=>{
  const installation={algorithm:'cg-native-installation-chunk-chain-v1',sha256:'c'.repeat(64)};
  const manifest={version:'cg-native-map-manifest-v1',overlayPolicy:'root-map-overlay-first-v1',parserPolicy:'opaque-map-bytes-v1',
    recipe:{id:'synthetic-only',version:'1',implementationSha256:'1'.repeat(64),options:{}},sourceDigests:[{kind:'map',id:'fixture.map',size:5,sha256:'2'.repeat(64)}],overlays:[{path:'all01t.map',size:2,sha256:'3'.repeat(64)}]};
  const manifestSha256=hash(JSON.stringify(manifest)),id='cg-ra2-installation-mod-binding-v2',mod={id,sha256:hash(JSON.stringify([id,installation.sha256,manifestSha256]))};
  return {format:'cg-red-homestead-native-configuration',version:1,identity:{game:'ra2',executable:{name:'game.exe',sha256:'d'.repeat(64)},runtime,mod},installation,manifest,manifestSha256};
};
// Independent example of the documented envelope, invented payload only. It is never treated as a playable save.
function fakeBackup(identity){
  const payload=Buffer.from('synthetic payload'),metadata={format:'opaque-native-v1',sessionId:'12345678-1234-4123-8123-123456789abc',revision:4,createdAt:1,updatedAt:1,label:'test',identity,parent:null};
  const m=Buffer.from(JSON.stringify({metadata,files:[{path:'test.sav',size:payload.length,sha256:hash(payload)}]}));
  const n=Buffer.alloc(4);n.writeUInt32LE(m.length);const body=Buffer.concat([Buffer.from('CGRANV1\n'),n,m,payload]);return Buffer.concat([body,Buffer.from(hash(body),'hex')]);
}
const command=(script,...args)=>{const r=spawnSync(process.execPath,[script,...args],{cwd:tmpdir(),encoding:'utf8',timeout:5000});assert(!r.error&&!r.signal);return r;};
test('binds every companion module, without allowing arbitrary runtime paths or extra tool inputs',()=>{
  assert.throws(()=>renderLauncher('no marker',{}));const x=Object.fromEntries(['home-codec.mjs','known-builds.json','nativeLocalTransport.mjs','retainedNativePreview.mjs'].map(n=>[n,'b'.repeat(64)]));
  assert.throws(()=>renderLauncher('no marker',x),/Invalid template/);assert.throws(()=>renderLauncher('/* retained-file-digests */ null',{...x,'../extra':'d'.repeat(64)}));
});
test('chooses an exact retained build, checks a sidecar against the backup and never falls forward or starts from mismatches',async()=>{
  const parent=await mkdtemp(join(tmpdir(),'cg-private-selector-')),builds=[],cases=[];
  for(const [version,tag] of [['prepared-11','a'],['prepared-12','b']]){const f=invented(version,tag.repeat(64)),name='retained-'+version;
    const keep=await freezeRetained(parent,name,f.preview,f.receipt());builds.push({name,inventorySha256:keep.inventorySha256});cases.push(fakeSide(f.preview.summary.runtime));}
  const kit=await assembleHomeVersions({parent,name:'two',builds:builds.toReversed()}),script=join(kit.directory,'play-local.mjs');
  assert.deepEqual(kit.versions.map(v=>v.name),['prepared-11','prepared-12']);assert.equal(command(script,'--list').status,0);
  for(const [i,c] of cases.entries()){const conf=join(parent,'side-'+i+'.json'),backup=join(parent,'slot-'+i+'.cgrsav');await writeFile(conf,JSON.stringify(c),{flag:'wx'});await writeFile(backup,fakeBackup(c.identity),{flag:'wx'});
    const run=command(script,'--config',conf,'--backup',backup,'--check');assert.equal(run.status,0,run.stderr);assert.match(run.stdout,new RegExp(c.identity.runtime.sha256));assert.match(run.stdout,/"backupConfigIdentityChecked": true/);assert(!run.stdout.includes('Private local preview: http'));
  }
  const mismatch=command(script,'--config',join(parent,'side-0.json'),'--backup',join(parent,'slot-1.cgrsav'),'--listen');assert.notEqual(mismatch.status,0);assert.match(mismatch.stderr,/identity mismatch/);
  const hint=command(script,'--config',join(parent,'side-1.json'),'--listen');assert.notEqual(hint.status,0);assert.match(hint.stderr,/version hint/);
  const unknown=command(script,'--version','prepared-99');assert.notEqual(unknown.status,0);assert.match(unknown.stderr,/No fallback/);
  const b=await readFile(join(parent,'slot-0.cgrsav'));b[b.length-1]^=1;const changed=join(parent,'changed.cgrsav');await writeFile(changed,b,{flag:'wx'});
  const broken=command(script,'--config',join(parent,'side-0.json'),'--backup',changed);assert.notEqual(broken.status,0);assert.match(broken.stderr,/checksum/);
  await assert.rejects(assembleHomeVersions({parent,name:'two',builds}),{code:'EEXIST'});
  for(const list of [[{...builds[0],name:'../somewhere'}],[builds[0],builds[0]]])await assert.rejects(assembleHomeVersions({parent,name:'bad',builds:list}));
  await assert.rejects(access(join(parent,'bad')),{code:'ENOENT'});
  await writeFile(join(kit.directory,'known-builds.json'),'{}');const drift=command(script,'--version','prepared-11');assert.notEqual(drift.status,0);assert.match(drift.stderr,/Unrecognized local preview tooling/);
});
