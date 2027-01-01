import { mixerViews } from './mixer-views.mjs';
import { basinViews } from './basin-views.mjs';
import { loggiaViews } from './loggia-views.mjs';
import { bayViews } from './bay-views.mjs';
import { armoireViews } from './armoire-views.mjs';
import { dressingViews } from './dressing-views.mjs';
import { nightstandViews } from './nightstand-views.mjs';
import { casingViews } from './casing-views.mjs';
import { hemViews } from './hem-views.mjs';
import { quiltViews } from './quilt-views.mjs';
import { bowerViews } from './bower-views.mjs';
import { woolViews } from './wool-views.mjs';
import { lampViews } from './lamp-views.mjs';
import { chairViews } from './chair-views.mjs';
import { trayViews } from './tray-views.mjs';
import { stillLifeViews } from './still-life-views.mjs';
import { fireworkViews } from './firework-views.mjs';
// Metres, Y up, actual vertical FOV in degrees. Named poses are inspection eyes,
// not spawn points. Do not drag objects for a photo or borrow legacy seat state.
import { roofViews } from './roof-views.mjs';
import { sashViews } from './sash-views.mjs';
import { ascentViews } from './ascent-views.mjs';
import { ceilingViews } from './ceiling-views.mjs';
import { liningViews } from './lining-views.mjs';
import { softfloorViews } from './softfloor-views.mjs';
import { drapeViews } from './drape-views.mjs';
import { rugsViews } from './rugs-views.mjs';
import { runnerViews } from './runner-views.mjs';
import { airfoilViews } from './airfoil-views.mjs';
import { weltViews } from './welt-views.mjs';
import { porticoViews } from './portico-views.mjs';
import { rainStudies } from './weather-views.mjs';
import { atelierViews } from '../tests/atelier-views.mjs';
import { exteriorViews } from '../tests/exterior-views.mjs';
import { interiorViews } from '../tests/interior-inspection-views.mjs';
import { villaClockDarkness, villaClockScene } from '../src/villaHouseClock.ts';

export const light = Object.fromEntries([
  ['morning',450],['day',720],['late',990],['dusk',1110],['fire',1145],['night',1275],
  ['drawn',720],['rain',720,true],['wet-night',1275,true],['raking',1050,false,false],
].map(([key,minute,rain=false,lamps=true])=>[key,{minute,rain:+rain,lamps,
  darkness:villaClockDarkness(minute),timeOfDay:villaClockScene(minute),fireplace:key==='fire',closed:key==='drawn'}]));

// Retain the historic living-room-only 'drawn' study. The new textile
// studies set a measured openness at each of the three owners' windows.
for(const [key,shade] of [['pinch',.43],['closed',1],['bedtime',1]]){
  light[key]={...light[key==='bedtime'?'night':'day'],closed:shade===1,drapes:shade};
}

light.unlit={...light.night,lamps:false};

