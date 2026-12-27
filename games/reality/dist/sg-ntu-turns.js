import {campusBays} from './sg-ntu-bays.js'
// Hand-reviewed bends, in decimetres on the existing OSM bus links.
// Preserve every stop and both ends of each inter-stop link. Convert sharp
// vertices to tangent arcs. The chosen radii are estimates, not road surveys.
const bends=[
 [-70239,-43862,11.6,0,1], // Jalan Gali Batu · 75 and 184 turn right
 [-128410,12963,11.75,0,0], // Jurong West Street 64 → Street 63
 [-138095,13876,12.4,0,0],  // Pioneer Road North
 [-144931,3467,10.5,3,1],   // NTU entrance
 [-146470,5703,12.5,0,0],   // Nanyang Crescent
 [-157639,3098,11.48,1,0], // Nanyang Drive
 [-137978,13624,11.5,1,1], // Pioneer Station, return
 [-129131,11296,11.6,0,0]  // Jurong West Street 64, return
]
const byKey=new Map(bends.map(r=>[r[0]*100000+r[1],r]))
// The four signal nodes at Pioneer Road North and the PIE ramps surround
// two short pairs of crossing links. The signal cluster's centre is only
// used to synchronise the phase. Hold before the first approach node.
export const pioneerBox={light:[-14409,431],stop:11.5}
export function atPioneerBox(x,z){
 return x>=-14418&&x<=-14392&&z>=406&&z<=457
}
// The 12 m coach swings its tail out over the centre stripe where
// Nanyang Drive turns south towards CEE. Taper the opposing lane into the
// available verge. This is an estimated turning allowance, not a survey.
const libraryRoads=new Set([12715,73041,75070,103520,103525,103526,140784])
export function nanyangFlare(x,z,u,v,id){
 // Passenger cars use the same additional pavement around the CEE
 // turn as the campus buses, including the sweep of the rear corners.
 if(x>=-15791&&x<=-15609&&z>264&&z<331&&Math.abs(u)>.68&&libraryRoads.has(id)){
  const d=passingMargin(x,u>0)
  if(d>0)return d
 }
 // East of ADM the two one-way roads meet on the same centre node
 // (-15071.1,6). A 12 m coach needs space for its overhang here.
 if(x>=-15099&&x<=-15052&&z>=-4&&z<25&&Math.abs(u)>.62){
  return 1.1*Math.max(0,Math.min(1,(x+15099)/19,(-15052-x)/15))
 }
 // South campus, where the six-metre carriageway changes heading by
 // 15 degrees. The front overhang reaches the opposite half of the road
 // before the coach can straighten. Follow the verge on the returning lane.
 if(x>=-15638.5&&x<=-15563.8&&z>1062&&z<1119&&u<-.65&&v<-.1){
  return 1.2*Math.max(0,Math.min(1,(x+15638.5)/47.8,(-15563.8-x)/18))
 }
 if(x< -15766||x> -15735||z<305||z>360)return 0
 if(v<-.88&&Math.abs(x+15764.7-(z-309.1)*.081)<1){
  return 1.32*Math.max(0,Math.min(1,(360-z)/49))
 }
 if(u<.88||z>311)return 0
 return 1.35*Math.max(0,Math.min(1,(x+15765)/8,(-15735-x)/13))
}
// Lien Ying Chow Drive, Hall 2. The stop pole (OSM node 410467816)
// and shelter 1568134613 face the one-way bus lane 537466758. The route
// relation generalises the shared road. Use a 12 m coach turning path
// between the mapped ends and keep the source stop coordinate for lookup.
export function curve(a,b,c,d,n){
 const points=[]
 for(let i=1;i<=n;i++){
  const t=i/n,v=1-t
  for(let j=0;j<2;j++)points.push(10*(v*v*v*a[j]+3*v*v*t*b[j]+3*v*t*t*c[j]+t*t*t*d[j]))
 }
 return points
}
const throat=[-14914.8,128.3],taper=[-14942.7,130.9],bay=campusBays['27311']
const bend=[-14971.53,116.35],join=[-14982.3,101.2]
const entry=[...curve(throat,[-14923.1,126.15],[-14934.7,130.4],taper,21),
 ...curve(taper,[-14947.4,131.19],[-14950.7,130.01],bay,10)]
