import {tricks} from './tricks.js?v=2.22.53'
// Stylized props in art space. Both animations share one interaction clock.
// Keep the two handle strips independent. Bake the accent layers together
// so the small decals don't become individual WebGL submissions.
import * as T from './vendor/three.core.js'
import {knifeTime} from './loadout.js?v=2.22.53'
import {path} from './handling.js?v=2.22.53'
const tau=2*Math.PI
const cache=new Map()
function sculpt(id){
 const batches=[]
 let b,section=0
 function bake(g,color,medium=0,range=null){
  const {position,normal}=g.attributes,p=position.array,index=g.index?.array
  const lut=new Int32Array(position.count*3)
  // Colours are ordered by the source vertices, independent of UV seams.
  const c=new T.Color(),tones=new Float32Array(p.length)
  if(typeof color==='number')c.setHex(color)
  for(let i=0;i<position.count;i++){
   const j=i*3,x=p[j],y=p[j+1],z=p[j+2]
   if(typeof color==='function')c.setHex(color(x,y,z))
   const key=.94+.04*Math.cos(x*.091+z*.16)+.02*Math.cos(y*.73)
   tones[j]=c.r*key;tones[j+1]=c.g*key;tones[j+2]=c.b*key
  }
  // The same dominant-axis rule as the packed fittings. Split a corner
  // only where two adjacent faces need different chart orientations.
  // The long axis of the brushed grain follows the length of the handle.
  const count=index?.length??position.count
  for(let k=0;k<count;k+=3){
   const a=(index?.[k]??k)*3,d=(index?.[k+1]??k+1)*3,e=(index?.[k+2]??k+2)*3
   const u=p[d]-p[a],v=p[d+1]-p[a+1],w=p[d+2]-p[a+2]
   const x=p[e]-p[a],y=p[e+1]-p[a+1],z=p[e+2]-p[a+2]
   const X=Math.abs(v*z-w*y),Y=Math.abs(w*x-u*z),Z=Math.abs(u*y-v*x)
   const axis=X>Y&&X>Z?0:Y>Z?1:2
   if(!b||b.section!==section||b.mat!==medium||b.xyz.length/3>7797){
    b={section,mat:medium,xyz:[],normal:[],color:[],uv:[],bands:[],indices:[]}
    batches.push(b);lut.fill(0)
   }
   for(let t=k;t<k+3;t++){
    const i=index?.[t]??t,j=i*3,tag=j+axis
    if(!lut[tag]){
     lut[tag]=b.xyz.length/3+1
     if(range)b.bands.push(...range)
     b.xyz.push(p[j]*.001,p[j+1]*.001,p[j+2]*.001)
     b.normal.push(normal.getX(i),normal.getY(i),normal.getZ(i))
     b.color.push(tones[j],tones[j+1],tones[j+2])
     b.uv.push(.74+p[j+(axis?0:2)]/226,.52+p[j+(axis===1?2:1)]/226)
    }
    b.indices.push(lut[tag]-1)
   }
  }
  g.dispose()
 }
 const makePath=(target,outline)=>{
  target.moveTo(...outline[0])
  for(let i=1;i<outline.length;i++)target.lineTo(...outline[i])
  target.closePath();return target
 }
 function relief(outline,depth,color,bevel=0,offset=0,holes=[]){
  const shape=makePath(new T.Shape(),outline)
  for(const hole of holes)shape.holes.push(makePath(new T.Path(),hole))
  const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:!!bevel,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2,steps:1})
  g.translate(0,0,offset-depth*.5);bake(g,color)
 }
 function inlay(outline,z,color,bev=0){
  for(const side of [-1,1])relief(outline,.46,color,bev,side*z)
 }
 // A rolled rim, undercut line and dark drive mark form one surface.
 // This keeps the glint attached to the boss while the two halves turn.
 function seal(x,y,r,z){
  const n=32
  const rows=[[1,-.61,0x222728],[1,0,0x303536],[.94,.4,0x55606a],[.89,.44,0x22272a],
   [.817,.4,0x121719],[.79,.73,0x8e928d],[.68,1.14,0xced0c4],[.62,1.17,0xb7bbb8],
   [.54,.98,0x737875],[.41,.9,0x4f5859],[.33,.82,0x353937,1],[.308,.57,0x181d1f,1]]
  for(const side of [-1,1]){
   const xyz=[],colors=[],idx=[]
   for(const [ratio,h,tone,marked] of rows){
    const start=colors.length
    for(let j=0;j<n;j++){
     const a=tau*j/n,t=ratio*r*(marked?1+.123*Math.cos(6*a):1)
     xyz.push(x+t*Math.cos(a),y+t*Math.sin(a),side*(z+h));colors.push(tone)
     if(start){
      const i=start+j,k=start+(j+1)%n
      idx.push(i-n,k-n,i,k-n,k,i)
     }
    }
   }
   const end=colors.length
   xyz.push(x,y,side*(z+.53));colors.push(0x111416)
   for(let i=0;i<n;i++)idx.push(end-n+i,end-n+(i+1)%n,end)
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
   g.setIndex(side===1?idx:idx.reverse());g.computeVertexNormals()
   let j=0;bake(g,()=>colors[j++])
  }
 }
 function trim(points,hue,z,width){
  for(let j=1;j<points.length;j++){
   const [x,y]=points[j-1],[X,Y]=points[j],d=Math.hypot(X-x,Y-y)
   const u=(Y-y)/d*width*.5,v=(x-X)/d*width*.5
   inlay([[x+u,y+v],[X+u,Y+v],[X-u,Y-v],[x-u,y-v]],z,hue)
  }
 }
 // Clip each painted mark against the actual facets rather than
 // hovering in a flat plane. Preserve the direction of the curved face.
 const panels=[]
 function stencil(poly,tone){
  const pos=[],index=[]
  for(const [a,b,c] of panels){
   let run=poly
   for(const [p,q] of [[a,b],[b,c],[c,a]]){
    const side=([x,y])=>(q[0]-p[0])*(y-p[1])-(q[1]-p[1])*(x-p[0])
    const next=[]
    for(let j=0;j<run.length;j++){
     const x=run[j],y=run[(j+1)%run.length],u=side(x),v=side(y)
     if(u>=0)next.push(x)
     if((u>=0)!==(v>=0))next.push(x.map((z,i)=>z+u/(u-v)*(y[i]-z)))
    }
    run=next
    if(run.length<3)break
   }
   if(run.length<3)continue
   const cross=(u,v,w)=>(v[0]-u[0])*(w[1]-u[1])-(w[0]-u[0])*(v[1]-u[1])
   const den=cross(a,b,c)
   if(den<1e-5)continue
   const height=p=>(a[2]*cross(p,b,c)+b[2]*cross(p,c,a)+c[2]*cross(p,a,b))/den
   for(const s of [-1,1])for(let j=2;j<run.length;j++){
    const order=cross(run[0],run[j-1],run[j])
    if(Math.abs(order)<.003)continue
    const k=pos.length/3
    for(const p of [run[0],run[j-1],run[j]])pos.push(p[0],p[1],s*(height(p)+.075))
    index.push(...(s*order>0?[k,k+1,k+2]:[k,k+2,k+1]))
   }
  }
  if(!index.length)return
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setIndex(index);g.computeVertexNormals()
  bake(g,tone)
 }
 // Subdivide the visible contour, not the angled shoulder of the straight
 // blade. Give each face a single shared tip and an independent normal
 // at each change in polish. Each long highlight follows the sweep.
 function facet(rows,tints){
  const grid=[]
  for(let i=0;i<rows.length-1;i++){
   const steps=id===10&&i<4?1:5
   for(let k=0;k<steps;k++){
    const t=k/steps,u=1-t
    grid.push(rows[i].map((v,j)=>v.map((p,c)=>{
     const q=rows[i+1][j][c]
     if(!k)return p
     const a=rows[Math.max(id===10?4:0,i-1)][j][c]
     const d=rows[Math.min(i+2,rows.length-1)][j][c]
     return (1+2*t)*u*u*p+(1+2*u)*t*t*q+.5*t*u*(u*(q-a)-t*(d-p))
    })))
   }
  }
  grid.push(rows.at(-1))
  for(let j=0;j<grid[0].length-1;j++)for(const side of [-1,1]){
   const xyz=[],colors=[],index=[]
   const tone=tints[j].map(c=>new T.Color(c))
   for(let i=0;i<grid.length;i++){
    const row=grid[i],last=i===grid.length-1
    const start=xyz.length/3
    for(let v=0;v<(last?1:2);v++){
     const [x,y,d]=row[j+v]
     xyz.push(x,y,side*d)
     const along=i/(grid.length-1),a=.42+.16*Math.sin(along*7.94-j*.67)+.31*(v-.5)
     const c=tone[0].clone().lerp(tone[1],a)
     if(tone[2])c.lerp(tone[2],.52*along)
     colors.push(c.getHex())
    }
    if(i)index.push(start-2,start-1,start)
    if(i&&!last)index.push(start,start-1,start+1)
   }
   if(side===1)for(let i=0;i<index.length;i+=3){
    panels.push(index.slice(i,i+3).map(k=>xyz.slice(3*k,3*k+3)))
   }
   if(side===-1)index.reverse()
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
   g.setIndex(index);g.computeVertexNormals()
   // Per-facet roughness ranges in linear space. The narrow rolled
   // borders reflect a smaller strip of sky than the satin flats.
   const bands=[[29,41,58],[58,73,96],[36,50,68],[26,32,44]]
   let i=0;bake(g,()=>colors[i++],1,bands[j])
  }
 }
 // Closed contour swept about the finger ring. Separate rolled edges,
 // narrow dark grooves and a subdued radial fluting in the outer band.
 function rolledRing(){
  const steps=104
  const rail=[
   [36.12,-10,0x78838b],[37.39,-8.7,0x969fa2],[37.85,-7.12,0x666c70],
   [37.85,7.12,0x686d70],[37.39,8.7,0x899396],[36.12,10,0xbfc3c3],
   [34.1,10.9,0x65696d],[33,10.95,0x373d42],[32.7,10.54,0x212526],
   [32.34,10.48,0x1b232a],[32,11.19,0x7f888d],[31.4,11.86,0xb9b6a7,1],
   [29.77,11.86,0xa8a597,1],[29.08,11.24,0x606367],[28.73,10.6,0x303638],
   [28.15,10.51,0x23282a],[27.66,10.94,0x777b7e],[26.18,10.85,0x868f93],
   [23.59,9.97,0xa8aca8],[22.27,8.93,0x969993],[21.45,7.04,0x525a5b],
   [21.27,4,0x444a4b],[21.27,-4,0x444a4b],[21.45,-7.04,0x525a5b],
   [22.27,-8.93,0x969993],[23.59,-9.97,0xa8aca8]]
  for(let i=17;i>=6;i--){const [r,z,c,nick]=rail[i];rail.push([r,-z,c,nick])}
  const xyz=[],colors=[],index=[]
  const stride=rail.length
  for(let i=0;i<steps;i++){
   const a=i*tau/steps
   for(const [j,[r,z,tone,channel]] of rail.entries()){
    const u=i*stride+j,v=i*stride+(j+1)%stride
    const mark=channel&&i%4===0
    const d=mark?z-.51*Math.sign(z):z
    xyz.push(-207+r*Math.cos(a),6+r*Math.sin(a),d)
    colors.push(mark?0x535455:tone)
    const x=(u+stride)%(steps*stride),y=(v+stride)%(steps*stride)
    index.push(u,x,v,v,x,y)
   }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setIndex(index);g.computeVertexNormals()
  let i=0;bake(g,()=>colors[i++])
 }
 // The ribbed grip is one bowed patch. Chisel each diagonal into its
 // surface rather than laying separate bars over the face and its borders.
 function carved(){
  const pitch=7.92,bands=14
  const across=[[0,-.82],[.09,-.28],[.24,.05],[.55,.43],[.76,.38],[.92,-.22],[1,-.82]]
  const profile=[[0,-.47,0x1b2021],[.19,.12,0x434846],[.29,.36,0x595c57],[.72,.32,0x343a38],
   [.84,.16,0x292f2d],[.96,-.38,0x171c1c]]
  for(const sign of [-1,1]){
   const xyz=[],colors=[],indices=[],n=across.length
   const columns=bands*profile.length+1
   for(let i=0;i<columns;i++){
    const [dx,r,c]=profile[i%profile.length]
    const t=(Math.floor(i/profile.length)+dx)/bands
    for(const [j,[u,h]] of across.entries()){
     const x=-159+pitch*bands*t+10.7*u-6.7*u*u
     const y=-8.4+25.37*u-.92*Math.cos(t*3.9)+(t-.59)**2*-7
     const blend=Math.min(1,u*6,(1-u)*6,t*32,(1-t)*32)
     xyz.push(x,y,sign*(16.26+(.94+r+h)*blend))
     colors.push(c)
     if(i&&j){
      const v=i*n+j
      indices.push(v-n-1,v-1,v,v-n-1,v,v-n)
     }
    }
   }
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
   g.setIndex(sign>0?indices:indices.reverse())
   g.computeVertexNormals()
   let i=0;bake(g,()=>colors[i++])
  }
 }
 // Offset the corners by distance along each adjoining segment. The
 // insert and the steel slab keep their own bevels in the same plane.
 function rounded(p,r){
  return p.flatMap((m,i)=>{
   const corner=d=>{
    const q=p[(i+d+p.length)%p.length]
    const t=Math.min(.32,r/Math.hypot(q[0]-m[0],q[1]-m[1]))
    return m.map((v,k)=>v+(q[k]-v)*t)
   }
   const a=corner(-1),b=corner(1)
   return [a,a.map((v,k)=>(v+2*m[k]+b[k])/4),b]
  })
 }
 function badge(x,y,z,col){
  for(let i=0;i<3;i++){
   const a=x+4.4*i
   inlay([[a,y+3.2],[a+2.7,y+3.2],[a+.3,y-3.2],[a-2.4,y-3.2]],z,col)
  }
 }
 const carbon=0x232b31,bronze=0x998767,alloy=0x939da7
 if(id===10){
  // Broad satin grind with separate spine and cutting bevels.
  const sections=[[0,16,-12],[18,16,-14],[24,20,-21],[33,18,-18],[66,18,-19],[101,16,-19],[143,13,-17],[167,11,-14],[198,10,-6],[225,9,9]]
  facet(sections.map(([x,hi,lo])=>{
   const u=(hi-lo)/37
   return [[x,hi,0],[x,hi-3.3*u,3*u],[x,hi-17*u,5.3*u],[x,lo+3*u,1.6*u],[x,lo,0]]
  }),[[0xafb7bf,0xd5d8db],[0x59616a,0x777f88,0x69727b],[0xb2b9be,0xc5cacd,0xadb5bb],[0xf6f5ed,0xdde1e4]])
  relief([[-22,-14],[-10,-18],[11,-16],[22,10],[18,17],[-18,18]],12,0x545e63,1.4)
  stencil([[32,10.7],[75,10.7],[143,8],[156,6.35],[147,5.68],[75,7.9],[36,7.9]],0x33393f)
  stencil([[36,7.71],[75,7.71],[142,5.55],[133,5.27],[75,7.13],[38,7.13]],0xacb0ae)
  for(let i=0;i<3;i++){
   const x=27+4.4*i
   stencil([[x,.2],[x+2.7,.2],[x+.3,-6.2],[x-2.4,-6.2]],0x343c42)
  }
  for(const side of [-1,1]){
   section=side
   const mirror=poly=>poly.map(([x,y])=>[x,y*side])
   const holes=[]
   for(let j=0;j<6;j++){
    const x=-184+j*23
    holes.push(mirror([[x,8.6],[x+12,8.6],[x+17,16.4],[x+5,16.4]]))
   }
   const strip=mirror([[-215,6],[-210,3],[-43,3],[-29,1],[-8,1],[3,7],[3,17],[-7,24],[-33,22],[-45,20],[-204,23],[-215,19]])
   relief(strip,20,0x727a82,1.18,0,holes)
   for(const sign of [-1,1])relief(strip,2,carbon,.64,sign*11.7,holes)
   trim(mirror([[-200,19],[-154,18.5],[-44,17.9],[-27,20]]),0x798388,13.28,.89)
   trim(mirror([[-199,5.6],[-46,5.6],[-32,4.6]]),0x707980,13.32,.69)
   for(let j=0;j<7;j++){
    const x=-191+23*j
    inlay(mirror([[x,8.3],[x+2.9,8.3],[x+7.4,16.4],[x+4.5,16.4]]),13.42,j===0?bronze:0x464a4d,.24)
   }
   seal(-205,side*12,5,13.5);seal(-10,side*12,8,13.5)
   badge(-38,side*12,13.32,alloy)
  }
 }else{
  // The narrow inner bevel follows the full curved cutting edge.
  const arc=[[0,-1,23],[21,0,24],[41,-2,25],[62,-7,25],[85,-16,24],[108,-30,22],[125,-46,19],[139,-65,16],[151,-86,12],[158,-106,7],[163,-128,0]]
  facet(arc.map(([x,y,r],i)=>{
   const angle=i*.141,dx=Math.sin(angle)*r,dy=Math.cos(angle)*r,s=r/23
   return [[x+dx,y+dy,0],[x+.84*dx,y+.84*dy,4*s],[x-.12*dx,y-.12*dy,6.5*s],[x-.83*dx,y-.83*dy,2*s],[x-dx,y-dy,0]]
  }),[[0x9da6ad,0xd4d7d9],[0x41484e,0x565f66,0x4a535b],[0xadb3b6,0xcbd0d3,0x969ea4],[0xfbf9ee,0xe3e6ea]])
  for(let i=0;i<7;i++){
   const x=24+i*4.6,y=17-i*.45
   stencil([[x,y],[x+1.6,y],[x+4,y-6],[x+2.4,y-6]],0x24282a)
  }
  const body=[[-187,11],[-172,21],[-128,28],[-80,30],[-44,28],[-21,35],[-7,37],[16,21],[18,7],[10,-18],[5,-35],[-7,-39],[-19,-22],[-28,-17],[-44,-16],[-53,-21],[-62,-22],[-73,-16],[-90,-15],[-105,-21],[-113,-20],[-125,-15],[-137,-16],[-152,-22],[-172,-16],[-187,-10]]
  relief(rounded(body,3.71),21,0x717570,1.94)
  const scale=[[-179,11],[-167,17],[-115,24],[-46,24],[-23,21],[-15,10],[-22,-11],[-46,-12],[-57,-16],[-82,-11],[-112,-15],[-138,-10],[-152,-15],[-172,-9]]
  for(const sign of [-1,1])relief(rounded(scale,3.92),4,0x222624,1.44,sign*13)
  rolledRing()
  carved()
  trim([[-160,15],[-120,20],[-60,20],[-38,18]],0x777669,16.42,1.06)
  seal(-166,5,6.3,16.8);seal(-32,4,7.8,16.8)
  badge(-13,14,12.46,bronze)
 }
 return batches.map(data=>{
  const g=new T.BufferGeometry()
  for(const [key,v,size]of [['position',data.xyz,3],['normal',data.normal,3],['uv',data.uv,2],['color',data.color,3]])
   g.setAttribute(key,new T.Float32BufferAttribute(v,size))
  if(data.bands.length)g.setAttribute('finishBand',new T.BufferAttribute(Uint8Array.from(data.bands),3,true))
  g.setIndex(data.indices);g.userData.forge=true;g.computeBoundingSphere()
  return [g,data.mat,data.section]
 })
}

