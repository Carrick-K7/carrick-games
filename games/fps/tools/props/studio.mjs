// Adapt the owner's approved Blender scenes to the Carrick display rig.
// Read only the output from studio.py. No editor data is served to players.
import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {colours} from './pigment.mjs'
import {Sculpt,rgb} from '../mesh.mjs'
import {append} from './import.mjs'
import {rigs} from '../../dist/rigs.js'
const approved=JSON.parse(readFileSync(new URL('originals.json',import.meta.url)))

const alignment={
 1:[328,24,1.03],3:[-114,20,1.085],6:[-192,32,1],13:[41,21,1.09],
 14:[22,26,1.07],15:[-48,14,1.11],16:[53,38,1.03],17:[19,10,1.15],
 18:[54,19,1.085],19:[317,15,1.05],20:[61,39,1.02]
}
// Keep the shared draw batches. The roughness interval of each original
// finish travels separately, so e.g. bare steel need not shine like paint.
function finish(id,label){
 const key=label.replace(/^[^_]+_/,'')
 if(key.includes('Wood'))return ['walnut',id===3?0xb46c40:id===6?0x976043:0xc38854]
 if(key.includes('Rubber')||key.includes('Butt'))return ['rubber',0x24272b]
 if(key.includes('Lens'))return ['coating',/Front|_F|Objective/.test(key)?0x334759:0x37778b]
 if(key.includes('Mark'))return ['blued',key.includes('Red')?0xd8402c:0xc5c5b6]
 if(key.includes('Fabric'))return ['cloth',0x797653]
 if(key.includes('Webbing'))return ['cloth',0x4d5240]
 if(key.includes('Mag_Smoke')||key==='Mag_Polymer')return ['shellac',0x584c3c]
 if(key.includes('Polymer')){
  const polymer=id===15?0x606447:id===17?0x43484a:id===18?0x4d5351:0x353c40
  return ['shellac',/Stipple|Checker|Black/.test(key)?0x222728:polymer]
 }
 const palette={
  Steel_Bright:0xb9c3c9,Steel_Bare:0x9ca7ae,Steel_Bolt:0x788692,
  Steel_Parkerized:0x52595a,Steel_Worn:0x889192,Steel_Dark:0x414a51,
  Aluminium:0x565e64,Blued:0x3b4856,Blued_Worn:0x647683,
  Anodized:0x4a525b,Anodized_Hard:0x444a50,Anodized_Magazine:0x686f70,
  Anodized_Handguard:0x434952,Phosphate:0x626766,Phosphate_Dark:0x404646,
  Paint_Magazine:0x3b4248,Scope_Anodized:0x32383e,
  BlackOxide:0x262c32,BlackOxide_Matte:0x2b3034,Dark:0x171b21,
  Trigger:0xb59f74,Safety_Pad:0xada382
 }
 return ['blued',palette[key]||(/Black|Matte/.test(key)?0x2b3136:0x434b54)]
}
function response(material,label,reference){
 // Glass needs transmission. A smoked insert can even bake to pure zero.
 // Preserve the lens, rubber, smoke and cloth shaders during this pass.
 if(!['blued','shellac','walnut'].includes(material)||label.endsWith('_Mag_Smoke'))return 0
 const values=reference[label]
 if(values?.length!==3||values.some((x,i)=>!Number.isFinite(x)||x<.08||x>1||i&&x<values[i-1]))
  throw Error('Check Cycles roughness reference for '+label)
 return values.reduce((n,x)=>n*256+Math.round(x*255),0)
}
const surface=([x,y,z])=>[(z+.1*x)*.003,(y+x*.41)*.005]
function sights(g,id){
 const {iron:y,posts:[front,rear],rail,optic:[height,mid]}=rigs[id],hi=g.l===2
 const box=(c,x,h,z,w,d,l,r=.6)=>g.use('blued',c,surface).box(x,h,z,w,d,l,hi?r:0)
 g.joint('irons')
 // Use the same visible front blade at both detail levels. Gentle flares
 // frame the post while leaving the centre and rear notch completely open.
 const pistol=id===3
 const mount=(z,base,span)=>{
  box(0x323b40,0,(base+y-10)/2,z,pistol?8:15,y-10-base,span,1.6)
  box(0x4a5356,0,y-10,z,pistol?11:22,5,span+3,1)
 }
 mount(front,({1:41,3:27,6:37,13:55,14:32,15:18,16:48,17:46,18:54,19:43,20:43})[id],pistol?8:12)
 box(0x242b30,0,y-5,front,pistol?2.6:3.6,8,4)
 box(0xb9b093,0,y-1.54,front,pistol?2.6:3.6,1.6,4.2,.2)
 mount(rear,({1:43,3:30,6:37,13:52,14:51,15:38,16:59,17:54,18:52,19:43,20:77})[id],pistol?12:16)
 for(const sign of [-1,1]){
  box(0x333a40,sign*(pistol?5.4:8),y-4,rear,pistol?4:6,10,8,1.1)
  if(!pistol)box(0x394247,sign*10,y-4,front,3,15,8,1)
  if(hi){
   box(0x9da097,sign*(pistol?5.4:7),y-2,rear+4,1.7,2,1,.2)
   if(!pistol)box(0x697174,sign*11,y-9,rear,2,4,8)
  }
 }
 if(rail){
  g.joint('rail')
  const size=pistol?58:119
  box(0x343b42,0,(height+rail)/2,mid,pistol?20:27,height-rail,size,2)
  if(hi)for(let i=-4;i<=4;i++)box(0x57626a,0,height-1,mid+i*size/10,pistol?23:30,3,size/16)
 }
 // On the bullpups the factory lens group includes the entire bridge.
 // A replacement has its own cheek plates. Leave the magazine channel free.
 if(id===15||id===17){
  const top=id===15?46:69,side=id===15?17:26
  for(const joint of ['rail','irons']){
   g.joint(joint)
   for(const sign of [-1,1]){
    const ends=id===15?[-117,-35]:[-155,-50]
    for(const z of ends){
     box(0x384044,side*sign,(top+10)/2,z,6,top-6,16,1.5)
     if(hi)box(0x697175,(side+3.3)*sign,18,z,2,4.7,5,.9)
    }
    box(0x424b4e,side*sign,top-1,mid,6,8,126,1)
   }
   for(const z of (id===15?[-117,-35]:[-155,-50]))box(0x333a41,0,top,z,side*2+3,7,17,1.5)
   if(joint==='irons'){
    box(0x40474c,0,top+3,mid,25,7,124,1)
    if(id===17)box(0x313d41,0,64,-176,22,12,53,1)
   }
  }
 }
 if(id===15){
  g.joint('mount')
  box(0x404440,0,-17,-207,38,25,73,3)
  box(0x2b3134,0,-28,-207,33,6,68,1.5)
 }
 if(id===16){
  g.joint('extension')
  box(0x3e4447,0,30,64,37,64,21,5)
  for(const h of [17,45])box(0x434d55,0,h,170,17,14,209,4)
  box(0x343b3e,0,12,278,39,90,34,7)
 }
 if(id===17){
  // Smoked magazine housing with a raised feed spine and moulded ribs.
  g.joint('pack')
  box(0x373c39,0,54,-20,43,4,260,1.8)
  for(const s of [-1,1]){
   box(0x575044,s*23,39,-23,3,6,260,1.2)
   if(hi)for(let i=0;i<25;i++)box(i%5?0x74634c:0x4b443a,s*25,39,-143+i*10,2,17,3,.8)
  }
  g.joint('mount')
  box(0x272c2d,0,-62,-163,35,22,84,5)
  box(0x434b50,0,-74,-163,31,6,81,2)
 }
}
export function studio(id,level,legacy){
 const g=new Sculpt('gear'+id+'_'+level,level)
 const [a,l,s]=alignment[id],rig=rigs[id]
 const folder=process.env.FPS_STUDIO||'../../.ci/studio'
 const source=join(folder,id+'-'+level+'.json')
 if(!existsSync(source))throw Error('Missing Blender exterior '+id+'. See tools/props/README.md for the offline extraction step.')
 const mesh=readFileSync(source),rows=JSON.parse(mesh)
 const record=JSON.parse(readFileSync(join(folder,id+'-source.json')))
 const triangles=rows.reduce((n,row)=>n+row[4].length/3,0)
 if(record.project!==approved[id].project||record.sourceHash!==approved[id].sourceHash||
    triangles!==record[level===1?'field':'detail'])throw Error('Mismatched original '+id+' LOD '+level)
 const reference=JSON.parse(readFileSync(join(folder,id+'-roughness.json')))
 const paint=colours(id,level,rows,folder,record.sourceHash,mesh)
 for(let [name,j,label,V,I] of rows){
  // Cosmetic markings on the removable QBU optic travel with its housing.
  if(id===16&&name.startsWith('Foregrip_'))j='body'
  if(id===19&&/^Mark_/.test(name))j='factoryLens'
  if(id===20&&/^Carry/.test(name))j='carry'
  const [m,tint]=finish(id,label),c=rgb(tint)
  // These native groups are detached and reused as optional accessories.
  // Leave those and the optical assembly on their own material path.
  const band=['drum','support','footL','footR','factoryLens'].includes(j)?0:response(m,label,reference)
  const tone=paint(label,m,j,c,V)
  const project=i=>{
   const b=i*6,x=-V[b+1]*s*.001,z=(a-V[b]*.001)*s
   let y=l+V[b+2]*s*.001
   // Preserve the original bases. Calibrated open blades above them survive
   // both decimation and a low-DPI field render without a painted HUD dot.
   if(j==='irons')y=Math.min(y,rig.iron-10)
   if(id===17&&name==='Receiver_Upper'&&y>61)y=61+(y-61)*.26
   const uv=level===2?surface([x,y,z]):[0,0]
   return [x,y,z,-V[b+4]/127,V[b+5]/127,-V[b+3]/127,...uv,...tone(i)]
  }
  // The AUG's integral front handle shares a surface with the stock.
  // Separate its visible triangles so replacement grips never overlap it.
  if(id===15&&name==='Stock'){
   const fixed=[],handle=[]
   for(let t=0;t<I.length;t+=3){
    const tri=I.slice(t,t+3)
    const exposed=tri.some(i=>V[i*6]>108000&&V[i*6+2]<-38200)
    if(exposed)handle.push(...tri)
    else fixed.push(...tri)
   }
   append(g,'handstop',m,handle,project,band)
   I=fixed
  }
  append(g,j,m,I,project,band)
 }
 for(const [key,p] of g.parts)if(!p.idx.length)g.parts.delete(key)
 if(id===1)for(const [key,p] of legacy().parts)if(p.j==='pack')g.parts.set(key,p)
 sights(g,id)
 return g
}
export const supplied=id=>!!alignment[id]