const exit=[bay[0]*10,bay[1]*10,...curve(bay,[-14963.9,125.42],[-14968.8,124.2],bend,17),
 ...curve(bend,[-14973.85,109.7],[-14976.9,105.63],join,15)]
// Splice tangent approaches at the original decimetre link vertices.
// LTA yellow bus zones 13540962 / 13483083 bound the two Pioneer bays.
const spms=[-15417.3,1111.1],spmsExit=[-15362.7,1097.58]
const approaches={
 '27321':[[-14207.7,761.6],[-14277,677.2],[-14291.6,667.3],[-14318.2,633.8],[-14322.4,620.6],[-14333.4,604.6]],
 '27291':[[-14855.1,303.5],[-14854.7,291.4],[-14857.64,274.3],[-14854.1,240.7],[-14850.3,236],[-14849.7,209]],
 '27221':[[-15753.8,391.5],[-15751.7,404.4],[-15746.5,414.8],[-15745.5,436.4],[-15750.3,444],[-15751,458.8]],
 '27231':[[-15679.1,815.3],[-15676.9,839],[-15669.05,860.3],[-15666.6,891.4],[-15670.15,897.4],[-15669,911.2]],
 '27251':[[-15221.4,1027.2],[-15181,996.65],[-15190.4,997.9],[-15155,967.7],[-15147.3,961.6],[-15129.9,948.1]],
 '27261':[[-14851.1,726.6],[-14830.4,710],[-14830.5,703.4],[-14798.5,683.2],[-14796.2,683.3],[-14779.1,675]],
 '27329':[[-14299.5,615.6],[-14282.8,638.15],[-14268.41,649.5],[-14244.2,679.11],[-14232.3,696.8],[-14190.8,748.2]]
}
const incoming={'27311':[throat,entry]},outgoing={'27311':[join,exit]}
for(const [id,[a,b,c,d,e,f]] of Object.entries(approaches)){
 const centre=campusBays[id]
 incoming[id]=[a,curve(a,b,c,centre,30)]
 outgoing[id]=[f,[centre[0]*10,centre[1]*10,...curve(centre,d,e,f,30)]]
}
// LTA's SPMS reference point precedes the marked bus bay. Keep the
// old approach on Nanyang Drive until the turn into the north-side lane.
const school=campusBays['27241'],merge=[-15330.3,1089.7]
incoming['27241']=[[-15481.2,1116.7],[-154675,11160,-154478,11141,-154368,11130,-154173,11111,
 ...curve(spms,[-15403.1,1109.4],[-15402.4,1104.5],school,22)]]
outgoing['27241']=[merge,[school[0]*10,school[1]*10,...curve(school,[-15373,1097.93],[-15369,1097.87],spmsExit,14),
 ...curve(spmsExit,[-15347.1,1096.91],[-15344.4,1094.8],merge,18)]]
