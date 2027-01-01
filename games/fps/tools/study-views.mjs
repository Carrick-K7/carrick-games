import {makePort} from '../dist/world.js'
import {galleries,upperLevel,makeGalleries} from '../dist/gallery.js'
import {roofs} from '../dist/roofs.js'
// Keep these view definitions in game coordinates. The first 27 reproduce
// the field-surface review for 2.22.2. None of them write reference images.
import {halls} from '../dist/layout.js'
import {sockets,variantsFor} from '../dist/attachments.js'
import {galleryItems} from '../dist/loadout.js'

// The first occurrence and immediate repeat are separate probes.
// All actions use the stock full-scene study, not stand-in geometry.
export function programViews(){
 const frames=[studyViews,hardwareViews,flashViews,fittingViews,impactViews,
  smokeViews,looseViews,accessViews,handViews,operatorViews].flatMap(f=>f())
 return [
  'burn-bay-17','burn-across-17','aim-vmx','aim-prism','fit-grip','blade-10',
  'pier-throw-0.245','pier-rocket-0.516','pier-case-0.209','west-climb-1.68',
  'drop-yard-5','load-5','load-0','load-7','load-20','line-0','pier-1-full-front',
  'chip-wood-84','chip-pool-84','mist-blast-132','mist-blast-573'
 ].flatMap(name=>{
  const view=frames.find(f=>f.name===name)
  if(!view)throw Error('Missing shader probe '+name)
  // The full scope hides the held rig. Sample on the way up while its
  // lens and mount still draw. Confirm the selected part on both frames.
  if(name==='aim-prism')view.t=.74
  return [{...view,settle:1},{...view,settle:1,name:name+'-repeat'}]
 })
}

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


// Use the combat renderer itself. Avoid allied close-camera hiding, keep
// the two teams at identical distances and match both sides of the LOD.
// Compare the trigger hand, the support hand and the transfer to the
// magazine with the production third-person carriage of every weapon.
export function uniformGripViews(){
 const frames=[]
 for(const voice of galleryItems){
  for(const [key,angle,feed] of [['stock',1.05,0],['front',-.85,0],['feed',-.73,.45]]){
   const person=18+voice%6
   const actor={team:1,angle,move:0,phase:0,person,voice,feed}
   frames.push({name:'grip-'+key+'-'+voice,gun:14,action:'uniform',actor,pose:[11,198,11,197.08,-.246]})
  }
 }
 return frames
}

// Open strip inside the western yard. Keep the actor in the centre,
// without a wall or a parked vehicle between the two sides of a band.
export function rangeViews(clearLanes=false){
 const shots=[]
 for(const [name,voice,angle] of [
  ['optic',2,1.54],['belt',7,-1.31],['stock',14,1.52],['drum',20,-1.42],['rear',5,-2.55]
 ]){
  for(const d of [4.3,5.4,7,16,20,23,26,30,38,56,85,110,126]){
   const actor={voice,team:1,angle,move:0,phase:.92,person:18+voice%6}
   shots.push({name:'band-'+name+'-'+Math.round(d*10),gun:14,action:'uniform',actor,
    pose:[-19,194,-19,194-d,-Math.atan(.64/d)]})
  }
 }
 // The original line passes a lamp at x = -18.6. Bracket the post
 // without removing any cover, fog, lights or effects from the round.
 if(clearLanes)return shots.flatMap(shot=>[-17.7,-19.45].map((x,i)=>{
  const pose=shot.pose.slice()
  pose[0]=pose[2]=x
  return {...shot,name:'pier'+i+'-'+shot.name,pose}
 }))
 return shots
}

// The quay is wider than Raster's former 135 m cutoff. Sight lines
// start on workshop roofs or along approaches used in the level.
export function horizonViews(){
 const frames=[]
 const lines=[
  ['west',-37,22,6,123,-9,21.5],
  ['east',42,6,6,-122,42,21.5],
  ['rail',-35,15,6,-101.56,139.279,18.29],
  ['line',35,3,6,119,-165,24],
  ['pier',-34,197,0,-119,135,18],
  ['head',24,197,0,121,150,19],
  ['tower',28,41,0,-122,-66,24],
  ['latch',-48,118,0,-119,135,1.5]
 ]
 for(const [name,x,z,y,u,v,h] of lines){
  const pitch=Math.atan2(h-y-1.615,Math.hypot(u-x,v-z))
  for(const [gun,optic,zoom] of [[2,'variable',8],[6,'prism',4],[14,null,1]]){
   frames.push({name:'scope-'+name+'-'+zoom,gun,optic,action:'aim',t:optic?1:0,
    pose:[x,z,u,v,pitch,y],zoom})
  }
 }
 return frames
}

