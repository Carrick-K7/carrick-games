// One physical map. Modes refer to named control points and deploy lines.
export const coast={name:'东岬港',x:108,z:230,groundX:112,groundZ:234}
export const sites={
 rail:{x:0,z:128,r:16,label:'南堤货站'},
 lock:{x:0,z:44,r:13.5,label:'船坞闸口'},
 transfer:{x:9,z:-7,r:12,label:'转运大厅'},
 office:{x:-6,z:-58,r:13,label:'港务中心'},
 tanks:{x:-53,z:-111,r:16,label:'西岸油库'},
 pump:{x:15,z:-151,r:15,label:'北堤泵房'}
}
// [sector, south deployment, north deployment, approaches (x, south z, north z)]
const lanes=[
 ['rail',[0,207],[0,66],[[-34,133,120],[0,141,114],[34,136,120],[16,130,126]]],
 ['lock',[0,107],[-16,-24],[[-22,45,40],[0,56,33],[19,49,40],[10.8,45,41]]],
 ['transfer',[41,49],[34,-69],[[-8,3,-7],[8,2,-18],[26,-1,-5],[17,9,-21]]],
 ['office',[-41,4],[-14,-121],[[-22,-54,-63],[-6,-55,-71],[11,-58,-62],[1,-52,-70]]],
 ['tanks',[-60,-46],[-50,-178],[[-79,-105,-114],[-53,-109,-113],[-31,-102,-114],[-63,-104,-125]]],
 ['pump',[13,-91],[15,-217],[[-12,-138,-157],[15,-142,-164],[39,-145,-154],[15,-130,-130]]]
]
export const breakthrough={
 seconds:540,tickets:150,timeBonus:70,ticketBonus:50,
 zones:lanes.map(([site,south,north,routes],i)=>({...sites[site],site,id:String.fromCharCode(65+i),south,north,routes}))
}
export const ramps=[{x:17.5,z:44},{x:-35,z:128},{x:60,z:28},{x:-79,z:-111},{x:40,z:-150}]
export const tracks=[-22,22]
export const tracksZ=143
export function sectorName(p){
 if(p.z>187)return '南部编组场'
 if(p.z< -191)return '北堤后勤站'
 if(p.z>99)return p.x>53?'南堤机修区':p.x< -54?'货运支线':'南堤货站'
 if(p.z< -129)return p.x< -40?'西岸后场':'北堤泵房'
 if(p.z< -85&&p.x< -25)return '西岸油库'
 if(p.x< -47)return '西侧栈场'
 if(p.x>47)return '东岸高架'
 return coast.name
}
export function expand(boxes,put){
 // Keep the central docks intact. Major landmarks are also solids.
 const add=(x,z,w,d,h,c=1)=>put('depot',x,z,w,d,h,c)
 const screen=(x,z,w=4.2)=>put('panel',x,z,w,.26,2.4)
 const bar=(x,z,w=6,d=1)=>put('block',x,z,w,d,1.13)
 const load=(x,z,c=1,side=false,stack=1)=>{
  for(let i=0;i<stack;i++)put('container',x,z,side?12:3,side?3:12,3.05,(c+i*3)%6,3.05*i)
 }
 for(const side of [-1,1]){
  // Two trains with generous crossovers beneath the station canopy.
  for(const [i,z] of [184,158,145,111].entries())put('wagon',side*22,z,3.65,11.4,4.1,(i+(side>0))%3)
  for(const z of [114,128,142])put('truss',side*11,z,1.06,1.2,10)
  for(const z of [120,136])bar(10*side,z,1,5)
  screen(6*side,144);screen(6*side,112)
  bar(10*side,160);bar(4.7*side,125,3.6)
  add(43*side,172,18,20,8.3,2)
  add(49*side,109,19,16,7.3,3)
  load(41*side,151,2,true);load(65*side,138,1,false,2)
  for(const z of [98,149,171,187])load(89*side,z,z%6,true,z===171?2:1)
  for(const z of [121,162,181])bar(69*side,z,8)
  put('car',side*30,106,2.35,5.2,2.38,+ (side===1))
  for(const z of [122,138])load(side*29,z,side>0?3:4)
 }
 put('ceiling',0,128,26,32,.38,0,9.8)
 put('car',5.8,151,2.35,5.2,2.19,1)
 put('car',-13,104,5.2,2.35,2.38,0)
 bar(-6,153);bar(6,103);bar(-4,132,4)
 // A line of tanks and overhead pipe bridges marks the oil terminal.
 for(const [x,z,s,h] of [[-67,-96,13,13],[-39,-96,13,13],[-68,-126,13,13],[-37,-127,13,13],[-94,-105,12,15],[-92,-131,16,17],[58,-118,16,13],[81,-115,16,16],[80,-137,14,14]]){
  put('tank',x,z,s,s,h)
 }
 for(const x of [-64,-42])for(const z of [-117,-105])put('truss',x,z,1,1,7)
 bar(-61,-111,1,6);bar(-45,-110,1,5);bar(-56,-116,4);bar(-49,-106,4)
 screen(-57,-90);screen(-49,-132)
 put('car',-21,-103,5.2,2.35,2.19,1)
 // Pump works, a glazed hall in the north and pumping galleries either side.
 for(const s of [-1,1]){
  add(15+s*42,-171,17,14,8.4,2)
  for(const x of [6,26]){
   screen(x,-151+17*s);bar(x,-151+23*s,5)
  }
  bar(15+18*s,-151,1,5)
  for(const z of [-150,-136,-182])load(s>0?(z===-136?64:68):-50,z,s>0?1:5,true)
  load(89*s,-166,2,true,2)
  add(87*s,-184,21,12,9.8,3)
 }
 add(-71,-162,17,18,8,1)
 add(34,-111,17,14,7.4,1)
 bar(-11,-126);bar(18,-119);bar(-3,-179)
 put('car',-3,-133,2.35,5.2,2.19,1)
 for(const x of [-9,7,19])load(x,-104,4,true)
 // West and east quays. Named cross aisles connect the old curb to the new edge.
 for(const s of [-1,1]){
  for(const [j,z] of [-71,-32,11,61].entries()){
   const x=s*(87+(j%2)*3)
   if(j%2===(s>0?1:0))add(x,z,17,21,7.5+j,1+j%3)
   else for(const k of [-1,1])load(x+k*4,z,1+j,false,2)
   load(71*s,z+11,(3+j)%6,true)
   load(55*s,z-9,2+j%3,true,2)
   bar(67*s,z-11,1,7)
   screen(s*77,z-16)
   bar(91*s,z+17,6)
   if(j===0||j===2)put('car',s*53,z+4,2.35,5.2,2.38,0)
  }
 }
 for(const [x,z] of [[54,59],[-56,19],[76,-65],[-67,68],[39,126],[-44,125],[11,-117],[-25,-154]])bar(x,z,6)
 for(const r of ramps.slice(1)){
  for(let i=-10;i<=10;i++)put('deck',r.x,r.z+Math.sign(i)*(6.5+Math.abs(i)),6.2,i?1:14,i?(10.5-Math.abs(i))*.24:2.4)
 }
 // Curated prop clusters. Preserve the service lanes and both deployment pads.
 for(const [i,[x,z]] of [[-12,166],[-16,141],[12,130],[-6,121],[4,134],[14,98],[-7,108],[33,115],[5,155],[-35,159],[52,141],[-53,133],[62,175],[-63,110],[-6,-112],[-50,-115],[-55,-107],[-48,-120],[-58,-103],[-32,-116],[20,-131],[10,-171],[-19,-140],[33,-159],[50,-134],[-64,-149]].entries()){
  const n=i%3?1:2
  put('crate',x,z,1.65,1.65,n*1.48,n)
  put('crate',x+1.85,z,1.65,1.65,1.48,1)
  if(i%2)put('drum',x-.63,z+1.52,.85,.85,1.23)
 }
 for(const s of [-1,1])for(let j=0;j<7;j++){
  const z=-76+j*26
  const x=s*(j%2?76:63)
  if(!boxes.some(b=>Math.abs(b.x-x)<b.w/2+3&&Math.abs(b.z-z)<b.d/2+3)){
   put('crate',x,z,1.65,1.65,2.96,2);put('drum',x+1.51,z,.85,.85,1.23)
  }
 }
}
