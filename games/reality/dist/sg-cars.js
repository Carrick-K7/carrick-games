// LTA November 2026 new registrations, rows 138 / 163 / 90. See DATA.md.
// Millimetres without mirrors. Track, tyre fitment and the driver's eye are
// modelling inputs, not promises about the wheel options of a specific car.
function car(id,category,name,edition,dim,frontOverhang,track,tyres,eye,turn,top,zero){
 const [length,width,height,wheelbase]=dim,L=length/2000,W=width/2000
 const front=frontOverhang/1000-L,wheel=wheelbase/1000,max=top/3.6
 const axles=[front,front+wheel].map((z,j)=>{
  const [mm,aspect,inch]=tyres[j],rim=inch*.0127
  return {z,track:track[j]/2000,rim,radius:rim+mm*aspect/100000,width:mm*.001}
 })
 // Integral of dv/dt = a (1 - (v/vmax)^2) for a full-throttle launch.
 const acceleration=max*Math.atanh(100/top)/zero
 return {id,category,name,edition,dim,L,W,H:height/1000,wheel,axles,eye,turn,max,acceleration}
}
const eTyre=[225,55,18],jTyre=[185,60,16]
export const personalCars=[
 car('e200','商务豪华','Mercedes-Benz E 200','W214 · 9G-TRONIC',[4949,1880,1468,2961],848,[1634,1648],
  [eTyre,eTyre],[.408,1.155,.015],.548,240,7.5),
 car('carrera','跑车','Porsche 911 Carrera','992.2 · 8 速 PDK',[4542,1852,1302,2450],1016,[1591,1567],
  [[235,40,19],[295,35,20]],[.371,1.014,.028],.502,294,4.1),
 car('jazz','日常代步','Honda Jazz Crosstar','1.5 e:HEV · 混合动力',[4095,1725,1567,2531],832,[1496,1486],
  [jTyre,jTyre],[.374,1.252,-.064],.537,175,9.9)
]
const byId=new Map(personalCars.map(v=>[v.id,v]))
export const personalCar=id=>byId.get(id)
const taxiSize={W:.88,L:2.27}
export const parkingSize=c=>personalCar(c.spec)||taxiSize