export function operatorViews(clearLanes=false){
 const shots=[]
 for(const [place,x,z] of [['pier',11,198],['hall',9,-2]]){
  for(const team of [0,1]){
   const add=(name,d,angle,pitch,move=0,phase=0)=>{
    const actor={team,angle,move,phase}
    shots.push({name:place+'-'+team+'-'+name,gun:14,action:'uniform',actor,pose:[x,z,x,z-d,pitch]})
   }
   for(const [name,angle] of [['front',0],['quarter',-.59],['ears',1.42],['back',2.94]]){
    add(name,1.17,angle,.05)
    add('full-'+name,2.66,angle,-.24)
   }
   for(const [j,phase] of [0,1.4,3.1,4.7].entries())add('step-'+j,3.6,-1.34,-.18,.78,phase)
   // Real roster slots. Both teams use the same six head profiles.
   for(let i=0;i<6;i++){
    const person=(team?18:6)+i
    const actor={team,angle:place==='pier'?-.38:0,move:0,phase:0,person}
    shots.push({name:place+'-'+team+'-face-'+i,gun:14,action:'uniform',actor,pose:[x,z,x,z-1.028,.076]})
   }
   if(place==='pier'){
    // Keep the historical view along the customs wall for occlusion checks.
    // Shift both endpoints into the service road for distance comparisons.
    const lane=clearLanes?16:x
    for(const d of [4,8,15,18,20,26,30]){
     const actor={team,angle:.32,move:0,phase:0}
     shots.push({name:place+'-'+team+'-range-'+d+(clearLanes?'-open':''),gun:14,
      action:'uniform',actor,pose:[lane,z,lane,z-d,-.41/d]})
    }
   }
  }
 }
 return shots
}

// Match the palm-sized details and the full overlay in the two
// directions of the installation animation, outside and under cover.
export function hardwareViews(){
 const shots=[]
 for(const [zone,pose] of [['pier',[11,198,-7,180,-.08]],['hall',[9,-2,9,-17,-.1]]]){
  const add=(action,t)=>shots.push({name:zone+'-'+action+'-'+t,gun:14,t,action,pose})
  for(const t of [.108,.19,.245,.3,.403,.46,.574])add('throw',t)
  for(const t of [0,.235,.516,.73,.889,.956,1])add('rocket',t)
  for(const action of ['case','disarm']){
   for(const t of [.054,.09,.128,.209,.374,.482,.627,.8,.856,.93])add(action,t)
  }
 }
 return shots
}

// Reproduce the three styles without advancing a real career or changing
// the trick clock. Include independent draw catches in both lighting zones.
export function bladeViews(){
 const views=[]
 for(const gun of [10,11]){
  const outside=[11,198,-7,180,-.08],inside=[9,-2,9,-17,-.1]
  for(let variant=0;variant<3;variant++){
   for(const t of [.104,.24,.335,.47,.588,.75,.931]){
    views.push({name:'spin-'+gun+'-'+variant+'-'+t,gun,variant,t,action:'turn',pose:outside})
   }
  }
  for(const t of [.208,.315,.403,.533,.66,.765]){
   views.push({name:'catch-'+gun+'-'+t,gun,t,action:'draw',pose:outside})
   views.push({name:'shade-'+gun+'-'+t,gun,t,action:'draw',pose:inside})
  }
 }
 return views
}

