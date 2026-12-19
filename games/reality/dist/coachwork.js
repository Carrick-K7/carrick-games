// Split the existing e6 panel on its hinge and sill. Preserve body paint, window
// reflections, trim, the rear handle and UV interpolation across every new edge.
import {box,face,blob} from './geo.js'
export const hingeX=.847,hingeZ=.207
export function cutDoor(batch,leaf){
 const planes=[p=>p[0]-.606,p=>p[1]-.214,p=>1.564-p[1],p=>p[2]-hingeZ,p=>1.284-p[2],p=>.915+.515*(p[1]-.18)-p[2]]
 for(const [k,src] of batch){
  const shell=[],door=[]
  function triangulate(a,into){
   for(let i=2;i<a.length;i++)into.push(...a[0],...a[i-1],...a[i])
  }
  for(let i=0;i<src.length;i+=24){
   let q=[src.slice(i,i+8),src.slice(i+8,i+16),src.slice(i+16,i+24)]
   if(q.every(p=>p[0]<.605||p[1]<.21||p[1]>1.565||p[2]<.20||p[2]>1.29)&&
      planes.some(f=>q.every(p=>f(p)<0))){triangulate(q,shell);continue}
   for(let f of planes){
    let u=[],v=[],a=q.at(-1)
    for(let b of q){
     const x=f(a),y=f(b)
     if((x>=0)!==(y>=0)){
      let point=a.map((n,j)=>n+(b[j]-n)*x/(x-y))
      u.push(point);v.push(point)
     }
     ;(y>=0?u:v).push(b);a=b
    }
    triangulate(v,shell);q=u
    if(q.length<3)break
   }
   triangulate(q,door)
  }
  if(door.length)leaf.set(k,door)
  if(shell.length)batch.set(k,shell);else batch.delete(k)
 }
}
export function joinLeaf(batch,leaf){
 for(let [tex,a] of leaf){
  if(!batch.has(tex))batch.set(tex,[])
  const b=batch.get(tex)
  for(let n of a)b.push(n)
 }
 for(let a of batch.values())for(let j=0;j<a.length;j+=8){a[j]-=hingeX;a[j+2]-=hingeZ}
}
// The inner trim sits inboard of the stamped waist and the scalloped sill.
// Keep the closing edge behind the exterior UV shell, including at the hinge.
export function insetTrim(batch){
 for(const a of batch.values())for(let j=0;j<a.length;j+=8){
  const y=a[j+1]
  a[j]-=.023+.026*Math.max(0,1-Math.abs(y-.38)/.35)
 }
}
export function doorCard(){
 const rubber=0x161d25
 const stations=[[.217,.928,.821],[.38,1.018,.829],[.55,1.10,.843],[.72,1.194,.833],[.91,1.275,.85],[1.045,1.275,.818]]
 for(let i=1;i<stations.length;i++){
  const [a,v,x]=stations[i-1],[b,u,k]=stations[i],col=i<3?0x19212b:i===3?0x27323e:0x333d49
  face([x,a,.217],[x,a,v],[k,b,u],[k,b,.217],col)
  face([x,a,v],[.863,a,v],[.868,b,u],[k,b,u],rubber)
  face([x,a,.217],[.856,a,.217],[.852,b,.217],[k,b,.217],rubber)
 }
 box(.821,.788,.692,.041,.241,.765,0x26303b)
 box(.793,.718,.706,.092,.046,.694,0x343e48)
 box(.794,.74,.716,.071,.008,.691,0x939ca7)
 box(.797,.868,.433,.047,.067,.191,rubber)
 box(.768,.87,.445,.014,.027,.148,0xcad0d6)
 box(.801,.413,.622,.061,.129,.558,0x111921)
 blob(.783,.566,.407,.018,.094,.094,0x151922,20,7)
 box(.804,.963,.758,.022,.017,.899,0x859aa4)
 box(.816,1.042,.746,.055,.039,1.064,rubber)
 box(.828,.616,1.132,.019,.034,.083,0xf64636)
 for(const z of [.227,1.244]){
  face([.813,1.049,z],[.696,1.557,z],[.696,1.557,z+.024],[.813,1.049,z+.024],rubber)
 }
}
export function doorFrame(){
 // Keep the opposite inner door and its window lining visible through the opening.
 box(-.763,.636,.481,.073,.803,2.38,0x222932)
 box(-.709,.774,.562,.063,.059,1.852,0x484d55)
 box(-.708,.853,.538,.038,.026,1.91,0x9aabb2)
 box(-.691,.946,.398,.042,.046,.133,0x8b979f)
 face([-.731,1.034,-.698],[-.731,1.034,1.692],[-.657,1.563,1.692],[-.657,1.563,-.698],0x374a5a)
 box(-.698,1.296,.177,.068,.631,.086,0x171b25)
 box(.018,1.527,.662,1.317,.027,1.949,0x636468)
 box(.11,.961,1.595,1.182,.525,.128,0x181e27)
 box(.753,.217,.579,.093,.094,.789,0x152235)
 box(.765,.254,.594,.067,.019,.752,0x8a96a2)
 box(.753,.692,.19,.077,.923,.06,0x212a34)
 box(.7,1.521,.736,.048,.026,1.08,0x1b2937)
 box(.768,1.061,1.312,.072,.496,.062,0x222733)
 face([.791,.22,.914],[.791,.217,1.196],[.791,.926,1.292],[.791,.867,1.25],0x1d2835)
 box(0,.281,.596,1.483,.064,1.025,0x1d2125)
 box(0,.504,.876,1.414,.317,.4,0x232c36)
 for(let s of [-1,1]){
  box(.789,.58+s*.244,.224,.047,.052,.042,0x71838d)
  box(.756,.792+s*.26,.13,.09,.038,.076,0x17212c)
 }
}