function anchor(link,[x,z]){
 return link.findIndex((v,i)=>!(i%2)&&v===Math.round(x*10)&&link[i+1]===Math.round(z*10))
}
// Smooth both bus paths through the fork, preserving the stops and
// the straight approach at either end. Follow opposite left kerbs.
function admBend(link,a,b,c,d){
 const i=anchor(link,a),j=anchor(link,d)
 return i>=0&&j>i?[...link.slice(0,i+2),...curve(a,b,c,d,34),...link.slice(j+2)]:link
}
const easing=(x,start,end)=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,(x-start)/(end-start))))
function passingMargin(x,east){
 const centre=.59*easing(x,-15609,-15645)*easing(x,-15756,-15739)
 const turn=east?2.05*easing(x,-15736,-15761)*easing(x,-15791,-15766):0
 return centre+turn
}
export function libraryLink(link,from,to){
 if(!link)return link
 const east=from==='27051'&&to==='27219'
 if(!east&&!(from==='27211'&&to==='27221'))return link
 // The two single carriageways outside Lee Wee Nam Library share a
 // centre node with the two-way section of Nanyang Drive. Keep to the
 // left kerb through the fork, including the long front overhang. At
 // the source node buses 179 and 199 were only 1.4 metres apart.
 if(from==='27211'&&to==='27221')link=admBend(link,[-15565.2,246.5],[-15587,259.19],[-15614.7,274.34],[-15634.9,286.7])
 if(from==='27051'&&to==='27219')link=admBend(link,[-15636.5,284.1],[-15626.6,278.05],[-15616.35,271.43],[-15607.6,266.4])
 return link.map((v,i)=>i%2&&v>2600&&v<3310?v+(east?-10:10)*passingMargin(link[i-1]/10,east):v)
}
export function campusLink(link,from,to){
 if(from==='27311'&&to==='27061')link=admBend(link,[-15052.1,21.8],[-15067.4,8.48],[-15082,1.5],[-15098.6,-1.6])
 if(from==='27069'&&to==='27209')link=admBend(link,[-15098.2,-4.6],[-15082.5,-2.6],[-15074.6,.67],[-15061.8,7.8])
 if(outgoing[from]){
  const [point,tail]=outgoing[from],k=anchor(link,point)
  if(k>=0)link=[...tail,...link.slice(k+2)]
 }
 if(incoming[to]){
  const [point,head]=incoming[to],k=anchor(link,point)
  if(k>=0)link=[...link.slice(0,k+2),...head]
 }
 return link
}
// The outer lanes at the end of Jalan Gali Batu give a long vehicle
// enough room for a single turn. Start steering before the last OSM node.
function galiReturn(src){
 const i=src.indexOf(-73199)
 if(i<2||src[i+1]!==-48781||src[i+12]!==-73347)return src
 const points=[]
 const radius=11.95,angle=-.127
 for(let j=0;j<=36;j++){
  const h=angle-j*Math.PI/36
  points.push(10*(-7328.62+radius*Math.cos(h)),10*(-4874.9+radius*Math.sin(h)))
 }
 return [...src.slice(0,i),...points,-73383,-48541,-73308,-48328,...src.slice(i+14)]
}
export function coachBends(src){
 let line=src[0]===-70580&&src[1]===-45372?galiReturn(src):src
 for(let i=2;i+3<line?.length;i+=2){
  // The returning bus merges into the roundabout before the first
  // recorded ring vertex. Two tangent circles avoid a sharp left-right flick.
  if(line[i]===-144961&&line[i+1]===3469&&line[i+4]===-145036&&line[i+5]===3434){
   const R=10.71,X=-14495.87,Z=335.66,A=-14497-R
   const angle=Math.acos((X-A)/(2*R)),B=Z+2*R*Math.sin(angle),pts=[]
   const arc=(x,z,a,b,n)=>{for(let j=0;j<=n;j++){
    if(j===0&&pts.length)continue
    const h=a+j/n*(b-a)
    pts.push(10*(x+R*Math.cos(h)),10*(z+R*Math.sin(h)))
   }}
   arc(A,B,0,-angle,11)
   arc(X,Z,Math.PI-angle,Math.PI-.336,8)
   line=[...line.slice(0,i),...pts,...line.slice(i+8)]
   i+=pts.length-2
   continue
  }
  const spec=byKey.get(line[i]*100000+line[i+1])
  if(!spec)continue
  const [x,z,r,prior,after]=spec,a=i-2*prior,b=i+2*after
  if(a<2||b+3>=line.length)continue
  const dx=x-line[a-2],dz=z-line[a-1],ex=line[b+2]-x,ez=line[b+3]-z
  const u=Math.hypot(dx,dz),v=Math.hypot(ex,ez)
  const theta=Math.atan2(dx*ez-dz*ex,dx*ex+dz*ez)
  if(Math.abs(theta)<.77||Math.abs(theta)>2.16)continue
  const t=Math.tan(Math.abs(theta)/2)
  const d=Math.min(r*10*t,u-3,v-3)
  if(d<67)continue
  const radius=d/t*Math.sign(theta),sx=x-d*dx/u,sz=z-d*dz/u
  const cx=sx-radius*dz/u,cz=sz+radius*dx/u
  const pts=[],n=Math.ceil(Math.abs(theta)*10)
  for(let j=0;j<=n;j++){
   const h=j*theta/n,c=Math.cos(h),s=Math.sin(h)
   pts.push(cx+(sx-cx)*c-(sz-cz)*s,cz+(sz-cz)*c+(sx-cx)*s)
  }
  line=[...line.slice(0,a),...pts,...line.slice(b+2)]
  i=a+pts.length-2
 }
 return line
}
