// © OpenStreetMap contributors, ODbL. Estimated lane centres, decimetres
// in the same local coordinates as sg-links.py. Some pairs of ground-level
// stops were snapped to an expressway overhead. Rejoin the directed local
// roads on both sides of the stop, leaving the published pins untouched.
const tuas=[
 -202789,22790,-203061,23075,-204705,24820,-207448,27808,-208021,28406,
 -208092,28479,-208132,28512,-208169,28524,-208208,28516,-208257,28484,
 -208361,28390,-208469,28273,-208608,28136,-208758,27976,-208838,27895,
 -208963,27769,-209232,27495,-209563,27159,-209853,26855,-209902,26811,
 -209959,26786,-209982,26764,-209988,26736,-209984,26711,-209945,26621,
 -209783,26247,-209643,25909,-209484,25529
]
const hillview=[
 -59908,-18931,-59778,-18759,-59628,-18567,-59499,-18390,-59243,-18012,
 -58809,-17328,-58617,-17011,-58477,-16778,-58355,-16539,-58286,-16374,
 -58243,-16248,-58158,-16051,-58080,-15879,-58032,-15677,-58013,-15498,
 -58022,-15329,-58051,-15081,-58055,-15042,-58058,-14969,-58080,-14838,
 -58113,-14697,-58136,-14486,-58177,-14329
]
const keppel=[
 10937,87998,10987,87954,11210,87736,11395,87568,11542,87448,11776,87187,
 12100,86882,12419,86603,13166,85938,13336,85789,13503,85661,13625,85586,
 13822,85531,14019,85508,14215,85509,14753,85505,15025,85513,15312,85544,
 16479,85642,17194,85617,17567,85615,18118,85599,18622,85588,18916,85576,19005,85574
]
const cantonment=[
 19005,85574,19350,85565,20628,85536,21315,85510,21473,85503,21628,85496,
 21672,85494,22057,85484,22181,85481,22309,85478,23756,85437
]
// The on-ramp south of Shenton Way goes up to the MCE after stop 05641.
const ramp=[
 23756,85437,24413,85419,24457,85417,24772,85403,25228,85385,25597,85362,
 25716,85349,26484,85340,26615,85363,26816,85385,27284,85377,27635,85374,
 27978,85371,28494,85354,28697,85358,28923,85386,29144,85423,29473,85460,
 29825,85501,30033,85528,30122,85542,30235,85553,30409,85556,30611,85555,
 30830,85541,31021,85510,31201,85475,31398,85419,31595,85350,31830,85260,
 32744,84882,33113,84679,33374,84534
]
const braddell=[
 33662,6674,33716,6685,33776,6708,33838,6748,33917,6800,33982,6830,
 34062,6842,34216,6866,34290,6870,35465,7052,35847,7131,
 36424,7222,37120,7308,37323,7332,37668,7351,37910,7335,38236,7294,38598,7230
]
const academy=[
 38598,7230,38792,7200,39412,7164,39678,7150,39928,7139,40297,7137,
 40657,7129,41151,7156,41609,7174,41778,7177,41931,7185,42363,7193,
 42551,7194,42724,7195,42863,7195,42955,7194,43082,7188,43115,7186
]

// At Punggol Coast the published shape passes between two bridges.
// Follow the interchange loop, Sentul Walk and the left-hand lanes of
// Punggol Way, with separate turns at New Punggol Road in each direction.
const coastOut=[
 98543,-71655,98530,-71618,98498,-71577,98457,-71556,98305,-71572,
 98155,-71594,98097,-71629,98072,-71672,98072,-71767,98109,-72080,
 98108,-72211,98099,-72299,98078,-72363,97878,-72420,97795,-72481,
 97748,-72551,97735,-72612,97803,-72858,97871,-73150,97923,-73374,
 97937,-73437,97956,-73513,97979,-73551,98020,-73563,98080,-73555,
 98172,-73543,98827,-73458,99493,-73406,99922,-73372,100900,-73296,101440,-73248
]
const coastIn=[
 101463,-73077,100792,-73130,99912,-73207,99493,-73244,99170,-73273,
 98730,-73318,98473,-73353,98341,-73338,98247,-73327,98179,-73296,
 98110,-73228,98048,-73146,98022,-73086,97992,-72896,97897,-72502,
 97902,-72459,97939,-72422,98078,-72363,98120,-72369,98166,-72391,
 98218,-72543,98275,-72565,98420,-72544,98582,-72521,98627,-72491,
 98645,-72434,98555,-71747,98543,-71655
]
const northOut=[...coastOut,101691,-73335,101753,-73380,101801,-73448,101847,-73543,101888,-73996,101898,-74088]
const northIn=[102045,-74194,102040,-74159,101998,-73573,101993,-73365,101990,-73185,101973,-73086,101925,-73047,101848,-73037,101767,-73046,...coastIn]
const southOut=[...coastOut,101776,-73216,101852,-73210,101930,-73193,101978,-73157,102001,-73102,102003,-73038,102002,-72963,101989,-72637,101968,-71905,101964,-71811]
const southIn=[101665,-71514,101746,-72573,101728,-72774,101698,-72863,101658,-72932,101589,-73011,...coastIn]

