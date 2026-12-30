// Retargeted locomotion, hand constraints and secondary cloth motion.
// Matrices in this module map bind positions directly to posed positions.
import * as T from './vendor/three.core.js'
import {serviceLoad,supportAt} from './carry.js?v=2.22.46'
import {walk,run} from './gaits.js?v=2.22.46'
const {sin,cos,abs,sqrt,PI,min,max}=Math,TAU=PI*2
const V=(...args)=>new T.Vector3(...args),M=()=>new T.Matrix4()
const clamp=(v,l=0,h=1)=>min(h,max(l,v)),mix=(a,b,t)=>a+(b-a)*t
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
const S=.001957
const point=(x,y,z)=>V(x*S,(932-y)*S,z*S)
export const hierarchy=[
 ['pelvis',null,V(0,.914,0)],['spine','pelvis',V(0,1.025,0)],['chest','spine',V(0,1.244,0)],
 ['neck','chest',V(0,1.509,-.015)],['head','neck',V(0,1.578,-.036)],['arms','chest',V(.072,1.445,-.083)],
 ['pack','chest',V(0,1.464,.159)]
]
for(let s of [-1,1]){
 hierarchy.push(['thigh'+s,'pelvis',V(.102*s,.909,0)],['shin'+s,'thigh'+s,V(.102*s,.531,-.007)],['foot'+s,'shin'+s,V(.102*s,.15,0)],
  ['upper'+s,'chest',point(101*s,191,0)],['elbow'+s,'upper'+s,s===1?point(147,316,-90):point(-127,324,-88)],
  ['hand'+s,'elbow'+s,s===1?point(55,249,-164):point(25,240,-279)],
  ['strap'+s,'pack',point(s*57,316,115)])
}
export const boneNames=hierarchy.map(a=>a[0])
export const bind=Object.fromEntries(hierarchy.map(([name,parent,p])=>[name,p]))
const pose=Object.fromEntries(boneNames.map(k=>[k,M()]))
const pivot=M(),rot=M(),root=M(),global=M(),ea=new T.Euler(0,0,0,'YXZ')
function at(dst,base,p,rx,ry=0,rz=0){
 rot.makeRotationFromEuler(ea.set(rx,ry,rz,'YXZ')).setPosition(p)
 return dst.multiplyMatrices(base,rot).multiply(pivot.makeTranslation(-p.x,-p.y,-p.z))
}
const a0=V(),v=V(),b0=V(),q=new T.Quaternion(),t0=V()
// An analytic two-link solve. The pole specifies the half-plane for the elbow or knee.
function segment(name,other,a,b){
 const B=bind[name],r=pose[name]
 q.setFromUnitVectors(a0.subVectors(bind[other],B).normalize(),b0.subVectors(b,a).normalize())
 r.makeRotationFromQuaternion(q)
 r.setPosition(t0.copy(B).applyQuaternion(q).negate().add(a))
}
const axis=V(),joint=V(),plane=V()
function twoBone(prefix,mid,end,a,b,pole){
 const L=bind[prefix].distanceTo(bind[mid]),R=bind[mid].distanceTo(bind[end])
 axis.subVectors(b,a);const d0=max(.0001,axis.length()),d=clamp(d0,abs(L-R)+.001,L+R-.0001)
 axis.multiplyScalar(1/d0)
 const f=(d*d+L*L-R*R)/(2*d)
 plane.copy(pole).addScaledVector(axis,-axis.dot(pole)).normalize()
 joint.copy(a).addScaledVector(axis,f).addScaledVector(plane,sqrt(max(.00001,L*L-f*f)))
 if(d0>d)joint.addScaledVector(axis,(d0-d)*L/(L+R))
 segment(prefix,mid,a,joint)
 segment(mid,end,joint,b)
}
const motion=[new Float32Array(14),new Float32Array(14)]
function sample(phase,rate,target){
 const w=phase*walk.length,r=phase*run.length,k=w|0,n=r|0
 const a=walk[k],b=walk[(k+1)%walk.length],c=run[n],d=run[(n+1)%run.length]
 for(let i=0;i<14;i++)target[i]=mix(mix(a[i],b[i],w-k),mix(c[i],d[i],r-n),rate)
 return target
}
const groundUp=V(0,1,0),downAxis=V(),groundPlane=M()
const feet=[V(),V()],angles=[0,0],hip=V(),wrist=V(),shoulder=V(),pole=V()
export function strideLength(speed){return 1.17+1.49*smooth(1.03,3.77,speed)}
// Use the same local grip for both wrists and the third-person prop.
export const caseHeight=(duck,progress)=>1.23-.37*duck-.13*(1-smooth(.01,.17,progress)+smooth(.83,1,progress))
export function characterPose(a,time,angle,lean,fall,step){
 const speed=a.speed??a.moving??(step*3.6)
 const sx=a.slopeX||0,sz=a.slopeZ||0
 const tip=smooth(.06,.96,fall),bend=sin(Math.PI*fall)
 const down=a.fallAngle!==undefined
 const back=down&&cos(a.fallAngle)<0
 const residual=down?a.fallAngle-(back?Math.sign(a.fallAngle)*PI:0):0
 const pivotYaw=down?residual-clamp(residual,-.34,.34):0
 const axisAngle=down?a.fallAngle-pivotYaw:0
 const settle=down?smooth(.28,.94,fall):0
 const gx=(sx*cos(angle)+sz*sin(angle))*(1-tip),gz=(sz*cos(angle)-sx*sin(angle))*(1-tip)
 let phase=a.phase??a.walk*.87/TAU
 phase-=Math.floor(phase)
 const rate=smooth(1.05,3.56,speed),motionScale=step*(1-fall)
 const e=motionScale,turn=clamp(a.turn||0,-1.3,1.3),move=(a.moveDir||0)*e
 const breath=sin(time*2.3+a.i*2.19),pan=sin(time*1.78+a.i*.67)
 const m=sample(phase,rate,motion[0]);sample((phase+.5)%1,rate,motion[1])
 const width=.102,curve=sin(phase*TAU)
 const tilt=move*.7,travel=strideLength(speed),stance=mix(.535,.268,rate)
 let lift=.901+(.004*breath)*(1-e)+e*(mix(-.066,-.109,rate)+m[0]*.9)
 const lx=e*m[1]*.85,lz=-e*m[2]*.51
 // Feet follow the captured swing arcs. During stance the contact point moves
 // opposite the root's displacement, including while the torso tracks a turn.
 for(let i=0;i<2;i++){
  const side=1-2*i,z=motion[i],p=(phase+i*.5)%1
  const planted=(1-smooth(stance-.059,stance+.044,p))*smooth(-.025,.038,p)
  const liftOff=smooth(stance-.064,stance+.1,p)*(1-smooth(.85,.996,p))
  let front=clamp(mix(z[9]*.92,(stance*.48-p)*travel,planted),-.50,.398)
  const theta=e*clamp(z[12]*.78,-1.23,.55)*(1-.65*planted)
  angles[i]=theta-Math.atan(gz)
  const y=.1505*cos(theta)+(theta>=0?.06:-.181)*sin(theta)+.003+z[11]*e*.73*liftOff
  const x=width*side+.034*side*(1-e)+side*(z[10]-.085)*e*.42
  const forward=front*e+side*.048*(1-e)
  const dx=sin(move)*forward,dz=-cos(move)*forward
  const f=feet[i].set(x*cos(tilt)+dx,y,x*sin(tilt)+dz)
  f.y+=gx*f.x+gz*f.z
  if(tip){
   f.x+=side*(.064+.012*(a.i%4))*tip
   if((a.i%2)===i){f.y+=.087*tip;f.z-=.04*tip}
   // Once horizontal, the local Z axis controls heel/toe height.
   if(down)f.z=mix(f.z,((back?-.129:.003)+sin(axisAngle)*f.x)/cos(axisAngle),settle)
  }
  const deltaX=f.x-(width*side*cos(tilt)+lx),deltaZ=f.z-(width*side*sin(tilt)+lz)
  lift=min(lift,f.y+sqrt(max(.23,.762**2-deltaX**2-deltaZ**2))-.009)
 }
 const side=a.impactSide||(a.i%2?1:-1)
 const leanSide=[.12,.88,.59,.28][a.i%4]||.32
 const crouch=(a.duck||0)*(1-tip)
 global.makeRotationY(-angle-tip*(down?pivotYaw:-side*.22))
 if(fall){
  // Rotate about a single axis so a sideways fall also ends parallel to the surface.
  const tiltAngle=down?axisAngle:-side*leanSide
  const drop=(PI/2)*tip+.032*bend+.041*sin(PI*clamp((fall-.66)/.34))
  global.multiply(rot.makeRotationAxis(downAxis.set(-cos(tiltAngle),0,-sin(tiltAngle)),drop))
  if(sx||sz)global.premultiply(groundPlane.makeRotationFromQuaternion(q.setFromUnitVectors(groundUp,v.set(-sx*tip,1,-sz*tip).normalize())))
 }
 const bump=down?.037*sin(PI*clamp((fall-.82)/.18)):0
 global.setPosition(a.x,a.y+(back?.231:.196)*tip+bump,a.z)
 root.makeTranslation(lx,lift-.909-.29*bend-.37*crouch,lz+.096*crouch+.09*bend)
 const hold=a.hold,reload=a.feed||0
 const load=reload?serviceLoad(reload):clamp(a.load??0),j=pose,shock=a.impact||0,twist=shock*(a.impactSide||0)
 at(j.pelvis,root,bind.pelvis,m[3]*.26*e,-tilt+m[4]*e,.76*m[5]*e-.035*turn)
 at(j.spine,root,bind.spine,-.046+m[6]*.17*e-.034*load+.084*shock-.17*crouch-.26*bend,-tilt*.53+(m[4]+m[7])*.21*e,m[8]*e*.6-.042*turn)
 at(j.chest,j.spine,bind.chest,-.021+.135*m[6]*e+.082*lean+.006*breath-.12*load+.147*shock,
  tilt*.48+m[7]*.51*e+.021*pan-.12*turn-.14*load+.152*twist,m[8]*e*.4-.033*turn+.108*twist)
 at(j.neck,j.chest,bind.neck,.032+.124*e+.20*lean,turn*.085,.026*turn)
 at(j.head,j.neck,bind.head,.013+.30*lean-.20*load-.2*fall+.02*breath+.092*shock+(back?.29:0)*settle,
   -.027*pan+.102*turn-.049*curve*e+side*.44*settle,.016*sin(time*1.54)+side*.12*settle)
 const stride=sin(phase*TAU*2+.23)
 const lower=(a.target?.hp>0?.035:.22)*e
 at(j.arms,j.chest,bind.arms,.037+.78*lean-lower+.041*stride*e+.009*breath+.082*(a.flash>0?1:0)-.63*fall+.21*load-.92*settle,
  -.065*curve*e+.026*turn+.19*load,-.08*e-.061*curve*e-.59*load+side*.41*settle)
 at(j.pack,j.chest,bind.pack,.023*e*stride-.021,.018*curve*e,.02*turn)
 for(let i=0;i<2;i++){
  const s=1-i*2,fo='foot'+s,th='thigh'+s,sh='shin'+s
  hip.copy(bind[th]).applyMatrix4(j.pelvis)
  pole.set(s*(.12+settle*(back?.35:1.8))+sin(tilt),0,-cos(tilt)*(1-(back?.3:.81)*settle))
  twoBone(th,sh,fo,hip,feet[i],pole)
  const toeOut=-.065*s-.013*s*e+.18*clamp(motion[i][13],-.23,.23)*e
  j[fo].makeRotationFromEuler(ea.set(angles[i],-tilt+toeOut+.235*s*tip,Math.atan(gx),'YXZ'))
  j[fo].setPosition(v.copy(bind[fo]).applyMatrix4(j[fo]).negate().add(feet[i]))
  const arm='upper'+s,fore='elbow'+s,hand='hand'+s
  shoulder.copy(bind[arm]).applyMatrix4(j.chest)
  if(a.operating)wrist.set(.205*s,caseHeight(crouch,a.progress),-.396)
  else{
   if(!hold)wrist.copy(bind[hand])
   else if(s>0)wrist.copy(hold.right)
   else supportAt(hold,reload,wrist)
   wrist.applyMatrix4(j.arms)
   if(!hold&&s<0&&load>0){wrist.y-=.105*load;wrist.z+=.17*load;wrist.x-=.04*load}
  }
  pole.set(s*(s<0?.41:.72)+e*curve*.13,-1,.23-(back?.32:0)*settle)
  twoBone(arm,fore,hand,shoulder,wrist,pole)
  // Lock the glove centre to the same target as the forearm, independently
  // of the longitudinal offset of the grip on a compact or rear-fed gun.
  if(a.operating)j[hand].identity()
  else{
   j[hand].copy(j.arms)
   if(hold&&s<0)j[hand].multiply(rot.makeRotationZ((hold.pistol?.86:0)*(1-load)+.96*load))
  }
  j[hand].setPosition(0,0,0)
  j[hand].setPosition(v.copy(bind[hand]).applyMatrix4(j[hand]).negate().add(wrist))
  const trail=a.swing?.[i]??(.083+.135*e+.094*e*sin(TAU*phase*2+s))
  at(j['strap'+s],j.pack,bind['strap'+s],-trail,0,s*.037+.054*curve*e-.078*turn)
 }
 // Sling it beside the pack without changing the wrist constraints.
 if(a.operating&&hold){
  j.arms.makeRotationX(-1.38).setPosition(.192,1.52,.249)
  j.arms.multiply(pivot.makeTranslation(-bind.arms.x,-bind.arms.y,-bind.arms.z)).premultiply(j.pack)
 }
 for(const key of boneNames)j[key].premultiply(global)
 return j
}

export function advanceGait(a,dt){
 const speed=a.moving,roll=dt*speed/strideLength(speed)
 const direction=cos(a.travelYaw-a.yaw)
 if(direction<-.22)a.backStep=true
 else if(direction>.02)a.backStep=false
 a.phase=(a.phase+(a.backStep?-roll:roll)+1)%1
}
export function hanging(state,dt,phase,activity,turn,time){
 if(!state.swing){state.swing=[.085,.085];state.velocity=[0,0]}
 const n=clamp(Math.ceil(dt*90),1,12),h=min(dt,.1)/n
 for(let i=0;i<2;i++)for(let k=0;k<n;k++){
  const gust=.046*sin(3.86*time+2.1*i)+.032*cos(6.08*time+i)
  const force=.117+gust+(.27+.17*sin(phase*TAU*2+1.6*i))*activity+turn*(i?-.12:.12)
  state.velocity[i]+=(165*(force-state.swing[i])-11*state.velocity[i])*h
  state.swing[i]=clamp(state.swing[i]+state.velocity[i]*h,.032,.74)
 }
}
