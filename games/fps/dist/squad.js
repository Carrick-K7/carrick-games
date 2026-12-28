import * as T from './vendor/three.core.js'
import {Pack,V} from './geo.js?v=2.22.11'
import {viewmodel} from './models.js?v=2.22.11'
import {mannequin} from './skin.js?v=2.22.11'
import {collect} from './collection.js?v=2.22.11'
import {kits} from './world.js?v=2.22.11'
import {ports,poseMechanism} from './feed.js?v=2.22.11'
import {carryFor,feedOffset,serviceLoad} from './carry.js?v=2.22.11'

// Stock equipment always comes from the same field assets as dropped guns.
// Only a first-person selection can trigger a high-resolution download.
export function serviceGun(materials,id){
 const gun=viewmodel(id,materials,true,1)
 gun.matrixAutoUpdate=false
 gun.matrix.copy(carryFor(id).mount)
 if(carryFor(id).clip){
  const d=gun.userData
  const key=id===6?'enbloc':id===5?'cartridge':'strip'
  d.insert=collect(materials,'addon_'+key+'_1')
  if(id===3)d.insert.scale.set(.82,1.08,.57)
  d.insert.visible=false
  gun.add(d.insert)
 }
 gun.traverseVisible(o=>{
  if(o.isMesh){o.receiveShadow=true;o.userData.soldier=true}
 })
 return gun
}
export function suit(materials,id=0){
 const actor=mannequin(materials),gun=serviceGun(materials,id)
 const pose=actor.updatePose
 actor.add(gun)
 actor.updatePose=joints=>{
  pose(joints)
  gun.matrix.multiplyMatrices(joints.arms,carryFor(id).mount)
  gun.matrixWorldNeedsUpdate=true
 }
 return actor
}

function animate(gun,rig,t,actor){
 const {id,parts,insert}=gun.userData
 // Pooled poses can be reused by another soldier on the very next frame.
 if(parts.slide){
  parts.slide.position.set(0,0,0);parts.slide.rotation.set(0,0,0)
 }
 const age=actor.flash>0?.068-actor.flash:1
 poseMechanism(gun.userData,kits[id],t,age,!actor.ammo,actor.ammo)
 if(rig.clip){
  insert.visible=t>.36&&t<.66
  feedOffset(rig,t,insert.position).add(rig.seat)
  insert.position.x-=rig.seat.x
  if(id===5){
   const open=serviceLoad(t)
   parts.slide.rotation.z=1.24*open;parts.slide.position.z=.098*open
   if(parts.cock)parts.cock.position.z=.11*open
  }
 }else{
  const mag=parts.pack
  mag.visible=t<=.39||t>=.53
  feedOffset(rig,t,mag.position)
 }
}

// At distance combine the stock, receiver, barrel and feed into a single
// mesh per model. Keep the same hand and muzzle registration across LODs.
function silhouette(rig,material){
 const {id,spec,stock,pistol,seat,clip}=rig
 const wood=[0,1,3,5,6,8].includes(id)?0x71472b:0x353737
 const steel=0x252728,pack=new Pack()
 const part=(y,z,w,h,d,c=steel,tilt=0,x=0)=>pack.box(x,y,z,w,h,d,c,'body',tilt)
 const end=-spec.end*.001,bore=spec.bore*.001
 if(pistol){
  part(bore,(end+.04)/2,.047,.067,.04-end)
  part(-.064,.001,.043,.132,.065,wood,-.22)
  if(id===3)part(-.018,-.107,.046,.069,.061)
 }else{
  const rear=stock*.001,forward=spec.hand*.001
  const bull=seat.z>0||id===17
  part(bore-.016,-.088,.057,.09,.264)
  if(stock)part(bore-.026,rear*.5,bull?.064:.05,bull?.109:.079,rear,wood)
  part(bore-.01,(forward-.19)/2,.054,.067,.265-forward,wood)
  part(bore,(end+forward)/2,.027,.026,forward-end)
  part(-.07,0,.045,.107,.05,steel,-.19)
  if(id===17)part(.038,-.02,.053,.036,.31,0x5e503a)
  else if(!clip)part(seat.y*.6,seat.z,id===7||id===20?.116:.046,Math.max(.102,-seat.y*1.5),.084,steel,.14,seat.x*.43)
  if(spec.factory)part(spec.factory*.001,-.082,.044,.052,.165)
 }
 return pack.build({body:material}).children[0].geometry
}

