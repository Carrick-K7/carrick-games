import assert from 'node:assert/strict'
import { Box3, Matrix4, Vector3 } from 'three'
import { Kit, shapes, distantCanopies } from '../src/kit.ts'
import { parkingLots, spaces, garages } from '../src/parking.ts'
import { offset, sampleAt, localPoint } from '../src/curves.ts'
import { current, currentGarden, cascade } from '../src/gardenStone.ts'
import { pierHardware } from '../src/bridgeBearings.ts'
import { deckY } from '../src/express.ts'

const near=(a,b)=>Math.abs(a-b)<.00001
function list(k){
  const parts=[]
  for(const {mat,kind,fx} of k.buckets.values()){
    const mesh=shapes[kind]
    mesh.computeBoundingBox()
    for(let i=0;i<mat.length;i+=16){
      const m=new Matrix4().fromArray(mat,i)
      const b=mesh.boundingBox.clone().applyMatrix4(m)
      for(let j=0;j<16;j++)assert(Number.isFinite(mat[i+j]))
      const p=new Vector3().setFromMatrixPosition(m)
      parts.push({kind,b,p,fx:fx[i/4]})
    }
  }
  return parts
}

const lot=new Kit(null)
parkingLots(lot)
const all=list(lot)
let bays=0,bands=0
assert.equal(garages.length,6)
assert.equal(spaces.length,50)
for(const g of garages){
  const f=all.map(o=>({...o,...localPoint(o.p,g.p,g.p.a)}))
  const slot=(x,z,y)=>f.find(t=>near(t.x,x)&&near(t.z,z)&&near(t.p.y,y))
  for(const bay of spaces.filter(h=>h.garage===g)){
    const stop=sampleAt(bay.stop,bay.stop.span)
    const {x,z}=localPoint(stop,g.p,g.p.a)
    assert(near(z,10.56))
    assert(slot(x,12.18,.98),'missing charger at '+g.name)
    const block=slot(x,11.84,.258)
    assert(block&&Math.abs(block.b.min.y-.19)<.001)
    const plinth=slot(x,12.182,.444)
    assert(plinth&&Math.abs(plinth.b.min.y-.38)<.001)
    for(const s of [-1,1]){
      const line=slot(x+s*.92,10.56,.204)
      assert.equal(line?.fx,44)
      assert(near(line.b.max.y,.2165))
      bands++
    }
    bays++
  }
}
assert.equal(bays,50)
const panel=new Kit(null)
currentGarden(panel)
const blades=list(panel).filter(v=>v.kind===current)
assert.equal(blades.length,3)
let faces=0
for(const key of [current,distantCanopies.get(current)]){
  const g=shapes[key],p=g.attributes.position,ii=g.index.array
  const edges=new Map()
  let volume=0
  for(let j=0;j<ii.length;j+=3){
    const ids=[ii[j],ii[j+1],ii[j+2]]
    for(let i=0;i<3;i++){
      const x=ids[i],y=ids[(i+1)%3]
      assert(x<p.count&&y<p.count&&x!==y)
      const name=x<y?x+'-'+y:y+'-'+x
      const edge=edges.get(name)||[]
      edge.push(x<y?1:-1)
      edges.set(name,edge)
    }
    const [a,b,c]=ids.map(id=>new Vector3().fromBufferAttribute(p,id))
    const cross=b.sub(a).cross(c.sub(a))
    assert(cross.length()>1e-9)
    volume+=a.dot(cross)/6
    faces++
  }
  assert(volume>.1&&volume<.3)
  for(const edge of edges.values())assert(edge.length===2&&edge[0]+edge[1]===0)
  g.computeBoundingBox()
  assert(near(g.boundingBox.min.y,0)&&near(g.boundingBox.max.y,2.598))
}
const pool=new Kit(null)
cascade(pool,0,0,8.69)
const jets=list(pool).filter(t=>t.p.y===0&&t.fx===3&&t.b.max.y>1.1)
assert.equal(jets.length,9)
for(const {kind} of jets){
  for(const key of [kind,distantCanopies.get(kind)]){
    const mesh=shapes[key]
    mesh.computeBoundingBox()
    const b=mesh.boundingBox
    assert(b.min.y<.438&&b.min.y>.393&&b.max.y>1.19)
  }
}
// Match physical landing, wet centre and the position used by the radial
// wave field. At the rim the low chain must clear the stone as well.
const land=list(pool).filter(t=>t.fx===3&&near(t.p.y,.443))
assert.equal(land.length,9)
const jet=jets[0].kind
let clearance=Infinity,impact=0
for(const axis of [jet,distantCanopies.get(jet)]){
  const g=shapes[axis],p=g.getAttribute('position')
  for(let i=0;i<p.count;i++)if(p.getX(i)>.571&&p.getX(i)<.636)
    clearance=Math.min(clearance,p.getY(i)-1.194)
  let last=new Vector3().fromBufferAttribute(p,0)
  for(let i=1;i<=2048;i++){
    const a=g.parameters.path.getPoint(i/2048)
    if(i>1&&last.y>.438&&a.y<=.438){
      const radius=last.x+(a.x-last.x)*(last.y-.438)/(last.y-a.y)
      assert(Math.abs(radius-1.037)<.003)
      for(let j=0;j<9;j++){
        const angle=2*Math.PI*j/9
        const point=new Vector3(radius*Math.cos(angle),.438,radius*Math.sin(angle))
        assert(land.some(l=>l.b.containsPoint(point)))
        impact++
      }
    }
    last=a
  }
}
assert(clearance>.003&&clearance<.055&&impact===18,{clearance,impact})
const block=new Kit(null,false,true)
for(const x of [10,201,389])cascade(block.at(x,0,9),0,0,8.69)
block.flush()
const groups=[...block.buckets.values()].filter(b=>b.kind===jet)
assert.equal(groups.length,3)
for(const x of [10,201,389,201,10]){
  block.detail(new Vector3(x,2,11),150)
  for(const b of groups){
    assert.equal(b.mesh.count,9)
    assert(b.mesh.geometry===(near(b.mat[12],x)?b.full:b.reduced))
  }
}
let posts=0
for(const d of [-30,-19,-8,8,19,30]){
  const k=new Kit(null)
  const h=(deckY(d)+deckY(d+1))*.5
  pierHardware(k,h,.655,Math.atan(deckY(d+1)-deckY(d)))
  const pieces=list(k),box=pieces.reduce((b,v)=>b.union(v.b),new Box3())
  // Drain risers must meet the slab, while the top of every bearing
  // remains at the underside, including the steeper of the two grades.
  const risers=pieces.filter(v=>v.kind==='pole'&&Math.abs(v.p.z)>3)
  assert.equal(risers.length,2)
  assert(risers.every(v=>near(v.b.max.y,-.655+.138)))
  assert(box.min.y>=-h&&box.max.y<-.51)
  assert(pieces.filter(v=>!risers.includes(v)).every(v=>v.b.max.y<-.57))
  for(const s of [-1,1]){
    const edge=offset({x:d+.5,z:0},0,s*Math.max(Math.abs(box.min.x),box.max.x),0)
    assert(Math.abs(edge.x)>3.06)
  }
  posts++
}
console.log('PASS parking paths, chamfered stops, closed rotary fins, cascade contact and elevated deck', {bays,bands,faces,jets:jets.length,posts,impact,clearance})
