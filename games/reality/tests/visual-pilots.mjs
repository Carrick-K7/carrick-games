// Recheck the historical pairs as shipped. No gallery generation, network,
// installation, raw developer paths or write access are needed here.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'

const here=new URL('../',import.meta.url)
const get=file=>JSON.parse(gunzipSync(readFileSync(new URL('qa/'+file+'.json.gz',here))))
const pairs=[
 ['lobby','2.11.0',84,18,'slide',['audit-lift','audit-traffic']],
 ['window','2.12.0',67,67,'arcade',[]],
 ['deck','2.13.0',79,79,'frontage',['district','edge-audit']],
 ['medicine','2.14.0',75,75,'driveby',['edge-audit --service','edge-audit --traffic-only','reflect-audit','clip-audit']],
 ['axle','2.15.0',77,77,'rotation',['berth','axle-samples','turntables axle','edge-audit --wheels','clip-audit --wheels']],
 ['tarmac','2.16.0',90,90,'flow',['turntables tarmac','boundary tarmac','lane-audit']],
 ['cloud','2.17.0',71,71,'walkway',['boundary cloud','site-audit --display cloud']],
 ['foyer','2.17.1',84,84,'portico',['site-audit --display foyer']]
]
const rejected={
 'lobby-first':['downtown'],
 'lobby-lazy':['campus'],
 'lobby-pool':['campus'],
 'lobby-cull':['downtown','underground'],
 'window-early':['city'],
 'window-radius':['downtown'],
 'deck-first':['city','underground'],
 'deck-radial':['downtown'],
 'deck-reserve':['downtown','underground'],
 'deck-signs':['campus'],
 'medicine-first':['underground'],
 'axle-first':['downtown'],
 'tarmac-first':['underground'],
 'axle-berth':['city','downtown','underground'],
 'axle-screen':['city','downtown','campus'],
 'tarmac-berth':['city','downtown','mirrors','underground'],
 'tarmac-clock':['downtown','mirrors','campus','underground'],
 'cloud-clock':['campus','underground'],
 'interchange-eager':['campus'],
 'interchange-atlas':['city','downtown','mirrors','underground'],
 'interchange-drive':['downtown','mirrors','underground']
}
const scenes=['city','downtown','mirrors','campus','underground']
function run(file,args=[],status=0){
 const result=spawnSync(process.execPath,['qa/'+file+(file.endsWith('.cjs')?'':'.mjs'),...args],{cwd:here,encoding:'utf8',env:{...process.env,FORCE_COLOR:'0'}})
 if(result.error)throw result.error
 assert.equal(result.signal,null)
 assert.equal(result.status,status,[file,...args,result.stdout,result.stderr].join(' '))
 return result.stdout+(status===1?result.stderr:'')
}
let previous,images=0,offline=0
for(const [id,version,webgl,wasm,path,extra]of pairs){
 const {files}=get('materials/'+id)
 if(id==='cloud'){
  run('materials/cadence',['cloud-clock'])
  run('materials/cadence',['cloud'])
  assert.deepEqual(run('visual/motion',['cloud-clock','walkway'],0).trim().split('\n'),[
   'base walkway 0 3456 144.9 140.6 7.3 ms',
   'base walkway 2 3456 144.9 140.8 7.2 ms',
   'trial walkway 0 3456 144.9 140.4 7.3 ms',
   'trial walkway 2 3456 144.9 140.6 7.4 ms'
  ])
  // The recovered Boon Lay interchange is separate from the V01 set.
  // Audit that release, including its baseline, before following the chain.
  const hub=get('materials/interchange')
  assert.deepEqual(hub.files.base,previous)
  assert.equal(get('visual/interchange-images').version,'2.16.1')
  assert.equal(get('visual/interchange-motion').path,'rail')
  run('visual/site-audit',['interchange'])
  run('visual/site-audit',['--display','interchange'])
  run('visual/motion',['interchange','rail'])
  run('visual/interchange-readback')
  run('materials/interchange-interrupted')
  run('visual/interchange-driving')
  run('visual/interchange-transmission')
  run('visual/interchange-frustum')
  run('visual/interchange-radar')
  run('visual/interchange-radar',['','','interchange-drive'])
  run('materials/interchange-interrupted',['','','interchange-drive'])
  run('visual/garage-pace.cjs',['','','interchange-drive'])
  run('visual/garage-pace.cjs')
  run('visual/garage-pace.cjs',['','','interchange-atlas'])
  assert.deepEqual(run('visual/garage-pace.cjs',['','','interchange-still'],1).trim().split('\n'),[
   'pair1-base 7240 131.6 14.5 750 161.5',
   'pair1-trial 6293 133.3 5.2 3005.4 120.3',
   'pair2-trial 7604 131.6 38.1 383.6 75.6',
   'pair2-base 7496 131.6 27.6 365.7 82.3',
   'pair3-base 7582 131.6 38.5 180.8 201.7',
   'pair3-trial 7288 131.6 17.4 1125.2 192.3',
   'JM16-02 [ 131.6, 27.6 ] [ 131.6, 17.4 ] { goal: false, retained: false }'
  ])
  assert.deepEqual(run('visual/garage-pace.cjs',['','','interchange-roof'],1).trim().split('\n'),[
   'pair1-base 7676 131.6 65 16.4 76.7',
   'pair1-trial 7270 131.6 17.7 1976.7 62.5',
   'pair2-trial 7594 131.6 53.5 146.2 80.9',
   'pair2-base 7723 133.3 62.8 53.4 32.8',
   'pair3-base 7735 133.3 64.3 18.5 36.2',
   'pair3-trial 7573 131.6 63.4 16.5 33.3',
   'JM16-02 [ 133.3, 64.3 ] [ 131.6, 53.5 ] { goal: true, retained: false }'
  ])
  assert.deepEqual(run('visual/garage-pace.cjs',['','','interchange-box'],1).trim().split('\n'),[
   'pair1-base 7539 133.3 40.4 172.4 152.9',
   'pair1-trial 7472 131.6 31.3 378.7 51.1',
   'pair2-trial 7512 131.6 36.2 418.3 121.6',
   'pair2-base 7619 133.3 41 259.2 88.5',
   'pair3-base 7641 131.6 54.2 131.3 79.1',
   'pair3-trial 7597 133.3 31.2 418.5 119.7',
   'JM16-02 [ 133.3, 41 ] [ 131.6, 31.3 ] { goal: true, retained: false }'
  ])
  run('materials/profile-audit',['interchange'])
  previous=hub.files.trial
 }
 if(previous){
  const origin=['axle','tarmac'].includes(id)?{...previous.hash,'singapore.js':files.base.hash['singapore.js']}:previous.hash
  if(id==='tarmac'){
   const {release}=await import('../qa/visual/park-return.mjs')
   assert.deepEqual(files.base,release)
   assert.notEqual(previous.digest,release.digest)
  }
  assert.deepEqual(origin,files.base.hash,id+' base')
 }
 previous=files.trial
 if(id==='lobby'){
  const proof=get('visual/traffic-211')
  assert.equal(get('visual/lobby-211').version,version)
  assert.deepEqual([proof.lobby.length,proof.software.length],[webgl,wasm])
 }else{
  const record=get('visual/'+id+'-images')
  assert.equal(record.version,version)
  assert.deepEqual([record.proofs.png.hashes.length,record.proofs.jpg.hashes.length],[webgl,wasm])
  run('visual/site-audit',[id])
 }
 if(id==='axle'){
  const miss=run('visual/axle-samples',['--screen'],1)
  assert(miss.includes('partner0 has no matching opposite-build frame'))
 }
 for(const test of extra){
  const [script,...args]=test.split(' ')
  run('visual/'+script,args)
 }
 assert.equal(get('visual/'+id+'-motion').path,path)
 run('visual/motion',[id])
 run('materials/profile-audit',[id])
 images+=webgl
 offline+=wasm
 console.log(version,id,webgl,wasm,path)
}
for(const [key,failed]of Object.entries(rejected)){
 const rows=run('materials/profile-audit',[key],1).trim().split('\n')
 assert.deepEqual(rows.map(r=>r.split(' ')[0]),scenes)
 assert(rows.every(r=>r.includes('goal: ')&&r.includes('retained: ')))
 assert.deepEqual(rows.filter(r=>r.includes('false')).map(r=>r.split(' ')[0]),failed,key)
}
assert.deepEqual([pairs.length,images,offline],[8,627,561])
const historical=run('visual/motion',['tarmac-berth','flow'],1).trim().split('\n')
assert.deepEqual(historical,[
 'base flow 0 3017 131.6 23.3 686.9 ms',
 'base flow 2 3037 131.6 24.7 460.8 ms',
 'trial flow 0 3171 133.3 112.7 14.8 ms',
 'trial flow 2 3140 131.6 85.2 69.1 ms'
])
const shifted=run('visual/motion',['tarmac-clock','flow']).trim().split('\n')
assert.deepEqual(shifted,[
 'base flow 0 3456 144.9 119.7 9.9 ms',
 'base flow 2 3455 144.9 116.8 13.9 ms',
 'trial flow 0 3456 144.9 122.7 10.2 ms',
 'trial flow 2 3456 144.9 132.0 11.1 ms'
])
assert.deepEqual(run('visual/motion',['interchange-eager','rail'],1).trim().split('\n'),[
 'base rail 0 3456 144.9 133.2 9.2 ms',
 'base rail 2 3456 144.9 133.6 10.2 ms',
 'trial rail 0 3243 144.9 19.2 1416.8 ms',
 'trial rail 2 3456 144.9 139.9 8.5 ms'
])
run('visual/motion',['interchange-atlas','rail'])
assert.deepEqual(run('visual/motion',['interchange-drive','rail'],1).trim().split('\n'),[
 'base rail 0 2403 131.6 5.1 882.2 ms',
 'base rail 2 2329 133.3 4.4 597.8 ms',
 'trial rail 0 3114 131.6 116.9 8.7 ms',
 'trial rail 2 3161 133.3 113.2 14.8 ms'
])
console.log(pairs.length,'pilots',images,'WebGL pairs',offline,'WASM pairs',Object.keys(rejected).length,'historical rejections reproduced')