function ejectedCases(scene){
 const geometry=new T.CylinderGeometry(.0046,.0053,.033,6)
 geometry.rotateX(Math.PI/2)
 const casing=new T.InstancedMesh(geometry,new T.MeshStandardMaterial({color:0xc59756,metalness:.64,roughness:.39}),24)
 casing.frustumCulled=casing.visible=false
 scene.add(casing)
 const shells=[],mat=new T.Matrix4(),point=V(),size=V(),angle=new T.Euler()
 let index=0
 return {
  emit(id,world,time){
   const port=ports[id],down=id===17||id===7
   const k=index++%24,slot=shells[k]??={p:V(),v:V()}
   slot.p.set(port[1],port[2],port[3]).multiplyScalar(.001).applyMatrix4(world)
   slot.v.set(down?.27:1.34,down?-1:1.32,.65+.3*Math.sin(k)).transformDirection(world).multiplyScalar(1.96)
   slot.time=time;slot.scale=port[0]
  },
  clear(){shells.length=index=0;casing.visible=false},
  draw(time){
   casing.count=0
   for(const q of shells){
    const t=time-q.time
    if(t<0||t>.54)continue
    point.copy(q.p).addScaledVector(q.v,t)
    point.y-=6.8*t*t
    mat.makeRotationFromEuler(angle.set(17*t,24*t,0)).scale(size.set(1,1,q.scale)).setPosition(point)
    casing.setMatrixAt(casing.count++,mat)
   }
   casing.visible=casing.count>0
   if(casing.visible)casing.instanceMatrix.needsUpdate=true
  }
 }
}

export function squadArms(scene,materials,software,tube){
 const racks=new Map(),groups=new Map(),current=new WeakMap()
 const shells=ejectedCases(scene),matrix=new T.Matrix4()
 const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.54,metalness:.28})
 let stamp=0
 function batch(rig){
  if(groups.has(rig.id))return groups.get(rig.id)
  const o=new T.InstancedMesh(silhouette(rig,paint),paint,32)
  o.frustumCulled=false;o.count=0;o.userData.soldier=true
  o.name='Formation '+rig.id
  scene.add(o);groups.set(rig.id,o)
  return o
 }
 function pull(id){
  let rack=racks.get(id)
  if(!rack){rack={used:0,models:[]};racks.set(id,rack)}
  const n=rack.used++
  if(n===rack.models.length){
   const model=id===12?tube.clone():serviceGun(materials,id)
   model.matrixAutoUpdate=false
   rack.models.push(model);scene.add(model)
  }
  const gun=rack.models[n]
  gun.visible=true
  return gun
 }
 // Never take a visible weapon from an actor or request a portrait.
 function reserveGun(id){
  const existing=racks.get(id)?.models[0]
  if(existing)return existing
  const first=pull(id)
  racks.get(id).used--
  first.visible=false
  return first
 }
 return {
  begin(){
   stamp++
   for(const group of groups.values())group.count=0
   for(const rack of racks.values())rack.used=0
  },
  attach(a,state,joints){
   const rig=state.hold
   if(!rig)return
   let item=current.get(a)
   if(!item){item={matrix:new T.Matrix4()};current.set(a,item)}
   item.matrix.multiplyMatrices(joints.arms,rig.mount);item.stamp=stamp;item.near=state.near
   if(rig.id===12||state.lod===3||state.lod===2&&software&&state.close){
    const model=pull(rig.id)
    model.matrix.copy(item.matrix)
    model.matrixWorldNeedsUpdate=true
    if(rig.id!==12)animate(model,rig,state.feed,a)
   }else{
    const group=batch(rig)
    group.setMatrixAt(group.count++,item.matrix)
   }
  },
  shot(a,origin,time){
   const item=current.get(a),rig=carryFor(a.voice)
   if(!rig)return
   const visible=item?.stamp===stamp
   if(visible)matrix.copy(item.matrix)
   else matrix.makeRotationY(-a.yaw).setPosition(a.x,a.y-.37*a.duck,a.z).multiply(rig.mount)
   origin.set(0,rig.spec.bore*.001,-rig.spec.end*.001).applyMatrix4(matrix)
   if(visible&&item.near)shells.emit(a.voice,matrix,time)
  },
  end(){
   for(const group of groups.values()){
    group.visible=group.count>0
    if(group.visible)group.instanceMatrix.needsUpdate=true
   }
   for(const rack of racks.values())for(let i=rack.used;i<rack.models.length;i++)rack.models[i].visible=false
  },
  // A nearby QJY may raise its glass immediately after deployment.
  reserveLens:()=>reserveGun(20),
  *reserve(){
   yield batch(carryFor(14))
   // The Mosin covers the double-sided atlas used by the AK as well.
   yield reserveGun(5)
  },
  cases:shells
 }
}
