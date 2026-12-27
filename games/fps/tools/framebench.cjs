// Run with node tools/framebench.cjs [0|1|2]. No browser, hardware GPU,
// real-time pacing or audio is involved in this software-renderer comparison.
const {createCanvas,loadImage,GlobalFonts,Path2D}=require('@napi-rs/canvas')
const fs=require('node:fs'),{gunzipSync}=require('node:zlib')
const {pathToFileURL}=require('node:url'),path=require('node:path')
const root=path.resolve(__dirname,'../dist')
const asset=name=>path.join(root,'art',name)
const moduleFile=name=>import(pathToFileURL(path.join(root,name+'.js')).href)
async function loadArt(){
 const {unpack}=await moduleFile('collection')
 const art={meshes:{}}
 for(const file of fs.readdirSync(asset(''))){
  // Benchmark the original full set. Field packs include compact geometry
  // and a texture archive, neither of which uses the original mesh layout.
  if(file.startsWith('field-')||file.startsWith('preview'))continue
  if(file.endsWith('.webp')||file.endsWith('-base.jpg'))art[path.parse(file).name]=await loadImage(asset(file))
  if(file.endsWith('.bin')){
   const bytes=gunzipSync(fs.readFileSync(asset(file)))
   Object.assign(art.meshes,unpack(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)))
  }
 }
 return art
}
async function main(){
 const quality=Number(process.argv[2]??1)
 if(![0,1,2].includes(quality))throw Error('Choose quality 0, 1, or 2')
 global.Path2D=Path2D;global.document={createElement:()=>createCanvas(1,1)}
 global.innerWidth=1360;global.innerHeight=900;global.devicePixelRatio=1
 GlobalFonts.registerFromPath(asset('BarlowCondensed_700Bold.ttf'),'Barlow')
 const [{Round},{Display},{Interface},art]=await Promise.all([
  moduleFile('sim'),moduleFile('render'),moduleFile('hud'),loadArt()])
 let seed=20261213
 Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const cfg={quality,shake:1,fov:66,kit:0,level:1,seed:20261213}
 const r=new Round(cfg),v=new Display(createCanvas(1,1),null,art,r,cfg)
 const hud=new Interface(createCanvas(1,1),false)
 r.event=(k,e)=>{v.event(k,e,r);hud.event(k,e,r)}
 const ms=[],width=[]
 let tick=0
 for(let f=0;f<216;f++){
  const start=performance.now()
  for(let n=0;n<4;n++){
   r.update(1/60,{KeyW:tick<184,ShiftLeft:tick<94,KeyC:tick===64,KeyE:tick>128&&tick<184,ControlLeft:tick===205})
   tick++
  }
  v.draw(r,1/15);hud.draw(r,v,1000/15,cfg)
  const elapsed=performance.now()-start
  v.adapt(elapsed)
  if(f>=36){ms.push(elapsed);width.push(v.gl.w)}
 }
 ms.sort((a,b)=>a-b)
 const pct=q=>Number(ms[Math.floor(ms.length*q)].toFixed(1))
 const avg=arr=>Number((arr.reduce((a,b)=>a+b,0)/arr.length).toFixed(1))
 console.log(JSON.stringify({renderer:'CPU',quality,screen:[innerWidth,innerHeight],frames:ms.length,
  meanWidth:avg(width),meanMs:avg(ms),p50Ms:pct(.5),p95Ms:pct(.95),hits:r.hits,deaths:r.p.deaths}))
}
module.exports={loadArt}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1})
