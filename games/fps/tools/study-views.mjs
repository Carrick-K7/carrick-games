// Keep these view definitions in game coordinates. The first 27 reproduce
// the field-surface review for 2.22.2. None of them write reference images.
import {halls} from '../dist/layout.js'
import {sockets,variantsFor} from '../dist/attachments.js'
import {galleryItems} from '../dist/loadout.js'

export function studyViews(){
 const views=[]
 const add=(name,pose,gun=14,action='',t=0,optic='')=>
  views.push({name,pose,gun,action,t,optic})
 const south=[-12,189,-12,173,-.066]
 const hall=[-20,54,-20,44,.048]
 for(const {id,x,z,d} of halls){
  add('hall-'+id,[x,z+d/2-1,x,z,.048])
  add('line-'+id,[x,z+d/2+4,x,z,-.09],14,'line')
 }
 const walls=[
  [-11,80.6,-10,77,-.18],[-26,89,-35,82,.025],[-4.2,29,-2,26,-.14],
  [-1,59,-5,53.55,.03],[-12,74,-14,66,.04],[-2,-29.6,2.8,-30,.025],
  [-43,29,-39,18,.094],[-19,11,-17,-6,.115],[29,43,35,31,.16],
  [7,176,0,185,.135],[-15,180,-22,184,.06],[-14,146,-22,145,.01],
  [106,130,128,152,-.159],[104,-85,133,-58,-.06],[36,-92,27,-84,.16]
 ]
 walls.forEach((a,i)=>add('wall-'+i,a))
 add('atlas',[-6,196,0,196,-.096],14,'atlas')
 for(const id of [0,5,15])add('start-'+id,south,id)
 for(const id of galleryItems){
  add('rest-'+id,south,id)
  add('turn-'+id,south,id,'turn',.24)
  add('return-'+id,south,id,'turn',.436)
  add('load-'+id,south,id,'load',.54)
 }
 for(const id of [14,9]){
  add('bench-'+id,hall,id,'',0,'vmx')
  add('sight-'+id,hall,id,'aim',.97,'vmx')
  add('glove-'+id,hall,id,'load',.38,'vmx')
  add('roll-'+id,hall,id,'turn',.436,'vmx')
 }
 for(const side of ['west','east'])for(const t of [.76,2.07,5.88]){
  add(side+'-'+t,hall,14,side,t)
 }
 add('throw',hall,14,'throw',.26)
 add('troop',[-43,31.38,-43,28.5,-.24],14,'line')
 add('side',[5,191,0,196,-.095],14,'atlas')
 add('roof-west',[-39,18,-5,0,-.24,6])
 add('roof-east',[39,2,4,-9,-.22,6])
 return views
}

// The extra props are normally hidden during a rifle study. Keep a
// separate pass so installing a case never contaminates the regular rig.
export function handViews(){
 const views=[]
 const apron=[11,198,-7,180,-.08],hall=[9,-2,9,-17,-.1]
 const add=(name,gun,action,t,pose=apron)=>views.push({name,gun,action,t,optic:'',pose})
 for(const id of [10,11]){
  add('blade-'+id,id,'',0)
  for(const t of [.07,.24,.47,.78])add('flip-'+id+'-'+t,id,'turn',t)
 }
 for(const t of [.08,.21,.26,.30,.38,.475,.6,.79])add('cast-'+t,14,'throw',t)
 for(const t of [0,.5,1])add('tube-'+t,14,'rocket',t)
 for(const t of [.15,.38,.67,.89])add('install-'+t,14,'case',t,hall)
 for(const t of [.3,.56,.82])add('remove-'+t,14,'disarm',t,hall)
 for(const id of [0,5,14,19])add('grasp-'+id,id,'load',.45)
 return views
}

// Same pose across eight compass points, then interiors, vertical changes
// and the two sides of the elevated walkway. Let room adaptation settle.
// All cameras use the production render path and the same deterministic seed.
export function lightViews(){
 const views=[]
 const add=(name,pose,gun=14,action='turn',t=.436,optic='vmx',settle=5)=>
  views.push({name,pose,gun,action,t,optic,settle})
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4
  add('yaw-'+i,[11,198,11+14*Math.sin(a),198-14*Math.cos(a),-.066])
 }
 for(const pitch of [-.62,.46])add(pitch<0?'look-down':'look-up',[11,198,-6,182,pitch],9)
 for(const {x,z,id,d} of halls){
  add('shade-'+id,[x,z+d*.18,x,z-d*.35,-.046],14,'turn',.436,'vmx',42)
  add('portal-'+id,[x,z+d*.5-1,x,z+d,-.046],14,'',0,'vmx',42)
 }
 add('under-rail',[22,132.5,22,110,-.066],14,'turn',.436,'vmx',42)
 add('over-rail',[22,132.5,22,110,-.066,5.6])
 add('roof-glass',[-39,18,-22,8,.16,6],9)
 add('roof-sight',[39,2,4,-9,-.22,6],14,'aim',.97)
 add('oiled-grain',[11,198,27,207,-.09],6,'turn',.24,'')
 add('cast-shade',[-20,47,-20,37,-.038],14,'throw',.26,'',42)
 return views
}

// Put every catalogue option on one compatible production rig. Keep this
// independent of the original 114 cameras so historical pairs still match.
export function fittingViews(){
 const available=new Map(),views=[]
 const pose=[-20,54,-20,44,.048]
 for(const gun of new Set([14,13,0,5,7,9,...galleryItems]))for(const {bit} of sockets[gun]){
  for(const {key} of variantsFor(gun,bit)){
   if(key==='iron'||key==='factory'||available.has(key))continue
   available.set(key,gun)
   const base={pose,gun,optic:bit===1?key:'',fitting:key,socket:bit}
   const load=bit===16
   views.push({...base,name:'fit-'+key,action:load?'load':'turn',t:load?.53:.436})
   if(bit===1)views.push({...base,name:'aim-'+key,action:'aim',t:.97})
  }
 }
 return views
}
