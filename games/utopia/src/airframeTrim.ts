import { type Kit, paper, ink } from './kit.ts'
import { H, mix, paired, Sheet, skin, turn } from './aeroLoft.ts'

// The barrel and nose have distinct curvature. Doors, gasket and paint
// conform to the same stations as the shell, including the taper at L3.
const doors=[-4,.66,5.71]
function inset(g:Sheet,h:boolean,s:number,x:number,a:number,w:number,d:number,r:number,bias:number){
  // Sample the two fillets in angle. Uniform height bands skipped the
  // tangent points and turned every small porthole into an octagon.
  const edges=h?8:3,stem=Math.max(1,Math.ceil((d-2*r)*(h?18:10)))
  const steps=edges*2+stem
  g.patch(h?6:3,steps,(u,v)=>{
    const [dx,b]=profile(w,d,r,edges,stem,Math.round(steps*v))
    return skin(x+(2*u-1)*dx,a+b,s,bias)
  },s<0)
}
export function profile(w:number,d:number,r:number,n:number,stem:number,j:number){
  const top=n+stem
  const angle=(j<n?j/n-1:j>top?(j-top)/n:0)*turn*.25
  const straight=mix(-d*.5+r,d*.5-r,Math.max(0,Math.min(1,(j-n)/stem)))
  return [w*.5-r+r*Math.cos(angle),straight+r*Math.sin(angle)]
}
function surround(g:Sheet,s:number,x:number){
  // Four section rings form the rolled lip over the gasket. Traverse
  // the starboard edge upward and return along the port side. The only
  // straight chords lie on the horizontal top and bottom of the aperture.
  const lip=[
    [.208,.285,.091,.008],[.201,.278,.088,.0154],
    [.184,.257,.086,.0162],[.176,.249,.082,.0126]
  ]
  const n=8,stem=2,rows=n*2+stem
  const loop=2*(rows+1)
  g.patch(loop,lip.length-1,(u,v)=>{
    const [w,h,r,offset]=lip[Math.round(v*(lip.length-1))]
    const index=Math.round(u*loop)%loop
    const [dx,b]=profile(w,h,r,n,stem,index<=rows?index:loop-index-1)
    return skin(x+(index<=rows?dx:-dx),.304+b,s,offset)
  },s<0)
}
function windshield(g:Sheet,hi:boolean,s:number,glass:boolean){
  const margin=glass?.048:0
  for(const [x0,x1,a1,a2] of [[6.272,6.956,.166,.205],[6.979,7.212,.211,.347],[7.232,7.71,.352,1.551]]){
    g.patch(hi?16:8,hi?8:5,(u,v)=>{
      const w=mix(margin,1-margin,u),h=mix(margin,1-margin,v)
      const ang=mix(a1,a2,w),top=ang+.386*Math.cos(ang)
      return skin(mix(x0,x1,w)-h*.379*Math.sin(ang),mix(ang,top,h),s,glass?.012:.007)
    },s<0)
  }
}
const windows=Array.from({length:25},(_,i)=>(i-10)*.374).filter(x=>doors.every(d=>Math.abs(d-x)>.349))
const gasket=paired('window-surround',(g,h)=>{
  for(const s of [-1,1]){
    for(const x of windows)inset(g,h,s,x,.304,.224,.302,.092,.005)
    for(const x of doors)inset(g,h,s,x,.097,.465,1.228,.073,.009)
    windshield(g,h,s,false)
  }
})
const panes=paired('cabin-glazing',(g,h)=>{
  for(const s of [-1,1]){
    for(const x of windows)inset(g,h,s,x,.304,.178,.251,.083,.013)
    for(const x of doors)inset(g,h,s,x,.302,.143,.18,.061,.031)
    windshield(g,h,s,true)
  }
})
const hatches=paired('cabin-doors',(g,h)=>{
  for(const s of [-1,1])for(const x of doors)inset(g,h,s,x,.097,.429,1.185,.056,.019)
})
const handles=paired('door-handle',(g,h)=>{
  for(const s of [-1,1])for(const x of doors){
    inset(g,h,s,x,.302,.166,.206,.071,.026)
    inset(g,h,s,x+.054,.072,.137,.052,.021,.024)
    inset(g,h,s,x,.561,.085,.031,.009,.024)
  }
})
const enamel=paired('exit-stripe',(g,h)=>{
  for(const s of [-1,1])for(const [j,x] of doors.entries()){
    inset(g,h,s,x+.055,.074,.112,.019,.008,.029)
    if(j===0)continue
    const dx=x-doors[j-1]
    inset(g,h,s,x-dx*.5,.115,dx-.446,.038,.006,.0051)
  }
})
const seams=paired('lap-joints',(g,h)=>{
  for(const x of [-5.43,-4.89,6.163,7.978]) {
    g.patch(1,h?72:36,(u,v)=>skin(x+.012*u,turn*v,1,.004))
  }
  for(const s of [-1,1])for(const x of windows){
    if(h)surround(g,s,x)
    else inset(g,h,s,x,.304,.202,.28,.09,.009)
  }
})
const belt=paired('cabin-band',(g,h)=>{
  for(const s of [-1,1])for(const [j,x] of doors.entries()){
    if(j===0)continue
    const dx=x-doors[j-1]
    inset(g,h,s,x-dx*.5,.006,dx-.446,.131,.011,.005)
  }
})
export function livery(k:Kit,col:number,accent:number){
  for(const [shape,tint,finish] of [
    [seams,0xb3c1c2,49],[gasket,0x39505a,50],[panes,0x173446,52],[handles,ink,49],
    [hatches,paper,48],[enamel,accent,48],[belt,col,48]
  ] as const)k.add(shape,0,0,0,1,1,1,tint,finish)
  k.ball(-8.47,5.893,0,.106,.088,.092,0xffe7bd,9)
  for(const side of [-1,1]){
    // Navigation lamps face forward just below the curled tip.
    k.ball(-2.022,1.874,side*8.325,.135,.127,.205,side===1?0x28d9a2:0xff4830,10)
    k.ball(-2.964,2.779,side*8.732,.153,.042,.056,0xfff5d2,9)
    for(const [x,y,z,d]of [[-1.607,1.276,2.489,.947],[-1.948,1.431,4.613,.801],[-2.478,1.59,6.334,.634]]){
      k.ball(x,y,z*side,d,.168,.128,0xe0e3e0,48)
    }
  }
  k.ball(-.27,H+1,0,.164,.11,.136,0xff543a,10)
}