// Matched contact sheet of all 30 non-optical add-on meshes. The same
// centres, angles and scales are used at both levels, with no auto-fit.
export function trimViews(){
 const frames=[],pose=[-20,54,-20,44,.048]
 const stage=(key,y,z,size,azimuth=2.21,tilt=.24)=>{
  frames.push({name:'piece-'+key,pose,gun:14,action:'piece',t:0,sample:[key,y,z,size,azimuth,tilt]})
 }
 for(const [key,len] of Object.entries({can:185,shortCan:137,pbs:167,brake:89,comp:51,flash:84}))stage(key,0,-len/2,len+44,2.18,.31)
 stage('grip',-27,0,141)
 stage('vertical',-45,0,133)
 stage('wrap',0,0,157)
 stage('tape',-2,0,142)
 stage('pod',-91,0,270)
 stage('beam',2,-5,114)
 stage('greenBeam',2,-4,88)
 stage('miniBeam',2,-4,86)
 stage('pad',0,0,172,.64,-.26)
 stage('cheek',-6,0,128)
 stage('extended',-28,0,116)
 stage('curve',-28,0,116)
 stage('belt',0,0,301)
 stage('drum',9,0,318,1.14)
 stage('pull',-13,0,83,.88,-.39)
 stage('ranger',-13,0,99,.88,-.41)
 stage('loops',0,0,174)
 stage('pouch',0,0,174)
 stage('chargerCase',0,0,84)
 stage('strip',0,30,102,.65)
 stage('enbloc',0,16,91,1.03)
 stage('link',0,-4,66)
 stage('cartridge',0,-4,64)
 stage('case',0,0,46,.89,-.29)
 for(const item of fittingViews()){
  if(item.socket===1)continue
  frames.push({...item,name:'mounted-'+item.fitting,action:'turn',t:.344})
  if(item.socket===16)frames.push({...item,name:'incoming-'+item.fitting,action:'load',t:.68})
 }
 for(const t of [.35,.58])frames.push({name:'bent-'+t,pose,gun:0,action:'load',t,fitting:'extended',socket:16})
 return frames
}

// Preserve the original drop coordinates, even where the navigation plane
// interpolates between the noses of two visible treads.
export function looseViews(){
 const views=[]
 function add(site,id,pose,yaw){
  views.push({name:'drop-'+site+'-'+id,gun:9,pose,action:'observe',t:0,loose:[id,yaw]})
 }
 for(const id of galleryItems){
  add('yard',id,[-12,189,-12,187.65,-.88],.51)
  add('shade',id,[-20,46,-20,44.77,-.926],-.19)
 }
 add('roof',5,[39,3.25,39,2,-.92,6],.74)
 add('catwalk',20,[16,-5.7,16,-7,-.9,3.8],-.03)
 add('steps',14,[-25.21,38.3,-26.35,38.3,-.97,1.71],-.33)
 add('across',0,[-11.7,-68.2,-11.7,-69.35,-.94,1.71],.02)
 add('workshop',13,[44.6,-2,45.75,-2,-.94,1.8],-.57)
 add('overpass',19,[32.42,133.72,32.42,132.5,-.93,4.004],-.1)
 add('pier',8,[23.76,44.34,23.76,43,-.9,1.2672],-.35)
 return views
}

// Mounts that share a crowded section of the display model. Resolve
// masks from the regular inventory so a renamed option cannot silently
// turn a comparison frame back into an unmodified rifle.
export function jointViews(){
 const frames=[]
 for(const [gun,a,b] of [
  [5,'grip','beam'],[5,'loops','cheek'],[5,'pouch','cheek'],
  [6,'loops','cheek'],[6,'pouch','cheek'],[8,'pod','beam'],
  [16,'grip','flash'],[16,'grip','beam'],[16,'vertical','greenBeam'],
  [16,'pod','beam'],[16,'pod','miniBeam'],[16,'pod','greenBeam'],
  [17,'flash','beam'],[19,'pod','flash'],[19,'pod','can']
 ]){
  const options=sockets[gun].flatMap(s=>variantsFor(gun,s.bit))
  const pair=[a,b].map(key=>[options.find(o=>o.key===key).bit,key])
  for(const [action,t] of [['turn',.344],['turn',.64],['load',.37],['aim',.97]]){
   const name='joint-'+gun+'-'+a+'-'+b+'-'+action+'-'+t
   frames.push({name,gun,pair,action,t,pose:[-12,189,-12,173,-.21]})
  }
 }
 return frames
}