const eyes = [];
function eye(name, x,y,z, tx,ty,tz, fov=64) {
  eyes.push({ name,position:[x,y,z],target:[tx,ty,tz],fov });
}
for (const [id,x,floor,z,tx,tz,pitch,action] of [...atelierViews,...interiorViews,...exteriorViews]) {
  if ((action && action!=='crouch') || /^(scooter|puppy|cat-|parrot|rabbit|blue-parrot|cut-sward|perimeter-joinery|garage-mango-foot)/.test(id)) continue;
  const y=floor+(action?1.07:1.65);
  eye(id,x,y,z,tx,y+Math.hypot(x-tx,z-tz)*Math.tan(pitch),tz);
}
// The first group follows the walk from the drive into the west ground-floor room.
[
  ['drive',0,1.65,24,0,3.25,7],['porch',-4,1.65,16,1,2,8],['entry',.15,1.65,8.05,-8,1.38,3.8],
  ['entry-west',-1.7,1.65,5,-13,1.34,4],['salon',-14,1.65,8,-7,.95,1],
  ['window',-6.18,1.65,1.5,-12.4,1.38,8.7],['window-seat',-9.1,1.15,4.45,-15,1.35,8.6,58],
  ['curtain',-10.8,1.47,7.15,-11.95,1.33,8.79,47],['pelmet',-10.6,1.65,7.12,-11.6,3.07,8.79,48],
  ['oak',-13.25,.68,5.3,-15.1,.018,6.19,46],['oak-close',-14.2,.39,5.42,-14.59,0,5.58,44],
  ['soffit',-12.26,1.65,2.63,-10.6,3.2,5.11,57],['plaster',-14.82,1.53,7.14,-13.24,1.59,8.93,45],
  ['jamb',-14.74,1.65,7.92,-16.35,1.5,8.92,44],['sill',-15.34,.74,7.61,-16,.34,8.97,48],
  ['sofa',-7.46,1.42,1.87,-8,.71,5.8,54],['chaise',-11.45,1.22,3.38,-8.22,.55,5.43,49],
  ['saddle',-7.1,.96,4.65,-7,.6,5.9,49],['stitch',-8.07,.85,4.95,-8.18,.52,5.57,39],
  ['throw',-10.96,.98,4.11,-9.46,.52,5.46,43],['rug',-8.86,.47,2.19,-8.2,.045,3.49,51],
  ['table',-6.19,1.29,2.81,-7.6,.5,3.5,45],['books',-8.14,.94,2.63,-8.03,.47,3.55,47],
  ['hearth',-7.86,1.14,4.63,-10,1.15,.26,56],['brick',-10.26,.71,1.96,-10,.48,.2,48],
  ['mantel',-9.24,1.56,2,-10,1.51,.32,46],['lamp',-12.13,1.33,6.29,-10.8,1.32,6.8,47],
  ['tank',-4.58,1.23,2.14,-3.85,1.56,.35,52],['tank-edge',-5.9,1.29,1.27,-3.86,1.67,.44,50],
  ['gallery',.5,1.65,7.76,0,1.6,-11],['stair',-.9,1.65,2.1,.1,1.5,-4],
  ['upper',6.9,5.25,-9,0,4.75,-12],['landing',-.28,5.25,-13.3,-4.8,5.11,-12],
  ['kitchen',-17,1.65,-1.3,-7,1.1,-7],['worktop',-10.83,1.58,-6.9,-8.38,1,-8.3,53],
  ['dining',-12.6,1.65,-6.5,-18,.88,-4.55],['joinery',-7.43,1.35,-6.06,-7,.89,-8.2,51],
  ['faucet',-6.71,1.33,-7.59,-5.66,1.09,-8.27,42],['fridge',-4.5,1.52,-5.6,-3.08,1.28,-8.56,54],
  ['tea-hall',-16,1.65,-10.8,-19,1,-15.8],['tea-service',-18.5,1.04,-13.1,-18.5,.56,-14.76,49],
  ['tea-lamp',-17,1.57,-13,-15.8,1.46,-17.5,46],['laundry',-8.61,1.4,-14.53,-9.54,.71,-16.9,55],
  ['linen',-6.29,1.43,-16.04,-6.3,.98,-17.1,46],['robot',3.2,.63,-9,4.45,.09,-7],
  ['master',-12.5,5.25,7.7,-18.3,4.71,2.1],['master-seating',-14.9,5.25,6,-9.4,4.38,6.1],
  ['master-head',-15.72,4.85,2.93,-17.77,4.43,1.33,47],['dressing',-14,5.25,-1.2,-19,4.9,-5.5],
  ['wardrobe',-7.9,5.15,2.17,-9.15,4.96,.45,51],['ensuite',-5,5.25,-3.65,-10,4.88,-7],
  ['guest',-13.6,5.25,-14.7,-21.3,4.62,-11.1],['guest-door',-2.7,5.25,-14.7,-12,4.85,-14.7],
  ['guest-seating',-16,5.25,-13.9,-9,4.5,-13.8],['bath',8,5.25,-2.6,12.5,4.62,-5.65],
  ['basin',12.4,4.95,-1.56,11.44,4.51,-3.1,44],['library',18,5.25,-1.8,23,4.85,-5.61],
  ['reading',19.4,4.86,-3.75,22,4.52,-4.46],['study',23.6,5.25,-6,25.65,4.85,-8.34,48],
  ['upper-suite',20.5,5.25,3.3,24.6,4.35,6.9],['gym',7,1.65,-10.5,11.6,.9,-16],
  ['baize',13.2,1.65,-2.53,9.2,1,-3.8],['cinema',24,1.65,-10,22.6,1.36,-17],
  ['gaming',15.6,1.65,7.8,7,1.11,5],['empty-lounge',24,1.65,6.5,20,1.2,-6],
  ['roof',-5,8.85,5,5,8.28,-1],['roof-kitchen',7.5,8.85,-4.9,11.2,8.21,-6.2],
  ['roof-south',-15,8.85,6,-13,1.6,29],['roof-wing',23,8.85,4,65,3.1,-4],
  ['pool',-26,1.65,11,-32,.5,0],['waterline',-27.28,.46,6.44,-31.6,.03,2.1,54],
  ['pool-house',-38,1.65,13,-15,3.13,0],['north-eaves',-16,1.65,-26,-14,4,-17],
  ['east-eaves',26.65,1.65,12.8,21,4,-3],['west-garden',-19.5,1.65,23,-14,1.16,13],
  ['fruit',-10.21,1.65,15.1,-9.63,2.18,12.76],['vegetables',-1,1.65,24,-8,.56,18],
  ['grass',-29.8,.72,21.3,-32.7,.04,26.8,49],['fence',-34.75,1.26,30,-39.7,1.21,33,49],
  ['path',-.62,1.65,13.5,-.62,.5,20],['lawn',-20.55,.59,22.8,-14.2,.28,18],
  ['companions',-17,1.65,19.5,-14.5,.53,15.5],['shelter',-12.9,.87,20,-17,.56,15],
  ['drive-west',12,1.65,27,-13,3.21,8],['drive-east',-3.2,1.65,24,36,3.5,5],
  ['pond',-2,1.65,69,-14,.59,80],['verge',16,.62,90,18,.23,101],
  ['hills',26,5.2,117,20,5.45,146],['orchard',-10.2,1.65,26,-16.3,2,16],
  ['garage',49.7,1.65,.6,39,1.2,-5],['garage-front',43.2,1.65,25,45,4,-1],
  ['garage-east',67,1.65,17,50,3,-2],['garage-aisle',30,1.65,-6.65,61,1.2,-6.65],
  ['garage-gallery',45.5,1.65,-9.5,45.5,1,-16],['garage-lights',34.7,1.65,-7.8,42,6.52,-5],
  ['hangar',286,1.65,53,318,7.12,18],['hangar-skin',291.9,1.65,36,299,5.7,26],
  ['hangar-doors',321,1.65,55,318,5,38],['apron',105,1.65,87,157,3.2,60],
  ['g700',137,1.65,74,160,3,60],['g700-wing',179,1.65,42,160,3,58],
  ['g700-tail',167,1.65,39,160,4,58],['airside',190,1.65,89,134,3,62],
].forEach(args=>eye(...args));
for (const [name,x] of [['sedan',32.4],['pickup',38.25],['suv',46.9],['roadster',52.8],['cabriolet',58.8]]) {
  eye(name,x-2.36,1.35,1.35,x,.86,-2.6,51);
  eye(name+'-rear',x+2.14,1.4,-7.1,x,.74,-2.6,47);
  eye(name+'-profile',x-2.64,.96,-1.38,x,.91,-2.73,55);
}
export const cameras = Object.fromEntries(eyes.map(e=>[e.name,e]));
if (eyes.length<150 || eyes.length!==Object.keys(cameras).length || new Set(eyes.map(e=>e.position+'|'+e.target)).size!==eyes.length)
  throw Error('Incomplete or duplicate camera survey');
