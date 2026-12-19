import {blob,patch,face,S,C,T,clamp,WHITE} from './geo.js'
import {surface} from './render.js'
import {art} from './scene-art.js'

let faces
// Profiles are in source pixels, head dimensions in metres. The visor, ears,
// hair and nape are separate from the facial surface so profiles read in 3D.
const profile=[
 [0,.01,.006,.018],[24,.5,.053,.015],[67,.793,.08,.01],[115,.926,.094,.006],
 [190,.996,.104,.005],[242,1,.105,.003],[294,.985,.101,.003],
 [351,1,.103,.002],[403,.97,.1,.001],[456,.927,.091,-.007],
 [496,.853,.082,-.012],[539,.669,.066,-.027],[565,.437,.046,-.046],
 [579,.187,.026,-.058],[583,.005,.002,-.069]
]
function section(y){
 let i=1
 while(i<profile.length-1&&profile[i][0]<y)i++
 let a=profile[i-1],b=profile[i],k=clamp((y-a[0])/(b[0]-a[0]),0,1)
 return [1,2,3].map(j=>a[j]+(b[j]-a[j])*k)
}
const bell=q=>Math.exp(-q*q)
export function portrait(id,hair,accent){
 if(!faces&&art.faces)faces=surface(1024,1024,(g,w,h)=>g.drawImage(art.faces,0,0,w,h))
 const woman=id%2===0,skin=woman?0xe6b093:0xd19c7c,rx=woman?.083:.088,
       cx=[316,944,318,945][id],cy=id>1?627:0,n=56
 function node(y,a){
  const [w,d,o]=section(y),x=rx*S(a)*w,b=Math.abs(x),f=Math.max(0,C(a))
  const brow=.004*bell((y-246)/32),socket=-.006*bell((y-291)/32)*bell((b-.034)/.022)
  const cheek=.004*bell((y-347)/51)*bell((b-.049)/.023)
  const nose=.011*bell(x/.013)*bell((y-343)/62)+.016*bell(x/.015)*bell((y-389)/24)+.006*bell((b-.014)/.009)*bell((y-400)/14)
  const mouth=(.006*bell((y-463)/18)+.003*bell((y-480)/12))*bell(x/.03)
  const chin=.005*bell((y-535)/24)*bell(x/.03)
  const z=o-d*C(a)-f*(brow+socket+cheek+nose+mouth+chin)-.011*f*(1-f*f)
  return [x,(292-y)*.00041,z,(cx-S(a)*w*(164+20*f*f))/1254,(cy+clamp(y,12,577))/1254]
 }
 const rows=[0,22,57,89,115,142,169,194,222,243,261,276,291,306,321,340,357,370,382,390,400,408,420,435,448,460,469,477,488,501,518,533,546,557,567,575,580,583]
 let prev
 for(const y of rows){
  const line=Array.from({length:n+1},(_,i)=>node(y,T*(i/n-.5)))
  if(prev)for(let i=0;i<n;i++){
   const f=C(T*((i+.5)/n-.5)),lum=.86+.15*Math.max(f,0)
   if(f>-.01&&faces)patch(prev[i],prev[i+1],line[i+1],line[i],faces,WHITE,lum)
   else face(prev[i],prev[i+1],line[i+1],line[i],skin,0,lum)
  }
  prev=line
 }
 if(!faces){
  for(let s of [-1,1])blob(s*.035,0,-.096,.009,.004,.004,hair)
  blob(0,-.071,-.104,.019,.003,.002,0x8e4c47)
 }
 for(let s of [-1,1]){
  blob(s*rx,-.022,-.001,.012,.029,.016,skin,16,10)
  blob(s*(rx+.009),-.022,-.005,.004,.018,.009,0xbd7962,12,7)
  if(woman)blob(s*(rx+.008),-.048,-.006,.004,.006,.004,0xfed190)
 }
 // Join the textured hairline to a swept cap. Extend the back below the ears.
 const hairNode=(a,t)=>{
  let f=C(a),edge=56+217*(1-f)+8*S(a*5+id)+38*bell((f-.04)/.14)
  edge=Math.min(edge,woman?453:426)
  const p=node(t*edge,a),lift=(woman?.009:.016)*(1-t*t)+.004
  const ridge=(1+.13*S(27*a+6*t+id))*(woman?.006:.011)*Math.sin(t*1.9)
  return [p[0]+ridge*S(a)-.008*(1-t),p[1]+lift,p[2]-ridge*C(a)+.018*(1-t)]
 }
 for(let i=0;i<n;i++){
  const a=T*i/n,b=T*(i+1)/n
  for(let j=1;j<=16;j++){
   const t=j/16,p=t-1/16
   face(hairNode(a,p),hairNode(b,p),hairNode(b,t),hairNode(a,t),hair,0,.76+.24*(1-t)+.09*C(8*a+2*t))
  }
 }
 if(woman){
  blob(0,.037,.119,.052,.061,.062,hair,20,10)
  if(!id){
   blob(.004,-.07,.143,.042,.125,.04,hair,18,10)
   blob(.002,-.006,.141,.046,.009,.046,accent,16,7)
  }
 }
}
