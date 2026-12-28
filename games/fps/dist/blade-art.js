import {tricks} from './tricks.js?v=2.22.19'
// Stylized props in art space. Both animations share one interaction clock.
// Keep the two handle strips independent. Bake the accent layers together
// so the small decals don't become individual WebGL submissions.
import * as T from './vendor/three.core.js'
import {knifeTime} from './loadout.js?v=2.22.19'
import {path} from './handling.js?v=2.22.19'
const tau=2*Math.PI
const cache=new Map()
const circle=(x,y,r,n=32)=>Array.from({length:n},(_,i)=>[x+r*Math.cos(tau*i/n),y+r*Math.sin(tau*i/n)])
function sculpt(id){
 const batches=[]
 let b,section=0
 function bake(g,color,medium=0){
  const pos=g.getAttribute('position'),nor=g.getAttribute('normal'),index=g.index
  if(!b||b.section!==section||b.mat!==medium||b.xyz.length/3+pos.count>7800){
   b={section,mat:medium,xyz:[],normal:[],color:[],uv:[],indices:[]};batches.push(b)
  }
  const off=b.xyz.length/3,c=new T.Color()
  if(typeof color==='number')c.setHex(color)
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
   b.xyz.push(x*.001,y*.001,z*.001)
   b.normal.push(nor.getX(i),nor.getY(i),nor.getZ(i))
   if(typeof color==='function')c.setHex(color(x,y,z))
   const key=.94+.04*Math.cos(x*.091+z*.16)+.02*Math.cos(y*.73)
   b.color.push(c.r*key,c.g*key,c.b*key);b.uv.push((x+300+z*.6)/338,(y+155+z)/145)
  }
  if(index)for(const i of index.array)b.indices.push(i+off)
  else for(let i=0;i<pos.count;i++)b.indices.push(i+off)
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
 function dot(x,y,r,z,c,n=14){inlay(circle(x,y,r,n),z,c)}
 function seal(x,y,r,z){
  dot(x,y,r,z,0x111923,24);dot(x,y,r*.8,z+.4,0xb9bfc0,24)
  dot(x,y,r*.53,z+.8,0x263139,16);dot(x,y,r*.32,z+1.1,0x0b1723,6)
 }
 function trim(points,hue,z,width){
  for(let j=1;j<points.length;j++){
   const [x,y]=points[j-1],[X,Y]=points[j],d=Math.hypot(X-x,Y-y)
   const u=(Y-y)/d*width*.5,v=(x-X)/d*width*.5
   inlay([[x+u,y+v],[X+u,Y+v],[X-u,Y-v],[x-u,y-v]],z,hue)
  }
 }
 // Across each band interpolate color and the silhouette in three dimensions.
 function facet(rows,tints){
  for(let j=0;j<rows[0].length-1;j++)for(const side of [-1,1]){
   const xyz=[],colors=[],index=[]
   for(let i=0;i<rows.length;i++){
    const row=rows[i]
    for(let v=0;v<=1;v++){
     const [x,y,d]=row[j+v]
     xyz.push(x,y,side*d)
     colors.push(tints[j][(i+(v&&j===1?1:0))%tints[j].length])
    }
    const a=i*2
    if(i)index.push(a-2,a-1,a,a,a-1,a+1)
   }
   if(side===-1)index.reverse()
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
   g.setIndex(index);g.computeVertexNormals()
   let i=0;bake(g,()=>colors[i++],1)
  }
 }
 function badge(x,y,z,col){
  for(let i=0;i<3;i++){
   const a=x+4.4*i
   inlay([[a,y+3.2],[a+2.7,y+3.2],[a+.3,y-3.2],[a-2.4,y-3.2]],z,col)
  }
 }
 const steel=0xaeb5bd,carbon=0x30363e,bronze=0x998767,alloy=0x939da7
 if(id===10){
  // Broad satin grind with separate spine and cutting bevels.
  const sections=[[0,16,-12],[18,16,-14],[24,20,-21],[33,18,-18],[66,18,-19],[101,16,-19],[143,13,-17],[167,11,-14],[198,10,-6],[225,9,9]]
  facet(sections.map(([x,hi,lo])=>{
   const u=(hi-lo)/37
   return [[x,hi,0],[x,hi-3.3*u,3*u],[x,hi-17*u,5.3*u],[x,lo+3*u,1.6*u],[x,lo,0]]
  }),[[0xafb7bf,0xd5d8db],[0x59616a,0x777f88,0x69727b],[0xb2b9be,0xc5cacd,0xadb5bb],[0xf6f5ed,0xdde1e4]])
  relief([[-22,-14],[-10,-18],[11,-16],[22,10],[18,17],[-18,18]],12,0x666e76,1.4)
  trim([[34,10],[75,10],[143,7],[153,6]],0x232931,4.44,2.6)
  trim([[35,8.4],[75,8.4],[143,5.4]],steel,4.65,.85)
  badge(27,-3,5.86,0x343c42)
  for(const side of [-1,1]){
   section=side
   const mirror=poly=>poly.map(([x,y])=>[x,y*side])
   const holes=[]
   for(let j=0;j<6;j++){
    const x=-184+j*23
    holes.push(mirror([[x,8.6],[x+12,8.6],[x+17,16.4],[x+5,16.4]]))
   }
   const strip=mirror([[-215,6],[-210,3],[-43,3],[-29,1],[-8,1],[3,7],[3,17],[-7,24],[-33,22],[-45,20],[-204,23],[-215,19]])
   relief(strip,20,0x858e96,1.18,0,holes)
   for(const sign of [-1,1])relief(strip,2,carbon,.64,sign*11.7,holes)
   trim(mirror([[-200,19],[-154,18.5],[-44,17.9],[-27,20]]),steel,13.65,1.25)
   trim(mirror([[-199,5.6],[-46,5.6],[-32,4.6]]),alloy,13.52,.82)
   for(let j=0;j<7;j++){
    const x=-191+23*j
    inlay(mirror([[x,8.3],[x+2.9,8.3],[x+7.4,16.4],[x+4.5,16.4]]),13.55,j===0?bronze:0x555e66,.24)
   }
   seal(-205,side*12,5,13.5);seal(-10,side*12,8,13.5)
   badge(-38,side*12,13.5,alloy)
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
   inlay([[x,y],[x+1.6,y],[x+4,y-6],[x+2.4,y-6]],5.54,0x22282e)
  }
  const body=[[-187,11],[-172,21],[-128,28],[-80,30],[-44,28],[-21,35],[-7,37],[16,21],[18,7],[10,-18],[5,-35],[-7,-39],[-19,-22],[-28,-17],[-44,-16],[-53,-21],[-62,-22],[-73,-16],[-90,-15],[-105,-21],[-113,-20],[-125,-15],[-137,-16],[-152,-22],[-172,-16],[-187,-10]]
  relief(body,21,0x7e878e,2)
  const scale=[[-179,11],[-167,17],[-115,24],[-46,24],[-23,21],[-15,10],[-22,-11],[-46,-12],[-57,-16],[-82,-11],[-112,-15],[-138,-10],[-152,-15],[-172,-9]]
  for(const sign of [-1,1])relief(scale,4,0x21272a,1.44,sign*13)
  relief(circle(-207,6,35,64),16,0x5c666f,2.8,0,[circle(-207,6,24,64)])
  for(const sign of [-1,1])relief(circle(-207,6,32,64),1,steel,.72,sign*11.2,[circle(-207,6,29,64)])
  for(let i=0;i<26;i++){
   const a=tau*i/26
   dot(-207+30.5*Math.cos(a),6+30.5*Math.sin(a),.75,12.64,0x27212d,6)
  }
  for(let i=0;i<14;i++){
   const x=-155+i*8
   inlay([[x,-8],[x-4,-3],[x+6,15],[x+11,17],[x+8,11]],16.72,0x3d4349,.49)
  }
  trim([[-160,15],[-120,20],[-60,20],[-38,18]],alloy,16.9,1.3)
  seal(-166,5,6.3,16.8);seal(-32,4,7.8,16.8)
  badge(-13,14,13.65,bronze)
 }
 return batches.map(data=>{
  const g=new T.BufferGeometry()
  for(const [key,v,size]of [['position',data.xyz,3],['normal',data.normal,3],['uv',data.uv,2],['color',data.color,3]])
   g.setAttribute(key,new T.Float32BufferAttribute(v,size))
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
