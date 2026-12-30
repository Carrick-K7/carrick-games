import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mock} from 'node:test'
import {queueModules,loadModule,watchModules} from '../dist/preparation.js?v=2.22.47'
import {playHints,rackHints} from '../dist/resources.js?v=2.22.47'

const text=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8')
const page=text('index.html'),version=page.match(/name="version" content="([^"]+)"/)[1]
const lobby=[...page.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map(r=>r[1])
for(const list of [lobby,rackHints,playHints]){
 assert.equal(new Set(list).size,list.length)
 for(const name of list){
  assert(!name.includes('/')&&name.endsWith('.js?v='+version),name)
  assert(text(name).length>0)
 }
}
for(const file of [...rackHints,...playHints])assert(!lobby.includes(file))
for(const key of ['tanks','app','elevation','pace','profile','preparation','score','world'])
 assert(lobby.includes(key+'.js?v='+version))
for(const key of ['fleet','skin','geo','models','carry','gaits','blade-art','raster'])
 for(const list of [rackHints,playHints])assert(list.includes(key+'.js?v='+version))
for(const name of ['render','sim','collection'])assert(!playHints.includes(name+'.js?v='+version))
for(const key of ['climb','port','quays','viaduct','relight','plant','fabric']){
 assert(!rackHints.includes(key+'.js?v='+version))
 assert(playHints.includes(key+'.js?v='+version))
}

const linked=[]
globalThis.document={createElement:tag=>({tag}),head:{append:el=>linked.push(el)}}
try{
 queueModules(rackHints)
 queueModules(playHints)
 queueModules(playHints)
 const unique=new Set([...rackHints,...playHints])
 assert.equal(linked.length,unique.size)
 for(const el of linked){
  assert.equal(el.tag,'link')
  assert.equal(el.rel,'modulepreload')
  const name=el.href.split('/').pop()
  assert(unique.delete(name))
  assert.equal(el.href,new URL('../dist/'+name,import.meta.url).href)
 }
 assert.equal(unique.size,0)
}finally{delete globalThis.document}

mock.timers.enable({apis:['setTimeout']})
try{
 const tick=()=>new Promise(done=>setImmediate(done))
 let n=0
 const fragments=[]
 const cut=async fragment=>{
  fragments.push(fragment)
  if(++n<3)throw TypeError('Failed to fetch dynamically imported module')
  return {ok:true}
 }
 const states=[]
 const stop=watchModules(value=>states.push(value))
 const one=loadModule('trial',cut)
 assert.equal(loadModule('trial',cut),one)
 await tick();mock.timers.tick(499);await tick()
 assert.equal(n,1)
 mock.timers.tick(1);await tick()
 assert.equal(n,2)
 mock.timers.tick(1000)
 assert((await one).ok)
 assert.equal(n,3)
 assert.deepEqual(fragments,['','#reconnect-1','#reconnect-2'])
 assert.deepEqual(states,[0,1,2,0])
 stop()
 assert.equal(loadModule('trial',cut),one)
 let blocked=0
 const fail=async()=>{blocked++;throw TypeError('Load failed')}
 const rejected=assert.rejects(loadModule('stalled',fail),/Load failed/)
 await tick();mock.timers.tick(500);await tick()
 mock.timers.tick(1000);await rejected
 assert.equal(blocked,3)
 assert.equal(await loadModule('stalled',async()=>42),42)
 let invalid=0
 await assert.rejects(loadModule('broken',async()=>{invalid++;throw SyntaxError('module')}),SyntaxError)
 assert.equal(invalid,1)
 assert.deepEqual(states,[0,1,2,0])
 let calls=0
 await assert.rejects(loadModule('code',async()=>{calls++;throw TypeError('module export is not callable')}))
 assert.equal(calls,1)
 await assert.rejects(loadModule('value',async()=>{calls++;throw TypeError('cannot read properties of null (reading fetch)')}))
 assert.equal(calls,2)
}finally{mock.timers.reset()}
console.log('Lobby, gallery and scene hints stay scoped. Concurrent imports join, two transport retries, successful reuse and terminal failures passed.')
