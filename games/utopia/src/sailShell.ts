import * as T from 'three'
import { type Kit, custom, distantCanopies, horizonCanopies, mapCanopies, cream, ink, paper } from './kit.ts'
import { elevation as e } from './facadeSurface.ts'
import { pi } from './math.ts'

type Point = [x:number,y:number,z:number]
type Surface = (s:number,t:number)=>Point

// The five crests and four valleys are a single double skin. The contours
// share the same parametric plan with the clerestory, including the heel.
// s runs from the rear to the front, t from the west to the east eave.
export function envelope(s:number,t:number):Point {
  const u=2*t-1, wave=Math.sin(pi*s)
  const opening=Math.sin(pi*s*.5)**1.4
  const crest=.5+.5*Math.cos(5*pi*u)
  const x=u*(4.87+2.07*wave)
  const z=(2*s-1)*5.07*(1-.34*u*u)
  const y=2.524+opening*(5.61*(1-.535*u*u)+1.71*crest)+1.04*wave
  return [x,y,z]
}

function skin(length:number,width:number,glass:boolean){
  const positions:number[]=[],uv:number[]=[],indices:number[]=[]
  const push=(s:number,t:number,q:Point)=>{
    positions.push(...q)
    uv.push(s,t)
  }
  // Separate cap and rim normals keep the rolled lip's lower face flat.
  function patch(a:number,b:number,front:boolean,at:(u:number,v:number)=>void) {
    const offset=positions.length/3
    for(let i=0;i<=a;i++)for(let j=0;j<=b;j++) {
      at(i/a,j/b)
      if(i<a && j<b){
        const m=offset+i*(b+1)+j, n=m+b+1
        if(front)indices.push(m,n,m+1,m+1,n,n+1)
        else indices.push(m,m+1,n,m+1,n+1,n)
      }
    }
  }
  const point:Surface=(s,t)=>{
    const [x,y,z]=envelope(s,t)
    return glass?[x,y-.223,z]:[x,y,z]
  }
  const place=(s:number,t:number,r:number):Point=>{
    const [x,y,z]=point(s,t)
    const low=glass?2.036:y-.238
    return [x,low+(y-low)*r,z]
  }
  for(const side of [0,1]){
    patch(length,width,!!side,(s,t)=>push(!glass&&side?t:-1,s,place(s,t,side)))
    patch(width,1,!!side,(t,r)=>push(glass?t:-1,r,place(side,t,r)))
    patch(length,1,!side,(s,r)=>push(glass?s:-1,r,place(s,side,r)))
  }
  const geometry=new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(positions,3))
    .setAttribute('uv',new T.Float32BufferAttribute(uv,2)).setIndex(indices)
  geometry.computeVertexNormals()
  geometry.name=glass?'sail-clerestory':'sail-roof'
  return custom(geometry)
}
function register(glass:boolean) {
  const key=skin(48,140,glass)
  distantCanopies.set(key,skin(24,70,glass))
  horizonCanopies.set(key,skin(12,40,glass))
  mapCanopies.set(key,skin(6,20,glass))
  return key
}
export const sails=[register(false),register(true)]

export function sailHall(k:Kit){
  k.add('disc',0,1.08,0,15,1.76,12,0x3a626d,[32,42,1,3])
  k.add('disc',0,2,0,15.4,.25,12.52,cream,e.stone(15.4,.25,12.52))
  k.add(sails[1],0,0,0,1,1,1,0x376979,[32,19,4,12])
  k.add(sails[0],0,0,0,1,1,1,0xfff6df,[36,.448,2])
  for(let j=0;j<4;j++){
    const w=8-j*.4, y=.24+j*.17, z=7.06-j*.33
    k.box(0,y,z,w,.29,.96,0xe6deca,e.stone(w,.29,.96))
    k.box(0,y+.116,z+.481,w-.056,.027,.027,0xc3aa78,e.bronze)
  }
  const near=k.near
  k.near=true
  // Light line follows both long edges. The joint between each pair of
  // edges falls inside the roof skin, not on its reflective upper face.
  for(const edge of [0,1]){
    for(let j=0;j<48;j++){
      const [x,y,z]=envelope(j/48,edge), [u,v,w]=envelope((j+1)/48,edge)
      k.rod(x,y-.143,z,u,v-.143,w,.068,0xead4a1,16)
    }
    for(let j=0;j<=20;j++){
      const [x,y,z]=envelope(edge,j/20)
      k.box(x,(2.053+y-.22)/2,z,.072,y-2.241,.131,0xb4c2b7,e.steel)
    }
  }
  // Forward glazing sits just outside the elliptical footing.
  k.add('round',0,1.796,6.175,5.342,.109,1.15,paper,e.steel)
  k.box(0,1.724,6.559,4.73,.059,.118,0xf4c77e,16)
  for(const side of [-1,1]){
    k.box(side*2.29,1.305,6.29,.111,.934,.112,0xb29a65,e.bronze)
    k.box(side*.683,1.309,6.016,1.354,.805,.042,0x34617a,[e.flat,1,1,131])
    k.box(side*.683,.958,6.043,1.329,.093,.036,0xb29567,e.bronze)
    k.box(side*.683,1.745,6.207,1.362,.053,.06,0xffe7b7,16)
    for(const x of [1.373,.031])k.box(side*x,1.309,6.052,.046,.82,.051,0xb29567,e.bronze)
    k.rod(side*.151,1.054,6.099,side*.151,1.477,6.099,.028,cream,e.steel)
    for(const y of [1.132,1.411])k.box(side*.151,y,6.065,.032,.032,.077,ink)
    k.rod(side*3.173,1.046,7.354,side*3.173,1.55,6.336,.044,0xb9b8ac,e.steel)
    for(let i=0;i<4;i++)k.cyl(side*3.173,.709+i*.17,7.312-i*.33,.041,.666,ink,e.dark)
  }
  k.near=near
}
