import * as T from 'three'
import { custom, distantCanopies, woodyDetail, fineFoliage, type Kit } from './kit.ts'
import { rand, TAU, sin, cos } from './math.ts'

// Along both banks the positive transverse axis points inland. Intersect
// the offset lines once at each corner, including the closing edge.
export function apron(poly:number[][]){
  const vertices:number[]=[],uv:number[]=[],faces:number[]=[]
  const profile=[[.933,-.052],[.497,.003],[.145,.019],[0,.012],[-.18,-.006],
    [-.44,-.119],[-.88,-.358],[-1.107,-.608],[-1.46,-.851],[-1.931,-1.118],[-2.37,-1.511]]
  const N=profile.length
  function station(i:number){
    const [x,z]=poly[i],[ax,az]=poly[(i+poly.length-1)%poly.length],[bx,bz]=poly[(i+1)%poly.length]
    const d=Math.hypot(x-ax,z-az),f=Math.hypot(bx-x,bz-z)
    const nx=-(z-az)/d-(bz-z)/f,nz=(x-ax)/d+(bx-x)/f
    const s=2/(nx*nx+nz*nz)
    return {x,z,dx:nx*s,dz:nz*s}
  }
  for(let i=0;i<poly.length;i++){
    const a=station(i),b=station((i+1)%poly.length)
    const amount=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/1.85)
    for(let j=0;j<amount;j++){
      const t=j/amount,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t
      const dx=a.dx+(b.dx-a.dx)*t,dz=a.dz+(b.dz-a.dz)*t
      const tide=.632*sin(x*.36+z*.427)+.36*sin(z*.917-x*.733)
      for(const [s,y] of profile){
        const width=s<0?s*(1+.131*tide):s
        vertices.push(x+dx*width,y*(s<-.1?1+.121*tide:1),z+dz*width)
        uv.push(tide,-s)
      }
    }
  }
  const n=vertices.length/3
  for(let a=0;a<n;a+=N)for(let j=0;j<N-1;j++){
    const s=a+j,t=(a+N)%n+j
    faces.push(s,t,s+1,s+1,t,t+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}
const margins=new WeakMap<number[][],string>()
export function bankRim(k:Kit,poly:number[][]){
  let id=margins.get(poly)
  if(!id){
    id=custom(apron(poly))
    margins.set(poly,id)
  }
  k.at().add(id,0,0,0,1,1,1,0xadca84,[60,4])
}

function plants(fine:boolean){
  const P:number[]=[],U:number[]=[],N:number[]=[],tri:number[]=[]
  const r=rand(52136)
  const node=(x:number,y:number,z:number,nx:number,ny:number,nz:number,kind:number)=>{
    const i=P.length/3
    P.push(x,y,z)
    N.push(nx,ny,nz)
    U.push(y,kind)
    return i
  }
  for(let j=0;j<(fine?23:11);j++){
    const a=j*2.399963+.816*r(),d=.043+.189*r()
    const c=cos(a),s=sin(a),h=.344+.624*r(),lean=.142+.166*r()
    const steps=fine?7:3
    for(let m=0;m<=steps;m++){
      const t=m/steps,b=d+t*t*lean
      const w=(.019+t*.019)*(1-t**4)+.0007
      const x=c*b,y=-.177+h*(1.36*t-.361*t**3),z=s*b
      for(const q of [-1,0,1]){
        const rib=q===0?.009*(1-t):0
        const k=node(x-s*w*q+c*rib,y,z+c*w*q+s*rib,c-.53*q*s,.32+t*t,s+.53*q*c,j%6===1?1:0)
        if(m && q!==-1){
          tri.push(k-4,k-3,k,k-4,k,k-1,k-4,k,k-3,k-4,k-1,k)
        }
      }
    }
  }
  for(let j=0;j<3;j++){
    const a=j*TAU/3+.116,h=.663+.118*j
    const angles=fine?9:5
    for(const [row,[height,d,kind]] of [[-.196,.009,0],[h,.009,0],[h+.015,.019,2],
      [h+.167,.019,2],[h+.187,.009,2],[h+.206,.00082,3]].entries()){
      const start=P.length/3
      for(let i=0;i<angles;i++){
        const t=TAU*i/angles
        node(cos(a)*(.068+.052*height)+cos(t)*d,height,sin(a)*(.068+.052*height)+sin(t)*d,cos(t),.23,sin(t),kind)
        const l=start+i,b=start+(i+1)%angles
        if(row)tri.push(l-angles,l,b,b,b-angles,l-angles)
      }
      if(row===5)for(let b=1;b<angles-1;b++)tri.push(start,start+b+1,start+b)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(P,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(N,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(U,2))
  g.setIndex(tri)
  return custom(g)
}
export const reeds=plants(true)
distantCanopies.set(reeds,plants(false))
woodyDetail.add(reeds)
fineFoliage.add(reeds)
export function sedge(k:Kit,x:number,y:number,z:number,s:number,a:number){
  const near=k.near
  k.near=true
  k.add(reeds,x,y,z,s,s,s,0x789344,[4,5],a)
  k.near=near
}

// Reserve the swept footprint of the actual planting before laying stones.
// The bounds include both reed meshes and all three cuts of all four rocks.
// Work in world XZ even at a corner between two bank tangents. Local coordinates
// are kept for Kit so moving a lake preserves its arrangement and rock types.
export function shoreBed(k:Kit){
  type Crown={x:number;z:number;radius:number}
  type Stone={frame:T.Matrix4;x:number;y:number;z:number;w:number;h:number;d:number;color:number;a:number}
  const crowns=new Map<number,Crown[]>(),stones:Stone[]=[]
  const p=new T.Vector3()
  const cell=(x:number,z:number)=>Math.floor(x/4)*4096+Math.floor(z/4)
  function plant(x:number,y:number,z:number,s:number,a:number){
    p.set(x,y,z).applyMatrix4(k.base)
    const key=cell(p.x,p.z)
    let clump=crowns.get(key)
    if(!clump)crowns.set(key,clump=[])
    // Unscaled shader travel is below .081 at the top of the tallest stem.
    clump.push({x:p.x,z:p.z,radius:.49*s+.082})
    sedge(k,x,y,z,s,a)
  }
  function stone(x:number,y:number,z:number,w:number,h:number,d:number,color:number,a:number){
    stones.push({frame:k.base.clone(),x,y,z,w,h,d,color,a})
  }
  function finish(){
    const frame=k.base.clone()
    for(const t of stones){
      p.set(t.x,t.y,t.z).applyMatrix4(t.frame)
      const key=cell(p.x,p.z)
      const radius=.706*Math.max(t.w,t.d)
      let room=radius
      // Even the widest corner stone and tallest plant span < 3 units.
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        const group=crowns.get(key+4096*i+j)
        if(group)for(const c of group)
          room=Math.min(room,Math.hypot(c.x-p.x,c.z-p.z)-c.radius-.016)
      }
      // A tight cluster is an opening onto mud, not a row of thin spikes.
      if(room<.73*radius)continue
      const fit=room/radius
      k.base.copy(t.frame)
      k.add('boulder',t.x,t.y,t.z,t.w*fit,t.h,t.d*fit,t.color,60,t.a)
    }
    k.base.copy(frame)
  }
  return {plant,stone,finish}
}

function lakeSurface(water:boolean){
  const N=192, P:number[]=[], uv:number[]=[],faces:number[]=[]
  const bands=water?[[.421,.286],[.924,.286],[.978,.286]]
    :[[.911,.203],[.941,.239],[.967,.309],[.987,.326],[.998,.293],[1.014,.198]]
  // Triangle fans and bank rings have matching phases. Keep the
  // original walkway clear on the outside, below the last ring.
  for(let i=0;i<N;i++){
    const a=i*TAU/N,t=.47*sin(9*a)+.30*sin(17*a)+.206*cos(25*a)
    for(const [j,[width,y]] of bands.entries()){
      const edge=width+(water?.003:.006)*(j<bands.length-1?1:.42)*t
      const radius=edge*.5
      P.push(cos(a)*radius,y+(water?0:.009*t*sin(j*.628)),sin(a)*radius)
      uv.push(t,water?width:(j-1)*.497)
      if(!j)continue
      const b=i*bands.length+j,d=((i+1)%N)*bands.length+j
      faces.push(b-1,d-1,b,d-1,d,b)
    }
  }
  if(water){
    const middle=P.length/3
    P.push(0,.286,0)
    uv.push(0,0)
    for(let i=0;i<N;i++)faces.push(middle,((i+1)%N)*bands.length,i*bands.length)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(P,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(faces)
  g.computeVertexNormals()
  return custom(g)
}
export const pond=lakeSurface(true),riparian=lakeSurface(false)
export function pondEdge(k:Kit) {
  k.add(pond,0,0,-.92,29.6,1,20.8,0x479b9e,14)
  k.add(riparian,0,0,-.92,29.6,1,20.8,0xa49a73,[60,4,1])
  const r=rand(71023),bed=shoreBed(k)
  for(let i=0;i<217;i++){
    const angle=(i+r()*.56)*TAU/217
    const x=cos(angle)*14.8,z=sin(angle)*10.4
    if(Math.abs(x)<1.941&&z>0||z< -8.963)continue
    const c=sin(9*angle)+.739*cos(7*angle)+.36*sin(38*angle)
    if(c<-.581)continue
    // At radius .962 the bank is at .296. Seat each small stone by its
    // own thickness so its coarser, flatter cap still breaks the surface.
    const scale=.229+r()*.283,h=scale*(.373+r()*.35)
    bed.stone(x*.962,Math.max(.238,.299-.22*h),z*.962-.92,scale,h,scale*.734,0x938977,r()*TAU)
    if(c>.53)bed.plant(.953*x,.235,.953*z-.92,.465+r()*.398,angle)
  }
  bed.finish()
}

export const rimShader=`
   float sand=noise(P.xz*.123);
   float salt=.37*sand+.63*noise(P.xz*.013);
   float bank=V.z>.5?1.695-U.y:U.y;
   float green=1.-smoothstep(.153,.667,bank+.393*(salt-.5));
   float wetSoil=smoothstep(.439,1.43,bank+.268*salt);
   vec3 bankGrass=mix(vec3(.321,.419,.202),vec3(.631,.659,.331),salt);
   vec3 earth=mix(vec3(.467,.342,.217),vec3(.765,.671,.479),salt);
   a=mix(earth,bankGrass,green)*(.866+.204*sand)*(1.-.27*wetSoil);
   spec+=gneissFinish(a,n,P,eye,sun,day,max(wetSoil,wet),.691*(1.-green));
   // Match the valley grass exactly where the profile passes under the
   // plain. Break up the band further downslope with the same soil noise.
   if(V.z<.5){
     float grainy=noise(P.xz*.061);
     float meadow=noise(P.xz*.00087)*.62+.38*noise(P.xz*.007);
     vec3 field=C*(.955+.09*grainy)*mix(vec3(.66,.84,.73),vec3(1.29,1.13,.96),meadow)*(.9+.19*grainy);
     float edge=smoothstep(-.405,.311,bank+.261*(salt-.5));
     a=mix(field,a,edge);
   }
   spec+=lawnFinish(a,n,P,eye,sun,day,wet,green);
`
