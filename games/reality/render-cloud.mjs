import {createCanvas,ImageData,GlobalFonts} from '@napi-rs/canvas'
import fs from 'node:fs'
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans CJK SC')
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','Microsoft YaHei')
let dom=new Map()
globalThis.ImageData=ImageData
globalThis.document={getElementById(id){if(!dom.has(id))dom.set(id,createCanvas(1,1));dom.get(id).setAttribute=()=>{};dom.get(id).dataset={};return dom.get(id)},createElement(){return createCanvas(1,1)},body:{classList:{add(){}}}};
globalThis.location={search:'cpu'}
globalThis.fetch=async()=>({arrayBuffer:async()=>fs.readFileSync('dist/render.wasm')})
const {view,resize,init,upload,startFrame,finish,sky}=await import('./dist/render.js')
const {makeCity,pois,street}=await import('./dist/city.js')
const {showCity,finalize,shadowData}=await import('./dist/geo.js')
const {initPaint,nightWindows}=await import('./dist/paint.js')
const {retail}=await import('./dist/retail.js')
const {cloudStart,parkView}=await import('./dist/cloud-park.js')
await init();initPaint();nightWindows();makeCity();finalize();upload(shadowData())
let w=Number(process.env.WIDTH)||1104,h=Math.round(w*9/16)
resize(w,h);sky.width=w;sky.height=h
const dir=process.argv[2];fs.mkdirSync(dir,{recursive:true})
const scenes={
 overview:parkView(0,0,1,0,w/h),west:parkView(1.21,.19,.88,0,w/h),
 arrival:[cloudStart.x,cloudStart.elev+1.64,cloudStart.z,cloudStart.h,cloudStart.tilt??-.28,0,1.15],
 axial:[-246,9.21,-3556,1.55,-.14,0,1.14],
 road:[-330,1.7,-3535,.55,-.136,0,1.097],
 side:[-277,1.75,-3631,-2.47,-.23,0,1.09],
 high:[-193,87,-3447,-.21,.51,0,1.1],
 south:[-375,1.7,-3445,.76,-.21,0,1.04],
 market:[-117,1.74,-3665,.21,-.113,0,1.17],
 east:[-24,1.61,-3569,-1.44,-.122,0,1.06],
 theater:[-319,13,-3653,-.69,-.1,0,1.11],
 ...JSON.parse(process.env.CAMS||'{}')}
const {cloudPlaces}=await import('./dist/cloud-district.js')
for(let q of cloudPlaces){
 if(!q.spot){console.log('MISSING',q.slug);continue}
 const {x,z,h,elev}=q.spot
 scenes[q.slug]=[x,elev+1.635,z,h,q.tilt,0,1.16]
 scenes[q.slug+'Night']=[x,elev+1.635,z,h,q.tilt,2,1.16]
}
for(let q of retail){
 if(!q.slug.startsWith('cloud-'))continue
 if(!q.spot){console.log('MISSING',q.slug);continue}
 let {x,z,elev,h:a}=q.spot
 scenes[q.slug]=[x,elev+1.635,z,a,q.tilt??-.102,0,1.187]
}
const sel=process.argv.slice(3)
const record=process.env.RECORD?JSON.parse(fs.readFileSync(process.env.RECORD)):null
if(record&&record.city!=='sz')throw Error('Expected a Shenzhen camera record')
let buffer=createCanvas(w,h),g=buffer.getContext('2d')
for(let [name,cam] of Object.entries(record?.cameras??scenes)){
 if(sel.length&&!sel.includes(name)&&!(sel.includes('all')&&!name.startsWith('cloud-'))&&!(sel.includes('stores')&&name.startsWith('cloud-')))continue
 startFrame(cam);showCity(cam,w/h,false);finish()
 g.drawImage(sky,0,0);g.drawImage(view,0,0)
 fs.writeFileSync(dir+'/'+name+'.jpg',buffer.toBuffer('image/jpeg',96))
}
console.log('Geometry, textures and render, peak RSS',Math.round(process.resourceUsage().maxRSS/1024),'MiB')
