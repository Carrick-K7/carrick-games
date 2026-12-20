// © OpenStreetMap contributors (ODbL). Estimated bus centreline in dm.
// Airline Road has two separate one-way roads. Way 644880602 carries
// buses but stays excluded from the car graph, including the approach.
// Anchor each pair to the same stop, even for short runs (9B, 89A, 89e).
const loop=[
 ['95131',199980,-39353,199994,-39270,200000,-39159,199963,-39042,199855,-38770,
  199765,-38522,199754,-38496,199726,-38415,199723,-38348,199734,-38296,
  199764,-38208,199775,-38148,199759,-38065,199392,-37203,198926,-36205,198663,-35613,198529,-35329],
 ['95141',198309,-34818,198106,-34347,197662,-33272,197046,-31779],
 ['95061',196812,-31232,196462,-30415,195864,-28998,195629,-28505,
  195549,-28276,195531,-28207,195543,-28155,195576,-28101,195642,-28014],
 ['95051',196072,-27834,196294,-27741,196593,-27616,196671,-27581,196730,-27519,
  196751,-27445,196763,-27362,196735,-27274,196297,-26214,196240,-26120,196166,-26032,
  196037,-25941,195940,-25856,195865,-25794,195784,-25691,195669,-25476],
 ['95041',195535,-25150,195298,-24579,195241,-24414,195207,-24362,195156,-24324,
  195087,-24307,195020,-24322],
 ['95039',194350,-24592,193837,-24804,193780,-24840,193740,-24900,
  193730,-24960,193743,-25026,193908,-25394],
 ['95049',194182,-26040,194455,-26681,195163,-28435,195438,-28985,195654,-29324,
  195753,-29481,195846,-29635,196211,-30530],
 ['95069',196480,-31191,196769,-31899,196954,-32292],
 ['95149',197804,-34298]
]
const pairs=new Map()
for(let i=1;i<loop.length;i++){
 const [from,...line]=loop[i-1],[to,x,z]=loop[i]
 pairs.set(from+'-'+to,[...line,x,z])
}
const stops=new Set(loop.slice(1).map(([id])=>id))
export const cargoStop=id=>stops.has(id)
export function airlineLink(link,from,to){
 if(link&&from==='95149'&&to==='95139'){
  const a=link.slice()
  for(let j=2;j<a.length;j+=2){
   if(a[j+1]>-37700&&a[j+1]<-37300)a[j]+=14
  }
  return a
 }
 if(!cargoStop(to))return link
 return pairs.get(from+'-'+to)||link
}
// Only the simulated services that call inside the complex may continue
// past the two visitors' stops. This boundary models access in the game.
export function cargoZone(x,z){
 if(x<19290||x>20010||z< -3843.7||z> -2270)return false
 const across=x+z*.425
 return across>18190&&across<(z< -3470?18385:z< -2910?18460:18550)
}
export const cargoService=no=>['9','9B','19','89','89A','89e'].includes(no)
export const restrictedCall=t=>cargoStop(t.id)||cargoZone(t.x,t.z)
export const visitorsEnd=(s,next)=>s?.id==='95131'&&cargoStop(next?.id)
export const visitorsLimit='机场货运区限通行证持有人。访客请在 95131 Police Pass Off 下车。'