// Keep historical whole-house surveys comparable when adding focused routes.
export const originalViews=Object.keys(cameras);
export const downpour=Object.keys(rainStudies);
for(const key of downpour){
  if(Object.hasOwn(cameras,key))throw Error('Duplicate camera '+key);
  cameras[key]=rainStudies[key];
}
export const terrace=Object.keys(roofViews);
for(const key of terrace){
  if(Object.hasOwn(cameras,key))throw Error('Duplicate camera '+key);
  cameras[key]=roofViews[key];
}
export const glazing=Object.keys(sashViews);
for(const key of glazing){
  if(Object.hasOwn(cameras,key))throw Error('Duplicate camera '+key);
  cameras[key]=sashViews[key];
}
export const ascent=Object.keys(ascentViews);
for(const key of ascent){
  if(Object.hasOwn(cameras,key))throw Error('Duplicate camera '+key);
  cameras[key]=ascentViews[key];
}
export const ceiling=Object.keys(ceilingViews);
for(const key of ceiling){
  if(Object.hasOwn(cameras,key))throw Error('Duplicate camera '+key);
  cameras[key]=ceilingViews[key];
}
export const lining=Object.keys(liningViews);
for(const key of lining){
  if(Object.hasOwn(cameras,key))throw Error('Duplicate camera '+key);
  cameras[key]=liningViews[key];
}
export const softfloor=Object.keys(softfloorViews);
for(const key of softfloor){
  if(Object.hasOwn(cameras,key))throw Error('Duplicate camera '+key);
  cameras[key]=softfloorViews[key];
}
export const drape=Object.keys(drapeViews);
for(const key of drape){
  if(Object.hasOwn(cameras,key))throw Error('Duplicate camera '+key);
  cameras[key]=drapeViews[key];
}
export const rugs=Object.keys(rugsViews);
for(const key of rugs){
  if(Object.hasOwn(cameras,key))throw Error('Duplicate camera '+key);
  cameras[key]=rugsViews[key];
}
export const runner=Object.keys(runnerViews);
for(const key of runner){
  if(Object.hasOwn(cameras,key))throw Error('Duplicate camera '+key);
  cameras[key]=runnerViews[key];
}
export const airfoil=Object.keys(airfoilViews);
for(const key of airfoil){
  if(Object.hasOwn(cameras,key))throw Error('Duplicate camera '+key);
  cameras[key]=airfoilViews[key];
}
export const welt=Object.keys(weltViews);
for(const key of welt){
  if(Object.hasOwn(cameras,key))throw Error('Duplicate camera '+key);
  cameras[key]=weltViews[key];
}
export const portico=Object.keys(porticoViews);
for(const key of portico){
  if(Object.hasOwn(cameras,key))throw Error('Duplicate camera '+key);
  cameras[key]=porticoViews[key];
}
light['arrival-lit']={...light.night,entry:1};
export const salon = 'drive entry entry-west salon window window-seat curtain pelmet oak oak-close soffit plaster jamb sill sofa chaise saddle stitch throw rug table books hearth brick mantel lamp tank gallery'.split(' ');
export const travels = 'drive porch entry entry-west salon window window-seat curtain oak soffit sofa chaise saddle stitch throw rug table hearth lamp tank kitchen tea-hall master bath pool garage sedan lawn hangar g700'.split(' ');
// 36 cm truck across each subject. The target stays fixed, so highlights should travel smoothly.
export function travelling(id,t) {
  const c=cameras[id], [x,y,z]=c.position,[a,,b]=c.target, k=(t-.5)*.36/Math.hypot(a-x,b-z);
  return {...c,position:[x+k*(b-z),y,z-k*(a-x)]};
}

