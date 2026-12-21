// A serializable choice per gun. Each bit identifies a socket, never a
// particular inventory slot. Model names refer to our own display meshes.
import {kits} from './world.js?v=2.15.0'
import {galleryItems} from './loadout.js?v=2.15.0'
const parts={
 vmx:['VMX 无框','VMX 无框反射瞄具','1× 开放视野 · 精细红点 · 开镜速度 +20%'],
 compact:['SLx 3×','Primary Arms SLx 3× 微型棱镜','3× 马蹄形分划 · 开镜速度 −2%'],
 enclosed:['509T','Holosun HE509T-GR X2 封闭式绿点镜','1× 绿色环点 · 开镜速度 +18%'],
 micro:['Micro T-2','Aimpoint Micro T-2 红点镜','1× 红点 · 开镜速度 +22%'],
 holo:['EXPS3','EOTech EXPS3 全息镜','1× 环点分划 · 开镜速度 +18%'],
 reflex:['RMR','Trijicon RMR Type 2 微型红点镜','1× 红点 · 开镜速度 +25%'],
 prism:['ACOG 4×','Trijicon ACOG TA31 棱镜','4× 红色尖角分划 · 开镜速度 −8%'],
 precision:['Mark 4','Leupold Mark 4 LR/T 瞄准镜','6× 密位分划 · 开镜速度 −9%'],
 variable:['ATACR','Nightforce ATACR 瞄准镜','8× 照明分划 · 开镜速度 −12%'],
 can:['消音器','快拆式步枪消音器','枪声、焰光减弱 · 开镜速度 −5%'],
 pbs:['PBS-1','PBS-1 消音器','枪声、焰光减弱 · 开镜速度 −5%'],
 shortCan:['Ti-RANT','Ti-RANT 9 消音器','枪声、焰光减弱 · 开镜速度 −5%'],
 brake:['制退器','双室制退器','后坐力 −18% · 开镜速度 −3%'],
 comp:['补偿器','开槽补偿器','后坐力 −15% · 开镜速度 −2%'],
 flash:['消焰器','三叉消焰器','枪口焰光 −85% · 后坐力 −6%'],
 grip:['斜握把','Magpul AFG 斜角前握把','移动散布增量 −45% · 后坐力 −9%'],
 pod:['两脚架','Harris 折叠两脚架','静止卧姿自动展开 · 后坐力 −40% · 散布 −35%'],
 wrap:['握把套','Hogue 橡胶握把套','后坐力 −12% · 开镜速度 +6%'],
 beam:['PEQ-15','AN/PEQ-15 激光指示器','腰射散布 −25% · L 键开关'],
 miniBeam:['TLR-8','Streamlight TLR-8 激光模块','腰射散布 −25% · L 键开关'],
 extended:['扩容弹匣','加长弹匣','换弹时间 +8%'],
 drum:['弹鼓','71 发弹鼓','换弹时间 +8%'],
 belt:['弹链箱','100 发弹链箱','换弹时间 +8%'],
 loops:['弹托','枪托弹药环','换弹时间 −18%'],
 pouch:['弹夹袋','枪托弹夹袋','换弹时间 −18%'],
 chargerCase:['桥夹袋','皮革备用桥夹袋','换弹时间 −18%'],
 pull:['快拔套','橡胶快拔套','换弹时间 −18%'],
 pad:['缓冲垫','橡胶枪托缓冲垫','后坐力 −12% · 开镜速度 −3%']
}
const opticModes={
 vmx:['vmx',1,1.2],
 compact:['horse',3,.98],enclosed:['green',1,1.18],
 micro:['dot',1,1.22],holo:['ring',1,1.18],reflex:['dot',1,1.25],
 prism:['chevron',4,.92],precision:['mil',6,.91],variable:['grid',8,.88]
}
const capacities={0:45,1:71,7:100,8:45,9:10,13:42}
const rows={
 0:['micro','pbs','grip','beam','extended','pad'],
 1:['holo','comp','grip','beam','drum','pad'],
 2:['variable','can','pod','beam','pull','pad'],
 3:['reflex','shortCan','wrap','miniBeam','chargerCase'],
 5:['precision','brake','pod','beam','loops','pad'],
 6:['prism','brake','pod','beam','pouch','pad'],
 7:['holo','flash','pod','beam','belt','pad'],
 8:['micro','shortCan','grip','beam','extended','pad'],
 9:['reflex','comp','wrap','miniBeam','extended'],
 13:['holo','can','grip','beam','extended','pad']
}
const slotNames=['瞄具','枪口','下挂','激光','供弹','枪托']
export const sockets=Object.fromEntries(galleryItems.map(id=>[id,rows[id].map((key,i)=>{
 const [short,name,desc]=parts[key]
 const slot=key==='wrap'?'握把':slotNames[i]
 const effect=(i===4&&capacities[id]?kits[id].mag+' → '+capacities[id]+' 发 · ':'')+desc
 return {key,slot,short,name,effect,bit:1<<i}
})]))
export const fullMask=id=>Object.hasOwn(sockets,id)?(1<<sockets[id].length)-1:0
// The original six bits and the original scope defaults are save/replay compatible.
// Bits 6 and 7 select the fitted optic when bit 0 is set. Without bit 0,
// code 128 still means the bare iron sight on a bolt-action rifle.
const alternate={0:'prism',1:'compact',2:'prism',3:'enclosed',5:'compact',6:'micro',7:'prism',8:'compact',9:'enclosed',13:'compact'}
const ironNames=['表尺缺口与护翼准星','翻转照门与环形护圈','备用觇孔与护翼准星','缺口照门与片状准星','','弧形表尺与环形护圈','后觇孔与双护翼准星','折叠照门与护翼准星','缺口照门与环形护圈','三点式照门与准星',null,null,null,'折叠觇孔与护翼准星']
const choices=Object.fromEntries(galleryItems.map(id=>{
 const k=kits[id]
 const modes=[{key:'iron',code:k.bolt?128:0,short:'机瞄',name:ironNames[id],effect:k.bolt?'拆下镜组 · 开镜速度 +20%':'机械瞄具'}]
 if(k.bolt)modes.push({key:'factory',code:0,short:'原配 '+k.zoom+'×',name:k.name+' 原配镜',effect:k.zoom+'× 光学瞄准镜'})
 for(const [key,code] of [[rows[id][0],1],[alternate[id],65],['vmx',129]]){
  const [short,name,effect]=parts[key],zoom=opticModes[key][1]
  modes.push({key,code,name,effect,bit:1,slot:'瞄具',short:short.includes('×')?short:short+' '+zoom+'×'})
 }
 return [id,modes]
}))
export const opticChoices=id=>choices[id]||[]
export const sightCode=mask=>mask&193
export const withSight=(id,mask,code)=>(mask&fullMask(id)&~1)|code
export const validMask=(id,v)=>Number.isInteger(v)&&v>=0&&v<=255&&fullMask(id)>0&&
 !(v&~(fullMask(id)|192))&&choices[id].some(p=>p.code===sightCode(v))