export function skin(id,m,studio){
 if(!cache.has(id))cache.set(id,sculpt(id))
 const root=new T.Group(),profile=new T.Group(),sweep=new T.Group()
 const finishes=[m.blued,m.edge].map((base,i)=>{
  const mat=base.clone()
  // Reuse the existing patina atlas. Tangent-scale detail stays attached
  // to each surface when the model turns or the inspection camera moves.
  mat.map=m.blued.map
  mat.bumpMap=mat.map;mat.bumpScale=i?.00026:.00068
  // The polished facets have much shallower marks than blued steel.
  // Each knife owns its clones, so this cannot flatten a rifle or an optic.
  mat.normalScale.multiplyScalar(i?.34:.69)
  mat.userData.long=!!mat.map
  mat.color.setScalar(mat.map?(i?1.65:1.36):1)
  mat.userData.finish='steel';mat.userData.knife=true
  mat.vertexColors=true;mat.roughness=i?.22:.36;mat.metalness=i?.94:.80
  mat.envMapIntensity=i?1.55:1.12
  mat.side=T.DoubleSide;mat.name=i?'edge':'brushed'
  return mat
 })
 const fixed=new T.Group(),free=new T.Group(),edge=new T.Group()
 if(id===10){profile.add(fixed,edge);edge.add(free)}
 for(const [geo,key,part] of cache.get(id)){
  const host=id!==10?profile:part<0?fixed:part>0?free:edge
  host.add(new T.Mesh(geo,finishes[key]))
 }
 sweep.add(profile);root.add(sweep)
 if(studio)sweep.rotation.y=Math.PI/2
 else{
  profile.position.set(.101,0,0)
  sweep.position.set(.002,-.105,.007)
  sweep.rotation.set(-.10,.27,Math.PI/2,'YXZ')
 }
 root.userData={id,small:true,melee:true,cy:0,L:0,parts:{},sweep,profile,edge,free}
 return root
}
// The pivot is kept in parent space, so the free silhouette always stays
// attached even while the wrist turns and the blade rolls through a catch.
const smooth=(t,a,b)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u)}
function revolve(part,x,y,z,angle,twist=0){
 part.rotation.set(0,twist,angle,'ZYX')
 const c=part.rotation
 part.position.set(x,y,0).applyEuler(c).negate()
 part.position.x+=x;part.position.y+=y;part.position.z+=z
}
export function flourish(d,time,variant=0){
 const t=time/knifeTime.inspect
 const w=smooth(t,0,.21)*(1-smooth(t,.80,1))
 const {strokes}=tricks[d.id][variant]
 const [a,b,c=0]=strokes.map(([from,to])=>smooth(t,from,to))
 const arc=x=>Math.sin(Math.PI*x)
 if(d.id===10){
  // A fixed grip, a whole-knife rollover, or a split and reversal.
  let blade=.88*arc(a)-.76*arc(b),strip=-tau*(a+b),spin=0,roll=.68*Math.sin(2*tau*t)
  if(variant===1){
   spin=tau*b;blade=-.92*(a-c)+.23*arc(b)
   strip=2.49*(a-c)+tau*c;roll=.48-.98*b
  }else if(variant===2){
   blade=-1.51*(a-b)+1.13*arc(c)
   strip=2.89*(a-b)-tau*c;roll=-1.18*arc(a)+1.09*arc(b)-.57*arc(c)
  }
  revolve(d.profile,-.108,0,0,spin)
  d.profile.position.x+=.101
  d.profile.rotation.x=roll*w
  revolve(d.edge,-.010,-.012,0,blade,-.16*w)
  revolve(d.free,-.010,.012,0,strip,-.24*Math.sin(strip*.5))
 }else{
  // Keep the finger ring stationary in the hand as the blade changes plane.
  let turn=smooth(t,.17,.815)*tau*2,tilt=-.38+.21*Math.sin(turn)
  if(variant===1){turn=tau*(b-a);tilt=.52-.87*b}
  if(variant===2){turn=-tau*(a+b+c);tilt=.91*arc(a)-.98*arc(b)+.85*arc(c)}
  revolve(d.profile,-.207,.006,0,turn,tilt*w)
  d.profile.position.x+=.101+.111*w
  d.profile.position.y+=.025*w;d.profile.position.z+=.036*w
 }
 return w
}
// An entirely visual pose track. The camera stays independent of the prop.
const watch=[
 [0,0,0,0,0,0,0],[.16,-.042,.047,-.022,.08,-.15,.12],
 [.34,-.051,.066,.024,.02,-.35,.54],[.59,-.086,.092,.022,.12,-.96,1.32],
 [.74,-.061,.078,.019,.11,-.73,1.11],[.92,-.022,.042,.001,.12,.81,-.39],
 [1.14,-.028,.028,-.013,.05,1.28,-.36],[1.46,0,0,0,0,0,0]]
