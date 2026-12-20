// Nanyang Drive. Outlines, storeys and covered stair alignments are from
// OpenStreetMap. The modules, glazing, colour and stair rises are estimates.
import {cell} from './sg-net.js'
import {local,wall,plane,box,face,pole,WHITE,PI} from './geo.js'
import {surface,materials,LIT} from './render.js'
import {rect,txt,mats} from './paint.js'
const {ceil,hypot,atan2,round}=Math
const stone=0xeee6d3,warm=0xb46448,dark=0x324552,frame=0xb8c4bc,teal=0x226c73,bronze=0xae7754
export const faculties=[
 [436,49967705,'North Spine',5],[4216,115591686,'Lee Wee Nam Library',5],
 [79440,500032226,'N1.1',4],[448,49967975,'Civil & Environmental Engineering',6]
]
const plans=new WeakMap()
let panes
function glass(night){
 return surface(384,256,g=>{
  const sky=g.createLinearGradient(0,0,0,256)
  sky.addColorStop(0,night?'#142536':'#2e4956')
  sky.addColorStop(.74,night?'#374a50':'#759999')
  sky.addColorStop(1,night?'#141f28':'#43656b')
  rect(g,sky,0,0,384,256)
  for(let j=0;j<6;j++){
   const u=j*64
   if(night&&j!==2&&j!==3)rect(g,'#f4c680',u,27,64,190)
   rect(g,'#22334266',u,26,64,35*(j+1)%137)
   for(let i=0;i<19;i++)rect(g,night?'#a8b3a42b':'#edf9f119',u,30+i*6,64,1.2)
   rect(g,'#253236',u,0,5,256)
   rect(g,'#a2aeab',u+5,0,1.5,256)
   rect(g,'#1a292f',u,192,64,5)
   if(j%3===1)rect(g,night?'#fffbd4':'#c2d7d5',u+10,35,40,3)
  }
  rect(g,'#22343f',0,0,384,24)
  rect(g,'#213135',0,218,384,38)
 },night?2:8)
}
export function prepareFaculties(db){
 panes=glass(false);materials[panes].night=glass(true)
 for(const [id,,name,floors] of faculties){
  const sign=surface(768,96,g=>{
   rect(g,'#163146',0,0,768,96);rect(g,'#b52545',0,0,14,96)
   txt(g,name,390,47,name==='N1.1'?74:55,'#fff',715,700)
  },2)
  plans.set(db.blocks[id],{id,sign,floors})
 }
}
export const faculty=b=>plans.get(b)
function facade(width,H,floors,library,near){
 const h=H/floors,n=Math.max(1,round(width/(library?4.55:5.3))),step=width/n
 const accent=library?warm:teal
 wall(0,H*.5,.075,width+.06,H,0,WHITE,panes,.97,n,floors)
 for(let i=0;i<floors;i++){
  const y=i*h
  box(0,y+.51,.2,width+.2,1.04,.39,library?stone:0xd1d5c9)
  box(0,y+.99,.38,width+.23,.137,.196,accent)
  box(0,y+h-.16,.33,width+.19,.32,.67,stone,true)
  if(!near)continue
  if(library){
   box(0,y+.18,.48,width+.15,.32,.37,warm)
   box(0,y+h-.38,.425,width+.16,.085,.79,bronze)
  }else{
   for(let k=0;k<3;k++)box(0,y+h-.38-k*.235,.47,width+.15,.079,.88,k===0?dark:frame)
   box(0,y+.29,.43,width+.16,.37,.35,teal)
  }
 }
 for(let i=0;i<n;i++){
  const u=i*step-width*.5
  if(library){
   box(u,H*.5,.51,.55,H+.05,.88,stone)
   box(u,H*.5,.969,.21,H-.34,.086,bronze)
  }else{
   box(u,H*.5,.4,.43,H,.86,frame)
   if(near)for(const dx of [-.21,.21])box(u+dx,H*.5,.866,.089,H,.74,stone)
  }
 }
 box(0,H+.37,.45,width+.32,.75,.96,library?warm:stone,true)
 box(0,H+.79,.48,width+.28,.11,1.35,dark)
}
export function academicFrontage(b,near){
 const p=faculty(b)
 if(!p)return
 const {id,floors,sign}=p,a=b[3],H=b[1]*.1
 const library=id===436||id===4216
 let sum=0
 for(let i=0,j=a.length-2;i<a.length;j=i,i+=2)sum+=a[j]*a[i+1]-a[j+1]*a[i]
 const outward=sum>0?-1:1
 for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){
  const x=(a[i]+a[j])/2,z=(a[i+1]+a[j+1])/2
  if(library?z>276.5:x> -15707)continue
  const dx=(a[i]-a[j])*outward,dz=(a[i+1]-a[j+1])*outward,L=hypot(dx,dz)
  if(L<1.85)continue
  local(x,0,z,atan2(dz,dx),()=>facade(L,H,floors,library,near))
 }
 if(!near)return
 if(id===4216){
  local(-15549,0,267.3,PI,()=>{
   for(let x=-16;x<17;x+=4){
    pole(x,2.49,2.52,.275,5.07,stone,12,1)
    box(x,.484,2.52,.71,.96,.71,bronze)
   }
   box(0,5.01,1.76,35.44,.41,3.74,warm,true)
   box(0,5.26,3.54,35.53,.18,.39,stone)
   wall(-4.7,5.55,3.8,11.9,1.49,0,WHITE,sign)
  })
 }
 if(id===448||id===79440){
  const n=id===448?3:6
  local(id===448?-15708.55:-15709.4,0,id===448?470.4:421.65,PI/2,()=>{
   for(let j=0;j<n;j++){
    const x=(j-(n-1)*.5)*8
    for(let t=1;t<floors;t++){
     const y=t*H/floors
     box(x,y,1.12,7.91,.22,1.76,stone,true)
     box(x,y+.41,1.98,7.88,.65,.14,teal)
     box(x,y+1.08,1.96,7.86,.092,.12,dark)
     for(let i=-3;i<=3;i+=2)box(x+i,y+.86,1.97,.065,.52,.075,frame)
    }
    box(x-3.952,H*.5,1.57,.27,H,.98,stone)
   }
   box(4*n,H*.5,1.57,.27,H,.98,stone)
   wall(id===448?0:14,4.73,2.22,id===448?16:5.65,id===448?2:1.8,0,WHITE,sign)
   box(0,3.75,1.63,n*8+.6,.31,3.4,dark,true)
   for(let x=-4*n+2;x<4*n;x+=4)plane(x,3.58,2.1,1.91,.21,0xfff7c4,LIT)
  })
 }
}

