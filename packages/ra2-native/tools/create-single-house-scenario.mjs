// SPDX-License-Identifier: GPL-3.0-or-later
// Private data-only experiment: never patches executable bytes, checks or runtime APIs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname,join,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
export const sha256 = value => createHash('sha256').update(value).digest('hex');
const workspace=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
const inside=(parent,child)=>child===parent||(!relative(parent,child).startsWith('..')&&!relative(parent,child).startsWith('/'));
export function parseMap(bytes) {
  assert(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=4*1024*1024,'Map size outside bounds');
  assert(!bytes.some(b=>b===0||b>127),'Map must be ASCII text without NUL');
  const text=bytes.toString('ascii'), sections=new Map(); let current=null,offset=0;
  for(const line of text.match(/[^\n]*(?:\n|$)/g).filter(Boolean)) {
    assert(line.length<=16384,'Line size outside bounds');
    const trimmed=line.trim(),header=/^\[([A-Za-z0-9_]+)\]$/.exec(trimmed);
    if(header){const name=header[1].toLowerCase();assert(!sections.has(name),'Duplicate section');if(current)current.end=offset;current={name:header[1],start:offset,end:bytes.length,entries:new Map()};sections.set(name,current);}
    else if(trimmed&&!trimmed.startsWith(';')){assert(current,'Value before section');const m=/^([^=\s]+)\s*=(.*)$/.exec(trimmed);assert(m,'Malformed map line');const key=m[1].toLowerCase();assert(!current.entries.has(key),'Duplicate key');current.entries.set(key,{key:m[1],value:m[2].trim(),start:offset,end:offset+line.length});}
    offset+=line.length;
  }
  assert(sections.size>0&&sections.size<=128,'Section count outside bounds');
  for(const s of sections.values()){s.bytes=bytes.subarray(s.start,s.end);s.sha256=sha256(s.bytes);}
  return sections;
}
export function deriveSingleHouse(source,options={}) {
  return deriveData(source,options,true);
}
function deriveData(source,{zeroAssets=false,digestPolicy='retain-stale'},requireSmudge) {
  assert(['retain-stale','omit-authored'].includes(digestPolicy),'Unknown digest policy');
  const sections=parseMap(source), required=name=>{const s=sections.get(name.toLowerCase());assert(s,`Missing section ${name}`);return s;};
  for(const name of ['Basic','Map','Waypoints','IsoMapPack5','Preview','PreviewPack','Lighting','Terrain','OverlayPack','OverlayDataPack',...(requireSmudge?['Smudge']:[]),'Units','Structures','AITriggerTypesEnable'])required(name);
  const sourceSections=new Set(['SpecialFlags','Ranking','Basic','Lighting','Preview','PreviewPack','Map','Waypoints','IsoMapPack5','Terrain','Units','Structures','OverlayPack','OverlayDataPack','Smudge','AITriggerTypesEnable','Triggers','Events','Actions','Tags','Digest'].map(s=>s.toLowerCase()));
  for(const name of sections.keys())assert(sourceSections.has(name),`Unexpected source section ${name}`);
  assert.equal(required('Basic').entries.get('multiplayeronly')?.value,'1','Expected multiplayer source');
  const waypoint=required('Waypoints').entries.get('0')?.value;assert(/^\d{1,6}$/.test(waypoint),'Waypoint zero must be an encoded cell');
  const x=Number(waypoint)%1000,y=Math.floor(Number(waypoint)/1000);assert(x>0&&x<512&&y>0&&y<512,'Waypoint bounds');
  for(const [name,count] of [['Units',14],['Structures',17]])for(const e of required(name).entries.values()){const v=e.value.split(',');assert.equal(v.length,count,'Object field count');assert.equal(v[0],'Neutral','Unexpected non-neutral owner');}
  // Ambient actions have a declared action count followed by eight fields each.
  const actions=sections.get('actions');if(actions)for(const e of actions.entries.values()){const v=e.value.split(','),count=Number(v[0]);assert(Number.isSafeInteger(count)&&count>=1&&count<=64&&v.length===1+count*8,'Action size');for(let i=1;i<v.length;i+=8){assert.equal(v[i],'99','Non-ambient action rejected');assert.equal(v[i+1],'7','Non-sound parameter rejected');}}
  const events=sections.get('events');if(events)for(const e of events.entries.values())assert.equal(e.value,'1,8,0,0','Non-ambient event rejected');
  for(const e of required('AITriggerTypesEnable').entries.values())assert(/^(yes|no)$/i.test(e.value),'Invalid AI enable value');
  const eol=source.includes(Buffer.from('\r\n'))?'\r\n':'\n', replacements=new Map();
  function setValues(name,changes){const s=required(name);let text=s.bytes.toString('ascii');for(const [key,value] of Object.entries(changes)){const e=s.entries.get(key.toLowerCase());if(e){const raw=source.subarray(e.start,e.end).toString('ascii');text=text.replace(raw,`${e.key}=${value}${eol}`);}else text=text.trimEnd()+eol+`${key}=${value}`+eol+eol;}replacements.set(name.toLowerCase(),Buffer.from(text,'ascii'));}
  setValues('Basic',{Player:'Americans',MultiplayerOnly:'0',IgnoreGlobalAITriggers:'yes',HomeCell:'0'});
  setValues('AITriggerTypesEnable',Object.fromEntries([...required('AITriggerTypesEnable').entries.values()].map(e=>[e.key,'no'])));
  if(!zeroAssets){const units=required('Units');assert([...units.entries.keys()].every(k=>/^\d+$/.test(k)),'Unit key must be numeric');const key=String(Math.max(-1,...[...units.entries.keys()].map(Number))+1);setValues('Units',{[key]:`Americans,AMCV,256,${x},${y},64,Guard,None,0,-1,0,-1,1,0`});}
  if(digestPolicy==='omit-authored')replacements.set('digest',Buffer.alloc(0));
  const appended=[['Houses',{0:'Americans',1:'Neutral',2:'Special'}],['Americans',{Country:'Americans',PlayerControl:'yes',IQ:0,TechLevel:10,Credits:100,NodeCount:0}],['Neutral',{Country:'Neutral',PlayerControl:'no',IQ:0,TechLevel:0,Credits:0,NodeCount:0}],['Special',{Country:'Special',PlayerControl:'no',IQ:0,TechLevel:0,Credits:0,NodeCount:0}]].map(([name,values])=>`[${name}]${eol}`+Object.entries(values).map(([k,v])=>`${k}=${v}${eol}`).join('')+eol).join('');
  const parts=[source.subarray(0,[...sections.values()][0].start),...[...sections.entries()].map(([name,s])=>replacements.get(name)??s.bytes)],base=Buffer.concat(parts);
  assert(base[base.length-1]===10,'Source must end with a newline');
  const bytes=Buffer.concat([base,Buffer.from(appended,'ascii')]);
  const after=parseMap(bytes),allowed=new Set(['basic','units','aitriggertypesenable','digest','houses','americans','neutral','special']);
  const diff=[];for(const name of new Set([...sections.keys(),...after.keys()])){
    const a=sections.get(name),b=after.get(name),changed=a?.sha256!==b?.sha256;assert(!changed||allowed.has(name),`Unexpected changed section ${name}`);
    const changedEntries=[];if(changed)for(const key of new Set([...(a?.entries.keys()??[]),...(b?.entries.keys()??[])])){
      const before=a?.entries.get(key),after=b?.entries.get(key);if(before?.value!==after?.value)changedEntries.push({key:after?.key??before.key,before:before?.value??null,after:after?.value??null});
    }
    diff.push({section:b?.name??a.name,status:!a?'added':!b?'removed':changed?'changed':'identical',before:a?{bytes:a.bytes.length,sha256:a.sha256}:null,after:b?{bytes:b.bytes.length,sha256:b.sha256}:null,changedEntries});
  }
  return {bytes,manifest:{schemaVersion:1,scope:'Derived private M0/M1 map experiment; not original map, not complete peaceful gameplay',zeroAssets,source:{bytes:source.length,sha256:sha256(source)},output:{name:'ALL01T.MAP',bytes:bytes.length,sha256:sha256(bytes)},placement:{waypoint:0,x,y,units:zeroAssets?0:1},digestPolicy,digestNotice:digestPolicy==='retain-stale'?'Original Digest retained only for observation; stale and NOT integrity evidence for derived map':'Old source Digest omitted for newly authored map; engine checks unchanged, output SHA-256 is new identity',globalAIEntriesDisabled:required('AITriggerTypesEnable').entries.size,sectionDiff:diff}};
}
// These pins describe two original standard maps, not generic parser options or executable content.
// The preview/home policy does not import this private function; gameplay is still unverified.
const landCandidates = new Map([
  ['mp08t2.map', { bytes:81181, sha:'7a93f7909ed5c8e4e91c665841335ecbfd504425d66ee084e0e991c7aecdc14c',
    missing:['Units','Structures'], staged:'a0b8234a14f77db2ccec60d1ee09b44c36a93c1f712aa234f6fdbdcbdf108985',
    outBytes:81070, out:'d7c21cfd6d89fe5a76dac319217dba937bce1d373875b2f484723148fff7d4f3' }],
  ['mp33u4.map', { bytes:142650, sha:'527f6765e21aa79bd4da734f8991ee9879da2e97a49eeb02015ffd7e1aa8f16c',
    missing:['Units'], staged:'0cc8ed2ec25b2544a50cfcc1f5868a89d168d731c625f8016c07051a0abdeeb6',
    outBytes:142524, out:'d2b4f40e43915e41d0b2c8e661d91035f525db6cc1cd09707a208db931517afc' }],
]);
/** In memory only. Requires actual original bytes, not a caller-supplied hash or canonicalized text. */
export function deriveLandMapCandidate(name, input) {
  const spec=landCandidates.get(name); assert(spec, 'Unreviewed land map');
  assert(input instanceof Uint8Array && input.buffer instanceof ArrayBuffer && input.length === spec.bytes, 'Land map source size');
  const original=Buffer.from(input); assert.equal(sha256(original),spec.sha,'Land map original digest');
  const sections=parseMap(original);
  assert.deepEqual(['Units','Structures'].filter(n=>!sections.has(n.toLowerCase())),spec.missing,'Unexpected placement layout');
  const ai=sections.get('aitriggertypesenable')?.entries;
  assert(ai?.size===511 && [...ai.values()].every(e=>e.value.toLowerCase()==='yes'), 'Unexpected original AI flags');
  assert(original.subarray(-2).equals(Buffer.from('\r\n')), 'Original line ending mismatch');
  // An absent placement table means zero authored objects, not permission to substitute objects or map data.
  const staged=Buffer.concat([original,Buffer.from(spec.missing.map(n=>`[${n}]\r\n\r\n`).join(''),'ascii')]);
  assert.equal(sha256(staged),spec.staged,'Land map placement staging changed');
  const derived=deriveData(staged,{digestPolicy:'omit-authored'},false);
  assert.equal(derived.bytes.length,spec.outBytes,'Land map output size');
  assert.equal(derived.manifest.output.sha256,spec.out,'Land map output digest');
  const after=parseMap(derived.bytes);
  for(const [n,s] of sections) if(!['basic','aitriggertypesenable','digest'].includes(n)) {
    assert(after.get(n)?.bytes.equals(s.bytes),`Original section changed: ${n}`);
  }
  assert([...after.get('aitriggertypesenable').entries.values()].every(e=>e.value==='no'));
  return {bytes:derived.bytes,manifest:{schemaVersion:1,status:'private-candidate-not-playtested',recipe:'single-house-land-map-v1',
    source:{name,bytes:original.length,sha256:spec.sha},staged:{bytes:staged.length,sha256:spec.staged,addedEmptySections:[...spec.missing]},
    overlay:derived.manifest.output,placement:derived.manifest.placement,disabledAIFlags:ai.size}};
}
export async function createSingleHouseScenario({sourcePath,out,expectedSha256,expectedBytes,zeroAssets=false,digestPolicy='retain-stale'}) {
  sourcePath=resolve(sourcePath);out=resolve(out);assert(/^[a-f0-9]{64}$/.test(expectedSha256),'Expected source SHA-256 required');assert(Number.isSafeInteger(expectedBytes)&&expectedBytes>0&&expectedBytes<=4*1024*1024,'Expected source size outside bounds');
  assert.equal(await realpath(sourcePath),sourcePath,'No redirected source');assert(!(await lstat(sourcePath)).isSymbolicLink(),'No source symlink');assert.equal(await realpath(dirname(out)),dirname(out),'No redirected output parent');
  assert(!inside(workspace,out)&&!inside(dirname(sourcePath),out),'Output must be outside repository and source directory');
  const before=await lstat(sourcePath);assert(before.isFile(),'Source must be a regular file');assert.equal(before.size,expectedBytes,'Source size mismatch');const source=await readFile(sourcePath);assert.equal(source.length,expectedBytes,'Source size mismatch');assert.equal(sha256(source),expectedSha256,'Source SHA mismatch');
  const result=deriveSingleHouse(source,{zeroAssets,digestPolicy});
  await mkdir(out,{mode:0o700}); // Exclusive: EEXIST is a hard error, never overwrite a prior experiment.
  await writeFile(join(out,'ALL01T.MAP'),result.bytes,{flag:'wx',mode:0o600});
  const after=await lstat(sourcePath);assert.equal(sha256(await readFile(sourcePath)),expectedSha256,'Source changed while reading');for(const k of ['size','ino','dev','mtimeMs','ctimeMs'])assert.equal(after[k],before[k],`Source ${k} changed`);
  Object.assign(result.manifest,{sourcePath,outputDirectory:out,sourceUnchanged:true,toolSha256:sha256(await readFile(fileURLToPath(import.meta.url)))});
  await writeFile(join(out,'map-manifest.json'),JSON.stringify(result.manifest,null,2)+'\n',{flag:'wx',mode:0o600});return result.manifest;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const args=process.argv.slice(2),options={};for(let i=0;i<args.length;i++){const k=args[i];assert(['--source','--out','--sha256','--bytes','--zero-assets','--omit-digest'].includes(k),'Unknown argument');assert(!(k in options),'Duplicate argument');options[k]=['--zero-assets','--omit-digest'].includes(k)?true:args[++i];}
  const manifest=await createSingleHouseScenario({sourcePath:options['--source'],out:options['--out'],expectedSha256:options['--sha256'],expectedBytes:Number(options['--bytes']),zeroAssets:!!options['--zero-assets'],digestPolicy:options['--omit-digest']?'omit-authored':'retain-stale'});console.log(JSON.stringify(manifest,null,2));
}
