import assert from 'node:assert/strict'
import { Vector3, Matrix4 } from 'three'
import { Kit, distantCanopies, horizonCanopies, mapCanopies, shapes } from '../src/kit.ts'
import { specimens } from '../src/outcrop.ts'
import { alpine, snowCover } from '../src/watershed.ts'
import { landscape } from '../src/landscape.ts'
import { banks } from '../src/valley.ts'
import { apron, pond, riparian, reeds, pondEdge } from '../src/riparian.ts'
import { lakePier } from '../src/jetty.ts'

const pos = (p,i) => new Vector3().fromBufferAttribute(p,i)
function surface(mesh,closed=false){
  const {index,attributes:{position:p,normal:n}}=mesh
  const edges=new Set()
  let volume=0,minY=Infinity
  for(let j=0;j<p.count;j++){
    assert(Number.isFinite(pos(p,j).length()))
    assert(Math.abs(pos(n,j).length()-1)<1e-5)
  }
  for(let j=0;j<index.count;j+=3){
    const indices=index.array.subarray(j,j+3)
    const [a,b,c]=[...indices].map(i=>pos(p,i))
    const f=b.clone().sub(a).cross(c.clone().sub(a))
    assert(f.lengthSq()>1e-16)
    minY=Math.min(minY,f.clone().normalize().y)
    volume+=a.dot(b.cross(c))/6
    for(let k=0;k<3;k++){
      const i=indices[k],l=indices[(k+1)%3]
      assert(!edges.has(i*p.count+l))
      edges.add(i*p.count+l)
    }
  }
  if(closed){
    for(const pair of edges)assert(edges.has((pair%p.count)*p.count+Math.floor(pair/p.count)))
    assert(volume>.063)
  }else assert(minY>0,'reversed bank face '+minY)
  return {volume,faces:index.count/3,minY}
}

assert.equal(new Set(specimens).size,4)
const silhouettes=new Set()
let stoneFaces=0
for(const rock of specimens){
  const geometries=[rock,distantCanopies.get(rock),mapCanopies.get(rock)]
  const full=geometries.map(k=>surface(shapes[k],true))
  assert(full[0].faces>full[1].faces && full[1].faces>full[2].faces)
  stoneFaces+=full.reduce((n,f)=>n+f.faces,0)
  silhouettes.add(full[0].volume.toFixed(4))
}
assert.equal(silhouettes.size,4)
console.log('PASS four closed rock forms with oriented edges at all distances',{stoneFaces,volumes:[...silhouettes]})

const distant=new Kit(null)
alpine(distant)
assert.equal(distant.buckets.size,2)
let matches=0, snowy=0, bare=0, ice=0
const heights=[]
for(const {kind,fx} of distant.buckets.values()){
  const {position:p,normal:n,uv}=shapes[kind].attributes
  const simpler=shapes[horizonCanopies.get(kind)].attributes
  assert.equal(p.count,637*177)
  assert.equal(simpler.position.count,319*89)
  let peak=0
  for(let j=0;j<p.count;j++){
    const y=p.getY(j),s=uv.getX(j)
    assert(n.getY(j)>0 && Math.abs(pos(n,j).length()-1)<.00001)
    peak=Math.max(y,peak)
    assert(s>=0&&s<=1&&Math.abs(uv.getY(j))<=1)
    const expected=snowCover(y,n.getY(j),n.getZ(j),uv.getY(j),fx[1])
    assert(Math.abs(s-expected)<1e-6)
    if(y<24)assert.equal(s,0)
    if(s>.65)snowy++
    if(y>52&&s<.28)bare++
    if(s>.08&&s<.93)ice++
  }
  heights.push(peak)
  for(let j=0;j<=88;j++)for(let i=0;i<=318;i++){
    const a=(j*637+i)*2,b=j*319+i
    for(const [attr,fine] of [['position',p],['normal',n],['uv',uv]]){
      const low=simpler[attr]
      for(let u=0;u<fine.itemSize;u++)assert.equal(fine.getComponent(a,u),low.getComponent(b,u))
    }
    matches++
  }
}
assert(heights[1]>heights[0] && snowy>500 && bare>500 && ice>1000)
for(let layer=0;layer<2;layer++){
  assert(snowCover(47,.75,-.61,0,layer)>snowCover(47,.75,.61,0,layer))
  assert(snowCover(51,.8,0,.6,layer)>snowCover(51,.8,0,-.6,layer))
  assert(snowCover(66,.97,0,0,layer)>snowCover(66,.18,0,0,layer))
  assert(snowCover(42,.753,0,0,layer)<snowCover(54,.753,0,0,layer))
}
console.log('PASS skyline, slope, leeward relief, snowline, exact shared samples',{matches,heights,snowy,bare,ice})

