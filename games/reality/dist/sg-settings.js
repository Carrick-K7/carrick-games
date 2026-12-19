import {drawSGVehicle} from './sg-fleet.js'
import {rearPass,view} from './render.js'
import {personalCars} from './sg-cars.js'
import {preferences} from './sg-map.js'

const $=id=>document.getElementById(id)
const taxi={id:'taxi',name:'Toyota Prius',category:'出租车',edition:'XW50 · 蓝色出租车',dim:[4540,1760,1470,2700],W:.88,L:2.27,H:1.47}
const options=[taxi,...personalCars]
export function setupSettings({active,hire,choose,onFoot}){
 const tabs=[...$('prefTabs').querySelectorAll('button')],canvas=$('showroom')
 const angles=[...$('angles').children]
 let selected=taxi,angle=2.46,pointer,scheduled=false
 const buttons=options.map((p,i)=>{
  const b=i?document.createElement('button'):$('taxi')
  b.dataset.car=p.id
  b.innerHTML='<span><small>'+p.category+'</small><span class="long">'+p.name+'</span><span class="short">'+['出租车','E 200','911','Jazz'][i]+'</span></span><kbd>'+(i+1)+'</kbd>'
  b.setAttribute('aria-label',p.category+' · '+p.name)
  b.onclick=()=>preview(p)
  if(i)$('modelList').insertBefore(b,$('buschoose'))
  return b
 })
 function schedule(){
  if(scheduled)return
  scheduled=true
  requestAnimationFrame(()=>{
   scheduled=false
   if(!$('panel').open||$('prefs').hidden||$('garage').hidden||canvas.clientHeight===0)return
   const aspect=canvas.clientWidth/canvas.clientHeight
   const w=Math.min(view.width,view.height*aspect,canvas.clientWidth*(window.devicePixelRatio||1)*1.6,1440)
   canvas.width=Math.round(w);canvas.height=Math.round(w/aspect)
   const p=selected,s=Math.sin(angle),c=Math.cos(angle)
   // Fit the car between the heading and angle controls at all aspect ratios.
   const span=Math.abs(s)*p.L+Math.abs(c)*p.W,depth=Math.abs(c)*p.L+Math.abs(s)*p.W
   const fov=.43,tan=Math.tan(fov/2),y=p.H+.39
   const d=Math.max(span/(tan*aspect*.87)+depth*.56,(p.H+.23)/(tan*1.19)+depth*.76)
   const offset=($('modelLabel').offsetHeight-$('angles').offsetHeight-10)/canvas.clientHeight
   const tilt=(Math.atan2(y,d-depth*.86)+Math.atan2(y-p.H,d+depth*.58))*.5-offset*tan
   rearPass([-s*d,y,c*d,angle,tilt,0,fov,0],canvas,()=>{
    drawSGVehicle({spec:p.id,x:0,z:0,h:0,v:0,travel:0,steer:0,studio:true})
   },false,true)
   const g=canvas.getContext('2d')
   g.globalCompositeOperation='destination-over'
   // Project each contact patch with the same perspective as the body.
   const ct=Math.cos(tilt),st=Math.sin(tilt)
   function shadow(x,z,w,h,alpha){
    const f=d+x*s-z*c,unit=canvas.height/(2*tan*(f*ct+y*st))
    g.save()
    g.translate(canvas.width/2+(x*c+z*s)*unit,canvas.height/2+(y*ct-f*st)*unit)
    g.scale(w*unit,h*unit)
    const shade=g.createRadialGradient(0,0,0,0,0,1)
    shade.addColorStop(0,'#071725');shade.addColorStop(.5,'#162734ad');shade.addColorStop(1,'#13223000')
    g.globalAlpha=alpha;g.fillStyle=shade;g.fillRect(-1,-1,2,2)
    g.restore()
   }
   for(let j=-3;j<=3;j++)shadow(0,j*p.L*.229,p.W*1.72,.39,.34)
   for(const a of p.axles||[{track:.76,z:-1.36},{track:.76,z:1.34}]){
    for(const side of [-1,1])shadow(side*a.track,a.z,.46,.103,.94)
   }
  })
 }
 function preview(p){
  selected=p
  const current=active()
  buttons.forEach((b,i)=>{
   b.setAttribute('aria-pressed',String(options[i]===p))
   b.classList.toggle('current',options[i].id===current.spec)
  })
  $('buschoose').classList.toggle('current',current.spec==='bus')
  $('modelTitle').textContent=p.name
  $('modelNote').textContent=p.category+'  ·  '+p.edition+'  ·  右舵'
  $('dimensions').replaceChildren(...p.dim.map((v,i)=>{
   const block=document.createElement('div')
   block.innerHTML='<dt>'+['车长','车宽','车高','轴距'][i]+'</dt><dd>'+v+' <small>mm</small></dd>'
   return block
  }))
  $('fareNotice').hidden=!hire()
  $('chooseCar').disabled=!!hire()&&p.id!==current.spec
  $('chooseCar').textContent=p.id===current.spec&&!onFoot()?'返回游戏':'驾驶这辆车'
  canvas.setAttribute('aria-label',p.name+' · 拖动或按左右键旋转')
  schedule()
 }
 function release(){
  if(pointer&&canvas.hasPointerCapture(pointer.id))canvas.releasePointerCapture(pointer.id)
  pointer=null
 }
 function tab(index){
  release()
  tabs.forEach((b,i)=>{
   b.setAttribute('aria-selected',String(i===index));b.tabIndex=i===index?0:-1
   $(b.getAttribute('aria-controls')).hidden=i!==index
  })
  $('prefPages').scrollTop=0
  if(!index)preview(selected)
 }
 for(const [i,b] of tabs.entries()){
  b.onclick=()=>tab(i)
  b.onkeydown=e=>{
   const n={ArrowLeft:(i+tabs.length-1)%tabs.length,ArrowRight:(i+1)%tabs.length,Home:0,End:tabs.length-1}[e.key]
   if(n==null)return
   e.preventDefault();tab(n);tabs[n].focus()
  }
 }
 function turn(a){
  angle=a
  for(const b of angles)b.setAttribute('aria-pressed',String(angle===+b.dataset.angle))
  schedule()
 }
 for(const b of angles)b.onclick=()=>turn(+b.dataset.angle)
 canvas.onpointerdown=e=>{
  if(e.button||pointer)return
  canvas.setPointerCapture(e.pointerId);pointer={id:e.pointerId,x:e.clientX,angle}
 }
 canvas.onpointermove=e=>{if(e.pointerId===pointer?.id)turn(pointer.angle+(e.clientX-pointer.x)*.011)}
 canvas.onpointercancel=canvas.onpointerup=canvas.onlostpointercapture=release
 canvas.onkeydown=e=>{
  if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();turn(angle+(e.key==='ArrowLeft'?-.19:.19))}
 }
 window.addEventListener('blur',release)
 window.addEventListener('resize',schedule)
 $('panel').addEventListener('close',release)
 $('chooseCar').onclick=()=>{
  if(selected.id===active().spec&&!onFoot())$('panel').close()
  else choose(selected.id)
 }
 return ()=>{
  selected=options.find(p=>p.id===active().spec)||personalCars[0]
  preferences();turn(2.46);tab(0);tabs[0].focus()
 }
}
