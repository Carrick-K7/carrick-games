import { BufferGeometry, Float32BufferAttribute } from 'three'
import { type Kit, custom, ink, iron } from './kit.ts'
import { civicPair } from './civicObjects.ts'
import { elevation as finish } from './facadeSurface.ts'
import { pi } from './math.ts'

// A curved visor, rolled at the rim and open below the illuminated lens.
// Along the optical axis (+X) the crown projects farther than its cheeks.
function shell(slices:number){
  const positions:number[]=[],uv:number[]=[],indices:number[]=[]
  const edges=[[.064,0],[.068,0],[.068,.94],[.067,1],[.064,1]] as const
  const stride=edges.length
  for(let i=0;i<=slices;i++){
    const a=(i/slices-.5)*1.18*pi,c=Math.cos(a),s=Math.sin(a)
    for(const [r,d]of edges){
      positions.push(d*(.066+.039*c),c*r,s*r)
      uv.push(d,i/slices)
    }
    if(i===slices)continue
    for(let j=0;j<stride;j++){
      const u=i*stride+j,v=i*stride+(j+1)%stride
      indices.push(u,u+stride,v,v,u+stride,v+stride)
    }
  }
  for(let i=1;i<stride-1;i++){
    const r=slices*stride
    indices.push(0,i,i+1,r,r+i+1,r+i)
  }
  const g=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(positions,3))
    .setAttribute('uv',new Float32BufferAttribute(uv,2)).setIndex(indices)
  g.computeVertexNormals()
  return custom(g)
}
export const visor=civicPair(shell(20),shell(7))

export function signalTrim(k:Kit){
  const near=k.near
  k.near=true
  for(let j=-1;j<=1;j++){
    const y=1.85+j*.142
    k.add('c',3.37,y,-3.31,.116,.03,.116,0x15212a,finish.dark,0,0,pi/2)
    k.add(visor,3.356,y,-3.31,1,1,1,ink,finish.dark)
    k.box(3.212,y,-3.31,.026,.057,.162,iron,finish.steel)
  }
  for(const s of [-1,1]){
    k.box(3.359,1.85,-3.31+s*.093,.015,.448,.014,0xb9c6c8,finish.steel)
    k.box(3.359,1.85+s*.227,-3.31,.015,.014,.189,0xb9c6c8,finish.steel)
  }
  k.cyl(3.29,.463,-3.31,.124,.042,ink,finish.dark)
  k.cyl(3.29,.493,-3.31,.103,.022,0xf2b941,finish.bronze)
  k.near=near
}