// Leave the T1 basement on its own one-way driveway. The old connector
// cut across the terminal to the departure ramp on the floor above.
// OSM indices 40403 → 11386 → 40398 → 40399 → 61228 → 139777.
// Round the corner at Airport Boulevard before joining T2 North Link.
const changiOut=[
 190889,-12167,190933,-12130,190970,-12084,190989,-12033,190997,-11961,
 190988,-11881,190969,-11800,190463,-10521,190229,-9960,
 190216,-9936,190200,-9920,190177,-9908,190151,-9904,190122,-9908,
 189950,-9971,189806,-9977,189742,-9967,189608,-9916,189532,-9933,
 189412,-9992,189280,-10010,189100,-9959
]
// At Bukit Merah the nearest unlabelled through way is the basement
// driveway. Use the interchange's own one-way loop on the south side
// of the road (priority ways 143822, 143611), including the final turn.
const merahIn=[-3039,74500,-3060,74556,-3170,74976,-3197,75111]
const merahOut=[
 -3197,75111,-3251,75291,-3322,75539,-3322,75578,-3294,75616,
 -3241,75662,-3199,75672,-3164,75665,-3134,75634,-3114,75582,
 -2866,74686,-2844,74591,-2842,74562
]
// Stay on the KPE until the underground split. The surface lanes
// join Airport Road at Bartley Road East, well before Comfort Test Ctr.
const airportExit=[
 88164,6618,88190,6830,88214,7148,88205,7337,88195,7514,88128,7933,
 88041,8254,87936,8560,87878,8723,87616,9314,87202,10095,87002,10492,
 86950,10596,86785,10881,86716,10967,86688,11016,86589,11239,
 86227,11880,86018,12249,85771,12657,85767,12690,85641,12879,85467,13076,
 85050,13511,84980,13587,84844,13713,84766,13773,84509,14056,84023,14555,83582,14960
]
// The Bird Paradise pin in the transit feed lies close to the garage
// ramp. Relations 1153653, 2352583 and 12980655 stay on Mandai Lake Rd.
// Join 130608 at 133938 and use the left lane at platform 410467290.
const mandaiIn=[
 -45390,-66150,-45181,-65931,-45010,-65769,-44870,-65598,-44641,-65314,
 -44606,-65169,-44585,-65110,-44567,-65069,-44529,-65024,-44488,-64979,
 -44442,-64932,-44355,-64862,-44278,-64802,-44239,-64776,-44188,-64749,
 -44136,-64717,-44089,-64678
]
// Near SATS Flight Kitchen is on Airport Boulevard. Approach on its
// left lane. From T4 Crescent continue on way 92898 to loop ramp 8969.
// Branching off one turn earlier would reach the same location in plan
// but on T4 Underpass, with no access to the platform or the PIE.
const t4Return=[
 181116,8093,181331,7560,181461,7250,181521,7110,181549,7057,
 181576,7026,181609,6996,181735,6906,181788,6864,181819,6828,
 181839,6779,181849,6731,181846,6684,181832,6640,181807,6599,
 181773,6566,181727,6542,181683,6532,181642,6532,181598,6543,
 181563,6562,181536,6589,181518,6624,181450,6785,181380,6927,
 181325,7024,180203,9669
]
export function surfaceLink(ids,i,link){
 const from=ids[i-1],to=ids[i]
 // EW28 westbound. OSM 175959491 → 251582082 → 711227438 has
 // left/right + right, then left + right + right, then two rights.
 // Split before the arrows. The left branch feeds the slip road, not NTU.
 if(from==='22521'&&link[4]===-136966&&link[6]===-137444){
  if(to==='22451')return [
   ...link.slice(0,4),-136530,13854,-136720,13846,-136868,13840,
   -136966,13839,-137280,13836,-137395,13838,-137535,13844,
   -137710,13849,-137845,13853,...link.slice(10)
  ]
  if(to==='22469')return [
   ...link.slice(0,4),-136624,13856,-136800,13861,-136966,13869,
   -137220,13869,-137370,13868,-137444,13870,...link.slice(8)
  ]
 }
 if(to==='48111'&&link.at(-6)===-45408)return [...link.slice(0,-6),...mandaiIn]
 if(from==='48111'&&to==='48131'&&link[26]===-43859)return [...mandaiIn.slice(-2),...link.slice(26)]
 if(from==='48131'&&to==='48119'&&link[2]===-33843)return [
  -34089,-60381,-33948,-60476,-33874,-60519,-33815,-60543,-33748,-60550,
  -33686,-60547,-33622,-60522,-33563,-60470,-33528,-60395,-33546,-60317,
  -33609,-60256,-33674,-60221,-33832,-60181,...link.slice(16)
 ]
 if(from==='43159'&&to==='43268'&&link[6]===-61006)return [
  -61025,-16368,-61038,-16212,-61042,-16139,-61029,-16081,-61028,-16042,
  -61066,-15786,...link.slice(10)
 ]
 if(to==='95159'&&link.at(-2)===180318){
  if(from==='95209'){
   const start=link.indexOf(181103)
   if(start>=0&&link[start+1]===8088)return [...link.slice(0,start),...t4Return]
  }
  if(from==='95019')return [...link.slice(0,16),181971,5456,181325,7024,180203,9669]
 }
 if(from==='95159'&&link[0]===180317){
  const start=link.indexOf(180202)
  if(start>=0&&link[start+1]===9673)return link.slice(start)
 }
 // Some arrivals used to loop down the opposing B1 exit before
 // coming back to the same junction on Avenue 7. Turn directly onto
 // the entrance. Keep the surveyed ramp, concourse and berth offsets.
 if(to==='46009'||to==='46008'){
  const a=link.indexOf(-34658),b=link.indexOf(-34745,a+2)
  if(a>=0&&link[a+1]===-97298&&b>a&&link[b+1]===-97381&&link.includes(-97062))
   return [...link.slice(0,a+2),-34668,-97339,-34686,-97365,-34713,-97378,...link.slice(b)]
  const c=link.indexOf(-34639)
  if(c>=0&&link[c+1]===-97384&&b>c&&link[b+1]===-97381&&link.includes(-97062))
   return [...link.slice(0,c+2),...link.slice(b)]
 }
 if(to==='10009'){
  if(from==='10651')return [...link.slice(0,-10),-3110,74389,-3050,74408,-3028,74430,-3026,74463,...merahIn]
  if(link.at(-10)===-3010)return [...link.slice(0,-12),-2951,74482,-3002,74480,...merahIn]
 }
 if(from==='10009'&&link[0]===-3250){
  if(to==='10659')return [...merahOut,-2850,74541,-2883,74513,-2965,74473,
   -3010,74468,-3120,74440,-3209,74417,-4420,74087,-4490,74072,...link.slice(20)]
  if(link[36]===-2482)return [...merahOut,-2826,74532,-2797,74523,...link.slice(36)]
 }
 if(from==='67731'&&to==='71029'&&link.at(-2)===83492){
  const j=link.indexOf(88173)
  if(j>=0&&link[j+1]===6619)return [...link.slice(0,j),...airportExit]
 }
 if(from==='71029'&&to==='71179')return [
  83582,14960,83327,15193,83102,15386,82852,15572,82564,15780,
  82378,15897,82287,15951,82125,16024,81843,16201,81673,16307,
  80788,16795,79946,17212,79207,17496
 ]
 if(from==='95029'&&to==='95129'){
  const j=link.indexOf(188995)
  if(j>=0&&link[j+1]===-9971)return [...changiOut,...link.slice(j)]
 }
 // Clementi Road loses its left turn lanes at Ulu Pandan Road.
 // Start the lane change on the seven-lane bridge, before the stop line.
 if(from==='17111'&&to==='12061'&&link[6]===-54368&&link[14]===-54516)
  return [...link.slice(0,8),-54396,34857,-54415,34730,-54440,34542,
   -54453,34460,-54474,34319,-54510,34172,...link.slice(16)]
 if(from==='69009'&&to==='65719')return northOut
 if(from==='65711'&&to==='69009')return northIn
 if(from==='69009'&&to==='65721')return southOut
 if(from==='65729'&&to==='69009')return southIn
 if(from==='25399'&&to==='26209')return tuas
 if(from==='43099'&&to==='43089'&&ids[i+1]==='43069')
  return [...link.slice(0,-4),-60070,-19144,-59908,-18931]
 if(from==='43089'&&to==='43069')return hillview
 if(from==='14089'&&to==='14069')return keppel
 if(from==='14119'&&to==='14069'){
  // Express 97e traverses the same section without calling at Keppel.
  const j=link.indexOf(keppel[0])
  if(j>=0&&link[j+1]===keppel[1])return [...link.slice(0,j),...keppel]
 }
 if(from==='14069'&&to==='05641')return cantonment
 if(from==='05641'&&to==='91081'){
  const j=link.indexOf(33667)
  if(j>=0&&link[j+1]===84407)return [...ramp,...link.slice(j)]
 }
 if(from==='52031'&&to==='52051')return braddell
 // Services arriving from 52369 already use the flyover and its ramp.
 if(ids[i-2]==='52031'&&from==='52051'&&to==='52061')return academy
 return link
}
