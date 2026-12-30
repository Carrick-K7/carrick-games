// A serializable choice per gun. Each bit identifies a socket, never a
// particular inventory slot. Model names refer to our own display meshes.
import {kits} from './world.js?v=2.22.46'
import {galleryItems} from './loadout.js?v=2.22.46'
const parts={
 vmx:['VMX 无框','VMX 无框反射瞄具','1× 开放视野 · 精细红点'],
 compact:['SLx 3×','Primary Arms SLx 3× 微型棱镜','3× 马蹄形分划'],
 enclosed:['509T','Holosun HE509T-GR X2 封闭式绿点镜','1× 绿色环点'],
 micro:['Micro T-2','Aimpoint Micro T-2 红点镜','1× 红点'],
 holo:['EXPS3','EOTech EXPS3 全息镜','1× 环点分划'],
 reflex:['RMR','Trijicon RMR Type 2 微型红点镜','1× 红点'],
 prism:['ACOG 4×','Trijicon ACOG TA31 棱镜','4× 红色尖角分划'],
 precision:['Mark 4','Leupold Mark 4 LR/T 瞄准镜','6× 密位分划'],
 variable:['ATACR','Nightforce ATACR 瞄准镜','8× 照明分划'],
 can:['消音器','快拆式步枪消音器','枪声、焰光减弱 · 开镜速度 −5%'],
 pbs:['PBS-1','PBS-1 消音器','枪声、焰光减弱 · 开镜速度 −5%'],
 shortCan:['Ti-RANT','Ti-RANT 9 消音器','枪声、焰光减弱 · 开镜速度 −5%'],
 brake:['制退器','双室制退器','后坐力 −18% · 开镜速度 −3%'],
 comp:['补偿器','开槽补偿器','后坐力 −15% · 开镜速度 −2%'],
 flash:['消焰器','三叉消焰器','枪口焰光 −85% · 后坐力 −6%'],
 vertical:['垂直握把','Magpul RVG 垂直握把','后坐力 −16% · 开镜速度 −4%'],
 tape:['防滑带','TALON 防滑握把贴','移动散布增量 −30% · 开镜速度 +10%'],
 grip:['斜握把','Magpul AFG 斜角前握把','移动散布增量 −45% · 后坐力 −9%'],
 pod:['两脚架','Harris 折叠两脚架','静止卧姿自动展开 · 后坐力 −40% · 散布 −35%'],
 wrap:['握把套','Hogue 橡胶握把套','后坐力 −12% · 开镜速度 +6%'],
 beam:['PEQ-15','AN/PEQ-15 激光指示器','腰射散布 −25% · L 键开关'],
 miniBeam:['TLR-8','Streamlight TLR-8 激光模块','腰射散布 −19% · 开镜速度 +4% · L 键开关'],
 greenBeam:['DBAL-A3','DBAL-A3 激光指示器','腰射散布 −32% · 开镜速度 −4% · L 键开关'],
 extended:['扩容弹匣','加长弹匣','换弹时间 +8%'],
 drum:['弹鼓','71 发弹鼓','换弹时间 +8%'],
 belt:['弹链箱','扩容弹链箱','换弹时间 +8%'],
 loops:['弹托','枪托弹药环','换弹时间 −18%'],
 pouch:['弹夹袋','枪托弹夹袋','换弹时间 −18%'],
 chargerCase:['桥夹袋','皮革备用桥夹袋','换弹时间 −18%'],
 pull:['快拔套','橡胶快拔套','换弹时间 −18%'],
 ranger:['快拔底板','Magpul Ranger 快拔底板','换弹时间 −12% · 开镜速度 +6%'],
 cheek:['贴腮垫','可调式贴腮垫','开镜速度 +6% · 后坐力 −4%'],
 pad:['缓冲垫','橡胶枪托缓冲垫','后坐力 −12% · 开镜速度 −3%']
}
const opticModes={
 vmx:['vmx',1,1.2],
 compact:['horse',3,.98],enclosed:['green',1,1.18],
 micro:['dot',1,1.22],holo:['ring',1,1.18],reflex:['dot',1,1.25],
 prism:['chevron',4,.92],precision:['mil',6,.91],variable:['grid',8,.88]
}
const capacities={0:45,1:71,7:100,8:45,9:10,13:42,14:45,15:42,16:40,18:25,19:15,20:150}
// The first option on every socket keeps the historical per-weapon fit.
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
 13:['holo','can','grip','beam','extended','pad'],
 14:['holo','can','grip','beam','extended','pad'],
 15:['micro','flash','grip','beam','extended','pad'],
 16:['micro','shortCan','grip','miniBeam','extended','pad'],
 17:['holo','shortCan','grip','miniBeam','pull','pad'],
 18:['precision','brake','pod','beam','extended','pad'],
 19:['prism','brake','pod','beam','extended','pad'],
 20:['prism','flash','pod','beam','belt','pad']
}
const slotNames=['瞄具','枪口','下挂','激光','供弹','枪托']
// Codes 0/128 distinguish the factory optic from the bare sights.
// The original three fitted optics keep their codes 1, 65 and 129.
const alternate={0:'prism',1:'compact',2:'prism',3:'enclosed',5:'compact',6:'micro',7:'prism',8:'compact',9:'enclosed',13:'compact',14:'prism',15:'compact',16:'compact',17:'compact',18:'prism',19:'precision',20:'holo'}
const fourth={0:'holo',1:'micro',2:'micro',3:'micro',5:'micro',6:'holo',7:'micro',8:'holo',9:'micro',13:'micro',14:'micro',15:'holo',16:'holo',17:'micro',18:'micro',19:'micro',20:'micro'}
const ironNames=['表尺缺口与护翼准星','翻转照门与环形护圈','备用觇孔与护翼准星','缺口照门与片状准星','','弧形表尺与环形护圈','后觇孔与双护翼准星','折叠照门与护翼准星','缺口照门与环形护圈','三点式照门与准星',null,null,null,'折叠觇孔与护翼准星','折叠照门与护翼准星','备用缺口照门','旋转照门与护圈准星','备用机械瞄具','折叠觇孔与护翼准星','备用缺口照门','折叠表尺与护翼准星']
export const aimRate=g=>(g.bolt?25:g.scope?28:33)*(g.handling??1)
function rateDescription(k,scope,handling){
 const delta=Math.round(100*(aimRate({scope,handling,bolt:k.bolt})/aimRate(k)-1))
 return ' · 开镜速度 '+(delta<0?'−':'+')+Math.abs(delta)+'%'
}
const choices=Object.fromEntries(galleryItems.map(id=>{
 const k=kits[id],factory=k.factory
 const modes=[{key:'iron',code:factory?128:0,short:'机瞄',name:ironNames[id],effect:factory?'拆下镜组'+rateDescription(k,false,1.2):'机械瞄具'}]
 if(factory)modes.push({key:'factory',code:0,short:'原配 '+k.zoom+'×',name:k.name+' 原配镜',effect:k.zoom+'× 光学瞄准镜'})
 for(const [key,code] of [[rows[id][0],1],[alternate[id],65],['vmx',129],[fourth[id],193]]){
  const [short,name,detail]=parts[key],[,zoom,speed]=opticModes[key]
  const effect=detail+rateDescription(k,zoom>1,speed)
  modes.push({key,code,name,effect,bit:1,slot:'瞄具',short:short.includes('×')?short:short+' '+zoom+'×'})
 }
 return [id,modes]
}))
export const opticChoices=id=>choices[id]||[]
export const sightCode=mask=>mask&193