// Index the actual lateral triangles. A point over the water is not
// proof of a rooted plant. Check both cuts against the exposed mud bed.
function sampler(g,sx=1,sz=1,zShift=0){
  const cells=new Map()
  const {index,attributes:{position:p}}=g
  for(let i=0;i<index.count;i+=3){
    const pts=[...index.array.subarray(i,i+3)].map(j=>[sx*p.getX(j),sz*p.getZ(j)+zShift,p.getY(j)])
    const min=axis=>Math.floor(Math.min(...pts.map(p=>p[axis])))
    const max=axis=>Math.floor(Math.max(...pts.map(p=>p[axis])))
    for(let ix=min(0);ix<=max(0);ix++)for(let iz=min(1);iz<=max(1);iz++){
      const id=ix*32768+iz
      if(!cells.has(id))cells.set(id,[])
      cells.get(id).push(pts)
    }
  }
  return (x,z)=>{
    let top=-Infinity
    for(const [[ax,az,ay],[bx,bz,by],[cx,cz,cy]] of cells.get(Math.floor(x)*32768+Math.floor(z))||[]){
      const m=(bx-ax)*(cz-az)-(bz-az)*(cx-ax)
      const u=((x-ax)*(cz-az)-(z-az)*(cx-ax))/m
      const v=((z-az)*(bx-ax)-(x-ax)*(bz-az))/m
      if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)
        top=Math.max(top,ay+(by-ay)*u+(cy-ay)*v)
    }
    return top
  }
}

let seams=0,landFaces=0
const river=banks.map(poly=>{
  const mesh=apron(poly)
  landFaces+=surface(mesh).faces
  const {position:p}=mesh.attributes
  // The path from the grass to the lake bed passes the base of the tide
  // exactly once on every station, also along the last closing edge.
  for(let j=0;j<p.count;j+=11){
    assert(p.getY(j)<0&&p.getY(j+2)>0&&p.getY(j+10)<-1.22)
    for(let n=3;n<11;n++)assert(p.getY(j+n)<p.getY(j+n-1))
    seams++
  }
  return sampler(mesh)
})
assert.equal(river.length,2)
const lake=new Kit(null)
pondEdge(lake)
lakePier(lake)
assert.deepEqual(lake.buckets.get(riparian).fx.slice(0,3),[60,4,1])
const water=shapes[pond],mud=shapes[riparian]
assert.equal(surface(water).faces,960)
assert.equal(surface(mud).faces,1920)
const bottom=sampler(mud,29.6,20.8,-.92)
const waterLevel=sampler(water,29.6,20.8,-.92)
const size = { x:14.8, z:10.4 }
const unit=water.attributes.position
for(let j=0;j<unit.count;j++)assert(Math.abs(unit.getY(j)-.286)<1e-7)
for(let j=0;j<192*8;j++){
  const theta=j*(Math.PI*2)/(192*8)
  const local=(r,f)=>f(Math.cos(theta)*size.x*r,Math.sin(theta)*size.z*r-.92)
  assert(local(.932,bottom)<.286&&local(.974,bottom)>.286&&local(1.01,bottom)<.286)
  assert(local(.973,waterLevel)>.285&&local(.981,waterLevel)===-Infinity)
  for(const radius of [.9769,.9775,.9781,.9787,.9793]){
    if(!Number.isFinite(local(radius,waterLevel)))continue
    assert(local(radius,bottom)>.286)
  }
}
console.log('PASS soil, enclosed lake water, bridge approach and continuous river profiles',{landFaces,seams,shore:1536})