export function readMods(src,strict=false){
 const result={}
 if(src===undefined)return result
 if(!src||typeof src!=='object'||Array.isArray(src)){
  if(strict)throw Error('Invalid attachment data')
  return result
 }
 for(const [key,value] of Object.entries(src)){
  if(!validMask(key,value)){
   if(strict)throw Error('Invalid attachment selection')
   continue
  }
  if(value)result[key]=value
 }
 return result
}
const optic=(id,mask)=>choices[id].find(p=>p.code===sightCode(mask))
export const installed=(id,mask)=>(sockets[id]||[]).filter(p=>mask&p.bit).map(p=>p.bit===1?optic(id,mask):p)
export function customize(id,mask=0){
 const base=kits[id]
 if(!mask||!validMask(id,mask))return base
 const gun={...base,mask,stats:[...base.stats],handling:1,flashScale:1}
 if(mask&1){
  const [reticle,zoom,speed]=opticModes[optic(id,mask).key]
  Object.assign(gun,{reticle,zoom,scope:zoom>1,handling:speed})
 }
 if(sightCode(mask)===128)Object.assign(gun,{scope:false,zoom:id===2?1.78:1.85,handling:1.2})
 if(mask&2){
  switch(rows[id][1]){
   case 'brake':gun.kick*=.82;gun.handling*=.97;break
   case 'comp':gun.kick*=.85;gun.handling*=.98;break
   case 'flash':gun.kick*=.94;gun.flashScale=.15;break
   default:gun.suppressed=true;gun.flashScale=.035;gun.handling*=.95
  }
 }
 if(mask&4){
  switch(rows[id][2]){
   case 'grip':gun.movePenalty=.55;gun.kick*=.91;break
   case 'wrap':gun.kick*=.88;gun.handling*=1.06;break
   case 'pod':gun.bipod=true;break
  }
 }
 if(mask&8)gun.laser=true
 if(mask&16){
  if(capacities[id]){gun.mag=capacities[id];gun.reload*=1.08}
  else gun.reload*=.82
 }
 if(mask&32){gun.kick*=.88;gun.handling*=.97}
 // The existing rating is a composite. Keep damage and cycling unaffected.
 const steady=(1-gun.kick/base.kick)*.38+(gun.movePenalty?.05:0)+(gun.laser?.08:0)
 gun.stats[2]=Math.min(100,Math.round(base.stats[2]+(100-base.stats[2])*steady*2))
 return gun
}
export function support(r){
 if(!r.gun.bipod||r.p.moving>.28||r.p.hp<=0||r.swap||r.reload||r.throwTime||Math.abs(r.p.vy)>.08)return 0
 return Math.min(1,Math.max(0,((r.p.prone||0)-.5)*2))
}
export function dispersion(r){
 const a=r.p,g=r.gun
 return g.spread*(1-r.ads*(g.bolt?.994:.965))*(1+a.moving*.106*(g.movePenalty??1)+r.recoil*1.6)*
   (1-a.duck*.28)*(1-a.prone*.28)*(1+.55*a.slideMix)*(1-.35*support(r))*(r.laserOn?1-.25*(1-r.ads):1)
}
export function sightName(g){
 if(g.reticle==='vmx')return 'VMX 1×'
 if(g.reticle==='green')return '绿点'
 if(g.reticle==='dot')return '红点'
 if(g.reticle==='ring')return '全息'
 return g.scope?g.zoom+'×':'机瞄'
}
