import './load-groceries.mjs'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {setCollector}=await import('./dist/render.js')
const {prepareShops,shopLayout}=await import('./dist/shop-model.js')
const {canWalk}=await import('./dist/service-ui.js')
const {markets}=await import('./dist/network.js')
let builds=0
setCollector(b=>{builds++;b.clear();return true})
prepareShops(0)
prepareShops(1)
const initialBuilds=builds
prepareShops()
assert(initialBuilds>0)
assert.equal(builds,initialBuilds,'Revisiting a store should reuse its model')
// Sample the same round-body collision envelope that the live player uses.
for(const [i,m] of markets.entries()){
 const r=shopLayout(i),[x,z]=r.spawn
 assert(canWalk(r,x,z),'Entry blocked')
 const step=.1,seen=new Set(),fifo=[[0,0]],d=r.zones.map(()=>Infinity)
 for(let k=0;k<fifo.length;k++){
  const [a,b]=fifo[k],u=x+a*step,v=z+b*step
  r.zones.forEach((s,j)=>{d[j]=Math.min(d[j],Math.hypot(u-s.x,v-s.z))})
  for(const [c,f] of [[a+1,b],[a,b+1],[a-1,b],[a,b-1]]){
   const id=c+f*1024
   if(seen.has(id))continue
   seen.add(id)
   if(canWalk(r,x+c*step,z+f*step))fifo.push([c,f])
  }
 }
 console.log(m.name,Math.round(fifo.length*step*step)+'m² connected path',r.zones.map((s,j)=>s.name+' '+d[j].toFixed(2)).join(', '))
 assert(d.every(n=>n<3.1),'Unreachable department')
}

const {products,selection}=await import('./dist/catalog.js')
const {pickProduct}=await import('./dist/groceries.js')
assert.equal(products.length,80)
assert.equal(products.filter(p=>p.brand==='沃集鲜').length,50)
assert.equal(new Set(products.map(p=>p.title)).size,80)
for(let i=0;i<2;i++){
 const r=shopLayout(i)
 assert.equal(new Set(r.displays.map(slot=>slot.item)).size,products.length)
 assert(r.displays.every(({item,w,h})=>item.frame.length===4&&item.price>0&&item.unit&&w>0&&h>0))
 console.log(markets[i].name,products.length+' distinct items')
}
for(let j=0;j<16;j++){
 assert([12,13,14,30,31,76,77,78,79].includes(selection('米面粮油',j).id))
 assert([8,9,10,11].includes(selection('冷冻食品',j).id))
}
// Screen-space tests at the two entrances and a shopper's natural eye height.
for(const [i,x,y,id] of [[0,1291,571,41],[0,1113,587,40],[0,246,567,36],[1,1184,581,32],[1,237,586,40]]){
 const r=shopLayout(i),[u,v]=r.spawn
 assert.equal(pickProduct(r,[u,1.61,v,0,.045,0,1.026],2*x/1363-1,1-2*y/936,1363/936)?.id,id)
}
for(const [x,z,a,p,id] of [[7.64,-2.1,1.48,.22,71],[-7.77,1.5,-1.45,.23,0],[2.77,-4.45,-1.32,.24,78],[-4.32,-3.83,-1.74,.26,72],[4.1,-8.22,0,.33,46]]){
 const hit=pickProduct(shopLayout(0),[x,1.61,z,a,p,0,.96],0,0,16/9)
 assert.equal(hit?.id,id)
}
console.log('Package, counter and label selection OK')
