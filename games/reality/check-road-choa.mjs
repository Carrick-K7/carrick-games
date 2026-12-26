// KJE west approach. For the first 11 m after OSM junction 9027/16950
// the raised through lanes and a descending slip share the same surface.
import assert from 'node:assert/strict'
import {db} from './qa/vehicles-scene.mjs'
import {roadRoute} from './dist/sg-directions.js'
import {drivingDeck,junctionKey,point} from './dist/sg-net.js'
const now=Date.UTC(2026,11,21,8)
const start=db.roads[105525],left=db.roads[9027],main=db.roads[16950]
assert.equal(junctionKey(start,2),junctionKey(left,0))
assert.equal(junctionKey(start,2),junctionKey(main,0))
const profile=(w,t)=>{
 const s=w.deck.find(v=>v[8]+v[5]>=t)
 return s[6]+(s[7]-s[6])*(t-s[8])/s[5]
}
assert.equal(start.deck.at(-1)[7],profile(left,0))
assert.equal(profile(left,0),profile(main,0))
for(let i=0;i<=110;i++)assert(Math.abs(profile(left,i*.1)-profile(main,i*.1))<.105)
for(const [w,lane]of [[left,0],[main,1],[main,2],[main,3]]){
 const departure={x:start[5][0],z:start[5][1],road:start[8],lane}
 const end={x:w[5].at(-2),z:w[5].at(-1),road:w[8]}
 const path=roadRoute(departure,end,{mode:'car',now,radius:8,maxMetres:145})
 assert(path)
 assert.equal(path.legs[0].lane,lane)
 assert.equal(path.legs[1].id,w[8])
 let y=path.start.elev,last
 for(let d=0;d<path.total;d+=.15){
  const p=point(path.seg,d),deck=drivingDeck(p.x,p.z,y,p.h,last)
  assert(deck&&Math.abs(y-deck.elev)<.154,w[8]+' lane '+lane+' at '+d)
  y=deck.elev;last=deck.s
 }
 assert.equal(last[0],w[8])
 assert(Math.abs(y-w.deck.at(-1)[7])<.03)
}
console.log('KJE Choa Chu Kang Drive split, every lane on the shared taper passed')
