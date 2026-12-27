// QA-only substitution, run via node --import. The game never loads CAD or this hook.
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const target=new URL('../../dist/sg-kerb-art.js',import.meta.url).href
const post='  pole(5.64,(base+top)/2,1.06,.066,top-base,metal,10,1)'
const original=post+'\n  box(5.64,signY,1.06,.102,signHeight,1.248,deep)'
const model=process.env.SIGN_PILOT==='legacy'?null:JSON.parse(readFileSync(process.env.SIGN_PILOT,'utf8'))
if(model)assert.equal(model.version,'0.15.0')
let substituted=false
registerHooks({
 load(url,context,nextLoad){
  const module=nextLoad(url,context)
  if(url!==target)return module
  const source=module.source.toString()
  assert.equal(source.split(original).length,2,'Check original geometry before comparing')
  substituted=true
  if(!model)return {...module,source:source.replace(post,'  pole(5.64,.96,1.06,.066,1.64,metal,10,1)')}
  return {...module,source:`
import {face as signTriangle} from './geo.js'
const signModel=${JSON.stringify(model)}
function signPilot(){
 // The post starts at the original 140 mm and finishes under the 1550 mm socket.
 pole(5.64,.845,1.06,.066,1.41,metal,10,1)
 const p=signModel.positions.map(([x,y,z])=>[5.64+x/1000,2.18+y/1000,1.06+z/1000])
 for(const {faces,colour} of signModel.parts)
  for(const [a,b,c,light] of faces)signTriangle(p[a],p[b],p[c],null,colour,0,light)
}
${source.replace(original,`  if(k.id==='27111')signPilot()
  else{
${original}
  }`)}`}
 }
})
process.once('beforeExit',()=>assert(substituted,'No kerb module was loaded'))
