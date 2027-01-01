import * as T from './vendor/three.core.js'
import {onFullSize} from './preparation.js?v=2.22.57'
import {helicopter} from './models.js?v=2.22.57'
import {texture} from './geo.js?v=2.22.57'
import {collect,windscreen} from './collection.js?v=2.22.57'

const cast=o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true}

// The wheel vertices are baked in vehicle coordinates. Compensate for the
// axle pivot rather than orbiting the wheel around the truck's origin.
const tires=['L','R'].flatMap(side=>[373,593,739].map((z,i)=>({
 key:'wheel_'+side+'_'+i,z:(z-543.5)*.00915
})))
const axis=(342.5-279.2)*.00915
// The outer tread reaches the deck. Match its travel to the baked axle height.
export const wheelRadius=axis
export function rotateAxles(model,angle){
 const c=1-Math.cos(angle),s=Math.sin(angle)
 for(const {key,z} of tires){
  const wheel=model.userData.parts[key]
  wheel.rotation.x=angle
  wheel.position.set(0,c*axis+s*z,c*z-s*axis)
 }
}
export function rollAtlas(car,travel){
 if(car.userData.travel===travel)return
 car.userData.travel=travel
 const angle=-travel/wheelRadius
 for(const level of car.levels)rotateAxles(level.object,angle)
}

