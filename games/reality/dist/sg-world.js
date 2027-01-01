import {meshCollector} from './render.js'
import {signLight} from './sg-weather.js'
import {runningLights} from './sg-wipers.js'
import {prepareTerminals,terminalTile} from './sg-terminal-art.js'
import {terminal,terminalSignal} from './sg-terminals.js'
import {arcMask,arcWalk} from './sg-arc.js'
import {canopyMesh} from './sg-canopy-art.js'
import {groundAt,hillsNear} from './sg-relief.js'
import {levelPlot,terrainMesh} from './sg-hills.js'
import {prepareHalls,isHall,residence,hallTile,prepareSouth,southFront} from './sg-halls.js'
import {facadeColumns,prepareFacade} from './sg-ntu-facade.js'
import {curtainWall} from './sg-ntu-envelope.js'
import {approachCurtain} from './sg-ntu-light.js'
import {prepareFaculties,faculty,academicFrontage,facultyTile,academicPath} from './sg-faculties.js'
import {prepareArc,drawArc} from './sg-arc-art.js'
import {kerb} from './sg-kerbs.js'
import {prepareKerbs,shelter,fuLuShou} from './sg-kerb-art.js'
import {prepareBL,approachBL,replaceBLWall,boonHall,exitLights,boonSoffit,bendScreen,ventBand} from './sg-boon-hall.js'
import {prepareWoodlands,drawWoodlands} from './sg-woodlands.js'
import {prepareExits,exitTile,advanceSign,badge,crownHeight} from './sg-exits.js'
import {prepareFlow,stepTraffic,signalPhase} from './sg-flow.js'
import {coachPath} from './sg-busway.js'
import {prepareHub,drawHub} from './sg-hub.js'
import {prepareMetro,metroTile} from './sg-mrt.js'
import {prepareGarages,clearGaragePortal} from './sg-garage-art.js'
import {prepareCore,coreTile} from './sg-core.js'
import {prepareUniversity,universityTile,universityMasks,universityStop} from './sg-university.js'
import {prepareLocals,drawLocal} from './sg-locals.js'
import {markedAt} from './sg-markings.js'
import {roadStrip,prepareRoad,infrastructure,edgeIndex} from './sg-road.js'
import {prepareTunnels,openPortals,tunnelStrip,drawSea,trimTunnels} from './sg-tunnels.js'
import {prepareStreets,streetFacade,streetText} from './sg-streets.js'
import {liftOpening,approachLift} from './sg-vestibule.js'
import {buildMail,showMail} from './sg-mail.js'
import {windowAt,tailorWindow,approachWindow} from './sg-tailor.js'
import {wallOpening} from './sg-aperture.js'
import {parkingDeck,parkingWall,parkingLining,jurongDeck} from './sg-mscp.js'
import {parkedVehicles,deckRoof} from './sg-jm16-upper.js'
import {approachDeck} from './sg-jm16-light.js'
import {drawSGVehicle} from './sg-fleet.js'
import {xy,cellSize,cell,key,tiles,nearby,db,nearRoad,inside,decimal,inBlock,floorOf} from './sg-net.js'
import {shopDoor} from './sg-entry.js'
import {drawBinCentre} from './sg-bin-centres.js'
import {lowerWalls,lowerRoof,openFloor,trimScenery} from './sg-clearance.js'
import {model,meshOffsets,box,pole,wall,plane,face,patch,local,WHITE,PI,T,S,C,clamp,blob} from './geo.js'
import {draw,surface,materials,refreshTexture,streamMeshes,dropMesh,LIT,software,setAltitude,sphereVisible,streetFrustum} from './render.js'
import {initPaint,nightWindows,trees,palms,mats,rect,txt,label,facades} from './paint.js'
import {campusMasks,nus,ntu,sentosa} from './sg-campus.js'
import {changi,marina,marinaMasks} from './sg-marina.js'
const {sqrt,hypot,abs,max,min,floor,round}=Math
export const masks=[arcMask,...campusMasks,...universityMasks,...marinaMasks,[103.9897474,1.360219,23],[103.9893342,1.3591688,14]]
const art={},interchangeText=new Map(),icons=[],signs=[],signals=[],visibleLights=[],packed=new Map()
let tick=0,busStop
const asphalt=0x575e65,sand=0xe7d7ac,silver=0xb5c0c4
const rng=n=>()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
function seaTex(){
 return surface(512,512,(g,w,h)=>{
  const random=rng(774),v=g.createLinearGradient(0,0,w,0)
  v.addColorStop(0,'#24607a');v.addColorStop(.52,'#29788a');v.addColorStop(1,'#24607a');rect(g,v,0,0,w,h)
  for(let i=0;i<5400;i++){
   const c=random(),x=random()*w,z=random()*h
   g.strokeStyle=c<.42?'#c8fbff4a':'#0c3f5d65';g.lineWidth=.4+random()*1.08
   g.beginPath();g.moveTo(x,z);g.lineTo(x+random()*14,z-.6);g.lineTo(x+random()*24+6,z+1);g.stroke()
  }
 })
}
function greenRoof(){
 return surface(128,128,g=>{
  rect(g,'#2c4c40',0,0,128,128)
  for(let i=0;i<16;i++)rect(g,'#497b58',0,i*8,128,5)
 })
}
function sgStop(){
 box(0,.11,0,9.55,.18,2.32,0xb6b9af)
 plane(0,.204,.01,9.5,2.25,0xf7f2df,mats.pave,4.5,1.3)
 plane(0,.211,.84,9.45,.32,0xf3c644)
 for(let i=-4.5;i<=4.5;i+=.145)plane(i,.215,.84,.047,.255,0xe5ac37)
 for(let i=0;i<4;i++)plane(3.31+i*.14,.211,-.038,.091,1.51,0xffcd4a)
 for(const u of [-4,-1.35,1.35,4]){
  box(u,1.63,-.91,.12,3.2,.12,silver)
  box(u,2.98,0,.12,.16,2.79,silver)
 }
 box(0,3.18,0,9.9,.25,2.86,0x6a8289,true);box(0,3,1.37,9.98,.28,.11,0x405963)
 for(const u of [-2.66,0,2.66]){
  box(u,.68,-.45,2.15,.11,.45,0x485f68)
  for(const dx of [-.87,.87])box(u+dx,.41,-.45,.08,.5,.35,silver)
  plane(u,2.96,.36,2.14,.091,0xf9ffe6,LIT)
 }
 // The street and the waiting area see opposite faces of this board.
 wall(0,2.58,1.33,5.15,.64,0,WHITE,art.bus)
 wall(0,2.58,1.303,5.15,.64,PI,WHITE,art.bus)
 box(4.24,1.54,.7,.09,3.08,.09,0x495965)
 wall(4.24,2.38,.76,.82,.91,0,WHITE,art.stop)
 wall(4.24,1.39,.76,.82,.98,0,WHITE,art.info)
 wall(4.24,2.38,.64,.82,.91,PI,WHITE,art.stop)
 wall(4.24,1.39,.64,.82,.98,PI,WHITE,art.info)
 wall(-2.66,1.79,-.82,2.39,1.89,0,WHITE,art.info)
 wall(-2.66,1.79,-.85,2.39,1.89,PI,WHITE,art.info)
}
function signal(j){
 const tint=[0xf92819,0xffb52a,0x43ff91][j]
 const lamp=surface(64,64,g=>{
  const gradient=g.createRadialGradient(32,32,2,32,32,31)
  gradient.addColorStop(0,'#fffbe6')
  gradient.addColorStop(.51,'#'+tint.toString(16).padStart(6,'0'))
  gradient.addColorStop(1,'#'+tint.toString(16).padStart(6,'0')+'99')
  g.fillStyle=gradient;g.beginPath();g.arc(32,32,31,0,2*PI);g.fill()
 },2|4)
 signals.push(model(()=>{
  pole(0,1.96,0,.069,3.94,0x646d72,7,1)
  for(let d=0;d<4;d++)pole(0,.235+d*.26,0,.087,.256,d%2?0xeeeeea:0x2f3233,7,1)
  box(0,3.37,0,.521,1.43,.16,0xf4f4e8)
  box(0,3.37,.064,.48,1.38,.171,0x151e1e)
  for(let d=0;d<3;d++){
   const y=3.79-d*.42
   box(0,y,.159,.341,.34,.052,0x253238)
   box(0,y+.179,.26,.341,.035,.21,0x111e21,true)
   for(let s of [-1,1])box(s*.16,y+.087,.25,.025,.18,.17,0x152324)
   if(d===j)wall(0,y,.197,.28,.28,0,WHITE,lamp)
  }
 }))
}
function turf(){
 const rand=rng(3821)
 return surface(256,256,g=>{
  rect(g,'#92aa79',0,0,256,256)
  for(let i=0;i<98;i++){
   const x=rand()*256,z=rand()*256,r=7+rand()*47
   for(let u=x-256;u<256+r;u+=256)for(let v=z-256;v<256+r;v+=256){
    if(u< -r||v< -r)continue
    const a=g.createRadialGradient(u,v,0,u,v,r)
    a.addColorStop(0,i%2?'#607f371f':'#e1d09026')
    a.addColorStop(1,i%2?'#607f3700':'#e1d09000')
    rect(g,a,u-r,v-r,2*r,2*r)
   }
  }
  for(let j=0;j<28000;j++)rect(g,rand()>.45?'#355d2432':'#ece6a730',rand()*256,rand()*256,1,rand()*2.3)
 },1)
}
let medicine
export function createWorld(){
 setAltitude(groundAt)
 prepareHalls(db);prepareSouth(db)
 prepareFaculties(db)
 initPaint(true);nightWindows();prepareBL();prepareCore();prepareUniversity();prepareArc();prepareMetro();prepareHub();prepareWoodlands();prepareLocals();prepareStreets();prepareRoad();prepareExits();prepareKerbs(db)
 art.contact=surface(64,64,g=>{const q=g.createRadialGradient(32,32,0,32,32,32);q.addColorStop(0,'#09262077');q.addColorStop(.47,'#122f2259');q.addColorStop(1,'#09302300');rect(g,q,0,0,64,64)},4)
 prepareTerminals()
 medicine=prepareFacade()
 art.sea=seaTex();art.gr=greenRoof()
 art.bus=label('SINGAPORE   •   BUS STOP','#1e413b','#f3fff0',8,'',2)
 art.stop=label('BUS','#236862','#ffffff',1,'SG',2)
 art.info=surface(128,128,g=>{
  rect(g,'#ebefe6',0,0,128,128);rect(g,'#298083',0,0,128,17)
  txt(g,'BUS SERVICES',64,9,10,'#fff',107)
  for(let j=0;j<8;j++){rect(g,'#25394c',6,24+12*j,20,8);rect(g,'#7c999e',34,26+12*j,83,2);rect(g,'#718996',34,30+12*j,52,1)}
 })
 art.roadline=surface(32,128,g=>{rect(g,'#fdfdf4',0,0,32,59)},4)
 busStop=model(sgStop)
 art.glass=surface(256,128,g=>{
  const fill=g.createLinearGradient(0,0,0,128)
  fill.addColorStop(0,'#263844');fill.addColorStop(.41,'#607c80');fill.addColorStop(1,'#405b65')
  rect(g,fill,0,0,256,128)
  for(let i=0;i<256;i+=64){
   rect(g,'#5a6366',i,0,4,128);rect(g,'#afb4ad',i+2,0,1,128)
   rect(g,'#c5b579',i,69,64,2)
  }
  rect(g,'#b9c1bd',0,125,256,3)
 })
 for(const b of db.blocks){
  const name=b.passage?.[0]
  if(name==='Boon Lay Int')boonRoof=plantingBoundary(b)
  if(!name||interchangeText.has(name))continue
  const tex=surface(512,96,g=>{
   rect(g,'#184641',0,0,512,96)
   rect(g,'#bed961',0,87,512,9)
   rect(g,'#f8f9f3',12,12,68,63)
   txt(g,'BUS',46,44,30,'#124a44',62,900)
   txt(g,name.replace(/ Int$/,' Interchange').replace(/ Ter$/,' Terminal'),293,44,34,'#ffffff',391,700)
  },2)
  interchangeText.set(name,tex)
 }
 prepareFlow();art.turf=turf()
 for(let i=0;i<3;i++)signal(i)
 for(let j=0;j<22;j++){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128
  const tex=surface(512,128,()=>{},2,1)
  const panel=(w,h)=>model(()=>wall(0,0,0,w,h,0,WHITE,tex))
  signs.push({canvas,tex,mesh:panel(3.14,.53),tunnel:panel(6.35,.665),advance:panel(5.71,2.9),board:panel(6.84,1.72),bus:panel(5.19,.66),info:panel(.835,1.78),exit:panel(2.27,.75),bore:panel(2.27,.585),last:''})
 }
 prepareGarages()
 prepareTunnels(art.sea)
 for(const [lon,lat,rad,fn]of [[103.8604,1.2856,915,marina],[103.9897,1.36,420,changi],[103.7732,1.30418,410,nus],[103.683,1.345,577,ntu],[103.8177,1.258,1660,sentosa]]){
  const [x,z]=xy(lon,lat)
  const mesh=model(fn,batch=>{
   trimScenery(batch,db.roads,edgeIndex({x,z},Math.ceil((rad+106)/cellSize)))
   if(hillsNear(x,z,rad))terrainMesh(batch)
  })
  icons.push({x,z,rad,mesh})
 }
 streamMeshes()
}
function tri(a,t,y,color,tex=0,uv=11){
 for(let i=0;i<t.length;i+=3){
  const a0=t[i]*2,a1=t[i+1]*2,a2=t[i+2]*2
  if(tex){
   const pt=k=>[a[k],y,a[k+1],a[k]/uv,a[k+1]/uv]
   patch(pt(a0),pt(a1),pt(a2),pt(a2),tex,color)
  }else face([a[a0],y,a[a0+1]],[a[a1],y,a[a1+1]],[a[a2],y,a[a2+1]],null,color)
 }
}
// The ground floor of the interchange is a driveable passage. A collision
// query therefore cannot decide whether there is sky above a planting site.
// Derive both the outer edge and the open court from the actual soffit.
let boonRoof
function plantingBoundary(b){
 const a=b[3],t=b[4],edges=new Map()
 for(let i=0;i<t.length;i+=3)for(let k=0;k<3;k++){
  const j=t[i+k]*2,l=t[i+(k+1)%3]*2
  const key=min(j,l)*a.length+max(j,l)
  if(!edges.delete(key)){
   const dx=a[l]-a[j],dz=a[l+1]-a[j+1]
   if(dx||dz)edges.set(key,[a[j],a[j+1],dx,dz])
  }
 }
 return {...b.bounds,edges:[...edges.values()]}
}
function plantingRoom(x,z,h){
 if(!boonRoof)return h
 const {left,right,top,bottom,edges}=boonRoof
 if(x<left-h||x>right+h||z<top-h||z>bottom+h)return h
 let covered=false,sq=h*h
 for(const [u,v,dx,dz]of edges){
  const px=x-u,pz=z-v
  if((v>z)!==(v+dz>z)&&px<dx*pz/dz)covered=!covered
  const t=clamp((px*dx+pz*dz)/(dx*dx+dz*dz),0,1)
  sq=min(sq,(px-t*dx)**2+(pz-t*dz)**2)
 }
 return covered?0:sqrt(sq)-.08
}
// Prune only the part of a leaf card facing the wall. Preserve the trunk,
// height, scale and original UVs on both sides of the street.
function prune(x,z,h,r,a,tex,shade){
 const c=C(a),s=S(a)
 let lo=-r,hi=r
 for(const [u,v,dx,dz]of boonRoof.edges){
  const det=c*dz-s*dx
  if(abs(det)<1e-9)continue
  const t=((u-x)*s-(v-z)*c)/det
  if(t<0||t>1)continue
  const d=((u-x)*dz-(v-z)*dx)/det
  if(d<0)lo=max(lo,d+.08)
  else hi=min(hi,d-.08)
 }
 const p=(d,y)=>[x+c*d,y,z+s*d,.5+d/(2*r),y?0:1]
 patch(p(lo,h),p(hi,h),p(hi,0),p(lo,0),tex,WHITE,shade)
}
function tree(x,z,h,index){
 if(academicPath(x,z))return
 h=crownHeight(x,z,h)
 const room=plantingRoom(x,z,h)
 const palm=index%7===0,radius=palm?.154:.238
 if(room<radius)return
 const tex=palm?palms[index%2]:trees[index%4]
 const trunk=palm?h*.756:h*.31,w=h*(palm?.92:1.2)
 pole(x,trunk*.5-.06,z,radius,trunk+.18,palm?0x836749:0x584c3d,5,.64)
 for(let j=0;j<2;j++){
  const a=j*1.57+index*.3
  if(room<w*.5)prune(x,z,h,w*.5,a,tex,1-j*.07)
  else wall(x,h*.5,z,w,h,a,WHITE,tex,1-j*.07)
 }
 const contact=min(h,room/.6)
 plane(x,.012,z,contact*.86,contact*.83,WHITE,art.contact)
}
function ground(o,near){
 for(const [kind,a,t,above=0]of o.g){
  if(kind===6){tri(a,t,.003,0xe6e3de,mats.road,6.9);continue}
  const water=kind===5
  if(water){
   for(let j=0;j<t.length;j+=3){
    const u=t[j]*2,v=t[j+1]*2,w=t[j+2]*2
    const pt=i=>[a[i],above+.022,a[i+1],a[i]/71,a[i+1]/52]
    patch(pt(u),pt(v),pt(w),pt(w),art.sea)
   }
  }else tri(a,t,[-.047,-.03,-.023,-.014,-.041][kind],kind===0?0xfffff7:kind===1?0x87a6a1:kind===2?0xd8f4d1:kind===3?sand:0xacada5,kind<3?art.turf:0,12.3)
  if(near&&(kind===1||kind===2)){
   const rand=rng(round(a[0]*11+a[1]))
   let count=0
   for(let j=0;j<t.length&&count<180;j+=3){
    const u=t[j]*2,v=t[j+1]*2,w=t[j+2]*2
    const A=abs((a[v]-a[u])*(a[w+1]-a[u+1])-(a[w]-a[u])*(a[v+1]-a[u+1]))*.5
    const n=Math.floor(A/(kind===1?94:kind===2?250:2600)+rand())
    for(let i=0;i<n&&count<180;i++){
     const r=rand(),s=rand()*(1-r),x=a[u]*r+a[v]*s+a[w]*(1-r-s),z=a[u+1]*r+a[v+1]*s+a[w+1]*(1-r-s)
     if(kind===2&&inBlock(x,z)||arcWalk(x,z))continue
     const p=nearRoad(x,z,1)
     if(p&&p.d<p.w[1]*.05+1.7)continue
     tree(x,z,6+rand()*8,floor(rand()*100));count++
    }
   }
  }
 }
 for(const [run,x,z,u,v]of o.a){
  const l=hypot(u-x,v-z)
  local((u+x)/2,0,(v+z)/2,Math.atan2(v-z,u-x),()=>{
   plane(0,.017,0,l+.4,run?59:21,asphalt)
   plane(0,.024,0,l,run?.44:.18,run?0xffffff:0xfbc53e)
   if(run)for(let s of [-1,1])for(let i=-l/2;i<l/2;i+=22)plane(i,.04,s*27,.66,.66,0xfff7b6,LIT)
  })
 }
}
function clippedRoof(a,t,cut,top,roof){
 for(const polygon of lowerRoof(a,t,cut)){
  const pt=([x,z])=>[x,top,z]
  for(let i=2;i<polygon.length;i++)face(pt(polygon[0]),pt(polygon[i-1]),pt(polygon[i]),null,roof)
 }
}
function interchange(b,near,cut){
 const [name,wallRings,columns,lights]=b.passage
 const bl=name==='Boon Lay Int'
 const a=b[3],triangles=b[4]
 if(cut)clippedRoof(a,triangles,cut,6.16,0x93928c)
 else if(bl&&near)boonSoffit(a,triangles)
 else tri(a,triangles,6.16,0x93928c)
 if(!near)return
 tri(a,triangles,.011,0xe7e1d4,mats.pave,4.2)
 if(bl)boonHall()
 for(const [x,z]of lights){
  if(bl&&!cut&&exitLights(x,z))continue
  if(cut&&openFloor(cut,x,z))continue
  box(x,6,z,2.56,.21,.46,0x827e76,true)
  plane(x,5.879,z,2.44,.36,0xfff9d9,LIT)
 }
 for(const [x,z]of columns){
  if(cut&&openFloor(cut,x,z))continue
  box(x,3,z,.63,6.15,.63,0xb2b5ad)
  box(x,.87,z,.69,1.75,.69,0x29585b)
  for(const y of [.37,1.36])box(x,y,z,.704,.11,.704,0xf5bd31)
 }
 for(const rings of wallRings)for(const a of rings){
  for(let i=2;i<a.length;i+=2){
   const dx=a[i]-a[i-2],dz=a[i+1]-a[i-1],l=hypot(dx,dz)
   if(l<.08)continue
   const h=Math.atan2(dz,dx),x=a[i-2]+dx*.5,z=a[i-1]+dz*.5
   if(cut&&openFloor(cut,x,z))continue
   if(bl&&(replaceBLWall(x,z)||bendScreen(a[i-2],a[i-1],a[i],a[i+1])))continue
   wall(x,1.89,z,l,3.8,h,WHITE,art.glass,.89,l/6.4,1)
   wall(x,4.24,z,l,.95,h,0x155149)
   wall(x,.19,z,l,.29,h,0xadada2)
   if(l>8.5){
    const count=Math.ceil(l/21)
    for(let j=0;j<count;j++){
     const t=(j+.5)/count-.5
     local(x+dx*t,0,z+dz*t,h,()=>{
      const tex=interchangeText.get(name)
      for(let sign of [-1,1]){
       if(tex)wall(0,4.24,sign*.042,4.62,.866,sign<0?PI:0,WHITE,tex)
       box(-3.32,1.7,sign*.054,.39,3.4,.11,0xd4d4cb)
       box(3.32,1.7,sign*.054,.39,3.4,.11,0xebebe1)
       box(0,1.68,sign*.07,3.46,3.33,.12,0x395058)
       for(let q of [-1.66,0,1.66])box(q,1.68,sign*.15,.07,3.33,.06,0xc0c3c0)
       box(0,1.34,sign*.16,3.46,.089,.06,0xedbf55)
       box(0,3.42,sign*.16,3.63,.21,.34,0xdcdad0,true)
       plane(0,3.308,sign*.21,2.9,.11,0xfff9e8,LIT)
      }
      if(name){
       box(0,.105,0,min(8,l/count),.18,2.06,0xd1c9b8)
       for(const d of [-1,1])plane(0,.21,d*.9,min(8,l/count),.14,0xecc146)
      }
     })
    }
   }
   if(bl)ventBand(x,z,l,h)
   else wall(x,5.44,z,l,1.49,h,0x8c928f)

  }
 }
}
function arcade(b,cut,near,tex,roof,parking){
 const [,ht,lo,a,t]=b,top=ht*.1,bottom=lo*.1,cap=min(top,cut.ceiling)
 if(near&&!bottom)tri(a,t,.009,0xc2c5bc,mats.pave,3.2)
 if(cap===top){
  clippedRoof(a,t,cut,top,roof)
 }else{
  tri(a,t,cap,0x777e7d)
  // Edge beam and narrow strip lights mark the opening even at night.
  if(near)for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){
   const dx=a[i]-a[j],dz=a[i+1]-a[j+1],w=hypot(dx,dz)
   if(w<.2)continue
   const h=Math.atan2(dz,dx)
   wall(a[j]+dx/2,cap+.085,a[j+1]+dz/2,w,.26,h,0xbec4bb)
   const n=Math.ceil(w/5.2)
   for(let k=0;k<n;k++){
    const d=(k+.5)/n,x=a[j]+dx*d,z=a[j+1]+dz*d
    if(openFloor(cut,x,z))plane(x,cap-.053,z,min(1.35,w/n*.7),.18,0xfff3cb,LIT,1,1,h)
   }
  }
 }
 const hall=near&&liftOpening(b)
 for(const [x,z,u,v,recess,row] of lowerWalls(a,cut,inside)){
  const w=hypot(u,v),angle=Math.atan2(v,u),cx=x+u/2,cz=z+v/2
  if(parking&&recess)parkingLining(cx,cz,w,angle,bottom,cap)
  else if(parking){
   if(!near||!b.jm16)parkingWall(b,x,z,u,v,bottom,cap)
  }
  else if(!recess||!near||cap-bottom<4){
   const shade=.86+.12*u/w-.075*v/w,us=max(.14,w/12),vs=max(.16,(cap-bottom)/26)
   if(hall&&!recess&&wallOpening(hall,x,z,u,v,bottom,cap,tex,shade,us,vs))continue
   wall(cx,(cap+bottom)/2,cz,w,cap-bottom,angle,WHITE,tex,shade,us,vs)
  }else{
   const shop=windowAt(b,row,w)
   if(shop)local(cx,0,cz,angle,()=>{
    wallOpening(shop,-w/2,0,w,0,bottom,bottom+.78,0,1,1,1,true,0x838d8d)
    wallOpening(shop,-w/2,0,w,0,bottom+.78,bottom+3.2,art.glass,.86,max(.14,w/4.2),1,true)
   })
   else{
    wall(cx,bottom+.39,cz,w,.78,angle,0x838d8d)
    wall(cx,bottom+1.99,cz,w,2.42,angle,WHITE,art.glass,.86,max(.14,w/4.2))
   }
   wall(cx,bottom+3.29,cz,w,.18,angle,0xddbc6a)
   wall(cx,(cap+bottom+3.38)/2,cz,w,cap-bottom-3.38,angle,0x9ba3a0)
   if(row!=null&&w>=2.1){
    local(cx,0,cz,angle,()=>{
     plane(0,.014,.767,w,1.534,0xc7bfaa,mats.pave,w/2.7,.6)
     shopDoor(streetText,b.sg,0,w-.18,1.24,.014,shop?tailorWindow:null)
     plane(0,3.175,.462,w,.914,0xe6d9bd)
     wall(0,3.172,.915,w,.174,0,0xa2afa6)
    })
    continue
   }
   const count=Math.ceil(w/6.4)
   if(w>1)for(let i=0;i<count;i++){
    const k=(i+.5)/count
    local(x+u*k,0,z+v*k,angle,()=>{
     box(0,bottom+1.72,0,.21,3.44,.28,0x919fa4)
     for(const y of [.54,.89])box(0,bottom+y,0,.23,.125,.295,0xffcb4c)
     if(cap<top)plane(0,cap-.044,.36,min(w/count*.63,1.72),.19,0xfff4cf,LIT)
    })
   }
  }
 }
}
// The shared ground plan stops at the podium. Each setback above it has
// its own wall loops (including light wells), roof and material.
function steppedRoof(b,near,cut,seed){
 for(const {bottom,top,a,ends,tri:indices,colour,material} of b.tiers){
  const base=max(bottom,cut?.ceiling??0)
  if(top<=base)continue
  const glass=material===1||!material&&(b[0]===2||top>80)
  const tex=facades[glass?seed%5:5+seed%7]
  const rise=top-base,tint=colour||WHITE
  tri(a,indices,top,glass?0x81919d:0xb4b2a6)
  let first=0
  for(const end of ends){
   for(let j=first,k=2*end-2;j<2*end;k=j,j+=2){
    const dx=a[j]-a[k],dz=a[j+1]-a[k+1],len=hypot(dx,dz)
    if(len<.05)continue
    const x=(a[k]+a[j])*.5,z=(a[k+1]+a[j+1])*.5,angle=Math.atan2(dz,dx)
    const shade=.88+.14*dx/len-.09*dz/len
    wall(x,(top+base)*.5,z,len,rise,angle,tint,tex,shade,max(.18,len/(glass?15:12)),max(.18,rise/(glass?37:25)))
    if(!near||len<3.5||rise<1.8)continue
    // A thin fascia makes the roof edge legible against the next storey.
    wall(x,top+.105,z,len,.21,angle,glass?0x52626b:0xc0bfb8,0,shade)
    if(len<7||rise<10)continue
    const bays=Math.min(14,Math.ceil(len/(glass?4.2:6.6)))
    const materialColour=material===3?0x855849:glass?0x92abb6:0xbebfb6
    for(let i=1;i<bays;i++){
     const u=i/bays-.5
     local(x+u*dx,base,z+u*dz,angle,()=>box(0,rise*.5,0,.17,rise,.27,materialColour))
    }
   }
   first=2*end
  }
 }
}
function buildings(o,near){
 for(let b of o.b){
  // Open roofs are drawn with the other street furniture, after the
  // main buildings, so the same road and headroom clipping applies.
  if(b.canopy)continue
  if(hillsNear(b[5],b[6],80))levelPlot(b[5],b[6],()=>{
   building(b,near)
   if(!b[7]&&faculty(b))academicFrontage(b,near)
   if(!b[7])southFront(b,near)
  })
  else building(b,near)
 }
}
function building(b,near){
  const [kind,ht,lo,a,t,x,z,hide]=b
  if(hide||b.sg?.name==='892C MSCP'&&abs(x+3402)<5&&abs(z+9600)<6)return
  if(drawBinCentre(b,near,streetText)||residence(b,near,tri))return
  const cut=floorOf(b),y=ht*.1,base=cut?cut.ceiling:lo*.1,seed=abs(round(x*.22+z*.29)),glass=kind===2||y>86
  if(!near&&(b.peak??ht)<89)return
  if(b.terminalRoof){
   tri(a,t,y,0x748c83)
   tri(a,t,base,0xd3d7ce)
   for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){
    const dx=a[i]-a[j],dz=a[i+1]-a[j+1]
    wall(a[j]+dx*.5,(y+base)*.5,a[j+1]+dz*.5,hypot(dx,dz),y-base,Math.atan2(dz,dx),0x1f7568)
   }
   return
  }
  const idx=glass?seed%5:5+seed%7,tex=facades[idx]
  const roof=glass?0x859da3:kind===3?0x929caa:kind===0&&seed%4===0?0xb57254:0xb7b9b5
  const parking=parkingDeck(b)
  if(b.tiers)steppedRoof(b,near,cut,seed)
  if(cut){
   arcade(b,cut,near,tex,roof,parking)
   if(b.jm16&&near)jurongDeck(b,streetText)
   if(base>=y)return
  }
  if(near&&b.jm16)deckRoof(a,y)
  else tri(a,t,y,roof)
  for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){
   const u=a[j],v=a[j+1],l=a[i]-u,d=a[i+1]-v,len=hypot(l,d)
   if(len<.02)continue
   const h=(base+y)*.5,w=glass?15:12,shade=.83+.14*l/len-.08*d/len
   const bays=facadeColumns(b,j,i)
   if(parking){
    if(!near||!b.jm16)parkingWall(b,u,v,l,d,base,y)
   }
   else if(bays&&near)curtainWall(u,v,l,d,y,bays,medicine[bays],shade)
   else if(bays)wall(u+l*.5,h-.04,v+d*.5,len,y-base+.08,Math.atan2(d,l),WHITE,medicine[bays],shade)
   else wall(u+l*.5,h-.04,v+d*.5,len,y-base+.08,Math.atan2(d,l),WHITE,tex,shade,max(.2,len/w),max(.21,(y-base)/(glass?38:26)))
   if(!near)continue
  }
  if(!parking&&!b.tiers&&y>=24&&a.length>=8&&inside(a,x,z)){
   box(x,y+.73,z,5,1.53,4.39,0xa9aba5)
   if(near)for(let j=-1;j<2;j++)box(x+3.3*j,y+.29,z+3.29,2.35,.63,1.69,0x95a2a0)
  }
}
function roadItems(o,labels,overlaps){
 for(const [x,z]of o.s){
  for(const head of terminalSignal(x,z))o.lights.push([...head,x,z,0])
  let a=nearRoad(x,z,1)
  if(!a||a.w[0]>5)continue
  const r=a.w[1]*.05+.55
  for(const side of a.w[3]&1?[1]:[1,-1]){
   for(let d=r;d<=r+6;d+=.5){
    const X=a.x+side*a.v*d,Z=a.z-side*a.u*d
    if(overlaps(a.s[0],X,a.elev,Z,.3)||inBlock(X,Z,a.elev)||a.elev<4.8&&coachPath(X,Z,1.74))continue
    o.lights.push([X,Z,side===1?a.h:a.h+PI,x,z,a.elev]);break
   }
  }

 }
 for(const [x,z,n,st,id]of o.t){
  if(terminal(id))continue
  if(kerb(id)){shelter(kerb(id));continue}
  if(universityStop(id)||id==='14519'||id==='22009'||id==='44989')continue
  let a=nearRoad(x,z,1,true)
  if(!a||a.d>27)continue
  const canopy=db.roofStops.get(id)
  if(canopy){
   const [X,Z,len,h]=canopy.sides.reduce((a,b)=>b[2]>a[2]?b:a)
   const angle=(a.z-canopy.z)*C(h)-(a.x-canopy.x)*S(h)>0?h:h+PI
   const depth=Math.abs((Z-canopy.z)*C(h)-(X-canopy.x)*S(h))
   local(canopy.x,0,canopy.z,angle,()=>{
    box(0,canopy.eave-.27,depth,Math.min(5.4,len),.57,.107,0x405963)
   })
   labels.push({x:canopy.x-S(angle)*(depth+.08),z:canopy.z+C(angle)*(depth+.08),y:canopy.eave-.27,h:angle,name:id+'  '+n,bus:true})
   continue
  }
  const sign=((x-a.x)*a.v-(z-a.z)*a.u)>0?1:-1,r=sign*(a.w[1]*.05+1.74)
  let u=a.x+a.v*r,v=a.z-a.u*r
  const h=a.h+(sign>0?-1:1)*PI/2
  if(a.elev<.1){
   for(let step=0;step<6;step++){
    if(![-4.7,-2,0,2,4.7].some(t=>coachPath(u+a.u*t,v+a.v*t,1.48)))break
    u+=a.v*sign*.36;v-=a.u*sign*.36
   }
  }
  if(inBlock(u,v)||[-4.7,-2,0,2,4.7].some(t=>overlaps(a.s[0],u+a.u*t,0,v+a.v*t,1.51)))continue
  o.stops.push([u,v,h])
  const services=[...db.stopServices.get(id)||[]].sort((a,b)=>parseInt(a)-parseInt(b))
  if(services.length)labels.push({x:u+C(h)*4.24-S(h)*.8,z:v+S(h)*4.24+C(h)*.8,y:1.915,h,name:id,info:true,services,reverseDepth:.194})
  if(a.elev<.1&&!markedAt('S',a.x,a.z,6.8))local(a.x,0,a.z,a.h,()=>{
   const side=-sign*(a.w[1]*.05-.23)
   for(let j=-10;j<10;j+=2)plane(side,.079,j,.122,1.27,0xf6c438)
   for(const d of [-1,1])plane(side+sign*1.31,.08,d*10,2.73,.13,0xf6c438)
  })
  labels.push({x:u-S(h)*1.36,z:v+C(h)*1.36,y:2.58,h,name:id+'  '+n,bus:true,reverseDepth:.09})
 }

}
// A brief turn can hide a whole neighbourhood, then expose it again.
// Keep evicted static buffers separate from the visible set: they must
// never extend either the rear camera's reach or the near LOD hysteresis.
// A tile still owns its labels, stops and lights until rebuilt.
export function recentDistricts(dispose,capacity=24*1024*1024,limit=80){
 const retired=new Map()
 let used=0
 function remove(tile){
  const row=retired.get(tile)
  if(!row)return
  retired.delete(tile)
  used-=row.bytes
  return row.layer
 }
 function take(tile,lod){
  const layer=remove(tile)
  if(!layer)return
  if(layer.lod===lod)return layer
  dispose(layer)
 }
 function retire(tile,layer){
  // Only plain static WebGL batches. CPU buffers have their own pool.
  const mesh=layer.mesh
  // A distant tile can still be reused until its separate fixtures
  // have been uploaded. The reserve counts the street buffer alone.
  if(software||!mesh.parts||layer.mail?.mesh)return dispose(layer)
  let bytes=0
  for(const part of mesh.parts)bytes+=part.count*32
  if(limit<1||!bytes||bytes>capacity)return dispose(layer)
  while(retired.size>=limit||used+bytes>capacity)dispose(remove(retired.keys().next().value))
  retired.set(tile,{layer,bytes})
  used+=bytes
 }
 return {take,retire}
}
const recent=recentDistricts(dropLayer)
// Positions are fixed after trimming and elevation. Keep the material
// order and the bounding sphere used by geometry inspectors.
export function districtBounds(batch){
 const bounds=[]
 for(const a of batch.values()){
  if(!a.length)continue
  let l=Infinity,b=l,t=l,r=-l,u=r,v=r
  for(let j=0;j<a.length;j+=8){
   l=min(l,a[j]);r=max(r,a[j])
   b=min(b,a[j+1]);u=max(u,a[j+1])
   t=min(t,a[j+2]);v=max(v,a[j+2])
  }
  const hx=(r-l)*.5,hy=(u-b)*.5,hz=(v-t)*.5
  bounds.push({x:(l+r)*.5,y:(b+u)*.5,z:(t+v)*.5,hx,hy,hz,r:hypot(hx,hy,hz)+.25})
 }
 return {bounds,parts:[],handle:null,revision:0}
}
// Reuse only the list of parts. Drawing still resolves wet/night surfaces,
// moving light, and the transparent queue for each frame. A mirror, turn,
// resize or custom inspector invalidates the previous selection.
export function districtView(layer,visible){
 const {mesh,slice}=layer
 if(!slice)return mesh
 const view=visible?null:streetFrustum()
 if(view&&slice.revision===view.revision)return slice
 const {parts,bounds}=slice
 let n=0
 for(let i=0;i<bounds.length;i++){
  const b=bounds[i]
  if(visible?visible(b.x,b.y,b.z,b.r):view.intersects(b))parts[n++]=mesh.parts[i]
 }
 parts.length=n
 slice.handle=mesh.handle
 slice.revision=view?view.revision:0
 return slice
}
let serial=0
function build(o,lod){
 let cached=packed.get(o)
 if(!cached){
  cached=recent.take(o,lod)
  if(cached)packed.set(o,cached)
 }
 if(cached&&cached.lod===lod){cached.tick=tick;return cached}
 if(cached)dropLayer(cached)
 const near=lod===2
 o.labels=[];o.stops=[];o.lights=[]
 let start,slice,deck=false
 const overlaps=edgeIndex(o)
 const mesh=model(()=>{
  ground(o,near)
  openPortals()
  const linings=[]
  for(const s of o.r){
   const below=min(s[6],s[7])<0
   if(below&&!db.roads[s[0]].tunnel)continue
   roadStrip(s,near,o.labels,tree,overlaps)
   if(below)linings.push(s)
  }
  if(linings.length){
   const before=meshOffsets()
   for(const s of linings)tunnelStrip(s,near,overlaps)
   trimTunnels(before,overlaps)
  }
  buildings(o,near)
  start=meshOffsets()
  infrastructure(o,near,tree,overlaps)
  for(const b of o.b)if(!b[7]&&!isHall(b)&&!faculty(b)){
   if(near&&b.jm16)deck=true
   if(b.canopy){
    if(near)levelPlot(b[5],b[6],()=>canopyMesh(b,tri))
    continue
   }
   if(b.passage)interchange(b,near,floorOf(b))
   if(!near||b.terminalRoof||b.floor&&b.floor.ceiling>=b[1]*.1)continue
   if(b.sg?.name==='Waterway Point'||b.sg?.name==='892C MSCP'&&abs(b[5]+3402)<5)continue
   if(b.sg?.name==='Fu Lu Shou Complex')fuLuShou(tree)
   else if(hillsNear(b[5],b[6],80))levelPlot(b[5],b[6],()=>streetFacade(b))
   else streetFacade(b)
  }
  coreTile(o,near);universityTile(o,near);drawArc(o,near,tree);metroTile(o,near)
  if(near){hallTile(o,tree);facultyTile(o);terminalTile(o)}
  if(near){roadItems(o,o.labels,overlaps);exitTile(o,overlaps)}
 },batch=>{
  trimScenery(batch,db.roads,overlaps,start)
  if(Math.abs(o.x-9119)<430&&Math.abs(o.z+6162)<430)clearGaragePortal(batch)
  if(hillsNear(o.x,o.z,max(o.radius||0,cellSize)))terrainMesh(batch)
  if(!software&&!meshCollector)slice=districtBounds(batch)
 })
 cached={mesh,lod,tick,deck,slice};packed.set(o,cached);serial++
 if(near&&o.b.includes(db.blocks[1912])){
  const opening=liftOpening(db.blocks[1912])
  if(opening)cached.mail=buildMail(opening)
 }
 return cached
}
function dropLayer(layer){
 if(layer.mail)dropMesh(layer.mail.mesh)
 dropMesh(layer.mesh)
}
export function info(){return {loaded:packed.size,generated:serial}}
// Use the same baked geometry and instance transforms as drawWorld. The
// offline mesh collector can inspect the street without a camera frustum,
// a 22-label budget or occlusion by a nearer tile.
export function visitStreetMeshes(districts,visit){
 for(const icon of icons)visit(icon.mesh,'landmark')
 for(const o of districts){
  const layer=build(o,2)
  visit(layer.mesh,'street')
  if(layer.mail)showMail(layer.mail,null,(mesh,...args)=>visit(mesh,'fixture',...args))
  for(const [x,z,h] of o.stops)visit(busStop,'stop',x,groundAt(x,z),z,h)
  for(const [x,z,h,,,y] of o.lights)visit(signals[0],'signal',x,y+groundAt(x,z),z,h)
  for(const s of o.labels)visit(signs[0][signKind(s)],'sign',s.x,s.y+groundAt(s.x,s.z),s.z,s.h)
 }
}
const signKind=s=>s.bore?'bore':s.tunnel?'tunnel':s.advance?'advance':s.board?'board':s.info?'info':s.bus?'bus':s.exit?'exit':'mesh'
// A change of rank must not force every lower-ranked sign to be painted
// and sent to the GPU again. Retain slots by immutable label identity, not
// by street name (opposite stops can have different service lists).
export function assignLabels(signs,texts,cam,lights,paint=signAt){
 const n=min(signs.length,texts.length)
 for(const slot of signs)slot.used=false
 for(let i=0;i<n;i++){
  const entry=texts[i]
  entry.slot=null
  for(const slot of signs)if(!slot.used&&slot.last===entry.q){
   slot.used=true;entry.slot=slot;break
  }
 }
 let next=0
 for(let i=0;i<n;i++){
  const entry=texts[i]
  let slot=entry.slot
  if(!slot){
   while(signs[next].used)next++
   slot=signs[next++];slot.used=true
  }
  paint(entry.q,slot,cam,lights)
  entry.slot=null
 }
}
function signAt(s,slot,cam,lights){
 const [x,,z]=cam,reflect=signLight(s,cam,lights)
 const kind=signKind(s)
 if(slot.last!==s||slot.reflect!==reflect){
  const g=slot.canvas.getContext('2d')
  g.save()
  rect(g,s.info?'#f4f6e9':s.bus?'#204541':s.board?'#106048':'#096246',0,0,512,128)
  g.strokeStyle='#f0f9f1';g.lineWidth=3;g.strokeRect(4,4,504,120)
  if(s.advance)advanceSign(g,s)
  else if(s.info){
   rect(g,'#194f46',0,0,512,28);txt(g,s.name,256,14,24,'#fff',460)
   const count=min(24,s.services.length)
   for(let j=0;j<count;j++){
    const u=10+(j%3)*165,y=30+Math.floor(j/3)*12
    rect(g,'#305953',u,y,160,11)
    txt(g,s.services[j],u+80,y+5.8,11,'white',149)
   }
  }else if(s.fork){
   g.save();g.translate(65,16);g.scale(.86,1);badge(g,s.ref,0,0);g.restore()
   txt(g,s.name,340,33,37,'#fff',294,700)
   txt(g,s.sub,228,92,36,'#fff',420,700)
   rect(g,'#80bfab',14,61,484,2)
   for(const d of [-1,1]){
    g.save();g.translate(d<0?34:476,d<0?33:92);g.scale(d,1)
    g.strokeStyle='#fff';g.lineWidth=6;g.beginPath()
    g.moveTo(-20,0);g.lineTo(17,0);g.moveTo(1,-17);g.lineTo(18,0);g.lineTo(1,17);g.stroke()
    g.restore()
   }
  }else if(s.board){
   if(s.ref){
    g.save();g.translate(13,16);g.scale(.86,1);badge(g,s.ref,0,0);g.restore()
   }
   txt(g,s.name,s.ref?288:244,s.sub?39:62,39,'#fff',s.ref?322:408)
   if(s.sub)txt(g,s.sub,244,89,34,'#fff',367)
   g.strokeStyle='#fff';g.lineWidth=6;g.beginPath()
   g.moveTo(475,100);g.lineTo(475,31);g.moveTo(457,51);g.lineTo(475,30);g.lineTo(493,51);g.stroke()
  }else{
   txt(g,s.name,256,66,s.exit?72:s.name.length>23?48:72,'#fff',476)
  }
  if(reflect<1)rect(g,'rgba(9,20,31,'+(1-reflect)+')',0,0,512,128)
  g.restore();refreshTexture(slot.tex,slot.canvas);slot.last=s;slot.reflect=reflect
 }
 const back=(z-s.z)*C(s.h)<(x-s.x)*S(s.h)
 if(back&&!s.reverseDepth&&(s.advance||s.board||s.bus||s.info||s.exit))return
 const depth=back&&s.reverseDepth||0
 draw(slot[kind],s.x+S(s.h)*depth,s.y+groundAt(s.x,s.z),s.z-C(s.h)*depth,s.h+(back?PI:0))
}
// Mirrors and the main camera are drawn serially. Reuse the selection
// records, retaining the same iteration order on exact distance ties.
const layerPool=[],textPool=[],layers=[],texts=[]
const depthOrder=(a,b)=>a.d-b.d,signOrder=(a,b)=>a.distance-b.distance
export function drawWorld(cam,ratio=1.7,mirror=false,centre=null){
 if(!mirror)visibleLights.length=0
 if(drawWoodlands(cam,centre)||drawHub(cam,centre))return
 const [x,y,z,h]=cam,rx=S(h),rz=-C(h)
 if(!mirror){approachLift(x,z);approachWindow(x,z);approachDeck(x,z);approachCurtain(x,z);approachBL(x,z)}
 const extent=mirror?350:software?(y>85?1380:1030):y>85?2010:1550
 drawSea(x,z)
 layers.length=texts.length=0
 const half=Math.atan(Math.tan(cam[6]/2)*ratio),cosHalf=C(half),sinHalf=S(half)
 for(const icon of icons){
  const u=icon.x-x,v=icon.z-z,d=hypot(u,v)
  if(d<extent+icon.rad&&u*rx+v*rz> -icon.rad)draw(icon.mesh)
 }
 nearby(x,z,o=>{
  const u=o.x-x,v=o.z-z,d=hypot(u,v),ahead=u*rx+v*rz
  const radius=max(285,o.radius||0)
  if(d>extent+radius||ahead< -radius-y*.85||abs(u*rz-v*rx)*cosHalf>ahead*sinHalf+radius+14+y)return
  const record=layerPool[layers.length]??={}
  record.o=o;record.d=d;layers.push(record)
 },Math.ceil(extent/cellSize)+1)
 layers.sort(depthOrder)
 if(!mirror)tick++
 for(const {o,d}of layers){
  let old=packed.get(o)
  if(mirror&&!old)continue
  const lod=d<max(software?435:560,(o.radius||0)+112)+(old?.lod===2?95:0)?2:1
  const a=mirror?old:build(o,lod)
  draw(districtView(a))
  if(a.mail)showMail(a.mail,cam,draw)
  if(a.deck)parkedVehicles(cam,ratio)
  if(a.lod===2){
   for(const [u,v,r]of o.stops){
    const elevation=groundAt(u,v)
    // The canopy, tactile paving, poles and rear timetable fit in 6.3 m.
    if(sphereVisible(u,elevation,v,9))draw(busStop,u,elevation,v,r)
   }
   if(!mirror)visibleLights.push(...o.lights)
   if(!mirror)for(const q of o.labels){
    const distance=hypot(x-q.x,z-q.z)
    if(distance<(q.advance?310:q.board?236:q.info?52:136)&&(q.x-x)*rx+(q.z-z)*rz>0){
     const record=textPool[texts.length]??={}
     record.q=q;record.distance=q.advance?distance*.28:q.board?distance*.49:distance
     texts.push(record)
    }
   }
  }
 }
 if(!mirror){
  texts.sort(signOrder)
  const lamps=centre?.spec&&runningLights(centre)
  assignLabels(signs,texts,cam,lamps)
  for(const text of texts)text.q=null
  for(let [o,p] of packed)if(p.tick<tick-45||p.tick<tick-2&&(packed.size>180||hypot(o.x-x,o.z-z)>extent+450)){
   recent.retire(o,p);packed.delete(o)
  }
 }
}
export function trafficAt(c,time,night=false,obstacles=[],cars=stepTraffic(c,time,obstacles)){
 for(const [u,v,r,x,z,y]of visibleLights){
  if(hypot(c.x-u,c.z-v)>=240)continue
  const elevation=y+groundAt(u,v)
  if(sphereVisible(u,elevation,v,7))draw(signals[signalPhase(x,z,r,time)],u,elevation,v,r)
 }
 for(const p of cars){
  // Centre distance cannot tell adjacent lanes from an overlap. Depth
  // testing handles occlusion, including a car alongside a double decker.
  if(p.id%12===0){
   // Ordinary traffic has no projected light pool, wet streak or rider.
   // Keep those special cases and the extra margin for tyres and shadow.
   // Only the mesh submission can be omitted, never the traffic update.
   if(!p.clock&&!p.rain&&!p.stage&&!sphereVisible(p.x,(p.elev??0)+groundAt(p.x,p.z),p.z,8))continue
   drawSGVehicle({...p,spec:'taxi',travel:p.d,hired:!!(Math.floor(p.id/12)%3),night})
  }else if(sphereVisible(p.x,(p.elev??0)+groundAt(p.x,p.z),p.z,6)){
   // Enclose the entire car, wheels, lamps and ground shadow on any grade.
   const d=hypot(c.x-p.x,c.z-p.z)
   drawLocal(p.id,p.x,p.elev,p.z,p.h,p.d,d,p.brake,night,p.pitch,p)
  }
 }
}
