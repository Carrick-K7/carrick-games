// © OpenStreetMap contributors, ODbL. Local decimetres, as in links.bin.
// Lane centres and turn envelopes are estimates. Stop pins and published
// stop order stay unchanged. See qa/service-alignments.md for sources.
import {turns} from './sg-stand-plan.js'
// Right turn from Kranji Rd, then the eastern limb of Kranji Loop.
const kranjiOut=[
 -71820,-91188,-71878,-91472,-71903,-91625,-71903,-91703,-71923,-91796,
 -71927,-91829,-71926,-91861,-71921,-91891,-71909,-91919,-71891,-91943,
 -71868,-91962,-71840,-91977,-71808,-91987,-71693,-92007,-71560,-92043,
 -71444,-92070,-71246,-92097,-71021,-92126,-70832,-92122,-70740,-92128,
 -69954,-92239,-69572,-92292,-68863,-92392,-68794,-92418,-68740,-92461,
 -68685,-92518,-68545,-92696,-68511,-92747,-68485,-92807,-68469,-92885,
 -68466,-92952,-68546,-93329,-68609,-93787,-68638,-93949,-68653,-94052,
 -68696,-94351,-68810,-95024,-68932,-95592,-68955,-95710,-68964,-95748,
 -68979,-95780,-68999,-95808,-69027,-95831,-69061,-95846,-69100,-95852,
 -69138,-95851,-69381,-95847,-69620,-95880,-69842,-95918,-70370,-96084,
 -70866,-96240,-70938,-96265,-70996,-96277,-71055,-96273,-71223,-96251
]
// The return takes the other half of the loop from the TimMac pole.
const kranjiBack=[
 -71036,-96373,-70995,-96376,-70920,-96362,-70836,-96334,-70340,-96178,
 -69814,-96012,-69602,-95977,-69388,-95945,-69208,-95950,-69087,-95962,
 -69039,-95962,-69007,-95953,-68978,-95936,-68954,-95912,-68937,-95884,
 -68927,-95851,-68871,-95598,-68778,-95030,-68664,-94357,-68612,-93999,
 -68577,-93793,-68514,-93335,-68433,-92953,-68437,-92877,-68453,-92799,
 -68482,-92731,-68519,-92676,-68659,-92498,-68720,-92432,-68779,-92385,
 -68860,-92360,-69572,-92260,-69954,-92207,-70740,-92096,-70833,-92080,
 -70935,-92041,-71235,-92000,-71679,-91939,-71708,-91932,-71731,-91921,
 -71751,-91904,-71767,-91881,-71777,-91854,-71780,-91822,-71778,-91794,
 -71687,-91212,-71624,-90874
]
// Clockwise via Bukit Purmei Avenue's turning circle (way index 5640).
// Both calls at 14381 follow the turn, between two westbound lane samples.
const purmei=[
 5571,83776,5899,83806,6169,83821,6451,83836,6500,83835,6536,83827,
 6566,83813,6597,83797,6628,83780,6657,83772,6681,83769,6709,83770,
 6740,83781,6766,83803,6782,83832,6786,83863,6781,83895,6764,83923,
 6738,83943,6708,83954,6676,83954,6646,83943,6620,83925,6594,83905,
 6567,83888,6536,83877,6500,83869,6450,83866,6167,83851
]
// 32 and 145 use the western bus-only exit (OSM 541952747), then
// North Buona Vista Road and Commonwealth Avenue towards Block 43.
// The other services leave north-east towards Holland Drive.
const westExit=[
 -30845,45094,-30854,45121,-30871,45144,-30898,45168,-30946,45203,
 -31000,45223,-31120,45257,-31375,45312,-31465,45314,-31511,45326,
 -31548,45344,-31576,45367,-31596,45397,-31609,45437,-31616,45491,
 -31625,45550,-31661,45746,-31715,45936,-31773,46105,-31815,46213,
 -31833,46286,-31854,46352,-31866,46401,-31868,46437,-31864,46468,
 -31850,46496,-31830,46520,-31803,46537,-31757,46567,-31644,46612,
 -31422,46706,-31259,46780,-31085,46859,-30912,46954,-30734,47042,-30581,47135
]
// Quadratic tangency at tight depot gates. Cut back along the same
// two connected links. Do not let the fit move either boarding point.
function corners(points){
 const out=points.slice(0,2)
 for(let i=2;i<points.length;i+=3){
  const [x,z,cut]=points.slice(i,i+3)
  if(!cut){out.push(x,z);continue}
  const [a,b]=i===2?points:points.slice(i-3,i-1),[c,d]=points.slice(i+3,i+5)
  const l=cut/Math.hypot(x-a,z-b),r=cut/Math.hypot(x-c,z-d)
  for(let j=0;j<=10;j++){
   const p=j*.1,u=(1-p)**2*l,v=p*p*r
   out.push(Math.round(x+(a-x)*u+(c-x)*v),Math.round(z+(b-z)*u+(d-z)*v))
  }
 }
 return out
}
const holland=corners([
 -30834,45110,-30862,45054,0,-30900,44857,98,-30832,44805,0,-30586,44677,0,
 -30307,44552,50,-30257,44513,0,-30139,44496,115,-30099,44750,0,
 -30073,44834,0,-29934,45364,0,-29887,45510,0,-29849,45643,0,-29783,45871,0,-29741,45989
])
const community=corners([
 -30073,45241,-30176,44909,0,-30218,44775,0,-30255,44556,189,
 -30487,44668,0,-30572,44707,0,-30868,44845,102,-30838,45052,0,-30838,45082
])
const bedokOut=corners([
 141862,13440,141990,13465,102,141965,13669,101,142114,13694
])
const bedokIn=corners([
 142098,13773,141836,13708,110,141862,13440
])
// A pair can be routed on a different carriageway from its neighbours.
// Couple the approach to the correct outbound tangent at the boarding
// point. Avoid applying a correction to an event diversion or new graph.
const ends={
 '63059':[77680,-15948, 2, [77715,-15979,77680,-15948]],
 '18309':[-43028,58048, 2, [-43102,58055,-43028,58061]],
 '09059':[18030,54758, 1, [18086,54697,18030,54748]],
 '46271':[-37922,-100031, 1, [-37847,-99988,-37922,-100025]],
 '54299':[42699,-21005, 1, [42834,-21092,42756,-21037,42695,-21003,42629,-20980]],
 '06159':[18786,67350, 2, [18710,67329,18786,67340]],
 // Leave the Woodlands Ave 3 bridge before the left lane widens.
 '46499':[-53188,-90937, 2, [-53309,-90900,-53188,-90925]],
 // Bayfront Avenue narrows from four to three lanes at the stop.
 '03501':[45220,71882, 1, [45172,72055,45209,71955,45238,71882]],
 '09048':[15774,51033, 2, [15774,51039]],
 '02159':[42681,62314, 1, [42750,62196,42710,62267,42681,62314]],
 '06029':[20442,75461, 1, [20430,75452]]
}
const starts={
 '18309':[-43028,58048, 1, [-43028,58061]],
 '09059':[18030,54758, 1, [18030,54748]],
 '46271':[-37922,-100031, 1, [-37922,-100025]],
 '06159':[18786,67350, 1, [18786,67340]],
 '46499':[-53188,-90937, 2, [-53188,-90925,-53137,-90933]],
 '09048':[15774,51033, 1, [15774,51039]],
 '03501':[45220,71882, 2, [45238,71882]],
 '02159':[42715,62315, 1, [42681,62314]],
 '06029':[20424,75457, 2, [20430,75452,20492,75501]]
}
function matches(a,k,i){
 return a.at(i)===k[0]&&a.at(i+1)===k[1]
}
export function approach(links,link,ids,i,previous){
 const from=ids[i-1],to=ids[i]
 // Approach the temporary stops along the directed carriageway.
 // The old Rochor turn doubled back across a short connector.
 if(to==='51011'&&link.includes(24376))return turns(link,[[24376,26237,13.6]])
 if(from==='51011'){
  // Stay on the shared Thomson carriageway until the PIE ramp
  // separates. Its first deck strip is centred at 2243.8,2272.3.
  const j=link.indexOf(22402)
  if(j>=2&&link[j+1]===22936){
   if(to==='52071'&&link[j+4]===22303)
    return turns([...link.slice(0,j),22445,22936,22438,22723,...link.slice(j+4)],[[22438,22723,13.6]])
   if(to==='51021'&&link[j+8]===22290)
    return [...link.slice(0,j),22444,22936,22430,22723,22408,22610,22335,22470,...link.slice(j+10)]
  }
 }
 if(to==='07551'){
  const j=link.indexOf(39777)
  if(j>=2&&link[j+1]===54535&&link[j+2]===39812&&link[j+4]===39701)
   return turns([...link.slice(0,j),39742,54486,...link.slice(j+6)],[[39742,54486,14]])
 }
 if(from==='49111'&&to==='49259')return kranjiOut
 if(from==='49251'&&to==='49119')return kranjiBack
 if(from==='14389'&&to==='14381')return purmei
 if(from==='11379'&&to==='11189')return westExit
 // Buona Vista's terminal-only traces finish on the wrong side of
 // North Buona Vista Road. Use the corresponding left-hand link.
 if(from==='11379'&&to==='11381')return holland
 if(from==='11389'&&to==='11379')return community
 if(from==='84299'&&to==='84431')return bedokOut.concat(link.slice(12))
 if(from==='84439'&&to==='84299')return link.slice(0,-12).concat(bedokIn)
 // German Centre is on the left fork past International Business Park.
 if(to==='28229'&&link.at(-2)===-82588)return links[from+'-'+to]||link
 const a=starts[from],b=ends[to]
 // Services on the intersecting road have a separate approach.
 if(a&&matches(link,a,0)&&
  (from!=='02159'||previous?.at(-2)===42681)&&
  (from!=='06029'||previous?.at(-2)===20442)&&
  (from!=='46499'||link[2]===-53143)){
  link=a[3].concat(link.slice(2*a[2]))
 }
 if(from==='46499'&&link[2]===-53139)link=[-53188,-90925,-53136,-90922].concat(link.slice(4))
 if(b&&matches(link,b,-2))link=link.slice(0,-2*b[2]).concat(b[3])
 return link
}