// Three.LOD accepts a scalar zoom. Include the actual projection and
// drawing buffer in it, without changing the player's camera or ray tests.
export function fleetLens(m,software){
 const frustum=new T.Frustum(),clip=new T.Matrix4(),bounds=new T.Sphere()
 const initial=software?0:2
 let armour=m.assets.atlas2
 const airframes=[0,1].map(()=>({source:m.assets['kestrel'+initial]}))
 const lens={matrixWorld:null,zoom:1}
 function seen(position,radius){
  bounds.center.copy(position)
  bounds.radius=radius
  return frustum.intersectsSphere(bounds)
 }
 function project(cam,height){
  lens.matrixWorld=cam.matrixWorld
  lens.zoom=height*cam.projectionMatrix.elements[5]*.65/(software?540:1080)
  frustum.setFromProjectionMatrix(clip.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
  lens.wantsArmour=lens.wantsAir=false
  return lens
 }
 function drive(car,travel){
  const before=car.getCurrentLevel()
  car.updateMatrixWorld()
  car.update(lens)
  const close=car.levels[0],was=close.object
  const visible=car.visible&&seen(car.position,4.5)
  let changed=before!==car.getCurrentLevel()
  if(armour!==m.assets.atlas2&&(!was.visible||!visible)){
   // The field archive initially gives both upper slots the same source.
   // Only replace an unseen slot. Shared materials stay on the other LODs.
   const fresh=collect(m,'atlas2',true)
   fresh.traverse(cast)
   fresh.visible=was.visible
   car.remove(was)
   car.add(fresh)
   close.object=fresh
   armour=m.assets.atlas2
   // Resynchronise a stationary vehicle too.
   car.userData.travel=undefined
   changed=true
  }
  rollAtlas(car,travel)
  lens.wantsArmour=visible&&armour===m.assets.atlas1&&car.getCurrentLevel()<2
  return changed
 }
 function fly(hawks,t,sharp){
  for(let i=0;i<hawks.length;i++){
   const a=t*.107+i*2.42-.42,rad=i?82:64
   let {heli,blades,tail}=hawks[i]
   heli.position.set(Math.sin(a)*rad,21+8*i+Math.sin(t*.77)*1.7,-Math.cos(a)*rad*1.74+18)
   const visible=seen(heli.position,13)
   const level=!software||sharp?2:0,source=m.assets['kestrel'+level]
   const state=airframes[i]
   if(!visible&&state.source!==source){
    const next=state.spare?.source===source?state.spare.mesh:helicopter(m,level)
    state.spare={source:state.source,mesh:hawks[i]}
    next.heli.position.copy(heli.position)
    heli.parent.add(next.heli)
    heli.removeFromParent()
    hawks[i]=next
    heli=next.heli;blades=next.blades;tail=next.tail
    state.source=source
   }
   // Both rotors always use the current simulation clock.
   heli.rotation.set(-.09,-a-Math.PI/2,.18,'YXZ')
   blades.rotation.y=t*34
   tail.rotation.x=t*38
   if(visible&&level===2&&source===m.assets.kestrel0)lens.wantsAir=true
  }
 }
 return {project,drive,fly}
}

// Both number stamps occupy the unused bottom 68 rows of the existing
// paint sheet. Leave gutters between digits for filtering at distance.
function stencils(c,rand){
 c.font='900 44px monospace'
 c.textAlign='center'
 for(const replaced of [0,1])for(let i=0;i<10;i++){
  const x=replaced*512+i*50
  c.fillStyle=replaced?'#2e494c':'#384645'
  c.fillRect(x,444,50,68)
  c.fillStyle=replaced?'#d39950':'#9f865f'
  c.fillRect(x,450,50,4)
  c.fillStyle=replaced?'#ffefd0':'#d9d4bc'
  c.fillText(String(i),x+25,497)
  c.fillStyle='#1423277d'
  for(let j=0;j<(replaced?8:62);j++)c.fillRect(x+rand()*46,454+rand()*46,1+rand()*3,.8)
 }
}

const scaleSheet=[[2696997,3486256,4538170,4999750,5785919,5329746,6771785,6382175,7496536,7566707,9132607,8605756,10383435,9802379,11052167,4412759],"EAEQERERAAAAAAARABAAEBEREREhIxIREREREQARABEQAREREQEAEQAAABEBEAEQEhERARESIhEREhIRAAEAARABERERAQABEQAAEAAAABAREREREREiERESEhEAEQAAEBEQERERAQARAAAQAAAQEBEBIRIRERESERIhEgARAAAAABEREQEQEREQAAEQEREQERIRARERAREREhIRABAAAAAAEQEAABERERABEREiEQAQAQEAEREQEBEBAQAAAAAAEAEAAAAREREREBERERERAQAAAAAAEBEREgEAABEBAAARABABEQAREREREREREREAABEBABERARASARAAAAEQAQEAERARABARIhEBEREREQAQARAAERERAREAERAAERABEAARABEBABARAAARAREREREBEBEQEREREQERAAAhERAQEREhEQEBAAEAARASESESAQERERAQESESAREBEBEAEQAQERERAQAQAQAQERERIiIRABAAEBEREhEBERAAERABEQAREREAABAAEBESERAREREBAAARIhEREBEBAQARERERAQARAQEAAAAQIzMzEREiEREAERARERABAQAAEREREQERECEiEQEQABBVdVcTEHUzEgEAEBEhEREBERERERERAQAAEREBAAAAEDNVVRMhVTUBAQAAEAAAEAAAAAAQEREAABAREhEAABAwNVVXIzJTNxEiAhABEBEREhEBAHFVEREAEBESAQAAADA1VVU1IlU1U1UVEAAAEBIBAAEQUTMiMwIyEwEAAAAAIDNVdVc1VVV2RgEhAQAREQEAEDFTI1EiM1UTAAAAEQAAEXVXVRFSVSMkESESAAARAQAQU1VFISEyUxIAEAARAAARdVc1EVM1IiJEEREBERIRETJ3V0UkEVJ3EwEAARARABB1dzkAUlVFZEQSEREiEhERMlV5aCIiVXc1EQAAMRMBAHN3NwFCdWeIRhIRQTITISIyVXdoEkRmeSMBAABTEgAQdYiJEkRUVVdFRBERUlU1VTVVd1VFRIZoIRIAATUiERFiiIgRITRVVWVEESEhIiIiM1V1VXeJZ1Z3JQEQIhIRQkRihgIgNFNVIxEhERMRESIzI1NTd5loVHclARARESFkaESGFCFUM1USEiE0ElJTI0IRATF1hlgzZiYREREAMFVFRIgmIUQSRBQRIXVVIzU2VhMBEGR2V1WGaBQSEQBRVVVVdxVCNhJEEhFRd1c1ZIckIkREVlZVVYZoJBEREVJVV3V1EiEiEUESASFTV3eXhyYRsmRmdjWHiGgUIRIAMVVVdXcSEREQQhQRIlVXdXd3RxEhImZUI0NkJCIkAQAxVVV1eUUUEhEiJEJzd1dVRnZoEhERQg=="]
// The base colour is a 4-bit reduction of the same offline bake.
// Keep a single material for every damaged van including fresh wrecks.
function charred(m){
 if(m.scorch)return m.scorch
 const mat=m.scorch=m.painted.clone()
 mat.name='scorch'
 mat.userData.long=true
 mat.normalMap=m.rescue.normalMap
 mat.normalScale.set(.73,.73)
 mat.roughnessMap=m.rescue.roughnessMap
 mat.roughness=.95
 mat.metalness=.11
 const [palette,data]=scaleSheet
 mat.map=texture(64,32,c=>{
  const bytes=atob(data),pixels=c.createImageData(64,32)
  for(let i=0;i<2048;i++){
   const rgb=palette[(bytes.charCodeAt(i>>1)>>(i%2*4))&15]
   pixels.data.set([rgb>>16,rgb>>8&255,rgb&255,255],i*4)
  }
  c.putImageData(pixels,0,0)
 })
 mat.map.anisotropy=4
 return mat
}
export function collapsedAtlas(m){
 const hull=collect(m,'stranded')
 for(const part of hull.children)if(part.name==='buckled'&&part.material===m.painted)part.material=charred(m)
 hull.traverse(cast)
 return hull
}
export function refineScorch(m,image){
 if(image?.width!==1024||image.height!==512)return
 const map=charred(m).map
 if(map.image===image)return
 // WebGL2 texture storage cannot be resized in place.
 map.dispose()
 map.image=image
 map.needsUpdate=true
}

const finishes=new WeakMap()
function refit(source,index){
 let cache=finishes.get(source)
 if(!cache)finishes.set(source,cache=new Map())
 if(cache.has(index))return cache.get(index)
 // Share geometry, paint, normals and UV1. Only the original enamel
 // and service numbers differ. A replacement panel keeps its own tint.
 const skin=new T.BufferGeometry()
 skin.userData=source.userData
 skin.setIndex(source.index)
 for(const [name,a] of Object.entries(source.attributes))
  skin.setAttribute(name,name==='uv'||name==='color'?a.clone():a)
 const {position:p,uv,color}=skin.attributes
 const digits=[Math.floor(index/10)%10,index%10]
 const repair=index%5,age=(index*37%17)/16
 for(let j=0;j<p.count;j++){
  const x=p.getX(j),y=p.getY(j),z=p.getZ(j)
  if(uv.getY(j)<.15){
   const px=uv.getX(j)*1024,k=px>50?1:0
   const fresh=repair===0||repair===3&&x>0
   uv.setX(j,(px+(digits[k]-k)*50+(fresh?512:0))/1024)
   continue
  }
  const cab=z<-.81,door=z>2.49
  const renewed=repair===1&&cab||repair===2&&door||repair===4&&cab&&x<0
  const patina=renewed?0:age*(1+.48*Math.max(0,1.4-y))
  const tone=renewed?1.075:.94+.036*(index%4)
  color.setXYZ(j,color.getX(j)*(tone-.08*patina),
   color.getY(j)*(tone-.135*patina),color.getZ(j)*(tone-.2*patina))
 }
 cache.set(index,skin)
 return skin
}

// Side UVs are mirrored in the source sculpt, so the service lettering
// reads correctly on both flanks. One paint job serves all nine vehicles.
function livery(m){
 if(m.van)return m.van
 const mat=m.van=m.painted.clone()
 mat.name='van'
 mat.normalMap=m.rescue.normalMap
 mat.normalScale.set(.41,.41)
 mat.roughnessMap=m.rescue.roughnessMap
 mat.userData.long=true
 const draw=plate=>texture(1024,512,c=>{
  let seed=814
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  c.fillStyle='#fcfcfc';c.fillRect(0,0,1024,512)
  c.globalAlpha=.24;c.drawImage(plate,0,0,1024,512)
  c.globalAlpha=1
  const dirt=c.createLinearGradient(0,166,0,424)
  dirt.addColorStop(0,'#4a321b05');dirt.addColorStop(.56,'#603b2130');dirt.addColorStop(1,'#24170a94')
  c.fillStyle=dirt;c.fillRect(0,0,1024,512)
  c.textAlign='center';c.fillStyle='#34474b'
  c.font='900 40px Barlow, sans-serif';c.fillText('D H P',512,145)
  c.font='bold 16px monospace';c.fillText('PORT   SERVICES',512,170)
  for(const s of [-1,1]){
   c.fillRect(512+s*85-16,130,32,5)
   c.fillRect(512+s*74-6,139,12,5)
  }
  for(let x=21;x<1023;x+=129){
   c.fillStyle='#342e2551';c.fillRect(x,24,2,345)
   c.fillStyle='#ffffff99';c.fillRect(x+2,24,2,345)
   for(let j=0;j<7;j++){
    c.fillStyle='#46352180';c.fillRect(x+5,48+j*49,3,3)
    c.fillStyle='#ffffff94';c.fillRect(x+5,47+j*49,3,1)
   }
  }
  c.fillStyle='#48322130'
  for(let j=0;j<2400;j++){
   const x=rand()*1024,y=rand()**.45*447
   c.fillRect(x,y,.48+3.1*rand(),rand()>.93?21*rand():rand()*4)
  }
  c.fillStyle='#30231b31'
  for(let j=0;j<88;j++)c.fillRect(rand()*1024,258+rand()*148,4+rand()*88,1+rand())
  stencils(c,rand)
 })
 const plate=m.plate.map.image
 mat.map=draw(plate)
 mat.map.anisotropy=4
 onFullSize(plate,img=>{
  // Use a new source image so the software texture cache refreshes too.
  mat.map.image=draw(img).image;mat.map.needsUpdate=true
 })
 return mat
}
// Damage stays attached to a parking site. Local Z of the impact,
// spread, vertical crush, and the rail towards which the roof folds.
const creases=new Map([
 [26,[-1.73,1.1,.43,.76]],[-41,[.23,.83,.49,-.79]],
 [-77,[2.24,1.08,.4,.54]],[106,[1.28,1.49,.36,-.76]],
 [151,[-.61,.94,.49,-.43]],[-133,[-2.12,1.53,.32,.87]]
])
const crumpled=new WeakMap()
function buckle(source,site){
 const mark=creases.get(site)
 if(!mark)return source
 let variants=crumpled.get(source)
 if(!variants)crumpled.set(source,variants=new Map())
 if(variants.has(site))return variants.get(site)
 const [hit,span,loss,rail]=mark,g=source.clone()
 const {position:p,normal:n,color:c}=g.attributes
 const normal=new T.Vector3()
 const chunks=source.userData.chunks.slice()
 g.userData={...source.userData,chunks}
 for(let start=0;start<chunks.length;start+=8){
  const begin=chunks[start+4],end=begin+chunks[start+5]
  let reach=0
  for(let i=begin;i<end;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i),h=y-1.41
   if(h<=0)continue
   const d=(z-hit)/span,q=Math.exp(-d*d),slope=-2*d*q/span
   const pinch=.233*loss
   const dx=(x-rail)*pinch,dy=loss*q
   p.setXYZ(i,x-dx*h*q,y-h*dy,z)
   // Apply the inverse transpose so each folded rail keeps its bevels.
   const a=n.getX(i)/(1-h*pinch*q),b=(n.getY(i)+dx*q*a)/(1-dy)
   normal.set(a,b,n.getZ(i)+h*slope*(a*dx+b*loss)).normalize()
   n.setXYZ(i,normal.x,normal.y,normal.z)
   const ash=q*Math.min(h*2.6,1)
   c.setXYZ(i,c.getX(i)*(1-.41*ash),c.getY(i)*(1-.52*ash),c.getZ(i)*(1-.46*ash))
   reach=Math.max(reach,Math.hypot(x-p.getX(i),y-p.getY(i)))
  }
  // The raster culler works from the packed sphere of each piece.
  chunks[start+3]+=reach
 }
 g.computeBoundingBox()
 g.computeBoundingSphere()
 variants.set(site,g)
 return g
}
// Apply the same impact location to the fixed lower panels. Retain
// every bearing surface and window edge, and share all other attributes.
const deposits=new WeakMap()
function discolour(source,site){
 const mark=creases.get(site)
 if(!mark)return source
 let options=deposits.get(source)
 if(!options)deposits.set(source,options=new Map())
 if(options.has(site))return options.get(site)
 const [hit,span,loss,rail]=mark
 const layer=new T.BufferGeometry()
 layer.userData=source.userData
 layer.setIndex(source.index)
 for(const [name,a] of Object.entries(source.attributes))
  layer.setAttribute(name,name==='color'?a.clone():a)
 const {position:p,color:c}=layer.attributes
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
  // A plume widens above the dent and leaves a cooler grey fringe.
  const d=(z-hit+.23*rail*y)/(span*(.5+.36*y))
  const ash=Math.exp(-d*d),rim=Math.exp(-(((Math.abs(d)-1)*4)**2))
  const shadow=1-Math.min(.78,(.44+loss)*ash*(.69+.18*rail*x))
  c.setXYZ(i,c.getX(i)*(shadow+.18*rim),
   c.getY(i)*(shadow+.24*rim),c.getZ(i)*(shadow+.31*rim))
 }
 options.set(site,layer)
 return layer
}
function roofOf(model,b){
 const roof=model.children.filter(part=>part.name==='twisted')
 let top=1.41
 for(const part of roof){
  part.visible=!!b.c
  if(!b.c)continue
  part.geometry=buckle(part.geometry,b.z)
  if(!part.geometry.boundingBox)part.geometry.computeBoundingBox()
  top=Math.max(top,part.geometry.boundingBox.max.y)
 }
 // Only long-standing wrecks retain the buckled cargo box. Anchor both
 // outer surfaces to one seam, including the taller east yard wreck.
 if(b.c)for(const part of roof){
  part.scale.y=(b.h-1.41)/(top-1.41)
  part.position.y=1.41*(1-part.scale.y)
 }
}

