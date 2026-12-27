import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas,ImageData} from '@napi-rs/canvas'
import {indexData} from '../dist/sg-net.js'

// Use the same district masks, street metadata and collision volumes as the
// browser, including the underground entrances and individual building tiers.
const elements=new Map()
globalThis.ImageData=ImageData
globalThis.document={documentElement:{dataset:{region:'sg'}},getElementById(id){
 if(!elements.has(id)){
  const node=createCanvas(1,1)
  node.setAttribute=()=>{};node.dataset={}
  elements.set(id,node)
 }
 return elements.get(id)
},createElement:()=>createCanvas(1,1),body:{classList:{add(){}}}}
globalThis.location={search:'cpu'}
globalThis.fetch=async()=>({arrayBuffer:async()=>readFileSync('dist/render.wasm')})
const {masks}=await import('../dist/sg-world.js')
const load=id=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+id+'.bin')))
export const db=indexData(...['roads','blocks','land','transit','places'].map(load),masks,load('streets'),load('volumes'))
db.links=load('links')