const arcWatch=[
 [0,0,0,0,0,0,0],[.17,-.023,.049,.035,.08,.41,-.33],
 [.37,-.07,.074,.052,.15,.76,-.42],[.61,-.1,.09,.03,.11,.03,-.15],
 [.84,-.051,.098,.058,.06,-.61,.44],[1.08,-.043,.063,.03,.02,-.39,.32],
 [1.46,0,0,0,0,0,0]]
const sweep=[
 [0,0,0,0,0,0,0],[.095,.059,.033,.026,-.08,.19,-.44],
 [.195,-.145,.073,-.09,-.18,.04,.45],[.263,-.263,.018,-.05,-.2,-.09,.67],
 [.369,-.118,-.046,-.016,-.18,.06,.53],[.53,0,0,0,0,0,0]]
// Lead with the wrist, transfer around a fixed pivot, then close the fingers.
// The whole gesture can be interrupted as soon as the normal swap ends.
function drawKnife(obj,t,narrow,aspect){
 const d=obj.userData,claw=d.id===11
 const lift=smooth(t,.16,.32),first=smooth(t,.18,.45),last=smooth(t,.392,knifeTime.drawCatch)
 const reach=lift*(1-smooth(t,.54,knifeTime.drawEnd))
 const turn=Math.sin(Math.PI*first),spin=Math.sin(Math.PI*last)
 const catchBack=Math.sin(Math.PI*smooth(t,knifeTime.drawCatch-.02,knifeTime.drawEnd))
 d.release=lift*(1-smooth(t,.52,knifeTime.drawCatch))
 obj.position.x+=narrow*(.078*(1-lift)-.071*reach)
 obj.position.y+=reach*(claw?.148:.086)-.018*turn+.026*spin-.023*catchBack
 obj.position.z-=reach*((claw?.32:.16)+.22*Math.max(0,1/aspect-1))
 obj.rotation.x+=.26*reach-.14*catchBack
 obj.rotation.y-=.35*reach-.24*spin
 obj.rotation.z+=reach*(claw?-.66:.44)-turn*.37+spin*.27-.11*catchBack
 if(claw){
  revolve(d.profile,-.207,.006,0,-tau*(first+last),.47*turn-.69*spin)
  d.profile.position.x+=.101+.104*reach
 }else{
  const open=smooth(t,.17,.37),roll=smooth(t,.28,knifeTime.drawCatch)
  revolve(d.profile,-.108,0,0,.54*turn-.38*spin,.26*turn-.28*spin)
  d.profile.position.x+=.101
  revolve(d.edge,-.01,-.012,0,-2.8*(1-open)+.48*turn-.54*spin,-.12*turn)
  revolve(d.free,-.01,.012,0,-3.08*(1-first)-tau*roll,.24*turn-.29*spin)
 }
}
export function poseSkin(obj,r,carrier,aspect,dead){
 const d=obj.userData,run=(r.sprint||0)*(r.inspectTime?.19:1),swap=Math.sin((r.swap||0)/.32*Math.PI)**2
 const narrow=aspect<1?.64:1,rest=Math.sin(1.72*r.time)
 const t=r.swing?knifeTime.duration-r.swing:r.inspectTime||0
 const [dx,dy,dz,pitch,yaw,roll]=path(r.swing?sweep:d.id===10?watch:arcWatch,t)
 const flip=r.swing&&r.swingSide>0
 const check=r.inspectTime?Math.min(1,t/.34,(knifeTime.inspect-t)/.32):0
 const approach=Math.max(0,check)
 const focus=approach*approach*(3-2*approach)
 obj.position.set((.177-.044*focus+(flip?dx*.82:dx))*narrow,-.137+.039*focus+.005*rest+dy-.45*swap-.05*run,-.531+.077*focus+dz-.026*run)
 obj.rotation.set(-.083+pitch-.26*run-.69*swap,.18+yaw*.33+.1*run,(d.id===10?.51:.89)+(flip?-roll*.48:roll)*(r.swing?.58:.32)-.15*swap+.11*run+.014*rest,'YXZ')

 const w=flourish(d,r.swing?0:r.inspectTime||0,r.inspectVariant)
 obj.rotation.z+=w*(r.inspectVariant===1?-.41:r.inspectVariant===2?.26:0)
 if(r.inspectVariant===1){
  obj.position.y+=w*(.042*Math.cos(t*tau/knifeTime.inspect)+.032)
  obj.rotation.x+=w*.28
 }else if(r.inspectVariant===2){
  const sweep=Math.sin(t*tau/knifeTime.inspect)
  obj.position.x+=.079*sweep*w*narrow
  obj.rotation.y+=.52*w*sweep
 }
 const claw=d.id===11
 obj.position.z-=w*((claw?.522:.201)+Math.max(0,1/Math.max(.45,aspect)-1)*.52)
 obj.position.y+=w*(claw?.063:-.013)
 obj.position.x+=w*(claw?.034:.047)
 obj.rotation.y-=w*(claw?.37:.24)
 const age=r.time-r.changedAt
 d.release=0
 if(age>=0&&age<knifeTime.drawEnd&&r.activeKit===d.id&&!r.swing&&!r.inspectTime&&!r.throwTime&&!r.pauseLeft)
  drawKnife(obj,age,narrow,aspect)
 carrier.transform(obj,r)
 obj.position.y-=1.8*dead
 d.left.visible=!!r.throwTime
 d.ball.visible=false
 d.left.position.set(0,0,0);d.left.rotation.set(0,0,0)
}