export function dockViews(){
 const frames=[]
 const add=(name,pose)=>frames.push({name:'dock-'+name,gun:13,action:'',optic:'',pose,t:0})
 for(const [i,[x,z]] of [[-1,9],[2,21],[-24,6],[25,-3]].entries()){
  const axial=i===0
  const end=[2.5,3,3.5,2.5][i]
  add('barrier'+i,[x+2,z+3.1,x,z,-.28])
  add('return'+i,[x+(axial?.71:end+1.5),z+(axial?end+1.71:.77),x,z,-.324])
  add('eye'+i,[x+(axial?.89:-end*.56),z+(axial?-end*.56:.89),x-(axial?0:end*.56),z-(axial?end*.56:0),-.494])
 }
 for(const [i,[x,z]] of [[-7,12],[3.65,-1.8],[12,-4],[3.65,-12.2]].entries()){
  add('chest'+i,[x+1.59,z+2.12,x,z,-.312])
  add('strap'+i,[x+.717,z+1.65,x+.31,z,-.33])
 }
 for(const [i,[x,z]] of [[18,7],[6.75,29],[26,-20]].entries()){
  add('barrel'+i,[x+1.14,z+.84,x,z,-.657])
  add('cap'+i,[x-.635,z+.38,x,z,-.64])
 }
 for(const [i,[x,z,axis]] of [[13,14,1],[-16,18,-1],[0,-26,1],[26,5,-1]].entries()){
  const pos=(u,v,p,y=0)=>axis>0?[x+u,z+v,x+5,z,p,y]:[x+v,z-u,x,z-5,p,y]
  add('container'+i,pos(7.78,2.14,-.086))
  add('catch'+i,pos(7.16,.55,-.236))
  add('roof'+i,pos(4.54,1.04,-.955,3.05))
  add('ribs'+i,pos(-1.4,2.63,.138))
 }
 for(const [i,[x,z]] of [[107,-9],[-107,42],[107,150],[-107,-66]].entries()){
  const s=Math.sign(x)
  add('trestle'+i,[x,z-4.5,s*115,z-6,.064])
  add('hoist'+i,[x-s*4,z-1.3,s*116,z,.757])
  add('capstan'+i,[x-s*.69,z+2,s*109,z,-.449])
  add('girder'+i,[x-s*7.4,z-14,s*120,z,.498])
 }
 // Above the edge of the supplied sky, the sunward and reverse views
 // used to drag the final scanline all the way to the pole.
 for(const [i,a] of [-2.067,-.47,.9,2.572].entries())for(const [j,p] of [.94,1.34].entries()){
  add('dome'+i+'-'+j,[34,11,34+3*Math.sin(a),11-3*Math.cos(a),p])
 }
 return frames
}

export function quayViews(){
 const frames=[]
 const add=(name,pose)=>frames.push({name:'quay-'+name,gun:14,action:'',optic:'',pose,t:0})
 for(const {id,x,z,w,d} of halls){
  for(const s of [-1,1]){
   add('sill'+id+'-'+(s>0?'s':'n'),[x-.43*s,z+s*(d/2+1.4),x,z,-.74])
   add('bay'+id+'-'+(s>0?'s':'n'),[x+s*(w/2-3),z,x,z,-.67])
  }
 }
 for(const s of [-1,1]){
  const side=s<0?'west':'east'
  for(const [i,z] of [-91,-11,18,71,135].entries())
   add(side+'-water'+i,[107.42*s,z,117*s,z-1.75,-.195])
  add(side+'-wash',[107.84*s,-41,115*s,-37,-.47])
  add(side+'-grate',[3.44*s,12.4,4.6*s,13,-.9])
  add(side+'-low',[1.72*s,32.55,0,25,-.195])
  add(side+'-gust',[3.78*s,24.75,4.6*s,25,-.78])
  add(side+'-joints',[27.2*s,54.79,29.32*s,47,-.62])
  add(side+'-grit',[3.12*s,21,2.9*s,20,-1.28])
  add(side+'-cut',[34.58*s,s>0?12:28,36*s,s>0?10:26,-.46])
 }
 add('sky',[1.75,38,-17,15,-.134])
 add('rims',[17.75,78,10,55,-.21])
 add('puddle',[1.3,20,1.5,6,-.53])
 add('line',[-.64,50,0,51,-.79])
 add('rain',[.84,38,-12,19,-.435])
 // The soffit masks the cable ends from the door. Check from the two
 // landings, the gallery bridge and a labelled close inspection as well.
 for(const [key,pose] of [
  ['north',[6.41,-13.17,5.35,-8.97,.29,upperLevel]],
  ['south',[4.71,-.85,5.35,-4.35,.287,upperLevel]],
  ['bridge',[16.24,-7.28,5.35,-6.65,.039,upperLevel]],
  ['below',[9.61,-5.12,5.35,-6.65,.744]],
  ['pin',[7.88,-3.12,6.72,-3.85,-.065,5.061]]
 ]){
  const times=key==='bridge'?[0,.058,.237,.493,.706,.88]:key==='pin'?[0,.038,.142,.5]:[0,.28,.87]
  for(const t of times)frames.push({name:'quay-lift-'+key+'-'+Math.round(t*1000),pose,t,gun:14,action:'cargo',optic:''})
 }
 return frames
}

