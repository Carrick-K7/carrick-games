import {createCanvas,ImageData,GlobalFonts} from '@napi-rs/canvas'
import fs from 'node:fs'
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans CJK SC')
globalThis.ImageData=ImageData
globalThis.document={getElementById(){return createCanvas(1,1)},createElement(){return createCanvas(1,1)},body:{classList:{add(){}}}};
globalThis.location={search:'cpu'}
globalThis.fetch=async()=>({arrayBuffer:async()=>fs.readFileSync('dist/render.wasm')})
const {view,resize,init,upload,startFrame,finish}=await import('./dist/render.js')
const {fleet,paintCar,makeFleet}=await import('./dist/motors.js')
await init();makeFleet();upload(new Uint8Array(4096**2))
const w=1376,h=734;resize(w,h)
let source=[]
for(let m of fleet){
 let set=[];
 for(let [j,a] of [2.15,1.03,1.571,Math.PI,0].entries()){
  let dist=j>=3?9.08:11.3;
  startFrame([Math.sin(a)*dist,j===2?1.16:2.16,Math.cos(a)*dist,-a,Math.atan(((j===2?1.16:2.16)-m.H*.483)/dist),0,.286])
  paintCar({x:0,z:0,h:0,model:m.id,steer:0,brake:false});finish()
  const c=createCanvas(516,275);let g=c.getContext('2d');g.imageSmoothingQuality='high';
  if(j<3){g.save();g.translate(258,207);g.scale(1,.193);let a=g.createRadialGradient(0,0,5,0,0,240);a.addColorStop(0,'#0e121acf');a.addColorStop(.62,'#1016208a');a.addColorStop(1,'#151c2400');g.fillStyle=a;g.fillRect(-250,-250,500,500);g.restore()}
  g.drawImage(view,0,0,516,275);
  let url='data:image/webp;base64,'+c.toBuffer('image/webp',90).toString('base64');
  fs.writeFileSync('/tmp/car'+m.id+j+'.png',c.toBuffer('image/png'));set.push(url)
 }
 source.push(set)
}
fs.writeFileSync('dist/shots.js','export const shots='+JSON.stringify(source)+';')