// Two bits per non-optic socket hold the zero-based index into its variants.
// A socket without a part has an index of zero. This makes old masks a strict
// subset of the current format without translating saves, profiles or tapes.
const shifts={2:8,4:10,8:12,16:14,32:16}
const feedAlternates={2:'ranger',3:'pouch',5:'pouch',6:'loops',17:'ranger'}
const expanded=key=>key==='extended'||key==='drum'||key==='belt'
function options(id,i,first){
 if(i===0)return choices[id].filter(p=>p.bit)
 const pistol=rows[id][2]==='wrap'
 const compact=pistol||[1,8,16,17].includes(id)
 const alternatives=[
  null,
  [id===0?'pbs':compact?'shortCan':'can',compact?'comp':'brake','flash'],
  pistol?['wrap','tape']:['grip','vertical','pod'],
  pistol?['miniBeam','greenBeam']:['beam','miniBeam','greenBeam'],
  [feedAlternates[id]||'pull'],
  ['cheek']
 ]
 const slot=pistol&&i===2?'握把':slotNames[i]
 return [...new Set([first,...alternatives[i]])].map((key,index)=>{
  let [short,name,effect]=parts[key]
  if(key==='pod'&&id>=18)name='原配折叠两脚架'
  if(key==='pouch'&&id===3)name='帆布备用桥夹袋'
  if(i===5&&id===16)name='附加枪托 · '+name
  if(expanded(key)){
   effect=kits[id].mag+' → '+capacities[id]+' 发 · '+effect
   if(key==='belt')name=capacities[id]+' 发弹链箱'
  }
  if(i===4&&index&&[3,5,6].includes(id))effect='换弹时间 −10% · 开镜速度 +4%'
  return {key,slot,short,name,effect,bit:1<<i,index}
 })
}
const optionsByGun=Object.fromEntries(galleryItems.map(id=>[id,rows[id].map((key,i)=>options(id,i,key))]))
export const sockets=Object.fromEntries(galleryItems.map(id=>[id,optionsByGun[id].map(list=>list[0])]))
export const fullMask=id=>Object.hasOwn(sockets,id)?(1<<sockets[id].length)-1:0
export const variantsFor=(id,bit)=>bit===1?opticChoices(id):optionsByGun[id]?.[Math.log2(bit)]||[]
export const withSight=(id,mask,code)=>(mask&~193)|code
const slotIndex=(v,bit)=>(v>>shifts[bit])&3
export function pickAttachment(id,mask,bit,key){
 const p=variantsFor(id,bit).find(p=>p.key===key)
 if(!p&&key!=null)throw Error('Unknown attachment')
 if(bit===1)return withSight(id,mask,p?.code??0)
 if(!Object.hasOwn(shifts,bit))throw Error('Unknown socket')
 const shift=shifts[bit]
 const clear=mask&~(bit|(3<<shift))
 return p?clear|bit|(p.index<<shift):clear
}
export function validMask(id,v){
 if(!Number.isInteger(v)||v<0||v>0x3ffff||!fullMask(id))return false
 if((v&63)&~fullMask(id)||!choices[id].some(p=>p.code===sightCode(v)))return false
 for(let bit=2;bit<=32;bit<<=1){
  const index=slotIndex(v,bit)
  if(index&&(!(v&bit)||index>=variantsFor(id,bit).length))return false
 }
 return true
}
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
const variant=(id,mask,bit)=>bit===1?choices[id].find(p=>p.code===sightCode(mask)):variantsFor(id,bit)[slotIndex(mask,bit)]
export const installed=(id,mask)=>(sockets[id]||[]).filter(p=>mask&p.bit).map(p=>variant(id,mask,p.bit))
const lasers={beam:['#73ff54',.25,1],miniBeam:['#ff503e',.19,1.04],greenBeam:['#59ffd3',.32,.96]}
export function customize(id,mask=0){
 const base=kits[id]
 if(!mask||!validMask(id,mask))return base
 const gun={...base,mask,stats:[...base.stats],handling:1,flashScale:1}
 if(mask&1){
  const [reticle,zoom,speed]=opticModes[variant(id,mask,1).key]
  Object.assign(gun,{reticle,zoom,scope:zoom>1,handling:speed})
 }
 if(sightCode(mask)===128){
  delete gun.reticle
  Object.assign(gun,{scope:false,zoom:id===2?1.78:id===5?1.85:1.45,handling:1.2})
 }
 if(mask&2){
  switch(variant(id,mask,2).key){
   case 'brake':gun.kick*=.82;gun.handling*=.97;break
   case 'comp':gun.kick*=.85;gun.handling*=.98;break
   case 'flash':gun.kick*=.94;gun.flashScale=.15;break
   default:gun.suppressed=true;gun.flashScale=.035;gun.handling*=.95
  }
 }
 if(mask&4){
  switch(variant(id,mask,4).key){
   case 'grip':gun.movePenalty=.55;gun.kick*=.91;break
   case 'wrap':gun.kick*=.88;gun.handling*=1.06;break
   case 'pod':gun.bipod=true;break
   case 'vertical':gun.kick*=.84;gun.handling*=.96;break
   case 'tape':gun.movePenalty=.7;gun.handling*=1.1;break
  }
 }
 if(mask&8){
  const [color,spread,speed]=lasers[variant(id,mask,8).key]
  gun.laser=true;gun.laserColor=color;gun.laserSpread=spread;gun.handling*=speed
 }
 if(mask&16){
  const {key,index}=variant(id,mask,16)
  if(expanded(key)){gun.mag=capacities[id];gun.reload*=1.08}
  else if(key==='ranger'){gun.reload*=.88;gun.handling*=1.06}
  else if(index&&[3,5,6].includes(id)){gun.reload*=.90;gun.handling*=1.04}
  else gun.reload*=.82
 }
 if(mask&32){
  if(variant(id,mask,32).key==='pad'){gun.kick*=.88;gun.handling*=.97}
  else{gun.kick*=.96;gun.handling*=1.06}
 }
 // Accuracy is a composite rating. Damage and fire rate never change.
 const steady=(1-gun.kick/base.kick)*.38+(1-(gun.movePenalty??1))*.11+(gun.laserSpread||0)*.32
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
   (1-a.duck*.28)*(1-a.prone*.28)*(1+.55*a.slideMix)*(1-.35*support(r))*(r.laserOn?1-(g.laserSpread??.25)*(1-r.ads):1)
}
export function sightName(g){
 if(g.reticle==='vmx')return 'VMX 1×'
 if(g.reticle==='green')return '绿点'
 if(g.reticle==='dot')return '红点'
 if(g.reticle==='ring')return '全息'
 return g.scope?g.zoom+'×':'机瞄'
}
