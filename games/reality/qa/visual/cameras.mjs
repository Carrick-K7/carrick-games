// Fixed world coordinates, metres and radians. Never refit to a new mesh.
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const street=JSON.parse(readFileSync(new URL('./street-poses.json',import.meta.url)))
export function aim(x,z,X,Z,y=1.67,target=1.52,fov=1.08){
 return [x,y,z,Math.atan2(X-x,z-Z),Math.atan2(y-target,Math.hypot(X-x,z-Z)),0,fov,.65]
}
export function cameras(group){
 const result={}
 const take=(id,cam,modes=[0,2])=>{
  for(const mode of modes)result[id+mode]=cam.with(5,mode)
 }
 if(group==='boon'||group==='rail'){
  // Original western sawtooth and eastern end-on berths in 22009.
  // These numbers are independent of the generated fittings and trims.
  const c=Math.cos(-.34557),s=Math.sin(-.34557)
  const map=(x,z)=>[-12746.6+c*x-s*z,1182.5+s*x+c*z]
  const from=(x,y,z,u,v,d,f)=>aim(...map(x,z),...map(u,d),y,v,f)
  if(group==='rail'){
   const u=-32.8+1.34
   for(let j=0;j<=24;j++){
    const x=u+(j-12)*.064
    take('sweep'+String(j).padStart(2,'0')+'-',from(x,.929,10.99,x,.929,9.2,.868))
   }
  }else{
   for(let i=0;i<15;i++){
    const name='b'+String(i+1).padStart(2,'0')+'-'
    const x=-72+i*19.6,v=5.65-6.2*(i-6)
    const gate=i<6?from(x,1.67,15,x,2.4,2.1,1.04):from(62.03,1.67,v+2.72,69.8,2.19,v+2.72,1.123)
    const seat=i<6?from(x+4.67,1.52,6.48,x+5.7,.745,4.2,.96):from(63.55,1.5,v+1.26,65.59,.813,v-.526,.918)
    const board=i<6?from(x+.728,1.74,6.19,x,3.35,2.31,.757):from(66.31,1.74,v+1.61,69.566,3.06,v,.896)
    take(name+'line-',gate,[0,1,2])
    take(name+'seat-',seat)
    take(name+'sign-',board)
   }
   take('from-west-',from(-54.65,1.67,12.7,-30,2.17,7.32,1.141))
   take('from-east-',from(60,1.67,8.4,63,1.71,-29.92,1.152))
   take('from-mrt-',from(2.5,1.67,57.1,2.5,2.29,32.5,1.135))
   take('from-alighting-',from(51.25,1.67,-28.59,48.46,2.51,-27,1.211))
   take('from-works-',from(59,1.67,-51.5,62.7,2.28,-52.81,1.147))
   take('from-service-',from(64.8,1.67,16.19,65.48,1.75,20.73,1.16))
   take('from-shop-',from(56.39,1.67,16.28,61.17,1.96,17.36,1.07))
   take('from-paving-',from(-31.32,1.67,10.76,-31.55,.124,8.98,1.064))
   take('from-joist-',from(-35.16,1.67,6.17,-32.63,4.14,4.17,1.258))
   take('from-rail-',from(-32.48,1.327,9.7,-31.49,.942,8.53,.879))
   take('from-dais-',from(-33.97,1.167,9.72,-34.141,.19,9.12,.847))
   take('from-bus-',from(-36.65,2.3,-1.94,-32.56,2.29,2.1,.968))
   take('from-high-',from(-80,2.943,-.519,-88,5.71,-1,.857))
   take('from-bend-',from(-83.6,2.595,-4.987,-91.6,5.742,-4,.894))
   take('from-throat-',from(91.548,2.774,-72.42,92,5.519,-82,.71))
   take('from-side-',from(43.27,2.07,-41.862,49.3,3.08,-41,.973))
  }
 }
 if(group==='sg'||group==='sz'){
  const bank=JSON.parse(readFileSync(new URL('./'+group+'-poses.json',import.meta.url)))
  for(const [name,cam] of Object.entries(bank))take(name+'-',cam)
 }
 if(group==='radar')return Object.fromEntries(Object.entries(cameras('sg')).filter(([,cam])=>cam[5]===0))
 if(group==='lane'||group==='cabedge'||group==='fleetedge'||group==='serviceedge'){
  const bank=JSON.parse(readFileSync(new URL('./sg-poses.json',import.meta.url)))
  // A vehicle crossing both horizontal edges, with traffic on the
  // opposite grade in the side mirrors. Vehicle positions change by ID.
  for(const stop of [0,11])for(let i=0;i<=16;i++){
   take(group+stop+'-'+String(i).padStart(2,'0')+'-',bank['sg-bus-179-s'+stop])
  }
 }
 if(group==='street')for(const [name,pose] of Object.entries(street))take(name,aim(...pose))
 if(group==='neighbours'){
  take('theatre',[-319,13,-3653,-.69,-.1,0,1.11])
  take('roadside',[-330,1.7,-3535,.55,-.136,0,1.097])
  take('plaza',[-117,1.74,-3665,.21,-.113,0,1.17])
 }
 if(group==='foyer'||group==='portico'){
  // 3B at street level. Survey the wall from its fixed footprint,
  // independently of the two new door leaves and reception counter.
  const x=-105.4425,z=-3634.413,a=-1.5646241586680998
  const u=Math.cos(a),v=Math.sin(a)
  const from=(l,d,h,H,t=0,fov=1.09)=>aim(x+l*u-d*v,z+l*v+d*u,x+t*u,z+t*v,h,H,fov)
  if(group==='portico'){
   // Cross the centre panel without losing the left stem of the B
   // behind one of the uprights. The door seam stays in view as well.
   for(let i=0;i<=24;i++){
    const l=-.544+(i-12)*.07
    take('reveal'+String(i).padStart(2,'0')+'-',from(l,4.8,1.67,1.67,l))
   }
  }else{
   take('straight',from(-1.33,6.67,1.67,2.48),[0,1,2])
   take('near',from(0,4,1.67,1.85),[0,1,2])
   take('right',from(9,4.6,1.6,2.47))
   take('left',from(-8,5,1.72,2.34))
   take('upper',from(.8,16,3.41,3.5))
   take('low',from(-4.45,3.3,.7,1.23))
   take('wide',from(0,19,1.71,3.3))
   take('street',from(-9,11,1.71,2.24))
   take('trim',from(1.1,2.5,1.6,3.38))
   take('grip',from(-.624,.978,1.39,1.359,-.149))
   take('travertine',from(-4.83,.674,1.443,1.634,-4.26))
   take('plant',from(1.98,1.101,1.702,1.585,2.45))
   take('sill',from(.975,2.283,1.535,.31,.08))
   take('reception',from(-1.056,1.739,1.69,1.541,-.942,.87))
   take('twins',from(-1.841,2.051,1.609,2.56,-.613,1.21))
   take('directory',from(-.344,5.719,1.72,6.277,.314,.719))
  }
 }
 if(group==='b203'||group==='walkway'){
  // 3B Deck, B203. Local +Z faces the promenade.
  const x=-127.64237114552989,z=-3612.4869625074684,a=.006025153817419614
  const u=Math.cos(a),v=Math.sin(a),floor=7.56
  const from=(l,d,h,H,t=l,fov=1.08)=>aim(x+l*u-d*v,z+l*v+d*u,x+t*u,z+t*v,floor+h,floor+H,fov)
  if(group==='walkway'){
   for(let i=0;i<=24;i++){
    const l=(i-12)/12
    take('walk'+String(i).padStart(2,'0')+'-',from(l,1.584,1.635,1.762,l))
   }
  }else{
   take('baker',from(0,7.7,1.635,1.635-.102*7.7,0,1.187),[0,1,2])
   take('promenade',from(-6.785,4.15,1.653,1.567,-.771,1.12))
   take('service',from(.512,1.367,1.643,1.555,.28))
   take('shelves',from(-3.125,2.439,1.645,1.318,-3.337))
   take('shortbread',from(2.19,1.115,1.437,1.184,2.657))
   take('crumb',from(-2.23,.498,1.465,1.304,-2.35,.947))
   take('proof',from(4.053,.589,1.591,1.298,3.931,.996))
   take('light',from(-2.53,1.226,1.601,1.945,-2.263,1.213))
   take('across',from(5.142,1.837,1.678,1.503,1.922,1.24))
   take('signboard',from(.743,3.622,1.635,2.63,.012,1.241))
  }
 }
 if(group==='bore'){
  // Interior controls from dist/validation/tunnel-signs/cameras.json.
  // No exterior road should receive reflections through a closed deck.
  take('t3670-', [2680.4285006699797,-4.9,4418.32507403985,-2.474091789287671,-.06,0,.92,.48])
  take('t2412-', [8248.416716164393,-4.9,1559.0721962949397,.8046393187381419,-.06,0,.92,.48])
  take('t4340-', [7005.052285443016,-4.9,2996.6631544554834,-1.934096182732261,-.06,0,.92,.48])
 }
 if(group==='paving'||group==='flow'){
  const west=[-13139.3,2.042,1381.5,-1.6138,.052,0,1.07,.5]
  const shuttle=[-15724.9,2.042,601.2,2.7241,.03706,0,1.07,.5]
  const boulevard=[3935.9672718221755,2.042,7992.260766724239,-1.0259767375844846,.052,0,1.07,.5]
  if(group==='flow'){
   for(let i=0;i<=24;i++){
    const d=i-12
    take('rainWalk'+String(i).padStart(2,'0')+'-',
     west.with(0,west[0]+d*Math.sin(west[3])).with(2,west[2]-d*Math.cos(west[3])))
   }
  }else{
   const shots={
    West:west,Stop:shuttle,Bay:boulevard,
    Rake:west.with(1,.44).with(4,.326),
    Kerb:west.with(1,1.185).with(3,-1.977).with(4,.366),
    Mineral:shuttle.with(1,.387).with(4,.769).with(6,.893),
    Climb:[-7663.60154,7.82771,55.59884,-2.49425,.19057,0,1.06,.5],
    Apron:[-7688.69935,6.18253,88.80048,-2.49971,.27069,0,1.06,.5],
    Taper:[17297.96,1.673,-2750.67,.72198,.148,0,1.06,.5],
    Orchard:[1119.7,1.673,4863.3,2.04863,.18,0,1.06,.5]
   }
   for(const [key,pose]of Object.entries(shots)){
    take('dry'+key,pose)
    take('rain'+key,pose)
   }
  }
 }
 if(group==='axle'||group==='rotation'){
  const bus={x:-13595.199997702426,z:1385.4020953896984,h:-1.5719375709554044,i:79,pitch:0,elev:.072,limit:50,
   spec:'bus',model:'A22',operator:'SBST',route:'179',dest:'Boon Lay Int',clock:'12:35',gear:1,door:0,v:0,steer:0,travel:0}
  const side=(a,d,eye,look,forward,fov)=>{
   const yaw=bus.h+a
   return [bus.x-Math.sin(yaw)*d+Math.sin(bus.h)*forward,bus.elev+eye,bus.z+Math.cos(yaw)*d-Math.cos(bus.h)*forward,
    yaw,Math.atan2(eye-look,d),0,fov,.59]
  }
  const across=Math.PI/2
  const vehicle=(key,cam,pose={},inside=false,modes=[0,2])=>take(key,[...cam,{...bus,...pose},inside],modes)
  const close=side(across,3.08,.68,.5,3.32,.68)
  if(group==='rotation'){
   for(let i=0;i<=24;i++){
    // 90 degrees of rotation in 24 equal steps. Centre and camera are
    // fixed to the rolling rig, letting the tyre balance mark trace an arc.
    vehicle('spin'+String(i).padStart(2,'0')+'-',close,{travel:.498*Math.PI*i/48})
   }
  }else{
   const stop=side(across+.24,5.9,1.67,1.22,3.67,.95)
   vehicle('kerb',stop,{},false,[0,1,2])
   vehicle('board',stop,{door:1,open:true})
   vehicle('complete',side(across+.42,10.18,1.63,1.58,0,.79),{door:1,open:true})
   vehicle('rim',close)
   vehicle('leftTurn',close,{steer:-.59})
   vehicle('rightTurn',close,{steer:.59})
   vehicle('driverSide',side(-across,3.08,.68,.5,3.32,.68))
   vehicle('drive',side(across,3.08,.68,.5,-2.58,.68))
   vehicle('offside',side(-across,3.08,.68,.5,-2.58,.68))
   vehicle('dish',side(across+.27,2.41,.51,.5,-2.86,.68))
   vehicle('brake',side(across-.41,2.41,.51,.5,3.79,.68),{steer:.37})
   vehicle('partner',stop,{model:'B9TL'})
   vehicle('cockpit',[-13599.917729591707,1.8030000000000002,1384.76347905662,-1.5949375709554043,.263,0,1.2189444444444446,.59],{},true)
  }
 }
 if(group==='medicine'||group==='driveby'){
  const from=(short,u,d,y,to,height,fov=1.08)=>{
   const [x,z,a,b]=short?[-15718.95,651.35,-.3761309602286652,-.9265665117828629]:
    [-15734.1,610.95,-.33574552671773317,-.9419527277358626]
   return aim(x+a*u-b*d,z+b*u+a*d,x+a*to,z+b*to,y,height,fov)
  }
  if(group==='driveby'){
   for(let i=0;i<=24;i++){
    const s=-21.16+i*.15
    take('lab'+String(i).padStart(2,'0')+'-',from(false,s,8.25,1.67,s,5.5))
   }
  }else{
   const bank=JSON.parse(readFileSync(new URL('./sg-poses.json',import.meta.url)))
   take('s13',bank['sg-bus-179-s13'])
   take('school',from(false,-10,24.4,1.75,1,10.62,1.19),[0,1,2])
   take('corner',from(false,-24,17,2,-17,9.51))
   take('slope',from(false,-8.7,8.91,1.67,.3,6.23))
   take('door',from(false,.54,6.77,1.68,0,4.42))
   take('wing',from(true,2.42,18.34,1.67,0,11.3))
   take('students',from(true,11.32,8.44,1.68,-1.76,6.55))
   take('sill',from(true,3.11,1.98,1.68,2.33,4.63))
   take('glass',from(false,.67,3.15,5.86,1.21,5.68))
   take('return',from(false,-28.45,4.92,10.37,-26.56,10.66))
   take('top',from(true,-1.32,9.37,22,0,21.46))
   take('whole',from(false,-16,28.65,13.24,-16.41,11.37,1.46))
  }
 }
 if(group==='deck'||group==='frontage'){
  // JM16 centre and frontage as recorded before cutting the upper floors.
  const c=-.9967479138101977,s=.08058285372843638
  const world=(u,d)=>[-13120.2+u*c+d*s,1396.15+u*s-d*c]
  const from=(u,d,y,a,b,target,fov=1.08)=>aim(...world(u,d),...world(a,b),y,target,fov)
  if(group==='frontage'){
   for(let i=0;i<=24;i++){
    const u=10.95-i*.305
    take('track'+String(i).padStart(2,'0')+'-',from(u,-10.31,1.67,u,0,5.8))
   }
  }else{
   take('arrival',from(18.81,-5.35,1.34,18.76,2.6,1.39,1.164))
   take('marked',from(0,11.3,1.34,0,22,1.14))
   take('foot',from(17,-8.3,1.67,13,0,5.11))
   take('overview',from(-2.3,-32.7,1.87,0,0,8.12,1.28))
   take('atGrade',from(-11.4,-16.8,1.7,1,0,6.17))
   take('wide',from(-34.31,-18.3,2.7,-8.4,0,7.1,1.2))
   take('edge',from(40.98,-7.76,1.77,32.2,0,6.2))
   take('rail',from(8.74,-5,4.845,7.24,2.19,4.768))
   take('front',from(1.16,-11.5,5.55,2.46,1,5.39),[0,1,2])
   take('side',from(51.5,17.1,4.59,40.3,16.5,6.12))
   take('left',from(-49.95,19,7.77,-40.3,16,7.72))
   take('rear',from(-3.12,47,6.12,.3,33.16,8.21))
   take('label',from(.2,-9,13.62,0,0,13.19))
   take('roof',from(20,-21,19.63,9,9.1,11.63))
  }
 }
 if(group==='tailor'||group==='arcade'){
  // 78 Tanjong Pagar Road. The coordinate frame belongs to the road
  // recess, not to the original footprint wall above the walkway.
  const x=2648.805149692776,z=7901.158008452043,u=.3040401737931976,v=-.9526592112186824
  const from=(a,d,y=1.67,height=1.35,to=0,zoom=1.08)=>aim(x+a*u-d*v,z+a*v+d*u,x+to*u,z+to*v,y,height,zoom)
  if(group==='arcade'){
   for(let i=0;i<=24;i++){
    const s=1.08-i*.09
    take('arc'+String(i).padStart(2,'0')+'-',from(s,1.36,1.67,1.38,s))
   }
  }else{
   take('saved',[2649.7771710428297,1.67,7900.516629090241,-2.832661909666051,0,0,1.062,.65])
   take('window',from(0,1.79,1.58,1.397,0,1.29),[0,1,2])
   take('rack',from(-.88,1.61,1.62,1.43,-.15))
   take('menswear',from(1.09,1.43,1.62,1.42,.19))
   take('brass',from(.29,.804,1.413,1.16,.04))
   take('display',from(-.28,.538,1.582,1.248,-.32,1.23))
   take('portico',from(1.89,1.218,1.67,1.53,.26))
   take('sign',from(.04,1.531,1.64,2.24,0,1.22))
  }
 }
 if(group==='hall'||group==='slide'||group==='mail'||group==='hinges'){
  const [,,x,z]=street.B3
  const u=-.9838195801219376,v=.17916203216277257
  const from=(at,d,y=1.58,height=1.34,to=0,depth=0)=>aim(x+at*u-d*v,z+at*v+d*u,x+to*u+depth*v,z+to*v-depth*u,y,height)
  if(group==='mail'){
   take('approach',from(.24,.91,1.46,1.23,-1.32,1.15),[0,1,2])
   take('lower',from(-.41,.54,.81,1.13,-1.23,.72))
   take('upper',from(.73,.36,1.68,1.54,-1.18,1.12))
   take('lock',from(-.71,.36,1.54,1.43,-1.21,.59))
   take('skim',from(-1.01,.54,1.5,1.41,-1.21,.56))
   take('macro',from(-.51,.28,1.55,1.54,-1.21,.62).with(6,.34))
   take('plate',from(.16,.41,1.41,1.23,-1.21,.84).with(6,.53))
   take('roadside',from(0,6.8))
   take('distant',from(0,31))
  }else if(group==='hinges'){
   for(let i=0;i<25;i++)take('brim'+String(i).padStart(2,'0')+'-',from(-.83+i*.06,.41,1.55,1.42,-1.21,.85))
  }else if(group==='slide'){
   // A two metre sideways walk with the gaze kept parallel to the façade normal.
   for(let i=0;i<=24;i++){
    const s=(i-12)/12
    take('walk'+String(i).padStart(2,'0')+'-',from(s,2.44,1.6,1.31,s))
   }
  }else{
   take('B3',aim(...street.B3),[0,1,2])
   take('axis',from(0,2.5),[0,1,2])
   take('left',from(-1.8,2.1))
   take('right',from(1.8,2.1))
   take('low',from(.62,1.84,.86,1.32))
   take('close',from(0,1.1))
   take('post',from(.24,.91,1.46,1.23,-1.32,1.15))
   take('notice',from(-.43,1.04,1.61,1.34,1.34,1.25))
  }
 }
 if(!Object.keys(result).length)throw Error('Unknown visual scene '+group)
 return result
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const group=process.argv[2]||'hall'
 const city=['sz','b203','walkway','neighbours','foyer','portico'].includes(group)?'sz':'sg'
 let bank=cameras(group)
 if(group==='paving'&&process.argv[3]){
  const prefix=process.argv[3]
  if(prefix!=='dry'&&prefix!=='rain')throw Error('invalid road variant')
  bank=Object.fromEntries(Object.entries(bank).filter(([key])=>key.startsWith(prefix)))
 }
 console.log(JSON.stringify({basis:'4de2f0be9f49e7663548274d5773c10fa4a96720',city,group,cameras:bank}))
}
