// Walking from the centre door towards the nearest public frontage.
// The unrecorded last few metres are estimated. End on the forecourt.
import {kerb} from './sg-kerbs.js'
const {sin,cos,hypot,abs}=Math
const routes=[
 // Blk 949, Jurong West Street 91. Cross the shared cycle path and
 // follow the branch off way 1553658921.
 ['27321',1349,'949','JURONG WEST ST 91',2.486,
  [[-14313.8,655.1],[-14317.7,650.4],[-14320,651],[-14315,668],[-14310.3,676.4],[-14309.4,678.8]]],
 // Halls 1, 2. OSM 904057718 / 905332103 / 433828847,
 // 313940707 / 905698823 / 905698822, 115344692 / 115344674.
 ['27281',42841,'17','HALL 1',-.804,
  [[-14717.7,475.3],[-14724.2,466.1],[-14728.2,469.2],[-14733,473.4],[-14734.06,470.77]]],
 ['27291',79338,'1','HALL 2',-1.515,
  [[-14863.1,245],[-14868.1,244.6],[-14876.6,244.1]]],
 ['27311',79336,'7','HALL 2',-1.593,
  [[-14960.9,157.7],[-15007,157.6],[-15010.8,158.7],[-15014.8,166.9],
   [-15016.9,172.2],[-15018,178.7],[-15051.5,177.3],[-15058.9,178.2],[-15060.5,169.1],[-15060.5,158.1]]],
 // Southern return. OSM 1391660741 / 1497823001.
 ['27261',86334,'4','HALL OF RESIDENCE',.971,
  [[-14819.6,686.9],[-14823.6,682.2],[-14820.4,677.4],[-14814.86,671.38]]]
]
export const hallWalks=routes.map(([id,block,no,name,h,steps])=>{
 const k=kerb(id)
 // The rear panel has a 2.46 m opening at the centre of the platform.
 const path=[[k.exit.x,k.exit.z],[k.x,k.z],[k.x+sin(k.h)*3.2,k.z-cos(k.h)*3.2],...steps]
 const [x,z]=path.at(-1)
 const label=no==='4'?'NTU · Hall 4':no==='949'?'Blk 949':name+' · Block '+no
 const segments=path.slice(1).map(([X,Z],i)=>{
  const [a,b]=path[i],dx=X-a,dz=Z-b,l=hypot(dx,dz)
  return {a,b,l,c:dx/l,s:dz/l}
 })
 const metres=Math.round(segments.reduce((total,p)=>total+p.l,0))
 return {id,block,no,name,h,path,x,z,label,segments,metres}
})
export function hallWalkGrade(x,z){
 if(x> -14250||x< -15080||z<100||z>735)return
 for(const w of hallWalks){
  const a=x-w.x,b=z-w.z
  if(abs(a*cos(w.h)+b*sin(w.h))<2.46&&abs(-a*sin(w.h)+b*cos(w.h)-.15)<2)return .103
  for(const p of w.segments){
   const u=x-p.a,v=z-p.b,d=u*p.c+v*p.s
   if(d>=-.18&&d<=p.l+.18&&abs(-u*p.s+v*p.c)<1.07)return .056
  }
 }
}
export function atHall(x,z){
 if(x> -14250||x< -15080||z<100||z>735)return
 for(const w of hallWalks)if(hypot(w.x-x,w.z-z)<2.08)return w
}
