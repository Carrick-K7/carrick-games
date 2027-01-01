import {rigs} from './rigs.js?v=2.22.65'
import {assembleFeed,poseAction,topLoad,poseShells} from './feed.js?v=2.22.65'
import {fitModel,setLegs} from './mounts.js?v=2.22.65'
import {support} from './attachments.js?v=2.22.65'
import {inspectDuration} from './inspection.js?v=2.22.65'
import {skin,poseSkin} from './blade-art.js?v=2.22.65'
import {cast,castPose,path,seatAt,loadPlan,loadPose} from './handling.js?v=2.22.65'
import * as T from './vendor/three.core.js';
import {collect} from './collection.js?v=2.22.65';
// Material Maker, packed by tools/finish/bake.mjs. A 32×32 roughness
// channel lives beside this code so a cold load needs no extra requests.
const oxideTile='ETJEZVZml7ureGZFM0REEjMzQ0RUVXWIiHdmVUVlVkRFVYaIiHiHd3eYiFdVVVVVeEVEVXaYuqqamXlWdYiZmXdmZVZ2mKqaqruaiJiZiHiJd1ZEVIeYmamqmpmpqqqqq3g2MkN1mJmZqaqqqruqyplnRkNUdoh4d3d3d4eId5eqilc0M1R3iKmqmniHiIipmJmJZ1VEVVV1mJqJiHh2iImIZ2ZWRFRVdpi6q7q7q5qIiIiZeDUyNENlh4iIiIiIeFZld2dFZIeIiKm7u8yribuaeGdGEzJkZneIiIiZmamZiWdmVjQyQ0Rld5iqqpqZiJmId2c1Q2V2mMrdzKuaiHeIiIiYaHaHiImZqpqZmXhmh5i6qpmZiZiZmaqrqnlmM1Rmh4mIiGd2Z3eHeHdXNEVldpeJiJmJmHh3d3d3d1Y0U3apqqqqmpmJiIiommhFiXd3d3eHmaqqmnhnh5iamIlnZnd3h5iaqYlnRVWXmpmaeGdVdajL3e68eUZUh6mqd3dmVnWoqru7mnhWZYeIeHZWRUREhqm6qolXRFRmdmZ3VkU0M2SYqqqJZ0VUZnZ3eHeHeHeXqru7mnhWVWaGiJipmolndoiZmXhWVERUdYhEZWZ2Z2aHmIlnRUM0M1RFVXaIqZp4h5iJd0ZDVGV2V0N1d5iJZ5a7q4lnRTNUVTQ='
const blueTile='7P/v3qx4ZnaHmMrdzZqZqtzdvKuJVkRVZYa6zKuIiLnNaTMjAAAAAABjqYlGQ4bbiHh3RwEAAAAAUnd3d2ZmdyCW3HsDAAAAADFEdaiqNwCGuptHIjJEVHaHmKm7m1dUuNx6JCJTZnaYqrrLzJtndlSnuqpoZnaYqlgSMabdrFdDhqm7imd3mJlHASCV3KxHAQAwuO6seUUTABBTZlY0IyIRMafLmolnNRIhdJmJVjQ0EhFTZnaoqnk1Mqb+74tWNDNTh4mYqaqZiIfa/s55RTNDdbqrqqqZurvc7f+9WDRDl6ppM0OnzLyamXhmVTQiUqerWAEgpu29iZlXNCMiEkNlh5ip3M27iXiIqXk1EiJUdoeIqNzMmohndoeIV0Qzh5l4Z4e6q3hnVTRTp8ysebnMu6qZmYhWRERUdqmKZ3br////vWhVNBJChcqrNgBzqrqqmnhmVlVVZbjt3ry7q4qYiHdmZWZld3fJ/v///8/NmoiYqap5RTQzRIapu9zdzZqImKm7ikUjIjNlqLvc3dy8iXe4/u9aAQAyVKft/967ind2ue3eajMiQ2Wo3M28d0VDdrq8q5qJV0VlmJmJd0MjIlO43c2Kd4epqnlWRDQQERExt/7femaX295qEwEAIXS5u+3/z3lWZmaHmJp4JTGW2+7u/855VlVEZajMmzY='
const satinTile='EREhIzFlZjQidKnbvatoJEREREVEZWY1M3WYu7u7ilZmVlRFVGVnNVN2h7qrqopnVFVEM0Nld0VUZneYiZmJV1Z2ZkVUZXZndneHqauqmmdlh2dmZmZ3Z3aImaq6q5pnRGVmZmZVVVZld5iququKVjNDZXZWVUVEVGV3iJmJZzUzM2SHiIh3ZmZmZmZmZlY0NCNjl5mZeGZnZod3Z3ZWRDNEdZiqeXd3d2d2d2dmRTQiU4eZiWdmZmZmRVVVRTQiACBDZWZlZlZlZjUzMyMSEQIAEUNVVWZFRERENCMiIiISABBCRFRVRUQ0MzMzIxEhIhIhMjNDVFVVMzNDRFREI1VERERUZnZ3Z1VEVVVmVkV3VjQSIUNUZlZlZmZ2Z2Z2d2c1ARAyVHZmdpiYiXh3dol3RhIhU3aHmJmqmaqqmplnZkUTMURlh6mqqomImJmIZmZmVnWYmqm6q4lmVWZmZ1VVZYeYusyruqp5VVVVRFRFRFWGiLnLq7qaeGdmVVRVRTMzVFV2mJmqeXd3d2dmVnhWRFVVZneYmXh3h5iJiIiZV1VENDNUhoiIeHeHmZmZikYzIhIhQnZ4l4mHmKmaqmc1MyJDRGWXmYh4d2dmZXZ3VkQjIiJDZWZVZoeId3d3RTQzEhEyM0Q0U3aYmZlnVQAAEAEQQ0UjImSIuauJRgI='
const grainTile='ZmZmd3d3h4h4Z3Z3ZnZmZt3NzMy7q6qqqpmpu7vM3d3//+7ezcy8q7q7y9zd7v/////evKqqmomYmZmqu9zu/u7u3cy7q6qZmZmZqbrL7e67u6uZiIh3d3eIiJmZqaq7MzMzRFREREREVGV2ZlVFNENVdneIiHdmVVVlZlZFRDN2iJmpmpmJiHdmZmZmZmZm7u7e3byqiWdmdoeYutzt7u7////urIlnRUREVHWYyty7y8y8q5l4ZlVFVFVld5iqmol4ZlZVZWZ2iJiqururqkVEVWaHqbvc3c28mohnVlVVVWV2h5mquru7u6qJeGdWZnZ3d4eImJmpuru7u5qIdyFTdoiYqaqaiVdFMyISERF3d3d3h4h3d3dnZnZnZmZ3mZmId2dmdoeIiKm6u7urqsy8u6uaiYiId4eYqaqqu8yZmaqqqqqqqqqZiYiIiIiIqrq7u7vM3d3Nq5l4d3eImd3d7e7u3s27qomId4epu8xmd4iIeHd3ZmZmVlVVZlZVZnd3ZlZFRERDRERVVWZmZru7q5qJZ0U0M0NEVGWHqbuHmJmqqqqZiHdmVUQzQ1R2iHd3h4iZmYmIiHdWVVVmh2dVVVVldoeZusu8u6qZiHczRFRVVVVVVVVVVVVVRUQ0VVVmZneImJmZmYiIeHdnVZmqusvM3e3u7u7dzLyqmpk='
const mouldTile='ISMCYcuqvFci6je4296KFREhEnHNyq1mdbsUuMzNihUUcpfL7p1Wld6JiUOXJRFUNXOo/e98NITdqt1XqhQhZMp3mJqrNxJBd2aXuN5qMkPsaYd4iRQgdGhFVKX/rkREp5pWp0kiMndmVDRzmnkzRIXLN6YqECJUdVZFZFY0Q0N2y4mIFiBUVEUjU3dWEmV2NunNORFzqItmJGOJWDOXy3jazRkSUri9mVdkiFVVd6rq7d1JZnbo//+vh5lVRSFluuz/e4ip6+7/vqmJd0V1iFjF/9vv7s1W/atoZ+pbx6xpxu/r3t2bIvusV0XGSras+u+tmGi2fiF2RkOYZwOliunOm2Z3t55UZyQhd2gDdHhWhZlnVnW5vUVViBOFmWl3I3KYeXdlub40dbtGl8yrWFelzdy9RzOorGZlaGZV6ZyK2b3tz2kzl8xXEmRWI9e93N54iIqIulbJaCVSViNzqf7vV3d3mNtIt6tIQ0VEMrj7z0Q2Upi7Req8WXVXRCKF6I1UV0KnzlXsi0WHeDUzdZpZVJhFpb52iIhFdldWZadKZFfXfsWeVlOINENlujXoRZaJ6Z7YnkVTRyIyZMwkpyCWy+6r3MxZRFQkk6t7cX0hZsrdm5qpajR0RrW9SXF8Yxaky4wVce6MVDRTZxMAIXQWcqmKJZLufGQkEVM1ASE='
// Base and step in the green channel, then the linear roughness factor.
// Cache finishes per source material. Never change the shared palette,
// the imported prop atlases, uniform, attachments or a replacement optic.
const finishes={
 oxide:[oxideTile,48,13,.54],blue:[blueTile,66,12,.55],
 satin:[satinTile,73,11,.52],grain:[grainTile,103,10,.61],mould:[mouldTile,126,8,.70],
 bevel:[satinTile,97,10,.34],handle:[blueTile,175,5,.36]
}
const finishCache=new WeakMap()
// Match each material's 10th, 50th and 90th roughness percentiles to the
// offline Cycles samples. Work in linear roughness after the existing
// Material Maker map. Keep its small-scale detail on either side of the median.
function useFinishBand(mat,pixels){
 const levels=pixels.filter((v,i)=>i%4===1).sort()
 const q=t=>levels[Math.floor(t*levels.length)]*mat.roughness/255
 const middle=q(.5)
 const scale=[middle,1/Math.max(.01,middle-q(.1)),1/Math.max(.01,q(.9)-middle)]
 mat.userData.phase=scale
 mat.defaultAttributeValues={finishBand:[0,0,0],wear:[0]}
 mat.customProgramCacheKey=()=>'finish-band-2'
 mat.onBeforeCompile=shader=>{
  shader.uniforms.finishPhase={value:scale}
  shader.vertexShader='attribute vec3 finishBand;\nattribute float wear;\nvarying vec4 vFinishBand;\n'+
   shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFinishBand = vec4(finishBand,wear);')
  shader.fragmentShader='uniform vec3 finishPhase;\nvarying vec4 vFinishBand;\n'+
   shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    if (vFinishBand.y > 0.0) {
     float d = roughnessFactor - finishPhase.x;
     float phase = clamp(d * (d < 0.0 ? finishPhase.y : finishPhase.z), -1.4, 1.4);
     float delta = d < 0.0 ? vFinishBand.y - vFinishBand.x : vFinishBand.z - vFinishBand.y;
     roughnessFactor = clamp(vFinishBand.y + phase * delta, 0.1, 1.0);
    }
    // Local loss of finish on raised edges. Keep the calibrated base
    // response between these small scuffs and on the entire field mesh.
    roughnessFactor -= max(0.0,roughnessFactor-.20)*vFinishBand.w*.41;`)
 }
}
// A role defines the broad response. Preserve the high frequencies of
// this particular surface, especially pores in oiled wood. Do this once
// per cached WebGL finish. Raster has no normal layer and uses the base.
function layered(base,source,lo,hi){
 const image=source.roughnessMap?.image
 if(!source.normalMap||!image?.data||image.width!==512||image.height!==512)return base
 // Clamp a discontinuity between the first and last row to the mean
 // transition inside the source. Redistribute it symmetrically so the
 // mean roughness and the unfiltered calibration remain unchanged.
 const coarse=Float32Array.from({length:1024},(_,i)=>base[4*i+1])
 for(const step of [1,32]){
  let seam=0,inside=0
  const stride=32/step
  for(let j=0;j<32;j++){
   const p=j*stride
   seam+=Math.abs(coarse[p]-coarse[p+31*step])
   for(let i=p;i<p+31*step;i+=step)inside+=Math.abs(coarse[i]-coarse[i+step])
  }
  if(seam*31<=inside)continue
  const gain=.5*(1-inside/(31*seam))
  for(let j=0;j<32;j++){
   const p=j*stride,q=p+31*step,d=(coarse[q]-coarse[p])*gain
   coarse[p]+=d;coarse[q]-=d
  }
 }
 const n=256,delta=new Float32Array(n*n),data=image.data
 const coord=Float32Array.from({length:n},(_,i)=>(i+.5)/8-.5)
 const output=new Uint8Array(n*n*4)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=(y*1024+x*2)*4+1
  delta[y*n+x]=(data[i]+data[i+4]+data[i+2048]+data[i+2052])*.25
 }
 for(let y=0;y<n;y++){
  const v=coord[y],j=Math.floor(v),t=v-j,row=(j&31)*32,down=((j+1)&31)*32
  for(let x=0;x<n;x++){
   const u=coord[x],k=Math.floor(u),s=u-k,left=k&31,right=(k+1)&31
   const a=coarse[row+left]*(1-s)+coarse[row+right]*s
   const b=coarse[down+left]*(1-s)+coarse[down+right]*s
   const i=y*n+x
   const surround=(delta[((y-3)&255)*n+x]+delta[((y+3)&255)*n+x]+delta[y*n+((x-3)&255)]+delta[y*n+((x+3)&255)])*.25
   const relief=Math.max(-16,Math.min(16,.74*(delta[i]-surround)))
   output[4*i+1]=Math.max(lo,Math.min(hi,Math.round(a+(b-a)*t+relief)))
  }
 }
 return output
}
function finished(source,role){
 let set=finishCache.get(source)
 if(!set){set={};finishCache.set(source,set)}
 if(set[role])return set[role]
 const [tile,lo,step,roughness]=finishes[role]
 const src=atob(tile),base=new Uint8Array(32*32*4)
 for(let i=0;i<1024;i++){
  const v=(src.charCodeAt(i>>1)>>(4*(i&1)))&15
  base[i*4+1]=lo+step*v
 }
 const pixels=layered(base,source,lo,lo+step*15)
 const size=pixels===base?32:256
 const map=new T.DataTexture(pixels,size,size)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
 map.generateMipmaps=true;map.needsUpdate=true
 const mat=source.clone()
 mat.roughness=roughness;mat.roughnessMap=map
 mat.userData.surface=role
 mat.userData.polish=role==='oxide'?.35:source.roughness
 // The calibration anchors to the unmagnified 32-pixel profile. A
 // resampled profile has narrower tails and would exaggerate highlights.
 if(['oxide','blue','grain','mould','bevel'].includes(role)||role==='satin'&&source.name==='blued')useFinishBand(mat,base)
 if(role==='oxide')mat.userData.satin=true
 return set[role]=mat
}
function coat(gun,id){
 const parts=gun.userData.parts
 const primary=[parts.body,parts.action,parts.slide,parts.lid,parts.pack]
 for(const part of Object.values(parts)){
  for(const o of part.children){
   const mat=o.material
   if(!mat||mat.userData.atlas)continue
   const calibrated=!!o.geometry?.attributes.finishBand
   if(!calibrated&&!primary.includes(part))continue
   if(mat.name==='blued'){
    if(id===14&&part!==parts.body&&!calibrated)continue
    o.material=finished(mat,id===14&&part===parts.body?'oxide':id===9?'satin':'blue')
   }else if(mat.name==='walnut')o.material=finished(mat,'grain')
   else if(mat.name==='shellac')o.material=finished(mat,'mould')
  }
 }
}
export function viewmodel(id,m,showcase=false,level=2,mask=0){
 if(level===2&&!m.assets['gear'+id+'_2'])level=1
 const melee=id===10||id===11
 if(melee)level=2
 const gun=melee?skin(id,m,showcase):collect(m,'gear'+id+'_'+level,true);
 if(!melee)coat(gun,id)
 else gun.traverse(o=>{
  const mat=o.material
  if(!mat?.userData.knife)return
  // Knife colours and patina stay on the separate moving strips. Only
  // borrow the data texture from the cache, not the shared material.
  const edge=mat.name==='edge',role=edge?'bevel':'handle'
  const finish=finished(edge?m.edge:m.blued,role)
  mat.userData.surface=role;mat.userData.polish=edge?.22:.36
  mat.roughnessMap=finish.roughnessMap;mat.roughness=finish.roughness
  if(edge&&o.geometry.hasAttribute('finishBand')){
   mat.userData.phase=finish.userData.phase
   mat.defaultAttributeValues=finish.defaultAttributeValues
   mat.customProgramCacheKey=finish.customProgramCacheKey
   mat.onBeforeCompile=finish.onBeforeCompile
  }
 })
 const d=gun.userData;
 d.id=id;d.small=melee||id===3||id===9
 if(!melee){
 d.level=level;d.studio=showcase;assembleFeed(gun,m)
 d.baseLength=rigs[id].end/1000
 d.iron=rigs[id].iron/1000
 }
 if(!showcase){
  const hands=gloves(m,d,d.small,level)
  d.offset=melee?0:rigs[id].hand/1000
  d.left.position.z=d.offset;gun.add(hands)
  d.ball=collect(m,'tideBall'+level,true);d.ball.visible=false
  d.ball.traverse(o=>{
   if(!o.isMesh)return
   if(o.material.userData.enamel)o.material=finished(o.material,'mould')
   if(o.material===m.edge)o.material=finished(m.edge,'satin')
  })
  gun.add(d.ball)
 }
 fitModel(gun,m,mask)
 return gun
}
function gloves(m,d,small,level){
 const hands=collect(m,'hands'+(small?1:0)+'_'+level,true),bones=hands.userData.parts
 d.left=bones.sleeveL;d.right=bones.sleeveR
 if(bones.palmR){
  if(rigs[d.id]?.cuff){
   d.cuff=bones.sleeveR
   d.right=bones.palmR
   d.right.add(d.cuff)
  }else d.right.add(bones.palmR)
 }
 d.digits=Array.from({length:4},(_,j)=>bones['digit'+j])
 d.gripDigits=Array.from({length:4},(_,j)=>bones['grip'+j])
 d.right.add(...d.gripDigits)
 d.press=bones.thumbR;if(d.press)d.right.add(d.press)
 d.left.add(...d.digits);d.thumb=bones.thumbL;if(d.thumb)d.left.add(d.thumb)
 d.sleeves=[sleeve(d.cuff||d.right,[55,-122,57],[231,-286,256],d.right),
  sleeve(d.left,small?[-52,-136,37]:[-100,-87,48],small?[-255,-303,248]:[-378,-261,442])]
 return hands
}
const sat=x=>Math.max(0,Math.min(1,x))
function ramp(x,a,b){
 const t=sat((x-a)/(b-a))
 return t*t*(3-2*t)
}
// Camera-relative inertia is isolated from the simulation's input and look state.
export class Carriage{
 constructor(){this.reset()}
 reset(){
  this.yaw=null;this.pitch=0;this.side=this.lift=this.vertical=0
  this.offset=this.v=this.phase=this.step=this.brake=this.speed=0
 }
 advance(r,t){
  const p=r.p,h=Math.min(.092,Math.max(0,t))
  if(this.yaw===null||!h||p.hp<=0||p.ride){
   this.reset();this.yaw=p.yaw;this.pitch=p.pitch;return
  }
  const a=p.yaw-this.yaw,b=p.pitch-this.pitch
  this.brake=Math.max(-1,Math.min(1,this.brake*Math.exp(-h*12)+(this.speed-p.moving)*.15))
  this.speed=p.moving
  const decay=Math.exp(-h*12)
  this.side=Math.max(-.084,Math.min(.084,this.side*decay+Math.atan2(Math.sin(a),Math.cos(a))*.38))
  this.lift=Math.max(-.07,Math.min(.07,this.lift*decay+b*.35))
  const inAir=Math.abs(p.vy)>.05
  if(!inAir&&this.vertical< -1.25)this.v-=Math.min(1.52,-this.vertical*.245)
  this.step+=(inAir?-this.step:sat(p.moving*(.24+.28*(p.prone||0)))*(1-(p.slideMix||0))-this.step)*(1-Math.exp(-h*11.7))
  this.phase=(this.phase+h*p.moving*(1.92-.44*r.sprint+1.21*(p.prone||0))*(inAir?.075:1)*(1-(p.slideMix||0)))%(Math.PI*2)
  this.yaw=p.yaw;this.pitch=p.pitch;this.vertical=p.vy
  const steps=Math.ceil(h*120),dt=h/steps
  for(let n=0;n<steps;n++){
   this.v+=(-338*(this.offset+this.vertical*.0034)-22*this.v)*dt
   this.offset+=this.v*dt
  }
 }
 transform(gun,r){
  const free=1-r.ads,run=r.sprint*(r.inspectTime?.24:1),turn=this.side*free,raise=this.lift*free
  const settle=this.offset*free,pace=this.step*free
  const swing=Math.sin(this.phase)*pace,contact=Math.cos(2*this.phase+.21)*pace
  gun.position.x+=-.17*turn+swing*(.002+.015*run)
  gun.position.y+=settle-.19*raise-.012*run*contact
  gun.position.z+=.014*run*contact-.026*settle-.023*this.brake*free
  gun.rotation.x+=-.055*this.brake*free+1.6*settle-.57*raise-.026*run*contact
  gun.rotation.y+=.52*turn-.037*swing*run
  gun.rotation.z+=.64*turn-.04*run*swing
  const lean=(r.p.lean||0)*free,slide=(r.p.slideMix||0)*free,low=(r.p.prone||0)*free
  gun.position.x+=.028*lean-.027*slide+.023*swing*low
  gun.position.y+=.019*low-.038*slide-.012*low*contact
  gun.position.z+=.041*slide+.026*low*Math.sin(this.phase*2)*pace
  gun.rotation.z+=-.103*lean+.315*slide-.061*low*swing
  gun.rotation.x+=.089*slide-.026*low*contact
  const landing=free*(r.p.proneRate||0)
  gun.position.z-=.008*landing;gun.position.y-=.005*landing
  gun.rotation.z-=.017*landing
 }
}
// Each uniform has its own dynamic sleeve surface. The glove and fixed cuff
// stay unchanged. Forms are derived from the original rest shape every frame.
function sleeve(group,wrist,end,hand=group){
 const mesh=group.children.find(o=>o.material.name==='cloth')
 if(!mesh)return ()=>{}
 mesh.userData.flexSleeve=true
 const g=mesh.geometry=mesh.geometry.clone()
 const at=g.attributes.position,b=at.array.slice()
 at.setUsage(T.DynamicDrawUsage)
 const A=new T.Vector3(...wrist).multiplyScalar(.001),D=new T.Vector3(...end).multiplyScalar(.001).sub(A).normalize()
 const bend=new Float32Array(b.length/3),flex=new Float32Array(b.length),roll=new Float32Array(b.length),p=new T.Vector3()
 for(let i=0;i<b.length;i+=3){
  const v=p.fromArray(b,i).sub(A),t=v.dot(D)
  bend[i/3]=ramp(t,.069,.37)
  const amp=ramp(t,.052,.109)*(1-.64*ramp(t,.28,.44))
  const r1=Math.sin(106*t+20*v.x)*.009*amp,r2=Math.cos(106*t+20*v.x)*.007*amp
  // All layers of the sleeve ride the same fold. Opposite sides of a
  // stitch and duplicated UV boundaries have different shading normals.
  v.addScaledVector(D,-t).normalize()
  flex[i]=r1*v.x;flex[i+1]=r1*v.y;flex[i+2]=r1*v.z
  roll[i]=r2*v.x;roll[i+1]=r2*v.y;roll[i+2]=r2*v.z
 }
 // Keep the cloth rooted below the camera whilst the glove moves independently.
 const shift=new T.Vector3(),finish=new T.Vector3(...end).multiplyScalar(.001)
 const q=new T.Quaternion()
 g.userData={...g.userData,chunks:new Float32Array(g.userData.chunks)}
 for(let i=3;i<g.userData.chunks.length;i+=8)g.userData.chunks[i]+=.85
 mesh.frustumCulled=false
 return (a,c,parent,weight)=>{
  const dst=at.array
  shift.set(0,0,0)
  if(weight){
   shift.set(wrist[0]<0?-.32:.34,-.46,.05).sub(parent.position)
    .applyQuaternion(q.copy(parent.quaternion).invert()).sub(hand.position)
    .applyQuaternion(q.copy(hand.quaternion).invert())
   if(group!==hand)shift.sub(group.position).applyQuaternion(q.copy(group.quaternion).invert())
   shift.sub(finish).multiplyScalar(weight)
  }
  for(let i=0;i<b.length;i+=3){
   const k=bend[i/3]
   dst[i]=b[i]+a*flex[i]+c*roll[i]+k*shift.x
   dst[i+1]=b[i+1]+a*flex[i+1]+c*roll[i+1]+k*shift.y
   dst[i+2]=b[i+2]+a*flex[i+2]+c*roll[i+2]+k*shift.z
  }
  at.needsUpdate=true
 }
}
export function cycleProp(gun,t){
 const d=gun.userData,slide=d.parts.slide
 if(!slide)return
 const rise=ramp(t,.255,.369)*(1-ramp(t,.803,.933))
 const sweep=ramp(t,.386,.532)*(1-ramp(t,.658,.788))
 const reach=ramp(t,.168,.302)*(1-ramp(t,.899,1.088))
 const thump=Math.sin(Math.PI*ramp(t,.741,.83))
 pivot(slide,0,d.id===5?.036:.04,-.022,0,0,rise*(d.id===5?1.32:.709))
 slide.position.y+=.002*thump;slide.position.z+=(d.id===5?.098:.094)*sweep
 if(d.parts.cock)d.parts.cock.position.z=.098*sweep+.012*rise
 if(!d.right)return
 d.rightFree=reach
 d.right.position.set(.065*reach+.021*Math.sin(reach*Math.PI),.065*reach+.063*rise-.007*thump,.077*sweep-.033*reach)
 d.right.rotation.set(.152*reach+.187*sweep,-.32*reach,-.17*reach+.47*rise,'YXZ')
 if(d.id===5){
  d.right.position.x-=.024*rise
  d.right.position.y+=.017*rise
  d.right.position.z+=.019*sweep-.015*reach
 }
 const weight=ramp(t,.105,.298)*(1-ramp(t,.894,1.139))
 gun.rotation.z+=weight*.447+.097*rise
 gun.rotation.x-=weight*.126+.03*sweep
 gun.rotation.y+=weight*.057
 gun.position.x-=weight*.104
 gun.position.y+=weight*.004-.016*sweep+.008*thump
 gun.position.z+=.019*sweep-.011*thump
}
const docks=[
 [0,-.107,-.165],[0,-.157,-.168],[0,-.067,-.173],[0,-.044,-.115],null,
 [0,-.069,-.152],[0,-.039,-.17],[-.068,-.088,-.204],[0,-.142,-.171],[0,-.118,.017],
 null,null,null,[0,-.122,-.154],[0,-.118,-.123],[0,-.108,.136],
 [0,-.109,-.153],[0,.042,.094],[0,-.114,-.151],[0,-.059,.129],[0,-.095,-.197]
]
const drumDock=[0,-.084,-.182]
const leftHandles={13:[-.036,.078,-.151],15:[-.027,.063,-.072],16:[-.024,.103,-.227],17:[-.035,.048,-.156],18:[-.036,.076,-.137]}
const outArc=[[.225,0,0,0,0,0,0],[.286,.001,-.071,.004,.045,0,-.015],
 [.352,-.043,-.168,.047,.21,.18,-.12],[.435,-.156,-.316,.115,.45,.45,-.41],[.522,-.246,-.56,.2,.73,.56,-.83]]
const inArc=[[.457,.055,-.593,-.074,-.45,-.58,.16],[.526,.017,-.319,-.056,-.27,-.4,.14],
 [.604,-.023,-.169,.008,.12,-.12,.072],[.664,-.008,-.083,.006,.04,.019,-.021],
 [seatAt,0,0,0,0,0,0]]
// The P90's top magazine clears the hood by sliding toward the shoulder
// first. The right hand carries both props while the other supports the grip.
const topOut=[[.225,0,0,0,0,0,0],[.26,0,0,.049,0,0,0],[.309,0,0,.191,0,0,0],
 [.347,.064,.075,.21,.04,-.07,.047],[.39,.21,-.021,.19,.19,-.43,.32],
 [.46,.36,-.43,.14,.32,-.46,.31]]
const topIn=[[.457,.36,-.43,.14,-.16,.54,-.25],[.535,.249,-.054,.16,-.146,.44,-.135],
 [.593,.084,.083,.209,.023,.13,-.09],[.642,0,0,.19,0,0,0],
 [.679,0,0,.057,0,0,0],[seatAt,0,0,0,0,0,0]]
const carrierKeys=[[0,0,0,0,0,0,0],[.09,.17,-.018,-.032,-.09,.012,-.065],[.213,.93,.015,.005,.082,0,-.065],
 [.303,1,-.006,.01,.018,.07,.065],[.42,.97,-.013,.004,-.016,.02,.041],
 [.56,.94,.004,-.003,.034,-.065,-.039],[.665,1,.01,0,0,0,-.018],
 [.726,1,.021,-.012,.058,.022,.046],[.785,.95,.013,-.003,.016,.007,-.05],
 [.862,.72,.006,.002,-.042,.026,-.037],[.955,.034,-.009,0,-.05,.01,.029],[1,0,0,0,0,0,0]]
const atBag=new T.Vector3(-.041,.086,-.163),atBelt=new T.Vector3(-.05,.082,-.188)
const reachLow=new T.Vector3(-.038,-.586,.008),pt=new T.Vector3(),rot=new T.Quaternion(),rev=new T.Quaternion()
const mix=(a,b,k)=>a+(b-a)*k
function pivot(obj,x,y,z,angle,yaw,roll){
 obj.rotation.set(angle,yaw,roll,'YXZ')
 pt.set(x,y,z);obj.position.copy(pt).applyQuaternion(obj.quaternion).negate().add(pt)
}
function fingers(d,open){
 for(const [j,o] of d.digits.entries()){
  const f=open*(.85+j*.075)
  if(d.small)pivot(o,-.059,-.078-j*.021,-.038,0,f*.93,.05*f*j)
  else pivot(o,-.058,-.063,-.045+j*.025,.09*f*(j-1),.18*f*(1.5-j),-.89*f)
 }
 if(d.thumb&&!d.small)pivot(d.thumb,-.08,-.065,.043,.24*open,.47*open,-.32*open)
}

// Use the existing field gloves, including their independent cloth buffers.
// Reset transformations from authored wrist points rather than accumulating
// offsets over successive presses or restarts.
export function propHands(m,small=false,quality=false){
 const d={small}
 const high=quality&&m.assets['hands'+(small?1:0)+'_2']
 d.root=gloves(m,d,small,high?2:1)
 d.flex=(parent,amount)=>{
  for(let i=0;i<2;i++)d.sleeves[i](amount,amount*(i?-1:1),parent,1)
 }
 d.release=amount=>{
  fingers(d,amount)
  for(const [j,o] of d.gripDigits.entries())pivot(o,.047,-.064-j*.023,-.021,0,-.82*amount,-.04*j*amount)
 }
 return d
}

// Rung contact belongs to the world camera. Use one independent pair of
// field gloves so raising or holstering a weapon cannot move a planted hand.
export function climbingHands(m){
 const root=new T.Group(),d=propHands(m,true),hands=d.root
 root.add(hands)
 root.pose=r=>{
  const {ladder,blend}=r.p.climb,{s,h}=ladder
  root.position.set(r.eyeX,r.eye,r.eyeZ)
  root.rotation.y=s>0?0:Math.PI
  const x=(ladder.x-r.eyeX)*s,z=(ladder.z-r.eyeZ)*s+.32
  // A hand rests on every other rung. Drive the entire arc from height
  // so descending, reversing and pausing cannot lose the current grip.
  const step=r.p.y/.3+6.2
  for(let i=0;i<2;i++){
   const arm=i?d.left:d.right,side=i?-1:1
   const row=2*Math.floor((step-i)/2)+i
   const reach=ramp(step-row,1.05,1.95)
   const height=(row+2*reach)*.3
   const rail=ramp(height,h-i*.3,h+(2-i)*.3)
   const swing=4*reach*(1-reach)*(1-ramp(height,h+.63,h+1.03))
   const open=Math.max(swing,1-blend)
   if(i)fingers(d,.78*open)
   else for(const [j,o] of d.gripDigits.entries())pivot(o,.047,-.064-j*.023,-.021,0,-.82*open,-.04*j*open)
   arm.rotation.set((1-rail)*(1.24-.22*open),side*(.12*open-1.87*rail),(1-rail)*side*Math.PI/2,'XYZ')
   pt.set(i?-.005:.008,i?-.11:-.096,i?-.012:-.008).applyQuaternion(arm.quaternion)
   arm.position.set(x+side*mix(.175,.43,rail),Math.min(height,h+.97)-r.eye,z+.018+.101*swing)
    .lerp(palm.set(side*.29,-.59,-.24),1-blend).sub(pt)
   d.sleeves[i](swing,swing*(1-2*reach),hands,1)
  }
 }
 return root
}
function swapPiece(obj,arc,t,anchor,id){
 let [x,y,z,a,b,c]=path(arc,t)
 const leave=arc===outArc
 const lift=leave?ramp(t,.225,.314):1-ramp(t,.61,seatAt)
 if(id===7){x+=.99*y;y*=.49;z*=.37;c+=.28*lift}
 if(id===20){x+=.73*y;y*=.76;z*=.51;c+=.19*lift}
 if(id===15||id===19){x-=.05*lift;z*=.38;b-=.18*lift}
 if(id===0){a+=.36*lift;z-=.039*lift}
 if(id===9)z-=.31*y
 if(id===1||id===8||id===16)y*=1.12
 pivot(obj,...anchor,a,b,c)
 obj.position.x+=x;obj.position.y+=y;obj.position.z+=z
}
// Keep the forearm directed toward the same point below the camera, even
// while rolling the hand over a top or rear feed. Rotate about the palm contact.
const palm=new T.Vector3(),forearm=new T.Vector3()
function alignWrist(gun,left,k){
 palm.set(0,-.034,.008)
 forearm.set(-.378,-.261,.442).sub(palm).applyQuaternion(left.quaternion).normalize()
 pt.set(-.32,-.46,.05).sub(gun.position).applyQuaternion(rev.copy(gun.quaternion).invert()).sub(left.position)
 pt.sub(palm.applyQuaternion(left.quaternion)).normalize()
 rot.identity().slerp(rev.setFromUnitVectors(forearm,pt),sat(k))
 left.position.add(palm).sub(palm.applyQuaternion(rot))
 left.quaternion.premultiply(rot)
}
function enactLoad(gun,r,f,plan){
 const d=gun.userData,{left,newPack:next}=d,old=d.parts.pack
 const [load,dy,dz,rx,ry,rz]=path(carrierKeys,f),k=Math.max(0,load)
 const impact=plan.style==='round'?Math.max(0,...plan.seats.map(t=>Math.max(0,1-Math.abs(plan.span-r.reload-t*plan.span)/.082))):ramp(f,.68,seatAt)*(1-ramp(f,seatAt,.757))
 if(d.fixed){
  fingers(d,.51*k)
  return topLoad(gun,r,f,k,impact,plan)
 }
 const belt=plan.style==='belt',bulk=belt||d.id===1,tiny=d.small
 const rear=d.id===15||d.id===19,top=d.id===17
 const tilt=top?.175:tiny?-.57:belt?.46:bulk?-.73:-.835
 gun.position.x=mix(gun.position.x,top?-.073:rear?.068:tiny?.112:bulk?.168:.145,k)
 gun.position.y=mix(gun.position.y,top?-.106:bulk?.005:tiny?.017:-.037,k)+dy+.012*impact
 gun.position.z=mix(gun.position.z,top?-.543:rear||tiny?-.557:bulk?-.52:-.446,k)+dz
 gun.rotation.x=mix(gun.rotation.x,top?.233:tiny?.115:.179,k)+rx+.041*impact
 gun.rotation.y=mix(gun.rotation.y,top?.86:tiny||rear?.63:.72,k)+ry
 gun.rotation.z=mix(gun.rotation.z,tilt,k)+rz
 // Shift weight during the hand-off. Motion settles later for the heavy model.
 const weight=belt?1:d.id===1?.68:tiny?.18:.38
 const settle=ramp(f,.246,.456)*(1-ramp(f,.602,.817))
 gun.position.y-=weight*.03*settle
 gun.position.z-=weight*.048*settle
 gun.rotation.x-=weight*.093*settle
 gun.rotation.z+=weight*.046*Math.sin((f-.25)*17)*settle
 if(belt){
  gun.position.y-=.069*k;gun.position.z-=.049*k
  // Follow the cover hinge on its way up and back and press the belt home.
  const lid=d.parts.lid
  const reach=ramp(f,.006,.077)*(1-ramp(f,.196,.28))+ramp(f,.65,.768)*(1-ramp(f,.91,.998))
  pt.set(.019,.066,d.id===20?-.027:-.104).applyQuaternion(lid.quaternion).add(lid.position)
  d.rightFree=reach
  d.right.position.set((pt.x+.03)*reach,(pt.y+.083)*reach,(pt.z+.051)*reach)
  d.right.rotation.set(-.54*reach,-.27*reach,.21*reach)
 }else if(r.reloadEmpty&&!leftHandles[d.id]&&!tiny){
  const reach=ramp(f,.725,.792)*(1-ramp(f,.835,.95))
  const handle=d.parts.handle||d.parts.action||d.parts.slide
  const side=d.id===8?-.049:.05
  const z=d.id===2?0:d.id===0?-.115:d.id===14?.066:d.id===19?-.029:-.062
  d.rightFree=reach
  d.right.position.set((side-.008)*reach,.123*reach,((handle?.position.z||0)+z)*reach)
  d.right.rotation.set(.24*reach,-.18*reach,-.19*reach)
 }
 const drum=d.feedKey==='drum'
 const anchor=drum?drumDock:docks[d.id],out=f<.46,drop=r.reloadEmpty&&!belt&&!top&&!drum
 const piece=out?old:next
 old.visible=top?out:f<.52;next.visible=top?!out:f>=.457
 if(old.visible){
  swapPiece(old,top?topOut:outArc,f,anchor,d.id)
  if(drop&&f>.304){
   const u=ramp(f,.304,.495)
   old.position.y-=u*.27;old.position.z-=u*.13;old.rotation.x+=1.8*u;old.rotation.z-=.57*u
  }
 }
 if(next.visible)swapPiece(next,top?topIn:inArc,belt?.457+(f-.457)*1.56:f,anchor,d.id)
 const reach=ramp(f,.046,.195)*(1-ramp(f,.774,.984))
 const release=top?ramp(f,.418,.46)*(1-ramp(f,.46,.51)):(drop?ramp(f,.292,.39):ramp(f,.383,.45))*(1-ramp(f,.45,.515))
 const spread=Math.sin(reach*Math.PI)
 rot.copy(piece.quaternion)
 pt.set(...anchor).applyQuaternion(rot).add(piece.position)
 if(tiny){pt.y+=.094;pt.z+=.008;pt.x+=.012}
 else if(top){pt.x+=.005;pt.z-=.011}
 else{pt.y+=.034;pt.z+=.012;pt.x+=.014}
 if(belt){
  const lay=ramp(f,.592,.68)*(1-ramp(f,.724,.825))
  pt.lerp(d.id===20?atBag:atBelt,lay)
 }
 const grasp=reach*(1-release)
 if(top){
  const hand=d.right
  d.rightFree=reach
  pt.lerp(palm.set(.365,-.388,.223),release)
  hand.position.set(pt.x*reach+.093*spread,(pt.y+.033)*reach+.038*spread,(pt.z+.084)*reach)
  hand.rotation.set(.98*reach,-.12*reach,-.28*reach-.24*spread,'YXZ')
  if(grasp>0)hand.quaternion.premultiply(rev.identity().slerp(rot,grasp))
 }else{
  d.leftFree=reach
  pt.lerp(reachLow,release)
  left.position.set(pt.x*reach-(rear?.145:.088)*spread,pt.y*reach-.064*spread,mix(d.offset,pt.z,reach))
  left.rotation.set(-.055*spread,-.144*spread,-.09*reach-.24*spread,'YXZ')
  if(grasp>0)left.quaternion.premultiply(rev.identity().slerp(rot,grasp))
 }
 if(r.reloadEmpty&&leftHandles[d.id]){
  const pull=ramp(f,.71,.775)*(1-ramp(f,.83,.946))
  const handle=d.parts.handle||d.parts.action
  pt.set(...leftHandles[d.id]);pt.z+=handle?.position.z||0
  d.leftFree=Math.max(d.leftFree,pull)
  left.position.lerp(pt,pull)
  left.rotation.z=mix(left.rotation.z,-.68,pull)
 }
 if(!tiny)alignWrist(gun,left,k)
 fingers(d,top?0:Math.min(1,.64*spread+.66*release))
 return sat(k)
}
function cameraPose(gun,obj,blend){
 obj.position.sub(gun.position).applyQuaternion(rev.copy(gun.quaternion).invert())
 obj.quaternion.premultiply(rev)
 if(blend<1){
  obj.position.lerp(pt.set(0,0,obj===gun.userData.left?gun.userData.offset:0),1-blend)
  obj.quaternion.slerp(rot.identity(),1-blend)
 }
}
// Bind both hands in the prop's local space. The two glove patterns
// use different pivots, but close on the same spot on the moving ring.
const liftedRing=castPose(cast.pin)
const wrapYaw=[.412,.528,.581,.552],wrapRoll=[.025,.011,0,-.016]
const castRotation=new T.Quaternion(),pullRotation=new T.Quaternion(),pullOrigin=new T.Vector3()
function graspRing(d,amount){
 const thumb=d.thumb,index=d.digits[0]
 fingers(d,0)
 if(d.small){
  pivot(thumb,-.057,-.102,.020,-.280*amount,-1.301*amount,-.246*amount)
  pivot(index,-.059,-.078,-.038,.045*amount,-.375*amount,.052*amount)
  for(let j=1;j<4;j++)pivot(d.digits[j],-.059,-.078-j*.021,-.038,0,-(.636+j*.105)*amount,-.017*j*amount)
 }else{
  pivot(thumb,-.080,-.065,.043,.028*amount,-.371*amount,-.178*amount)
  pivot(index,-.060,-.065,-.045,.104*amount,.231*amount,-.058*amount)
 }
}
function enactCast(gun,r,t){
 const d=gun.userData,k=ramp(t,.004,.217)*(1-ramp(t,.666,cast.duration)),grip=d.right
 gun.position.x-=k*.28;gun.position.y-=k*.56;gun.position.z+=k*.045
 gun.rotation.x-=.54*k;gun.rotation.y-=k*.12;gun.rotation.z+=k*.49
 const pose=castPose(t),[x,y,z,pitch,yaw,roll]=pose
 const weight=ramp(t,.012,.114)*(1-ramp(t,.789,cast.duration))
 const fly=ramp(t,.496,.614),open=ramp(t,.478,.568)*(1-ramp(t,.728,.961))
 const ball=d.ball,ring=ball.userData.parts.ring
 ball.visible=t>.114&&t<cast.release-1e-7
 ball.position.set(x,y,z);ball.rotation.set(pitch,yaw,roll,'YXZ')
 castRotation.copy(ball.quaternion)
 grip.rotation.set(pitch*(1-.3*fly),yaw+.08*fly,roll+.32*fly,'YXZ')
 grip.position.set(.0246,.086-.045*fly,.0007+.013*fly).applyQuaternion(castRotation).add(ball.position)
 cameraPose(gun,grip,weight)
 const close=weight*(1-open)
 for(const [j,o] of d.gripDigits.entries())
  pivot(o,.047,-.064-j*.023,-.021,0,-wrapYaw[j]*close-open*(1.23-.08*j),wrapRoll[j]*close-.065*j*open)
 pivot(d.press,.041,-.089,.034,.048*close,(d.small?.760:.650)*close+1.05*open,-.021*close)
 // Once the ring comes clear, the support hand travels independently.
 // Time spent holding the pose only advances this withdrawal.
 const pull=ramp(t,.235,cast.pin),withdraw=ramp(t+(r.cook||0),cast.pin,.442)
 const reach=ramp(t,.071,.203)*(1-ramp(t,.442,.598)),approach=1-ramp(t,.161,.229)
 const [ax,ay,az,rx,ry,rz]=t<=cast.pin?pose:liftedRing
 const left=d.left
 left.rotation.set(rx,ry,rz,'YXZ')
 pullRotation.copy(left.quaternion)
 pullOrigin.set(-.21*pull,.058*pull,-.046*pull).applyQuaternion(pullRotation)
 pullOrigin.x+=ax-.118*withdraw;pullOrigin.y+=ay-.45*withdraw;pullOrigin.z+=az-.011*withdraw
 if(d.small){
  left.position.set(-.08494,.12749,.01306)
  left.rotation.set(-.077,.765,.018,'YXZ')
 }else{
  left.position.set(-.06855,.03894,.07368)
  left.rotation.set(.478,.135,-.065,'YXZ')
 }
 left.position.applyQuaternion(pullRotation).add(pullOrigin)
 left.position.x-=.060*approach;left.position.y+=.023*approach
 left.quaternion.premultiply(pullRotation)
 cameraPose(gun,left,reach)
 graspRing(d,reach*(1-.14*approach))
 if(ball.visible){
  ring.visible=withdraw<1
  rev.copy(castRotation).invert()
  ring.position.copy(pullOrigin).sub(ball.position).applyQuaternion(rev)
  ring.quaternion.copy(rev).multiply(pullRotation)
  cameraPose(gun,ball,1)
 }
 return k
}
export function animateProp(gun,r,body){
 const d=gun.userData,p=d.parts
 d.rightFree=d.leftFree=0
 d.right.position.set(0,0,0);d.right.rotation.set(0,0,0)
 cycleProp(gun,r.throwTime||r.swap?0:r.actionTime)
 d.ball.visible=false
 if(d.newPack)d.newPack.visible=false
 const plan=r.reload?(r.loadPlan??loadPlan(d.id,r.gun)):null
 const f=plan?loadPose(plan,1-sat(r.reload/plan.span)):0
 poseAction(d,r,f)
 p.pack.visible=true;p.pack.position.set(0,0,0);p.pack.rotation.set(0,0,0)
 d.left.position.set(0,0,d.offset);d.left.rotation.set(0,0,0)
 let weight=0
 if(r.throwTime)weight=enactCast(gun,r,cast.duration-r.throwTime)
 else if(r.reload)weight=enactLoad(gun,r,f,plan)
 else fingers(d,0)
 if(d.diode)d.diode.visible=!!r.laserOn
 if(d.legs)setLegs(d,support(r))
 // Blend the calibrated wrist positions back in as the grenade leaves
 // the hand. A hard override here makes the bolt rifle snap on the last frame.
 const phase=cast.duration-r.throwTime
 const stow=r.throwTime?ramp(phase,0,.109)*(1-ramp(phase,.791,cast.duration)):0
 const free=r.throwTime?stow:d.leftFree
 // A top load and the P90 keep the support hand planted. On a box
 // magazine the firing hand stays on the stock until it reaches the handle.
 const {palm:left,wrist:right}=rigs[d.id]
 if(d.grip){
  // Follow the fitted socket on both axes. Roll the four fingers around
  // an upright handle, and oppose them with the separately rigged thumb.
  const upright=d.upright,hold=1-free
  d.left.position.z=mix(d.grip.z+(upright?.046:.002),d.left.position.z,free)
  d.left.position.x+=(upright?.002:-.007)*hold
  d.left.position.y+=(d.grip.y+(upright?-.047:.006))*hold
  d.left.rotation.x+=(upright?1.49:.15)*hold
  const angle=d.thumb.rotation
  pivot(d.thumb,-.08,-.065,.043,angle.x-(upright?.28:0)*hold,angle.y-(upright?.23:.21)*hold,angle.z)
 }else{
  d.left.position.x+=left[0]*.001*(1-free)
  d.left.position.y+=left[1]*.001*(1-free)
  d.left.rotation.x+=(left[2]||0)*(1-free)
 }
 const grip=1-(r.throwTime?stow:d.rightFree)
 d.right.position.y+=right[0]*.001*grip
 d.right.position.z+=right[1]*.001*grip
 const pitch=(right[2]||0)*grip
 d.right.rotation.x+=pitch
 // Hinge inside the leather gusset. Only the cuff and the attached
 // sleeve turn. The palm, digits and every grip contact stay in place.
 if(d.cuff)pivot(d.cuff,.041,-.109,.041,rigs[d.id].cuff*grip,0,0)
 if(r.inspectTime){
  const u=r.inspectTime/inspectDuration(d.id)
  weight=ramp(u,0,.2)*(1-ramp(u,.78,1))
  if(d.small){
   d.left.position.x-=.064*weight;d.left.position.y-=.32*weight
   d.left.rotation.z-=.36*weight;fingers(d,.76*weight)
  }
 }
 const speed=body.step*(.19+.24*r.sprint),sway=speed*Math.sin(body.phase)
 d.sleeves[0](weight*.5+sway+body.side*2,body.offset*6+speed*Math.cos(body.phase),gun,Math.max(weight,-pitch))
 d.sleeves[1](weight*.64-sway,body.lift*4+speed*Math.cos(body.phase+.72),gun,d.upright?Math.max(weight,1-free):weight)
}
// Look across the receiver, roll through the upper fittings, then ease
// back to the original shoulder. The two loop boundaries meet at rest.
function inspectionPose(gun,r,aspect){
 const d=gun.userData,id=d.id,u=r.inspectTime/inspectDuration(id)
 const amount=ramp(u,0,.22)*(1-ramp(u,.78,1))*(1-r.ads)
 const phase=Math.PI*(ramp(u,.266,.47)+ramp(u,.606,.765)),turn=.5-.5*Math.cos(phase)
 const shift=Math.sin(phase)*turn+.097*Math.sin(Math.PI*2*(u-.22)/.56)
 const side=r.inspectVariant===1,high=r.inspectVariant===2
 const narrow=Math.max(0,1/Math.max(.45,aspect)-.72)
 const compact=id===1||id===8||id===16||id===17,stock=id===7||id===5||id===2||id===6||id>=18
 const optic=r.visualGun.scope
 const depth=(d.small?.337:compact?.413:stock?.534:.471)+narrow*(d.small?.21:.42)
 const reach=d.small?.074:compact?.095:stock?.14:.116
 const x=reach*(aspect<1?.69:1)+.031*shift-(side?.037:0)
 const y=(d.small?-.058:optic?-.089:-.071)-.018*shift+.014*turn
 const z=-depth+(d.small?.015:.039)*turn-(high?.034:0)
 const pitch=(d.small?.189:.128)-.19*turn+.038*shift
 const yaw=(d.small?1.11:compact?1.06:1.02)-.24*turn+.126*shift+(side?.144:0)
 const roll=(side?.56:high?-.36:-.094)+(side?-.99:high?.97:.83)*turn
 return {x,y,z,pitch,yaw,roll,amount}
}
export function poseHands(gun,r,carrier,aspect=1.7,dead=0,impulse=0){
 const ix=r.visualKit,t=r.time,d=gun.userData,small=aspect<1?.68:1
 if(!r.throwTime){
  for(const o of d.gripDigits){o.position.set(0,0,0);o.rotation.set(0,0,0)}
  for(const o of [d.press,d.thumb]){o.position.set(0,0,0);o.rotation.set(0,0,0)}
 }
 if(d.melee){
  d.right.position.set(0,0,0);d.right.rotation.set(0,0,0)
  poseSkin(gun,r,carrier,aspect,dead)
  if(r.throwTime)enactCast(gun,r,cast.duration-r.throwTime)
  else{
   fingers(d,0)
   if(d.release)for(const [j,o] of d.gripDigits.entries()){
    if(j)pivot(o,.047,-.064-j*.023,-.021,0,-d.release*(.63+j*.13),-.045*j*d.release)
   }
  }
  d.sleeves[0](carrier.side*2,carrier.offset*6,gun,.97)
  if(r.throwTime)d.sleeves[1](0,0,gun,1)
  gun.updateMatrixWorld();return
 }
 const checking=r.inspectTime?inspectionPose(gun,r,aspect):null
 const hip=1-r.ads,kick=r.recoil*(1-r.ads*(d.mask&1?.81:.60)),run=r.sprint*(1-(checking?.amount||0)*.93),swap=Math.sin(r.swap/.32*Math.PI)**2
 const bob=carrier.step*hip,sway=Math.sin(carrier.phase),walk=Math.cos(carrier.phase*2)
 const z0=d.small?-.508:-.315
 gun.position.set(((d.small?.153:.178)*small+.008*sway*bob-.023*run)*hip,((d.small?-.149:-.215)-.008*walk*bob)*hip-d.cy*r.ads-.083*run-.52*swap+.003*Math.sin(t*1.9)*hip,z0+kick*.034-run*.02)
 gun.rotation.set(.052*hip+.055*kick-.29*run-.66*swap,.158*hip+.55*run,-.034*hip-.53*swap-.34*run+.028*sway*bob,'YXZ')
 if(ix===5||ix===6||ix===7||ix>=18){gun.position.y-=.019*hip;gun.position.x+=.006*hip;gun.position.z-=.049}
 if(!r.visualGun.scope&&(d.mask&1))gun.position.z+=(d.small?.152:.087)*r.ads
 // Shoulder each iron-sighted model at its own eye relief. Keep the sight
 // axis on centre and let recoil move the actual mesh, including the post.
 if(!r.visualGun.scope&&!(d.mask&1))gun.position.z+=rigs[ix].eye*.001*r.ads
 if(checking){
  const {amount,x,y,z,pitch,yaw,roll}=checking
  gun.position.lerp(pt.set(x,y,z),amount)
  gun.rotation.x=mix(gun.rotation.x,pitch,amount)
  gun.rotation.y=mix(gun.rotation.y,yaw,amount)
  gun.rotation.z=mix(gun.rotation.z,roll,amount)
 }
 if(r.visualGun.scope){
  const f=r.scopeMix
  gun.position.y-=f*f*.71;gun.position.z+=f*.073;gun.rotation.x-=.21*f
 }
 gun.position.x+=.048*swap;gun.position.z+=impulse*.027+.083*swap;gun.rotation.x+=.051*impulse*(1-.83*r.ads)
 gun.rotation.z+=impulse*.026*(1-r.ads)
 carrier.transform(gun,r);animateProp(gun,r,carrier);gun.position.y-=1.8*dead
 poseShells(gun,r);gun.updateMatrixWorld()
}
export function rover(m,software){
 const car=new T.LOD();car.autoUpdate=false;
 for(let l=2;l>=0;l--){
  const shell=collect(m,'atlas'+l,true)
  // Both field and full archives contain the same silhouette group.
  // Share geometry, not parent transforms or per-vehicle visibility.
  if(l===0){
   const source=car.levels[1].object.userData.parts.profile
   if(source){
    const profile=source.clone()
    shell.userData.parts.profile=profile
    shell.add(profile)
   }
  }
  shell.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true})
  car.addLevel(shell,l===2?0:l===1?(software?6:16):(software?14:44),.075)
 }
 return car
}

export function helicopter(m,level=2){
 const heli=collect(m,'kestrel'+level,true),{blades,tail}=heli.userData.parts;
 blades.position.y=2.2;tail.position.set(.28,3.15,9.24);tail.rotation.z=Math.PI/2;
 return {heli,blades,tail}
}