export function opticViews(){
 const views=[]
 for(const shot of fittingViews()){
  if(shot.socket!==1||shot.action!=='aim')continue
  const take=(prefix,action,t,pose=shot.pose)=>views.push({...shot,name:prefix+'-'+shot.optic,action,t,pose})
  take('carry','',0)
  take('angle','turn',.302)
  take('sky','turn',.589,[25,56,28,22,-.14])
  take('lift','raising',.57)
  take('centre','aim',1)
 }
 return views
}

// Separate the near hand test from rifle geometry. Compare the long
// and short glove patterns while the ring is attached, in the palm and
// leaving the frame. Keep the prop timing identical in both modes.
export function castViews(){
 const frames=[]
 for(const gun of [14,3,11]){
  for(const t of [.109,.16,.21,.235,.26,.30,.34,.38,.44,.475,.54,.64,.8,.98]){
   frames.push({name:'pull-'+gun+'-'+t,gun,action:'throw',t,optic:'',pose:[11,198,-7,180,-.08]})
  }
  for(const cook of [.034,.1,.5]){
   frames.push({name:'wait-'+gun+'-'+cook,gun,action:'throw',t:.3,cook,optic:'',pose:[9,-2,9,-17,-.1]})
  }
 }
 return frames
}

// A unit and its background share the same camera. Alternate with the
// empty lane so the difference measures visibility against actual cover.
export function separationViews(){
 const scenes=studyViews().filter(f=>f.action==='line')
 for(const [name,x,z,end] of [
  ['rail',18,98,115],['south',0,155,135],['mid',0,72,45],
  ['north',0,-142,-177],['sea',-50,-61,-7],['long',0,-184,-130],
  ['yard',-20,-145,-104]
 ]){
  scenes.push({name,pose:[x,z,x,end,-.7/Math.abs(end-z)],gun:14,action:'line',t:0,optic:''})
 }
 return scenes.flatMap(view=>[
  {...view,name:'empty-'+view.name,action:'',settle:8},
  {...view,name:'pair-'+view.name,settle:8}
 ])
}

// The load moves vertically, independently of the apron atlas. The
// landing frames use the same elapsed times as Round.crane.
export function contactViews(){
 const views=[]
 for(const t of [0,.30,.55,.69,.78,.81,.9]){
  views.push({name:'drop-'+t,pose:[10.35,-4,5.35,-6.65,-.24],gun:14,action:'cargo',t,optic:''})
 }
 for(const [name,x,z,tx,tz,pitch] of [
  ['shell',70,-99,61,-111,-.24],['silo',91,-94,81,-107,-.24],
  ['courier',28,111,29.4,107,-.3],['axle',26,107.5,30,107.33,-.31],
  ['treads',-30.4,9,-32.3,14,-.31],['side-rail',7,136,6,133,-.21]
 ])views.push({name,pose:[x,z,tx,tz,pitch],gun:14,action:'',t:0,optic:''})
 return views
}

