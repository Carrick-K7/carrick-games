import * as T from 'three'
import { custom } from './kit.ts'

const { sin, cos, PI: pi } = Math
type Face = {position: number[], normal: number[], index: number[]}
type Prism = (x:number,y:number,r:number,z0:number,z1:number,n:number,phase?:number)=>void

// Fasteners and cover rotate as one instance. Keep the casting reference
// untouched for independent measurements of bores and counterbores.
export function casting(data:Face, diameter:number, depth:number, name:string, assemble:(add:Prism)=>void){
  const pos = data.position.slice(), normal = data.normal.slice(), triangles = data.index.slice()
  function prism(x: number, y: number, r: number, z0: number, z1: number, n: number, phase=0) {
    const center = pos.length/3
    const vertex = (a: number, k: number, z: number, vertical: number) => {
      pos.push((x+k*cos(a))/diameter, (y+k*sin(a))/diameter, z/depth)
      normal.push(vertical ? 0 : Math.round(32767*cos(a)),
        vertical ? 0 : Math.round(32767*sin(a)), vertical*32767)
    }
    vertex(0,0,z0,-1)
    vertex(0,0,z1,1)
    for(let i=0;i<n;i++) {
      const a = phase+2*pi*i/n, b = phase+2*pi*(i+1)/n, j = pos.length/3
      vertex(a,r,z0,-1); vertex(b,r,z0,-1)
      vertex(a,r,z1,1); vertex(b,r,z1,1)
      triangles.push(center,j+1,j,center+1,j+2,j+3)
      for(const t of [a,b]) {
        vertex(t,r,z0,0); vertex(t,r,z1,0)
        if(n===6){
          for(let k=0;k<2;k++){
            normal[normal.length-6+3*k]=Math.round(32767*cos((a+b)*.5))
            normal[normal.length-5+3*k]=Math.round(32767*sin((a+b)*.5))
          }
        }
      }
      triangles.push(j+4,j+6,j+5,j+6,j+7,j+5)
    }
  }
  assemble(prism)
  const geometry = new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(pos,3))
    .setAttribute('normal',new T.Int16BufferAttribute(normal,3,true))
    .setIndex(triangles)
  geometry.name=name
  return custom(geometry)
}
