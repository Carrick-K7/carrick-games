// Render into a separate review directory. Keep accepted images unchanged.
import {execFileSync} from 'node:child_process'
import {relative,resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {groundAt} from '../dist/sg-relief.js'
const out=resolve(process.argv[2])
assert(relative('dist',out).startsWith('..'))
mkdirSync(out,{recursive:true})
const cab=(i,d,pan,tilt,light=0)=>['179',0,i,d,'cab',light,pan,tilt]
const street=(x,z,X,Z,target,mode=0,y=1.76)=>[x,y,z,Math.atan2(X-x,z-Z),
 Math.atan2(y+groundAt(x,z)-target-groundAt(X,Z),Math.hypot(X-x,Z-z)),mode,1.04,.55]
function render(names,cameras,masked=false){
 const env={...process.env,CAMS:JSON.stringify(cameras),RUNS:JSON.stringify(names),WIDTH:'960',HIDE_NAMES:masked?'1':'0'}
 execFileSync(process.execPath,['render-sg.mjs',out,...Object.keys(names),...Object.keys(cameras)],{stdio:'inherit',env})
}
render({
 ntu949:cab(6,-17,-.37,-.15),ntu1:cab(7,-24,-.49,-.17),
 ntu6:cab(8,-25,-.3,-.18),ntu2:cab(9,-33,-.24,-.17),
 ntuMaple:cab(14,-38,-.34,-.165),ntuGaia:cab(15,-35,-.31,-.22),
 ntu4:cab(16,-31,-.24,-.18),ntuEW:cab(20,-32,-.25,-.13),
 ntuBL:cab(23,-96,.19,-.08),ntuAlight:cab(23,-54,-.33,-.13)
},{
 ntu1entry:street(-14727,478,-14734,470.7,3.09),
 ntu2entry:street(-15047,177.3,-15061,158,2.89)
})
render({
 a10:cab(10,-46,-.5,-.18),a11:cab(11,-32,-.71,-.26),a12:cab(12,-48,-.59,-.285)
},{
 a10n:street(-15122,7.7,-15153,20.7,5.6,2),
 a11n:street(-15552.3,241.5,-15538,266.6,5.8,2),
 a12n:street(-15740.6,435,-15714,447,5.64,2)
},true)
