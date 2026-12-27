// © OpenStreetMap contributors, ODbL. Model coordinates in metres.
// These are estimated boarding positions, not a resurvey of the source pins.
// 51011 is affected by the North-South Corridor diversion (LTA, 26 Oct 2025).
// Retain the original pin on every route, even when it lies behind the road.
import {campusBays} from './sg-ntu-bays.js'
const {sin,cos,PI,hypot}=Math
const stops=new Map()
function bind(id,x,z,yaw,advance,level=0,grade=0,area=''){
 const c=cos(yaw),s=sin(yaw)
 const step=(left,forward=0)=>({x:x-c*left+s*forward,z:z-s*left-c*forward})
 const platform={id,...step(4.52),h:yaw-PI/2,yaw,advance,level,grade,area}
 // Enter through the front, leave via the centre door. These points are
 // also used for the queue markings and the shelter collision checks.
 platform.front={...step(3.24,4.95),h:yaw+PI/2}
 platform.exit={...step(3.18,-.14),h:yaw+PI/2}
 platform.wait={...step(3.45,2.2),h:yaw-PI/2+.2}
 if(area)for(const p of [platform.front,platform.exit,platform.wait]){
  p.y=platformLevel(platform,p.x,p.z)+1.67
 }
 stops.set(id,Object.freeze(platform))
}
bind('27211',-15527.2,224.9,-2.07885915104,0)
for(const [id,[x,z,h,area]]of Object.entries(campusBays))bind(id,x,z,h,0,0,0,area)
// Negative advance means the stop pole is downstream of the old link
// end. Retain the entire drive through the North-South Corridor diversion.
bind('51011',2221.953,2423.764,.94329,-206.96,0,0,'TEMPORARY   •   THOMSON RD')
bind('07551',3855.159,5255.798,-.54851,-73.303,0,0,'TEMPORARY   •   ROCHOR RD')
// Public access from the rear opening, not from the outside lane.
export const diversionWalks=[
 ['51011','Thomson Road',[[2217.3,2417.9],[2211.19,2422.86],[2200.74,2429.86]]],
 ['07551','福禄寿大厦',[[3848.2,5260.1],[3846.2,5284.9],[3840.32,5316.9],[3835.34,5321.27]]]
].map(([id,label,points])=>{
 const k=stops.get(id),path=[[k.exit.x,k.exit.z],[k.x,k.z],...points]
 const [x,z]=points.at(-1)
 const metres=Math.round(path.slice(1).reduce((m,[x,z],i)=>m+hypot(x-path[i][0],z-path[i][1]),0))
 return {id,label,path,x,z,metres}
})
// Woodlands Road. First and last passenger calls of the Gali Batu services.
bind('52119',4236.9,2439.4,-1.92,0,0,0,'OPP BLK 65   •   JALAN TENTERAM')
bind('95061',19681.2,-3123.2,-2.73679,0,0,0,'AIRLINE RD   •   PASS REQUIRED')
bind('95069',19648,-3119.1,.38704,0,0,0,'AIRLINE RD   •   PASS REQUIRED')
bind('44069',-7002,-3964.2,2.525,0,0,0,'BLK 634 CP   •   WOODLANDS RD')
bind('43991',-7064.5,-4005.6,-.664,0,0,0,'OPP BLK 635A   •   WOODLANDS RD')
// Jurong West Street 63. Survey pins label the stop, the coach reference
// is the mid-point on its leftmost lane. All six have centre-door exits.
export const pioneerStops=['22501','22511','22521','22529','22519','22509']
bind('22501',-13024.9,1359.208,-1.8734,0,0,0,'BLK 662A   •   JURONG WEST ST 64')
bind('22511',-13321.6,1379.899,-1.6005,0,0,0,'BLK 658C   •   JURONG WEST ST 65')
bind('22521',-13595.2,1385.402,-1.572,0,0,0,'EW28   •   PIONEER   •   EXIT A')
bind('22529',-13656.4,1357.698,1.5662,0,0,0,'EW28   •   PIONEER   •   EXIT B')
bind('22519',-13360.4,1359.9,1.5799,0,0,0,'BLK 608   •   JURONG WEST ST 65')
bind('22509',-12993.505,1333.684,1.2608,0,0,0,'BLK 664C   •   JURONG WEST ST 64')
// Centres of the stopped vehicles and longitudinal grades from the
// alignment. T1 and T3 keep their basement platforms. Airport Boulevard
// has a surface stop above the unconnected T4 Underpass.
bind('95109',18566.7,-834,.42141,0,-6.45,0,'CHANGI  •  TERMINAL 3')
bind('95029',19019.4,-1246.5,1.97617,0,-6.45,0,'CHANGI  •  TERMINAL 1')
bind('95159',18020.314,966.905,-2.74833,0,0,0,'AIRPORT BOULEVARD')
bind('43069',-5817.732,-1432.909,-2.86783,0,0,0,'HILLVIEW  •  EXIT A')
bind('43061',-5853.802,-1438.4,.20251,0,0,0,'HILLVIEW  •  EXIT B')
// Separate street queues outside Northpoint City, serving through routes.
bind('59072',1717.1,-8780,-3.09,0,0,0,'YISHUN AVENUE 2   •   EXIT E')
bind('59073',1713.4,-8700.4,-3.099,0,0,0,'YISHUN AVENUE 2   •   OPP MRT')
bind('58549',1133.801,-10240.101,-.53165,0,0,0,'CANBERRA')
bind('58541',1148.896,-10263.998,2.60565,0,0,0,'CANBERRA')
bind('48111',-4408.901,-6467.799,2.26301,0,-6.45,0,'MANDAI  •  BIRD PARADISE')
bind('48131',-3408.898,-6038.098,.96752,0,-6.45,0,'MANDAI  •  SINGAPORE ZOO')
bind('43159',-6102.499,-1636.8,-3.05778,0,0,0,'HILLVIEW AVENUE')
export const shelters=[...stops.values()]
export const kerb=id=>stops.get(id)
export function activateCampusStop(id){
 if(stops.has(id))return
 const [x,z,h,area]=campusBays[id]
 bind(id,x,z,h,0,0,0,area)
 shelters.push(stops.get(id))
}
export function platformLevel(k,x,z){
 return k.level+.15+((x-k.x)*cos(k.h)+(z-k.z)*sin(k.h))*k.grade
}
export function platformAt(x,z,ground){
 for(const k of shelters){
  if(!k.area)continue
  const a=x-k.x,b=z-k.z
  if(Math.abs(a)>8||Math.abs(b)>8)continue
  const u=a*cos(k.h)+b*sin(k.h),v=-a*sin(k.h)+b*cos(k.h)
  if(Math.abs(u)>6.45||v< -2.12||v>3.18)continue
  const y=platformLevel(k,x,z)
  if(Math.abs(y-ground)<.65)return v<2.5?y:y-.15
 }
}
export function atKerb(p){
 if(p)for(const k of shelters){
  const x=p.x-k.x,z=p.z-k.z
  if(Math.abs(x)>8||Math.abs(z)>8)continue
  if(k.area?Math.abs(p.y-1.67-platformLevel(k,p.x,p.z))>.65:!(p.y>0&&p.y<3))continue
  if(Math.abs(x*cos(k.h)+z*sin(k.h))<6.65&&Math.abs(-x*sin(k.h)+z*cos(k.h))<1.97)return k
 }
}
export function apronGap(x,y,z){
 if(y>.4)return false
 for(const k of stops.values()){
  const dx=x-k.x,dz=z-k.z
  if(Math.abs(dx)>12||Math.abs(dz)>12)continue
  if(Math.abs(y-platformLevel(k,x,z))>.85)continue
  const u=dx*cos(k.h)+dz*sin(k.h),v=-dx*sin(k.h)+dz*cos(k.h)
  if(Math.abs(u)<8.2&&v>.85&&v<3.84)return true
 }
 return false
}
export function stopObstacle(x,z,ground=0){
 if(x>3827&&x<3850&&z>5300&&z<5340){
  const a=Math.atan2(31.1,19.7),u=(x-3833.85)*cos(a)+(z-5321.25)*sin(a),v=-(x-3833.85)*sin(a)+(z-5321.25)*cos(a)
  if(v>-.8&&Math.abs(u)<18.4)return true
  if(Math.abs(v+2.78)<.57&&[16,10.7,5.55].some(t=>Math.abs(Math.abs(u)-t)<.58))return true
 }
 for(const k of stops.values()){
  const dx=x-k.x,dz=z-k.z
  if(hypot(dx,dz)>7.4)continue
  if(Math.abs(ground-platformLevel(k,x,z))>.8)continue
  const u=dx*cos(k.h)+dz*sin(k.h),v=-dx*sin(k.h)+dz*cos(k.h)
  if(k.id==='27211'&&Math.abs(u-5.64)<.4&&Math.abs(v-1.06)<.38)return true
  if(Math.abs(v+.91)<.43&&Math.abs(u)<5.97&&Math.abs(u)>1.14)return true
  if(Math.abs(v+.82)<.66&&Math.abs(Math.abs(u)-2.91)<1.52)return true
  if(hypot(u-5.64,v-1.06)<.31)return true
 }
 return false
}
export function atBay(c,stop){
 const k=kerb(stop?.id)
 if(!k||!stop.platform||!stop.bay)return false
 if(k.area&&Math.abs(c.elev-k.level-.072)>.56)return false
 const dx=c.x-stop.bay.x,dz=c.z-stop.bay.z
 const h=k.yaw
 return cos(c.h-h)>.983&&Math.abs(dx*cos(h)+dz*sin(h))<1.02&&Math.abs(dx*sin(h)-dz*cos(h))<1.45
}