export function parked(m,b,software){
 const root=new T.Group()
 root.position.set(b.x,b.y,b.z)
 root.rotation.y=b.w>b.d?Math.PI/2:0
 root.userData.hull=b
 function shell(wreck){
  const lod=new T.LOD()
  lod.autoUpdate=false
  for(const i of [1,0]){
   const model=collect(m,(wreck?'salvage':'courier')+i)
   if(!wreck)for(const part of model.children){
    if(part.name==='coachwork'&&part.material===m.painted){
     part.geometry=refit(part.geometry,b.index??0)
     part.material=livery(m)
    }
    if(part.material===m.glass)part.material=windscreen(m,i===1)
   }
   if(wreck){
    for(const part of model.children)if((part.name==='hulk'||part.name==='twisted')&&part.material===m.painted){
     if(b.c&&part.name==='hulk')part.geometry=discolour(part.geometry,b.z)
     part.material=charred(m)
    }
    roofOf(model,b)
   }
   model.traverse(cast)
   lod.addLevel(model,i?0:software?12:31,.09)
  }
  root.add(lod)
  return lod
 }
 const ready=b.c?null:shell(false)
 let damaged=b.c?shell(true):null
 let active=damaged||ready
 root.update=(cam,destroyed)=>{
  const selected=b.c||destroyed?(damaged??=shell(true)):ready
  const changed=selected!==active
  active.visible=false
  selected.visible=true
  active=selected
  root.updateMatrixWorld()
  active.update(cam)
  return changed
 }
 return root
}