// Covered steps on ways 490163388 and 906629077 end at entrances
// 4823433212 and 8418839961. Stop short of the doors at each landing.
export const flights=[
 {id:'27211',color:warm,width:2.44,path:[
  [-15559.21,250.05,.09],[-15566.41,253.74,.09],[-15564.25,258.02,.72],
  [-15564.28,265.34,1.35],[-15533.21,265.34,1.35]]},
 {id:'27221',color:teal,width:2.85,path:[
  [-15740.51,436.41,.09],[-15734.19,435.93,.09],[-15728.63,448.26,1.53],[-15712.26,448.6,1.53]]}
]
for(const f of flights)f.parts=f.path.slice(1).map(([u,v,h],i)=>{
 const [x,z,y]=f.path[i],L=hypot(u-x,v-z)
 const landing=h===y?0:Math.min(1.55,L*.285)
 return {x,z,y,landing,dx:(u-x)/L,dz:(v-z)/L,L,h,n:Math.max(1,round((h-y)/.16))}
})
export function stairGrade(x,z){
 if(x> -15525||x< -15747||z<245||z>455)return
 for(const f of flights)for(const a of f.parts){
  const u=x-a.x,v=z-a.z,t=u*a.dx+v*a.dz
  if(t<-.25||t>a.L+.25||Math.abs(v*a.dx-u*a.dz)>f.width/2)continue
  const fraction=(t-a.landing)/(a.L-2*a.landing)
  return a.y+(a.h-a.y)*Math.min(1,Math.max(0,ceil(fraction*a.n)/a.n))
 }
}
function covered(f){
 const {width:w,color}=f
 for(const {x,y,z,dx,dz,L,h,n,landing} of f.parts){
  local(x,0,z,atan2(dz,dx),()=>{
   const r=w/2+.32,run=(L-2*landing)/n
   if(landing){
    box(landing/2,y*.5,0,landing,y,w,stone)
    box(L-landing/2,h*.5,0,landing,h,w,stone)
   }
   for(let j=0;j<n;j++){
    const u=landing+run*(j+.5),t=y+(h-y)*(j+1)/n
    box(u,t*.5,0,run+.03,t,w,0xb2b0a6)
    plane(u,t+.018,0,run+.026,w-.035,WHITE,mats.pave,run/3,w/3)
    if(n>1)plane(landing+run*j+.05,t+.025,0,.096,w-.1,0xecd48d)
   }
   const a=y+2.94,b=h+2.94
   face([-.44,a,-r],[L+.44,b,-r],[L+.44,b,r],[-.44,a,r],0x697f7e)
   for(const s of [-1,1]){
    const v=r*s
    const band=(a,b,z,d,tint)=>face([-.42,a,z],[L+.42,b,z],[L+.42,b+d,z],[-.42,a+d,z],tint)
    band(a-.22,b-.22,v,.26,color)
    band(a-.29,b-.29,v,.07,stone)
    // Leave a clear square landing at every turn so that the handrail
    // and its posts cannot continue across the following flight.
    const end=Math.min(L*.33,r+.08),a0=y+(h-y)*end/L,a1=h-(h-y)*end/L
    for(const t of [.59,.96]){
     const z=v*.72
     face([end,a0+t,z],[L-end,a1+t,z],[L-end,a1+t+.083,z],[end,a0+t+.083,z],frame)
    }
    const m=ceil((L-2*end)/4.35)
    for(let j=0;j<=m;j++){
     const t=(end+(L-2*end)*j/m)/L,p=y+(h-y)*t
     box(L*t,(p+2.91)*.5,v*.78,.113,p+2.91,.113,dark)
     if(s===1)plane(L*t,p+2.805,0,1.22,.14,0xfff8db,LIT)
    }
   }
  })
 }
}
export function facultyTile(o){
 for(const f of flights)if(cell(o.x,o.z)===cell(...f.path[0]))covered(f)
 for(const path of facultyPaths)if(cell(o.x,o.z)===cell(...path[0]))pavement(path)
}

