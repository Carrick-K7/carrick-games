// Use this game's existing upload, draw and depth path on BOTH sides.
// A test shape, not a bus part. The hole centre and the nut opening
// remain clear against the orange wall. Distinct camera keys defeat the
// software renderer's same-pose static-world cache.
import {init,bake,view,upload,resize,draw,startFrame,finish,software,LIT} from '../../dist/render.js'
import {model,wall} from '../../dist/geo.js'
import {decode} from './mesh-codec.mjs'
const separation=.555,scale=.775
export function views(){
 const rows=[]
 for(const [angle,title] of [[0,'face'],[-.808,'left'],[.808,'right'],[2.45,'back']]){
  for(const mode of [0,2])for(const [k,pass]of ['cad','packed'].entries()){
   const cam=[+(separation*Math.sin(angle)).toFixed(9),.018,+(separation*Math.cos(angle)).toFixed(9),
    -Number(angle.toFixed(9))||0,.03242,mode,scale,0]
   rows.push({name:title+'-'+mode+'-'+pass,cam,pass:k})
  }
 }
 return rows
}
export async function makeRig(width,height){
 await init()
 resize(width,height)
 const data=await (await fetch('/qa/production/master.bin')).arrayBuffer()
 const head=new Uint32Array(data,0,3)
 if(head[0]!==2)throw Error('Expected hub and nut')
 const original=[new Float32Array(data,12,head[1]),new Float32Array(data,12+head[1]*4,head[2])]
 const packed=decode(new Uint8Array(data,12+(head[1]+head[2])*4))
 const surfaces=[original,original.map((v,i)=>packed.unpack(i,0,true))]
 const parts=surfaces.map(row=>row.map(bytes=>bake(new Map([[0,bytes]]))))
 const walls=[-1,1].map(side=>model(()=>{
  // The corner rays of the 16:9 oblique views are almost parallel to
  // this plane. A short backdrop leaves a transparent strip which the
  // colour key would count as part of the hub in both passes.
  wall(0,0,side*1.015,32,24,side===-1?0:Math.PI,0xb75522,LIT)
  for(let i=-9;i<=9;i++)wall(i*.118,0,side*1.014,.02,8,side===-1?0:Math.PI,0xd27b43,LIT)
 }))
 const ref=[{mesh:0,at:[0,0,0],spin:0}]
 for(let i=0;i<10;i++){
  const a=i*Math.PI/5
  ref.push({mesh:1,at:[.114*Math.cos(a),.114*Math.sin(a),.011],spin:-a})
 }
 const nodes=[ref,packed.meta.nodes.map(({mesh,at,q})=>({mesh,at,spin:-2*Math.atan2(q[2],q[3])}))]
 const triangles=(head[1]+10*head[2])/24
 upload(new Uint8Array(4096*4096))
 return ({cam,pass})=>{
  // The renderer keys its WASM cache on the array, consuming the first
  // eight fields as the camera. The trailing key is only a cache tag.
  startFrame([...cam,pass])
  draw(walls[cam[2]>0?0:1])
  for(const {mesh,at,spin} of nodes[pass])draw(parts[pass][mesh],...at,0,0,spin)
  finish()
  return {view,software,triangles,meta:[nodes[pass].length,parts[pass].length,separation,scale]}
 }
}
