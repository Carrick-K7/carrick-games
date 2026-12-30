import * as T from 'three'
import { custom, distantCanopies, fineFoliage, woodyDetail, forestGroups, type Kit } from './kit.ts'
import type { Ground } from './landform.ts'
import { TAU, pi, pick, rand, sin, cos } from './math.ts'

type V = T.Vector3
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
const moss=[0x838873,0x948972,0x6a6a61,0x74776b]
const bark=[0x634a38,0x553d2a,0x866951]
const leaves=[0xba732f,0x896634,0x756132,0xc7924d,0x925338,0xa69b51]

// Individual bent leaves, split hazel twigs and mossy stone. Every
// instance rests on the actual two triangles of its patch of ground.
function fallen(type:number, simple=false) {
  const p:number[]=[], uv:number[]=[], tri:number[]=[]
  function vertex(q:V,u:number,w:number){
    const id=p.length/3
    p.push(q.x,q.y,q.z)
    uv.push(u,w)
    return id
  }
  const quad=(a:number,b:number,c:number,d:number)=>tri.push(a,b,c,c,b,d)
  function limb(a:V,b:V,start:number,end:number) {
    const length=b.clone().sub(a).normalize()
    const side=v(0,1,0).cross(length).normalize()
    const up=length.clone().cross(side)
    // A splintered break, a raised collar at each fork and a slight twist.
    // Bark and pale end grain share the same rim, with separate normals.
    const sides=simple?5:9, rings=simple?[0,1]:[0,.101,.73,1]
    const base=p.length/3, phase=a.x*35.31+b.y*72.7
    const point=v(0,0,0)
    for(const [j,f] of rings.entries()){
      const q=a.clone().lerp(b,f)
      const radius=(start+(end-start)*f)*(simple?1:j===1?1.104:j===0?.907:j===2?1.027:.973)
      for(let i=0;i<sides;i++){
        const t=TAU*i/sides+phase+.127*f
        const r=radius*(1+.082*cos(3*t+f)+.04*sin(5*t-1.24*f))
        const split=simple?0:f===0?-.16*fuzz(t):f===1?.373*fuzz(t):0
        point.copy(q).addScaledVector(side,r*cos(t)).addScaledVector(up,r*sin(t)).addScaledVector(length,split*r)
        vertex(point,.5+.5*cos(t),f)
      }
    }
    function fuzz(t:number){return .716*cos(3*t+.77)+.384*sin(t*5+phase)}
    const top=base+(rings.length-1)*sides
    const first=vertex(a,.5,2), last=vertex(b,.5,2)
    const rim=p.length/3
    for(let i=0;i<sides;i++)for(const idx of [base+i,top+i]){
      vertex(point.fromArray(p,idx*3),uv[idx*2],3)
    }
    for(let i=0;i<sides;i++){
      const k=(i+1)%sides, j=rim+2*i,l=rim+2*k
      tri.push(first,l,j,last,j+1,l+1)
      for(let m=base;m<top;m+=sides)quad(m+i,m+k,m+i+sides,m+k+sides)
    }
  }
  if(type===0){
    // Alternating lobes and a raised central vein. Separate reversed
    // triangles keep the back illuminated when seen along a steep bank.
    const rows=simple?4:20
    const width=[.061,.162,.195,.212,.25,.226,.175,.152,.126,.071,.008]
    for(let j=0;j<=rows;j++){
      const t=j/rows, z=.114*sin(t*4), x=t-.44, i=Math.min(9,Math.floor(t*10))
      const depth=(width[i]+(width[i+1]-width[i])*(t*10-i))*(simple||j%2===0?1:.877)
      const rise=.178*(t-.4)**2+.041*t+.023
      const r=vertex(v(x,rise+.017,z),t,1)
      vertex(v(x-.047*sin(t*pi),rise-.026*cos(t*6-2)+.067*t*t*t,z-depth),t,0)
      vertex(v(x-.024*sin(t*pi),rise-.039*sin(t*8),z+depth*1.16),t,0)
      if(j){
        quad(r-3,r,r-2,r+1)
        quad(r-1,r+2,r-3,r)
      }
    }
    const back=p.length/3
    for(let i=0;i<back;i++)vertex(new T.Vector3().fromArray(p,3*i),uv[2*i],uv[2*i+1])
    for(let i=0,n=tri.length;i<n;i+=3)tri.push(tri[i]+back,tri[i+2]+back,tri[i+1]+back)
    if(!simple)limb(v(-.619,.034,-.047),v(-.406,.078,.016),.013,.018)
  }else if(type===1){
    const a=v(-.48,.064,.074), b=v(-.131,.038,-.051), c=v(.172,.072,.015)
    limb(a,b,.047,.041)
    limb(b,c,.043,.032)
    limb(c,v(.51,.126,-.089),.034,.019)
    limb(c,v(.38,.168,.206),.027,.012)
    if(!simple){
      limb(b,v(.021,.151,-.237),.026,.014)
      limb(a,v(-.406,.136,.094),.019,.011)
    }
  }else{
    const rock=new T.IcosahedronGeometry(1,simple?0:2)
    const xyz=rock.getAttribute('position')
    for(let i=0;i<xyz.count;i++) {
      const a=new T.Vector3().fromBufferAttribute(xyz,i)
      const rough=1+.084*cos(a.z*13+a.y*5)+.097*sin(a.x*5-a.z*4)
      const y=.234+a.y*(a.y>0?.161:.246)*rough
      const face=v(.488*a.x*rough+.072*a.y,y,.384*a.z*rough)
      tri.push(vertex(face,.47+.43*a.y+.21*sin(11*a.x+7*a.z)+.082*cos(a.z*33),a.z))
    }
    rock.dispose()
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(tri)
  geo.computeVertexNormals()
  return geo
}
export const litter=[0,1,2].map(type=>{
  const near=fallen(type), far=fallen(type,true), id=custom(near)
  distantCanopies.set(id,custom(far))
  fineFoliage.add(id)
  forestGroups.add(id)
  woodyDetail.add(id)
  const feet=[near,far].map(geo=>{
    const p=geo.attributes.position
    const foot:V[]=[]
    for(let i=0;i<p.count;i++){
      const q=new T.Vector3().fromBufferAttribute(p,i)
      if(q.y<.081 && !foot.some(a=>a.distanceToSquared(q)<.00009))foot.push(q)
    }
    return foot
  })
  return {id,feet}
})

// The slope is the local tangent. Move the piece down until one of its
// underside samples just meets the mesh, even where a triangle changes.
function settle(k:Kit,land:Ground,x:number,z:number,type:number,size:number,turn:number,c:number) {
  const r=size*.309, gx=(land(x+r,z)-land(x-r,z))/(2*r),gz=(land(x,z+r)-land(x,z-r))/(2*r)
  if(gx*gx+gz*gz>1.11)return
  const cs=cos(turn)*size,sn=sin(turn)*size
  let y=Infinity
  const {id,feet}=litter[type]
  for(const foot of feet){
    let top=-Infinity
    for(const a of foot){
      const u=cs*a.x+sn*a.z, w=cs*a.z-sn*a.x
      top=Math.max(top,land(x+u,z+w)-u*gx-w*gz-size*a.y)
    }
    y=Math.min(y,top)
  }
  const base=k.at(x,y-.00061,z).base.elements
  base[1]=gx
  base[9]=gz
  k.add(id,0,0,0,size,size,size,c,[60,1,type],turn)
}
export const valleyFloor=()=>0
export function scatter(k:Kit,land:Ground,x:number,z:number,cover:number,free?:(x:number,z:number)=>boolean) {
  const r=rand(Math.floor(17371*x+97129*z))
  if(land(x,z)<.18 && land!==valleyFloor || r()>.44+.48*cover)return
  const near=k.near
  k.near=true
  const turn=TAU*r(), radius=.41+.49*r()
  const a=x+cos(turn)*radius,b=z+sin(turn)*radius
  const n=3+Math.floor(cover*6+r()*4)
  for(let j=0;j<n;j++) {
    const t=turn+j*2.4, dist=.11+.76*r()**2
    const u=a+cos(t)*dist,w=b+sin(t)*dist
    if(free&&!free(u,w) || land!==valleyFloor && land(u,w)<.16)continue
    if(!j && r()<.68)settle(k,land,u,w,1,.242+r()*.218,r()*TAU,pick(bark,r))
    else if(j<3 && r()<.74)settle(k,land,u,w,2,.065+r()*.228,r()*TAU,pick(moss,r))
    else settle(k,land,u,w,0,.044+r()*.078,r()*TAU,pick(leaves,r))
  }
  k.near=near
  k.at()
}

// Cohesive clumps, wind-shorn fringes and a low, open shelf along
// the water. Original seed consumption and gameplay addresses are fixed.
export function shelter(x:number,z:number,y:number,gap:number) {
  const wave=.25*sin(.158*x+.243*z)+.193*cos(.255*x-.098*z)+.113*sin(.467*x+.136*z)
  return Math.min(1,Math.max(0,.656+wave-.33*gap-.176*Math.max(0,2.83-y)))
}