light.gathering={...light.day,travel:'in'};
light.parting={...light.closed,travel:'out'};

export const firework=Object.keys(fireworkViews).filter(id=>!['fired-dry','fired-rings','fired-basket','fired-bronze','fired-rear','fired-pair'].includes(id));
export const store=Object.keys(fireworkViews).filter(id=>!firework.includes(id));
for(const name of Object.keys(fireworkViews)){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=fireworkViews[name];
}
light.cold={...light.fire,fireplace:false};

export const stilllife=Object.keys(stillLifeViews);
for(const name of stilllife){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=stillLifeViews[name];
}

export const trays=Object.keys(trayViews);
for(const name of trays){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=trayViews[name];
}

export const chairs=Object.keys(chairViews);
for(const name of chairs){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=chairViews[name];
}

export const fixtures=Object.keys(lampViews);
for(const name of fixtures){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=lampViews[name];
}

export const blankets=Object.keys(woolViews);
for(const name of blankets){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=woolViews[name];
}

export const bedframes=Object.keys(bowerViews);
for(const name of bedframes){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=bowerViews[name];
}

export const bedcovers=Object.keys(quiltViews);
for(const name of bedcovers){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=quiltViews[name];
}

export const hemlines=Object.keys(hemViews);
for(const name of hemlines){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=hemViews[name];
}

export const bedlinen=Object.keys(casingViews);
for(const name of bedlinen){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=casingViews[name];
}

export const beside=Object.keys(nightstandViews);
for(const name of beside){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=nightstandViews[name];
}

export const toilette=Object.keys(dressingViews);
for(const name of toilette){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=dressingViews[name];
}

export const robes=Object.keys(armoireViews);
for(const name of robes){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=armoireViews[name];
}
light.fitted={...light.day,armoire:1};
light['fitted-raking']={...light.raking,armoire:1};
light['fitted-night']={...light.night,armoire:1};
light.ajar={...light.day,armoire:.5};
light.swivel={...light.day,armoire:0,cycle:true};

export const bays=Object.keys(bayViews);
for(const name of bays){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=bayViews[name];
}

export const balconies=Object.keys(loggiaViews);
for(const name of balconies){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=loggiaViews[name];
}

export const basinware=Object.keys(basinViews);
for(const name of basinware){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=basinViews[name];
}

export const valves=Object.keys(mixerViews);
for(const name of valves){
  if(Object.hasOwn(cameras,name))throw Error('Duplicate camera '+name);
  cameras[name]=mixerViews[name];
}
