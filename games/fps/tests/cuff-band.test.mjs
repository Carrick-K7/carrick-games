import assert from 'node:assert/strict'
import {Ray,Vector3} from '../dist/vendor/three.module.js'
import {Sculpt,reliefChart} from '../tools/mesh.mjs'
import {wristWrap,wristBand} from '../tools/glove-cuff.mjs'

// Use the position grid of the shipped model. Check the closed pieces
// before they are batched by material, including the ends of every stitch.
let checked=0,contacts=0,threads=0
function pieces(mesh){
 const vertices=[]
 for(let i=0;i<mesh.v.length;i+=11)
  vertices.push(new Vector3(...mesh.v.slice(i,i+3).map(x=>Math.round(x*8.192)/8.192)))
 const parts=[]
 for(let r=0;r<mesh.pieces.length;r+=8){
  const [first,count]=mesh.pieces.slice(r+6,r+8)
  const edges=new Set(),tris=[]
  let sixVolume=0
  for(let i=first;i<first+count;i+=3){
   const p=mesh.idx.slice(i,i+3).map(j=>vertices[j])
   const [a,b,c]=p
   const n=new Vector3().crossVectors(b.clone().sub(a),c.clone().sub(a))
   assert(n.length()>1e-6,'Collapsed wrist triangle')
   sixVolume+=n.dot(a)
   const ids=p.map(v=>v.toArray().join(','))
   for(let k=0;k<3;k++){
    const edge=ids[k]+'|'+ids[(k+1)%3]
    assert(!edges.has(edge),'Repeated edge of wrist piece')
    edges.add(edge)
   }
   tris.push(p)
  }
  // Along either end of a thread the crest lies on the outside of
  // the wrist. Ignore the two cap triangles and UV-split vertices.
  if(tris.length===8){
   const strip=[...new Set(mesh.idx.slice(first,first+count-6))]
   const ys=strip.map(id=>vertices[id].y)
   const y=(Math.min(...ys)+Math.max(...ys))/2
   const crest=new Set()
   for(const id of strip)if(Math.abs(vertices[id].y-y)<.12){
    const n=new Vector3().fromArray(mesh.v,id*11+3)
    const p=vertices[id]
    assert(Math.abs(n.y)<.1&&n.x*p.x+n.z*p.z>35,'Twisted thread normal')
    crest.add(p.toArray().join())
   }
   assert.equal(crest.size,2)
   threads++
  }
  for(const e of edges)assert(edges.has(e.split('|').reverse().join('|')),'Open wrist piece')
  assert(sixVolume>0,'Inverted wrist piece')
  parts.push(tris)
  checked++
 }
 return parts
}
const panel=[]
for(const hi of [false,true]){
 const g=new Sculpt('wrist')
 wristBand(g,hi,c=>g.use('rubber',c,reliefChart(1000,12)),c=>g.use('weave',[c,c,c],reliefChart(1000,2)))
 assert.equal(g.parts.size,2)
 const [hem,web,fold,tail]=pieces(g.parts.get('body|weave'))
 const [back,badge,keeper,...detail]=pieces(g.parts.get('body|rubber'))
 const rails=hi?detail.splice(0,2):[]
 const ribs=detail.splice(0,3)
 assert.equal(ribs.length,3)
 const {at,rim}=wristWrap(hi)
 // Measure along the local outward direction on the polygonal web.
 function crossSection(tris,ray,offset=6){
  const hit=new Vector3(),depths=[]
  for(const f of tris)if(ray.intersectTriangle(...f,false,hit))depths.push(offset-hit.distanceTo(ray.origin))
  assert(depths.length>=2,'Missing layer at '+ray.origin.toArray())
  return [Math.min(...depths),Math.max(...depths)]
 }
 function range(tris,s,y){
  const here=new Vector3(...at(s,y,6)),direction=new Vector3(...at(s,y,5)).sub(here).normalize()
  return crossSection(tris,new Ray(here,direction))
 }
 function seat(body,bed,x,y=12){
  const [below,above]=range(body,x,y)
  const top=range(bed,x,y)[1]
  assert(top>below+.08&&above>top+.05,'Unseated closure at '+[hi,x,y,below,top,above])
  contacts++
 }
 for(let u=-18;u<=18;u+=2)seat(back,web,u)
 for(let u=-16;u<=16;u+=2)seat(badge,back,u)
 for(let i=-1;i<=1;i++)for(let y=-3;y<=3;y++)seat(ribs[i+1],badge,5.2*i-y*.68,12+y)
 for(const s of [-39,-32,-24,-18])seat(fold,web,s)
 for(const s of [17,21,33,39])seat(tail,web,s)
 for(const y of [7,12,17])seat(keeper,tail,24.9,y)
 if(hi){
  for(const y of [8,12,16]){
   seat(rails[0],keeper,24.9,y)
   seat(rails[1],rails[0],24.9,y)
  }
  assert.equal(threads,detail.length)
  assert(detail.length===46,'Missing wrist stitches')
  const fabric=web.concat(fold)
  for(const stitch of detail){
   const knots=[...new Map(stitch.flat().map(p=>[p.toArray().join(),p])).values()]
   const mid=new Vector3()
   for(const p of knots)mid.add(p)
   mid.divideScalar(knots.length)
   // A raised centre alone can hide loose ends on a curved wrist.
   // Inspect the tips along their own radial directions as well.
   const tips=knots.filter(p=>Math.abs(p.y-mid.y)<.12)
   assert.equal(tips.length,2)
   for(const p of [mid,...tips]){
    const through=mid.clone().lerp(p,.9)
    const axis=new Vector3(-through.x,0,-through.z).normalize()
    const ray=new Ray(through.addScaledVector(axis,-6),axis)
    const [bottom,tip]=crossSection(stitch,ray),top=crossSection(fabric,ray)[1]
    assert(bottom<top-.08&&tip>top+.08,'Loose or buried stitch at '+p.toArray())
    contacts++
   }
  }
 }else assert.equal(detail.length,0)
 for(const {arc} of rim.slice(1)){
  for(const y of [2,12,22])assert(Math.abs(range(web,arc-.4,y)[1])<.12)
 }
 // Both detail levels should meet the same sight line on either side
 // of the badge. Compare absolute height as well as the seating tests.
 for(let i=-72;i<=72;i++){
  const a=i*Math.PI/720,axis=new Vector3(Math.sin(a),0,-Math.cos(a))
  const ray=new Ray(new Vector3(0,12,0).addScaledVector(axis,60),axis.negate())
  const outer=crossSection(badge,ray,60)[1]
  if(hi)assert(Math.abs(outer-panel[i+72])<.16,'Closure popped at '+i/4+' degrees')
  else panel.push(outer)
 }
 assert(hem.length>0)
}
console.log(checked,'closed wrist pieces and',contacts,'contacts and',threads,'stitch normals passed.')
