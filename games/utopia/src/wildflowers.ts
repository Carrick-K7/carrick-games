import { BufferGeometry, Float32BufferAttribute } from 'three'
import { cos, sin, TAU } from './math.ts'
import { custom } from './kit.ts'

type Vertex=[number,number,number]
type Blade={x:number,z:number,dx:number,dz:number,reach:number,h:number,width:number}
type Flower={x:number,z:number,cx:number,cz:number,h:number,size:number,tone:number}

// Every pair has a local palette and a distinctive corolla. The meadow
// keeps exactly the same root and flower centres in its two meshes.
export const varieties=[
  {petals:5,radius:1,open:.31,fold:.26,palette:[1,2]}, // wild rose
  {petals:9,radius:1,open:.11,fold:.19,palette:[3,1]}, // field daisy
  {petals:6,radius:.91,open:.62,fold:.25,palette:[4,5]}, // bell
  {petals:4,radius:.95,open:.35,fold:.27,palette:[2,6]}, // evening primrose
  {petals:7,radius:.97,open:.21,fold:.31,palette:[5,3]}, // aster
  {petals:5,radius:.88,open:.57,fold:.42,palette:[6,4]}, // buttercup
]
export type MeadowSite={leaves:Blade[],buds:Flower[]}

export function herb(site:MeadowSite,kind:number){
  const pos:number[]=[],uv:number[]=[],index:number[]=[]
  const profile=varieties[kind]
  // Closed rings with one shared vertex at each pole. The ribs,
  // undersides and stems therefore have a physical thickness.
  function body(tone:number,rows:number,cols:number,
    vertex:(t:number,c:number,s:number)=>Vertex,level=(t:number)=>t){
    let prev=0
    for(let j=0;j<=rows;j++){
      const t=j/rows, first=pos.length/3, count=j===0||j===rows?1:cols
      for(let i=0;i<count;i++){
        const a=TAU*i/cols
        pos.push(...vertex(t,cos(a),sin(a)))
        uv.push(level(t),tone)
      }
      if(j>0)for(let i=0;i<cols;i++){
        const next=(i+1)%cols
        if(j===1)index.push(prev,first+i,first+next)
        else if(j===rows)index.push(prev+i,first,prev+next)
        else index.push(prev+i,first+i,first+next,prev+i,first+next,prev+next)
      }
      prev=first
    }
  }

  for(const {x,z,dx,dz,reach,h,width} of site.leaves){
    body(0,6,6,(t,c,s)=>{
      const spread=Math.pow(Math.sin(Math.PI*t),.55)
      const side=c*width*(1.24-.74*t)*spread
      const keel=width*(.284*c*c+.139*s)*spread
      const r=t*t*reach-keel
      return [x+dx*r-dz*side,(h+.052)*t-.052+.33*keel,z+dz*r+dx*side]
    })
  }
  for(const {x,z,cx,cz,h,size,tone} of site.buds){
    body(0,6,6,(t,c,s)=>{
      const r=.008*Math.pow(Math.sin(t*Math.PI),.26)
      return [x+(cx-x)*t+r*c,(h+.052)*t-.052,z+(cz-z)*t+r*s]
    })
    const n=profile.petals
    for(let i=0;i<n;i++){
      const a=TAU*i/n+tone,dx=cos(a),dz=sin(a),angular=Math.sin(Math.PI/n)
      const lift=profile.open+.062*cos(i*2.765+tone)
      body(tone,6,6,(t,c,s)=>{
        const bell=Math.pow(Math.sin(Math.PI*t),.61)
        const side=c*bell*angular*(.21+.51*t)
        const radial=t*profile.radius+.018
        const height=lift*t*t+bell*(profile.fold*side*side+.046*s)+.061*t
        return [cx+size*(dx*radial-dz*side),h+size*height,cz+size*(dz*radial+dx*side)]
      })
    }
    body(7,6,10,(t,c,s)=>{
      const r=size*.274*Math.sin(Math.PI*t)
      return [cx+r*c,h+size*(.059-.134*cos(Math.PI*t)),cz+r*s]
    })
    for(let i=0;i<7;i++){
      const a=i*TAU/7
      body(8,3,5,(t,c,s)=>{
        const r=size*.048*Math.sin(Math.PI*t)
        return [cx+size*.16*cos(a)+r*c,h+size*(.105+.124*t),cz+size*.16*sin(a)+r*s]
      })
    }
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  geo.name='meadow-'+kind
  return custom(geo)
}
