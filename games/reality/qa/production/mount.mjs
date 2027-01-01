// A section of the build123d hardware library mounted vertically for
// inspection. Rotating the CAD plate upright maps CAD X,Y,Z to game
// right, up, towards the inspector. All dimensions originate in mm.
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {frame} from './frame.mjs'
import {encode} from './mesh-codec.mjs'
const data=JSON.parse(gunzipSync(read(new URL('sections.json.gz',import.meta.url))))
const {parts}=JSON.parse(Buffer.from(data.cad,'base64'))
const {hub,nut}=JSON.parse(read(new URL('hardware.json',import.meta.url)))
const {sin,cos,PI,hypot,max}=Math
export function master(){
 const values=[],meshes=[],nodes=[]
 const materials=[{name:'hub',id:60},{name:'nut',id:61}]
 const roots=[0]
 for(const [mat,{name}] of materials.entries()){
  const {xyz,tri}=parts[name+'.body']
  const source=new Float32Array(tri.length*24)
  let k=0
  for(const [i,j,l] of tri){
   const [p,q,r]=[xyz[i],xyz[j],xyz[l]]
   const a=q.map((v,t)=>v-p[t]),b=r.map((v,t)=>v-p[t])
   const x=a[1]*b[2]-a[2]*b[1],y=a[2]*b[0]-a[0]*b[2],z=a[0]*b[1]-a[1]*b[0]
   const d=hypot(x,y,z)
   const light=.22+.58*max(0,(-.56*x+.52*y+.65*z)/d)
    +.34*max(0,(.75*x-.41*y+.517*z)/d)**12
   const tint=mat?[.94,.92,.84]:[.72,.78,.82]
   for(const [u,v,w] of [p,q,r]){
    source[k++]=u/1000;source[k++]=v/1000;source[k++]=w/1000
    source[k++]=u/64;source[k++]=v/64
    for(const c of tint)source[k++]=Math.min(1,c*light)
   }
  }
  const out=frame(source)
  assert.equal(out.skipped,0)
  meshes.push({parts:[{mat,values:out.buffer}]})
  values.push(source)
 }
 nodes.push({name:'hub',mesh:0,at:[0,0,0],q:[0,0,0,1],children:[]})
 for(let i=0;i<hub.count;i++){
  const a=2*PI*i/hub.count,angle=a/2
  const at=[hub.pitch*cos(a)/1000,hub.pitch*sin(a)/1000,hub.thickness/1000]
  nodes[0].children.push(nodes.length)
  nodes.push({name:'nut-'+i,mesh:1,at,q:[0,0,sin(angle),cos(angle)],children:[]})
 }
 return {model:{roots,meshes,materials,nodes},values,settings:{hub,nut}}
}
// This bundle is served in memory by the QA rig only. No extra distribution
// file. Prefix the original float streams to the packed copy for A/B.
export function rigBytes(){
 const {model,values}=master()
 const head=new Uint32Array([values.length,...values.map(a=>a.length)])
 const data=new Uint8Array(encode(model))
 return Buffer.concat([Buffer.from(head.buffer),...values.map(a=>Buffer.from(a.buffer)),data])
}