// Track the feet of structures and their projected shapes separately.
// A witness can also stand on the bridge while checking the road beyond.
export function groundViews(){
 const views=[]
 const add=(name,x,z,tx,tz,pitch,y=0,action='')=>
  views.push({name,pose:[x,z,tx,tz,pitch,y],action,t:0,gun:14,optic:'',settle:5})
 add('drums',-8.5,57,-8,52,-.32)
 add('barrel',13.8,71,12,67,-.36)
 add('timber',2.45,47.75,6,50,-.33)
 add('cast-wall',3.3,63,7,60,-.28)
 add('stack-west',-28,95,-35,88,-.18)
 add('stack-east',39,98,35,91,-.16)
 add('tank-far',-58,-71,-61,-84,-.31)
 add('tank-edge',-26,-77,-34,-85,-.22)
 add('tank-base',-57,-94,-62,-96,-.25)
 add('east-oil',68,-97,59,-111,-.16)
 add('platform',17.8,138,18,132.5,-.17)
 add('clearance',22,132.5,22,141.5,-.26)
 add('overpass',27,134.67,32,145,-.48,5.6)
 add('station',0,154,0,133,-.165)
 add('rail-pier',14,147,11,142,-.23)
 add('cargo',-18,167,-22,159,-.28)
 add('crane',-3,62,-4.5,56.8,-.27)
 add('under-hook',10,-2,5,-5,-.34)
 add('garage',-42,31,-43,26,-.29)
 add('steps',-30.34,14,-31.4,12,-.41)
 add('recovery',-6,196,0,196,-.24,0,'atlas')
 add('parked',-3,34,-2,29,-.24)
 for(const {x,z,d,id} of halls){
  add('entrance-'+id,x,z+d/2+2,x,z,-.39)
  add('apron-'+id,x,z-d/2+3,x,z-d,-.32)
 }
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

// Pair both workshops by local distance. Use the player's normal eye
// offset above each stair and the production hand pose on the ladder.
export function accessViews(){
 const shots=[]
 for(const {ladder:l,flights,h,plant} of roofs){
  const side=l.s===1?'west':'east'
  const show=(name,x,z,tx,tz,pitch,y=0,action='',t=0)=>
   shots.push({name:side+'-'+name,gun:14,pose:[x,z,tx,tz,pitch,y],action,t,optic:''})
  const at=(name,u,d,pitch,y=0)=>show(name,l.x+u*l.s,l.z+d*l.s,l.x,l.z,pitch,y)
  at('crossing',3.35,8,.21)
  at('bracket',1.31,1.94,-.19)
  at('foot',.09,1.96,-.51)
  at('hoop',1.48,-2.2,-.42,h)
  at('crown',.1,-1.62,-.64,h)
  for(const t of [.09,.76,1.68,2.4,3.9,4.9,5.88]){
   show('climb-'+t,l.x,l.z+l.s*.84,l.x,l.z,.16,t,side,t)
  }
  for(const f of flights){
   const k=f.s===l.s?'outer':'inner'
   const look=(name,t,offset,pitch,y,direction=1)=>{
    const p=f.point(t),q=f.point(t+direction*3)
    show(k+'-'+name,p.x+f.s*offset,p.z,q.x,q.z,pitch,y)
   }
   look('threshold',-2.1,-.43,.18,0)
   look('rail',1.25,-.41,.09,.75)
   look('rest',5.9,-.37,.22,3)
   look('descent',12.49,.3,-.79,h,-1)
  }
  for(let i=0;i<plant.length;i++){
   const u=plant[i],s=i?1:-1
   show('grille-'+i,u.x-.66*s,u.z+2.28*s,u.x,u.z,-.45,h)
   show('fan-'+i,u.x-.62*s,u.z+.76*s,u.x,u.z,-1.02,h+u.h)
   show('cabinet-'+i,u.x-2.84*s,u.z+.77*s,u.x,u.z,-.31,h)
  }
 }
 return shots
}

export function hallViews(){
 makeGalleries(halls)
 const frames=[]
 for(const a of halls){
  const {x,z,w,d,id}=a
  const add=(name,pose)=>frames.push({name:'hall'+id+'-'+name,gun:14,action:'',optic:'',pose,t:0})
  for(const s of [-1,1]){
   const side=s>0?'south':'north'
   add(side+'-front',[x-2.5*s,z+s*(d/2+5.6),x,z+s*d/2,.32])
   add(side+'-side',[x+s*(w/2+4.4),z+.87*s,x,z,.17])
   add(side+'-jamb',[x+(.5*a.gap-.39)*s,z+s*(d/2+1.87),x+.5*a.gap*s,z+s*d/2,-.12])
   add(side+'-floor',[x+.76*s,z+s*(d/2-2),x,z,-.06])
   add(side+'-crane',[x-1.16*s,z+s*(d/2-2.25),x,z,.47])
  }
  if(id===2)for(const s of [-1,1]){
   const key=s>0?'south':'north'
   add(key+'-corner',[x+2.56*s,z+s*(d/2+3.65),x+3.25*s,z+s*(d/2-.56),-.302])
   add(key+'-corner-near',[x+1.73*s,z+s*(d/2+1.37),x+3.9*s,z+s*(d/2-.72),-.506])
  }
  if(!galleries[id])continue
  const g=galleries[id]
  const walk=g.landings.at(-1)
  for(const f of g.flights){
   const k=f.s>0?'up':'down',p=f.point(-1.87),q=f.point(5.2),u=f.point(2.32)
   add(k+'-stairs',[p.x,p.z,q.x,q.z,.22])
   add(k+'-flight',[u.x,u.z,q.x,q.z,.36,upperLevel*2.32/6])
   const look=g.point(0,f.s*7.36)
   add(k+'-deck',[look.x,look.z,x,z,-.36,upperLevel])
   add(k+'-walk',[walk.x,walk.z,look.x,look.z,-.09,upperLevel])
  }
 }
 return frames
}

export function fleetViews(){
 const frames=[]
 const add=(name,pose,action='',t=0)=>frames.push({name:'fleet-'+name,gun:13,action,pose,t,optic:''})
 // Use existing vehicle placements and the production local -Z axis.
 for(const [i,b] of makePort().filter(b=>b.type==='car').entries()){
  const pos=(x,z,u,v,p)=>b.w>b.d?[b.x+z,b.z-x,b.x+v,b.z-u,p]:[b.x+x,b.z+z,b.x+u,b.z+v,p]
  add('road'+i,pos(i===6?3.16:-3.16,-4.44,0,-.55,-.099))
  if(![0,2,4,7,8,12].includes(i))continue
  add('lamp'+i,pos(.28,-4.22,0,-2,-.274))
  add('hub'+i,pos(2.55,-2.07,.95,-1.72,-.641))
  add('panel'+i,pos(3.86,.329,0,.32,-.112))
  add('back'+i,pos(-1.68,4.24,0,1.93,-.156))
 }
 for(const action of ['atlas','stranded']){
  for(const [key,x,z,p] of [
   ['angle',-3.65,-6,-.054],['cab',.7,-4.92,-.095],['tail',-1,5.28,-.027],
   ['side',-5.4,.55,-.063],['roof',3.62,3.6,.079],
   ['distant',-19,2.5,.007],['field',34.2,9.1,.007]
  ])add(action+'-'+key,[x,196+z,0,196,p],action)
  for(const s of [-1,1])add(action+'-axle'+(s+1),[s*2.56,193.88,0,196,-.629],action)
 }
 // Six bearings at the two ends of the harbour. Both ranges sit
 // outside the buildings and see the moving aircraft from ground level.
 const flights=[[3.25,.1],[6.5,1.42],[65,-1.52],[30.7,2.48],[96.5,-2.44],[58,-.65]]
 for(const [i,[t,bearing]] of flights.entries()){
  const a=t*.107-.42,x=Math.sin(a)*64,z=-Math.cos(a)*64*1.74+18,y=21+Math.sin(t*.77)*1.7
  for(const d of [14,44])add('hawk'+i+'-'+d,[x+Math.cos(a+bearing)*d,z+Math.sin(a+bearing)*d,x,z,Math.atan2(y-1.62,d)],'flyover',t)
 }
 return frames
}

// Fixed material impacts use a separate shot event. They do not advance
// the round or change inventory, aim, damage, or the simulation clock.
export function impactViews(){
 const boxes=makePort(),frames=[]
 const place=(key,b,at,offset,kind,times=[.018,.084,.48])=>{
  const [dx,dy,dz]=offset,[x,y,z]=at
  const pitch=-Math.atan2(dy,Math.hypot(dx,dz))
  const pose=[x+dx,z+dz,x,z,pitch,y+dy-1.61]
  for(const t of times)frames.push({name:'chip-'+key+'-'+Math.round(t*1000),gun:13,pose,t,
   action:'impact',impact:{at:{x,y,z},index:b?.index,kind},optic:''})
 }
 const tank=boxes.find(b=>b.type==='tank')
 for(const [angle,key] of [[0,'tank'],[Math.PI/24,'joint']]){
  const x=Math.cos(angle),z=Math.sin(angle),rad=tank.w*.5-.27
  place(key,tank,[tank.x+x*rad,4.33,tank.z+z*rad],[x*.48-z*.69,.15,z*.48+x*.69],'metal')
 }
 const drum=boxes.find(b=>b.type==='drum')
 place('drum',drum,[drum.maxX,.76,drum.z+.129],[.796,.22,.21],'metal')
 place('rim',drum,[drum.maxX,.879,drum.z+.245],[.31,.06,.75],'metal')
 const block=boxes.find(b=>b.type==='block')
 place('stone',block,[block.maxX,.89,block.z],[.697,.17,.133],'stone')
 place('edge',block,[block.maxX,.66,block.maxZ-.041],[.51,.04,.351],'stone')
 const slope=boxes.find(b=>b.incline&&b.transverse)
 place('ramp',slope,[slope.x,slope.top-.5*Math.abs(slope.incline),slope.z],[-.48,.81,.44],'metal')
 const crate=boxes.find(b=>b.type==='crate'&&b.area===undefined)
 place('wood',crate,[crate.x+.24,1.261,crate.maxZ],[.13,.249,.786],'timber')
 place('corner',crate,[crate.maxX-.048,1.23,crate.maxZ],[.487,.226,.395],'timber')
 const car=boxes.find(b=>b.type==='car')
 place('steel',car,[car.x,car.h*.45,car.maxZ],[.093,.16,.87],'metal')
 place('dry',null,[0,0,16],[.198,.92,.659],'dirt')
 place('pool',null,[0,0,10],[.198,.92,.659],'dirt')
 place('epoxy',null,[-20,0,44],[.198,.92,.659],'dirt')
 for(const [key,x,z] of [['field',0,16],['hall',-20,44]]){
  place(key,null,[x,1.25,z],[.27,.314,2.371],'fabric',[.016,.047,.114,.209])
 }
 return frames
}

// Shot ages in milliseconds are in the capture names. These are actual
// field lenses, actor sockets, fitted parts and extraction poses.
export function flashViews(){
 const views=[],pose=[-20,54,-20,44,-.032],sun=[-12,189,-12,173,-.066]
 function series(key,gun,place,frames,shot={},pair){
  for(const t of frames)views.push({name:'burn-'+key+'-'+t,pose:place,gun,action:'fire',t:t/1000,shot,pair})
 }
 const full=[0,8,17,25,33,42,50,58,67,84,114,166,221,302,337]
 series('bay',14,pose,full)
 series('deck',0,sun,full,{seed:11})
 series('optic',14,pose,full,{aim:1},[[1,'vmx']])
 series('quiet',0,sun,[0,17,42,84,166],{seed:11},[[2,'pbs']])
 series('hider',14,pose,[0,17,42,84,166],{},[[2,'flash']])
 series('across',14,[-12,187,-12,183,-.047],full,{remote:true})
 series('crossing',14,[-6,174,-6,171,-.065],full,{remote:true})
 for(let seed=1;seed<=6;seed++)series('burst'+seed,14,pose,[17,50],{seed})
 for(const gun of galleryItems)series('port'+gun,gun,pose,[36,93],{seed:gun+2})
 return views
}

export function ashViews(){
 const frames=[]
 function series(key,pose,times,slag){
  for(const t of times)frames.push({name:'ash-'+key+'-'+t,gun:14,pose,action:'settle',t:t*.001,slag})
 }
 const side=[10.35,-4,5.35,-6.65,-.279]
 const phases=[0,44,109,192,238,340,469,603,817,1067,1470,2355,2900]
 series('bay',side,phases,'drop')
 series('heel',[8.3,-4.7,6.94,-5.91,-.263,-1.097],phases,'drop')
 series('rail',[4.49,-.75,5.35,-4.35,-.841,upperLevel],[109,340,1067,2900],'drop')
 for(const [name,x,z] of [['joint',4.5,32],['inside',-20,44],['water',0,10],['yard',-12,172]]){
  series(name,[x+.49,z+3.21,x,z,-.46],[96,389,783,1381,1810,2890],{x,z,y:.5,source:'frag'})
  series(name+'-near',[x+.41,z+1.82,x,z,-.74],[2803],{x,z,y:.5,source:'frag'})
 }
 return frames
}

// Real world depth buffers, with the same shot time in the two asset tiers.
export function smokeViews(){
 const frames=[]
 function sample(key,pose,action='smoke',slag,times=[0,48,132,241,368,573,986,1371,2023,3111],optic=''){
  for(const t of times)frames.push({name:'mist-'+key+'-'+t,gun:14,pose,action,t:t*.001,slag,optic})
 }
 const point={x:-6,z:171,y:.52,source:'frag'}
 sample('blast',[-6,178,-6,171,-.044],'smoke',point)
 sample('sight',[-6,180,-6,171,-.047],'gas',point,[37,154,463,767,1397,2848],'vmx')
 sample('hangar',[-20,51,-20,44,.021],'smoke',{x:-20,y:.5,z:44})
 sample('wall',[-18,48,-12,44,-.023],'smoke',{x:-12.81,y:.6,z:44})
 for(const [name,x,z] of [['nose',-1.2,32],['door',3.31,26.11],['rim',-6.35,23.42]]){
  sample(name,[x,z,-2,26.67,.12],'column',null,[0,63,144,271,352,563,1083,1903])
 }
 sample('atlas',[-6,178,-6,171,.019],'stranded',null,[0,53,160,497,865,1816])
 sample('surface',[0,63,3,30,.045],'column',null,[0,396,1473,6244,9621,13368])
 return frames
}
