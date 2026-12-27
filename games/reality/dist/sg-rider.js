// A commuter in the public cabin. Driver views keep the wheel, column
// and pedals unobstructed. All poses use the same hip and knee pivots.
import {model,blob,box} from './geo.js'
const {sin,cos}=Math
const coat=0x377777,jeans=0x303948,skin=0xb37a54,hair=0x252022
let meshes
function passenger(){
 return {
  upper:model(()=>{
   blob(0,.244,0,.168,.284,.112,coat,10,6)
   blob(0,.419,0,.182,.095,.107,coat,10,5)
   blob(0,.505,.001,.064,.073,.065,skin)
   blob(0,.621,-.017,.088,.112,.099,skin,10,6)
   blob(0,.671,.004,.096,.077,.106,hair,10,5)
   blob(0,.607,.058,.09,.086,.06,hair)
   for(const s of [-1,1]){
    blob(s*.034,.631,-.111,.008,.006,.006,hair)
    blob(s*.172,.325,.004,.049,.16,.055,coat)
    blob(s*.186,.145,-.031,.041,.122,.046,skin)
   }
   // Bag strap over the near shoulder.
   for(let n=0;n<14;n++)box(-.107+n*.016,.44-n*.025,-.106,.038,.032,.011,jeans)
  }),
  thigh:model(()=>blob(0,-.194,0,.077,.25,.08,jeans)),
  lower:model(()=>{
   blob(0,-.171,0,.06,.224,.061,0x283444)
   box(0,-.392,-.056,.098,.082,.197,0x252932,true)
   box(0,-.429,-.056,.1,.015,.201,0xa1a9ae)
  })
 }
}
export function drawRider(c,p,draw,offset){
 if(!p)return
 const m=meshes??=passenger(),heading=(c.h||0)+p.h
 const {x,z,hip,seated=0,lean=0,stride=0}=p
 const point=(right,height,back)=>offset(c,x+cos(p.h)*right-sin(p.h)*back,height,z+sin(p.h)*right+cos(p.h)*back)
 draw(m.upper,...point(0,hip,0),heading,-lean)
 for(const s of [-1,1]){
  const angle=s*sin(stride)*.31*(1-seated)+seated*1.67
  const knee=hip-.386*cos(angle),back=-.386*sin(angle)
  const shin=angle-seated*1.99-(1-seated)*(.13+.23*Math.max(0,s*cos(stride)))
  draw(m.thigh,...point(s*.088,hip,0),heading,angle)
  draw(m.lower,...point(s*.088,knee,back),heading,shin)
 }
}