const city=new Kit(null,false,true)
landscape(city,true)
let banksFound=0
for(const b of city.buckets.values())if(b.fx[0]===60&&b.fx[1]===4)banksFound+=b.mat.length/16
assert.equal(banksFound,banks.length)
// Entire swept footprints, including the *tilted* stacks from the separate
// headlands. Every vertex therefore clears the stones at all wind phases,
// not just at the sampled instant or at the three flower heads.
function radius(name,m,plant=false){
  let extent=0
  for(const id of new Set([name,distantCanopies.get(name),mapCanopies.get(name)])){
    if(!id)continue
    const p=shapes[id].attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const r=Math.hypot(m[0]*x+m[4]*y+m[8]*z,m[2]*x+m[6]*y+m[10]*z)
      const swing=plant?Math.SQRT2*.062*(.812+.074+.124)*.827*Math.max(0,y):0
      extent=Math.max(extent,r+swing)
    }
  }
  return extent
}
function rocksAround(kit){
  const boulders=[]
  for(const {kind,mat} of kit.buckets.values()){
    if(!specimens.includes(kind))continue
    for(let j=0;j<mat.length;j+=16){
      const m=mat.slice(j,j+16)
      boulders.push({x:m[12],z:m[14],r:radius(kind,m)})
    }
  }
  return boulders
}
// Check the exposed rock as well as its buried foot on every cut.
for(const [label,kit,ground] of [
  ['lake',lake,bottom],
  ['river',city,(x,z)=>Math.max(...river.map(at=>at(x,z)))]
]){
  let cuts=0,depth=Infinity,rise=Infinity
  for(const {kind,mat} of kit.buckets.values()){
    if(!specimens.includes(kind))continue
    for(let j=0;j<mat.length;j+=16){
      // Only the two heights used by northBank, excluding the separate
      // headland stacks and the rocks on dry land.
      if(label==='river'&&mat[j+13]!==-.55&&mat[j+13]!==-.59)continue
      const m=new Matrix4().fromArray(mat,j)
      for(const id of [kind,distantCanopies.get(kind),mapCanopies.get(kind)]){
        const p=shapes[id].attributes.position
        let foot=-Infinity,top=-Infinity
        for(let i=0;i<p.count;i++){
          const v=pos(p,i).applyMatrix4(m)
          const y=ground(v.x,v.z)
          if(!Number.isFinite(y))continue
          foot=Math.max(foot,y-v.y)
          top=Math.max(top,v.y-Math.max(y,label==='lake'?.286:-Infinity))
        }
        assert(foot>.05&&top>.01,[label,id,mat[j+12],mat[j+14],foot,top])
        depth=Math.min(depth,foot)
        rise=Math.min(rise,top)
        cuts++
      }
    }
  }
  assert.equal(cuts,3*(label==='lake'?56:602))
  console.log('PASS exposed and rooted shoreline stones',label,{cuts,depth,rise})
}

let samples=0,min=Infinity,total=0
for(const [label,kit,ground] of [
  ['lake',lake,bottom],
  ['estuary',city,(x,z)=>Math.max(...river.map(at=>at(x,z)))]
]){
  let pieces=0,bare=0,cap=Infinity,low=Infinity,clearance=Infinity
  const stones=rocksAround(kit)
  assert(stones.length>=(label==='lake'?50:4000))
  for(const {kind,mat,fx} of kit.buckets.values()){
    if(kind!==reeds)continue
    for(let j=0;j<mat.length;j+=16){
      const f=new Matrix4().fromArray(mat,j)
      assert.equal(fx[j/4+1],5)
      const [x,y,z]=f.elements.slice(12,15)
      if(label==='lake'&&z>3.7)assert(Math.abs(x)>1.73)
      const reach=radius(kind,f.elements,true)
      for(const stone of stones){
        const dx=stone.x-x,dz=stone.z-z
        if(Math.abs(dx)>stone.r+reach+1||Math.abs(dz)>stone.r+reach+1)continue
        const margin=Math.hypot(dx,dz)-reach-stone.r
        assert(margin>=.015,[label,x,z,stone.x,stone.z,margin])
        clearance=Math.min(clearance,margin)
      }
      for(const id of [reeds,distantCanopies.get(reeds)]){
        const {position:p,uv}=shapes[id].attributes
        let tops=0,thin=0
        for(let i=0;i<p.count;i++){
          if(uv.getY(i)===3)tops++
          // Count only the planted edge at -.177 and the stalk base at -.196.
          // The next row of a curved leaf may still be below the origin.
          if(p.getY(i)>-.176)continue
          const base=pos(p,i).applyMatrix4(f)
          const height=ground(base.x,base.z)
          const d=height-base.y
          if(!(d>0))bare++
          min=Math.min(min,d)
          low=Math.min(low,d)
          samples++
          thin++
        }
        assert.equal(thin,id===reeds?23*3+27:11*3+15)
        assert.equal(tops,id===reeds?27:15)
        // Top of the tallest stem remains visible in front of the dry soil.
        cap=Math.min(cap,y+1.105*f.elements[5]-ground(x,z))
      }
      pieces++
    }
  }
  assert(pieces>18&&cap>0)
  assert.equal(pieces,label==='lake'?42:912)
  assert(Number.isFinite(clearance))
  console.log('PASS swept reed and rock clearances',label,{pieces,stones:stones.length,clearance})
  console.log(label,{pieces,cap,bare,low})
  assert.equal(bare,0)
  total+=pieces
}
assert(min>0)
console.log('PASS both reed envelopes, three seed heads and planting clear of pier',{total,samples,min})