// Fill in gaps in the generic strips. These are portions of OSM footways
// 422889511, 904921015 and 906629079 beside the stops.
export const facultyPaths=[
 [[-15198,40],[-15161.42,19.04],[-15157.54,17.5],[-15145.53,10.28],
  [-15140.51,8.33],[-15135.23,6.36],[-15130.64,5.31],[-15126.68,4.75],
  [-15118.74,3.87],[-15113.87,3.67],[-15109.06,3.76],[-15106.08,3.89],
  [-15100.77,4.54],[-15095.33,5.5],[-15092.08,6.31],[-15086.93,7.82],
  [-15079.54,10.76],[-15073.82,13.67],[-15068.91,16.34],[-15059.23,23.48]],
 [[-15523.8,230.89],[-15543.65,241.98],[-15558.25,250.37],[-15559.21,250.05]],
 [[-15738.82,424.38],[-15739.03,425.64],[-15740.51,436.41]]
]
function pavement(path){
 for(let i=1;i<path.length;i++){
  const [x,z]=path[i-1],[u,v]=path[i],L=hypot(u-x,v-z)
  local((x+u)/2,0,(z+v)/2,atan2(v-z,u-x),()=>{
   plane(0,.079,0,L+.33,2.35,0xf3efe3,mats.pave,L/3.2,.77)
   plane(0,.09,.86,L+.22,.091,0xb0a693)
  })
 }
}
// Keep the simulated trees clear of the public connections and the
// descending tip of the green roof at ADM.
export function academicPath(x,z){
 if(x> -15050||x< -15746||z<1||z>455)return false
 if(x> -15170&&x< -15117&&z>6&&z<30)return true
 for(const path of facultyPaths)for(let j=1;j<path.length;j++){
  const [a,b]=path[j-1],[u,v]=path[j],dx=u-a,dz=v-b
  const d=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)))
  if(hypot(x-a-d*dx,z-b-d*dz)<4.2)return true
 }
 return stairGrade(x,z)!=null
}
