import * as T from 'three'
import { custom, distantCanopies, horizonCanopies, forestGroups, woodyDetail, type Kit } from './kit.ts'
import { rand, TAU, pi } from './math.ts'
import type { Ground } from './landform.ts'

// A closed woody mass, with the flush of new growth coming directly
// from its vertices. Cut faces are flatter and have shorter new tips.
export const habits = ['box', 'cushion', 'spire', 'fan', 'saddle', 'whorl']
const heights = [.59, .65, .79, .46, .64, .59]
const { cos, sin, abs, pow } = Math
function shell(habit:number, level:number) {
  const columns = [8,12,24][level], rings = [3,6,12][level]
  const p:number[] = [], uv:number[] = [], faces:number[] = []
  const rnd = rand(3257 + habit*41)
  function put(v:T.Vector3, light:number, curl = 0) {
    const index = p.length / 3
    p.push(v.x,v.y,v.z)
    uv.push(light,curl)
    return index
  }
  const foot=put(new T.Vector3(0,-.074,0),.04)
  const index=(i:number,j:number)=>1+(j-1)*columns+(i+columns)%columns
  function profile(a:number, t:number) {
    const s=sin(t*pi), u=cos(a), v=sin(a)
    const edge = (abs(u)**6+abs(v)**6)**(-1/6)
    let x=0, z=0, width=.49, h=t, depth=1
    switch(habit) {
      case 0: width*=edge*pow(s,.155)*(.947+.07*s); break
      case 1: width*=pow(s,.436)*(.887+.211*t); break
      case 2: width*=pow(s,.35)*(1.29-.949*t); x=.055*t*t; break
      case 3:
        width*=pow(s,.345)*(.624+.804*t)
        h-=.109*s*s*(1+cos(4*a))*.5
        x=.088*t
        break
      case 4:
        width*=pow(s,.29)*(.812+.468*t)
        h+=.286*pow(s,.53)*t*cos(2*a+.16)-.184*t*t
        z=.054*s*sin(2*a)
        depth=.819
        break
      case 5:
        width*=pow(s,.361)*(.98+.132*cos(5*a-2*t)+.063*sin(3*a+2*t))
        h+=.072*s*cos(5*a-2*t)
        break
    }
    width*=1+(.009+habit*.003)*sin(11*a+t*31)+.024*sin(a*3+t*7)
    return new T.Vector3(x+u*width, (h*1.074-.074)*heights[habit],z+v*width*depth)
  }
  for(let j=1;j<=rings;j++)for(let i=0;i<columns;i++) {
    const t=.5-.5*cos(pi*j/(rings+1))
    put(profile(TAU*i/columns,t),.086+.58*t)
  }
  const tip=put(profile(0,1),.722)
  for(let i=0;i<columns;i++) {
    faces.push(foot,index(i,1),index(i+1,1),tip,index(i+1,rings),index(i,rings))
    for(let j=1;j<rings;j++) {
      const a=index(i,j), b=index(i+1,j), c=index(i,j+1), d=index(i+1,j+1)
      faces.push(a,c,b,b,c,d)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setIndex(faces.slice())
  g.computeVertexNormals()
  const normals=Array.from(g.attributes.normal.array)
  const V=T.Vector3
  if(level)for(let j=2;j<=rings;j++)for(let i=0;i<columns;i++) {
    if(level===1 && (i+3*j)%3!==0 || level===2 && rnd()<.19)continue
    const base=index(i,j)
    const o=new V().fromArray(p,base*3)
    if(o.y<.048)continue
    const n=new V().fromArray(normals,base*3)
    const axis=new V().set(.014,.7,-.017).cross(n).normalize()
    const side=new V().crossVectors(n,axis)
    const phase=rnd()*TAU
    const length=(.047+.057*rnd())*(habit===0?.63:habit===2?1.14:1)
    const light=.27+.235*rnd()+.21*j/rings
    for(let f=0;f<(level===2?3:2);f++) {
      const a=phase+f*2.39996, d=length*(.72+.28*rnd())
      const across=axis.clone().multiplyScalar(cos(a)).addScaledVector(side,sin(a))
      const along=side.clone().multiplyScalar(cos(a)).addScaledVector(axis,-sin(a))
      const rise=.26+.42*rnd()
      const width=(habit===2?.15:.247)*d
      const normal=n.clone().addScaledVector(along,-rise).normalize()
      const point=(distance:number,w:number,fold:number,edge:number)=>{
        const v=o.clone().addScaledVector(along,d*distance).addScaledVector(across,w*width)
          .addScaledVector(n,d*(distance*rise+fold))
        v.y+=distance*d*.18
        // A low branch turns up over the soil instead of growing
        // through the bottom of the planter.
        if(v.y<o.y)v.y=o.y+(v.y-o.y)*Math.min(1,.91*o.y/d)
        const q=normal.clone().addScaledVector(across,w*.427).normalize()
        normals.push(q.x,q.y,q.z)
        return put(v,light+edge,distance)
      }
      // One folded blade, rooted at the exact same point as the envelope.
      const l=point(.467,-1,.081,.09), r=point(.478,1,.081,.106)
      const t=point(1,.075,.021,.299)
      const panel=(a:number,b:number,c:number)=>faces.push(a,b,c,c,b,a)
      if(level===2) {
        const vein=point(.54,0,.195,.266)
        panel(base,l,vein); panel(vein,l,t)
        panel(base,vein,r); panel(r,vein,t)
      }else {panel(base,l,t); panel(t,r,base)}
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(faces)
  return custom(g)
}
export const shrubs = habits.map((_,i)=>{
  const k=shell(i,2)
  distantCanopies.set(k,shell(i,1))
  horizonCanopies.set(k,shell(i,0))
  forestGroups.add(k)
  woodyDetail.add(k)
  return k
})

// Preserve the shop terrace's footprint and planting positions. Slip-cast
// stoneware has a recessed foot, a rounded lip and a bed of potting soil.
function makeTrough(simple:boolean) {
  const positions:number[]=[], uv:number[]=[], indices:number[]=[]
  const rings=simple?2:5, count=(rings+1)*4
  const profile=simple
    ? [[.818,.253,0,.071,0],[.895,.325,.46,.065,.7],[.874,.304,.426,.05,.36]]
    : [[.814,.249,0,.061,0],[.824,.259,.012,.064,0],
       [.824,.259,.037,.064,0],[.852,.286,.048,.073,.17],
       [.864,.298,.065,.075,.29],[.882,.312,.393,.079,.29],
       [.881,.311,.409,.078,.21],[.89,.32,.414,.076,.57],
       [.895,.325,.422,.075,.72],[.895,.325,.45,.075,.82],
       [.888,.318,.46,.068,.96],[.88,.31,.46,.06,1],
       [.875,.305,.455,.055,.66],[.874,.304,.426,.054,.42]]
  const bottom=0, fill=1
  positions.push(0,0,0,0,.426,0)
  uv.push(0,1,2,1)
  let last=0
  for(const [w,d,y,r,finish] of profile){
    const row=positions.length/3
    for(let j=0;j<4;j++)for(let i=0;i<=rings;i++){
      const t=pi*.5*(j+i/rings)
      positions.push((j===0||j===3?w-r:r-w)+r*cos(t),y,(j<2?d-r:r-d)+r*sin(t))
      uv.push(finish,0)
    }
    for(let i=0;i<count;i++){
      const l=(i+1)%count
      if(!last)indices.push(bottom,row+i,row+l)
      else indices.push(last+i,row+i,last+l,last+l,row+i,row+l)
    }
    last=row
  }
  const top=positions.length/3
  for(let i=0;i<count;i++){
    positions.push(positions[3*(last+i)],.426,positions[3*(last+i)+2])
    uv.push(2,0)
    indices.push(fill,top+(i+1)%count,top+i)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return custom(g)
}
export const shopTrough=makeTrough(false)
distantCanopies.set(shopTrough,makeTrough(true))
woodyDetail.add(shopTrough)

export function hedge(k:Kit, x:number, y:number, z:number, size:number, tint:number, a:number,
  bank?:Ground, front?:number, retreat=.14) {
  // Existing orchard & city RNG streams must stay aligned. Use the planting
  // position and heading, never another draw from the caller's stream.
  // Use local planting coordinates so the same bushes keep their
  // silhouettes when their entire building is rotated or relocated.
  const seed=Math.floor(67441*a+997*x-1637*z+y*67)
  const variation=rand(seed)
  const form=bank?2+Math.floor(4*variation()):Math.floor(6*variation())
  const height=size*(.844+.265*variation())
  const depth=size*(.707+.187*variation())
  if(bank) {
    const r=.189*size
    const m=k.at(x,y-.039*size,z).base.elements
    m[1]=(bank(x+r,z)-bank(x-r,z))/(2*r)
    m[9]=(bank(x,z+r)-bank(x,z-r))/(2*r)
    k.add(shrubs[form],0,0,0,size,height,depth,tint,[4,4,form,1],a)
    k.at()
  }else if(front!==undefined){
    // The larger avenue beds allow the crown to recede by the full gap.
    const back=retreat*size
    k.add(shrubs[form],x-back*sin(front),y,z-back*cos(front),
      .869*size,.914*height,.544*depth,tint,[4,4,form,1],front)
  }else k.add(shrubs[form],x,y,z,size,height,depth,tint,[4,4,form,1],a)
}
