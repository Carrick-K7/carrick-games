// The server has no writes, file-listing API, route fallback or public bind.
// The Node runner imports this version's game modules with the CPU renderer.
import {createServer} from 'node:http'
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {createCanvas,ImageData} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
const arg=process.argv[2]
const assembly=process.argv[3]==='--mesh'
const binary=assembly?(await import('../production/mount.mjs')).rigBytes():null
const files=['/qa/production/mesh-rig.mjs','/qa/production/mesh-codec.mjs']
if(arg==='--serve'){
 const port=Number(process.env.CG_PREVIEW_PORT)
 assert(Number.isInteger(port)&&port>=1024&&port<=65535)
 const html='<!doctype html><html lang="en"><title>Reality materials</title><canvas id="sky" width="1280" height="720"></canvas><canvas id="city"></canvas></html>'
 const server=createServer((req,res)=>{
  const path=req.url
  const isHTML=path==='/qa/visual/swatch.html'
  const isData=assembly&&path==='/qa/production/master.bin'
  if(req.method!=='GET'||!(isHTML||path==='/qa/visual/swatch.mjs'||/^\/dist\/[a-z0-9-]+\.js$/.test(path)||isData||assembly&&files.includes(path))){
   res.writeHead(404).end();return
  }
  if(isData){res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store'}).end(binary);return}
  let body
  try{body=isHTML?html:read(new URL('../..'+path,import.meta.url))}catch{res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':isHTML?'text/html;charset=utf-8':'text/javascript;charset=utf-8','Cache-Control':'no-store'})
  res.end(body)
 })
 server.listen(port,'127.0.0.1',()=>console.log('Local material inspection',port))
}else{
 assert(arg,'Supply a new folder or --serve')
 const dom={sky:createCanvas(1280,720),city:createCanvas(1280,720)}
 globalThis.document={getElementById:id=>dom[id],createElement:()=>createCanvas(1,1),body:{classList:{add(){}}}}
 globalThis.location={search:'cpu'}
 globalThis.fetch=async name=>{
  if(assembly&&name==='/qa/production/master.bin')return {arrayBuffer:()=>new Uint8Array(binary).buffer}
  assert.equal(name,'./render.wasm')
  return {arrayBuffer:()=>new Uint8Array(read(new URL('../../dist/render.wasm',import.meta.url))).buffer}
 }
 globalThis.ImageData=ImageData
 const {makeRig,views}=await import(assembly?'../production/mesh-rig.mjs':'./swatch.mjs')
 mkdirSync(arg)
 const draw=await makeRig(1280,720),metadata=[]
 for(const row of views()){
  const {view,software,triangles,meta}=draw(row)
  assert(software)
  assert.deepEqual([view.width,view.height],[1280,720])
  write(join(arg,row.name+'.png'),view.toBuffer('image/png'),{flag:'wx'})
  metadata.push({row,triangles,meta})
 }
 write(join(arg,'shots.json'),JSON.stringify({device:{gl:'WASM',w:1280,h:720},metadata}),{flag:'wx'})
 console.log(metadata.length,'material shots')
}
