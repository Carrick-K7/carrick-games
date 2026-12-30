import assert from 'node:assert/strict'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {createHash} from 'node:crypto'
import * as T from '../dist/vendor/three.module.js'
import {Plumes} from '../dist/plumes.js?v=2.22.40'
import {Round} from '../dist/sim.js?v=2.22.40'
import {LightField} from '../dist/relight.js?v=2.22.40'

globalThis.document={createElement:()=>createCanvas(1,1)}
const sheet=await loadImage(new URL('../dist/art/plumes.webp',import.meta.url))
const world=new T.Scene(),r=new Round({seed:13,format:0})
const sky=new Plumes(world,[[-37,68]],r.boxes,()=>new T.Sprite())
const bank=sky.sheet
const source=bank.low.value
assert.deepEqual([source.image.width,source.image.height],[256,256])
const shapes=[]
for(const img of [source.image,sheet]){
 const n=img.width>>3
 const c=createCanvas(n,n).getContext('2d')
 const cells=[],density=[]
 for(let j=0;j<64;j++){
  c.clearRect(0,0,n,n)
  c.drawImage(img,(j&7)*n,(j>>3)*n,n,n,0,0,n,n)
  const p=c.getImageData(0,0,n,n).data
  let ink=0
  for(let i=0;i<n*n;i++){
   const a=p[i*4+3]
   if(i<n||i>=n*(n-1)||!(i%n)||(i%n)===n-1)assert(a<14)
   ink+=a
  }
  density.push(ink/255/n/n)
  assert(ink>n*n*16&&ink<n*n*158)
  cells.push(createHash('sha256').update(p).digest('hex'))
 }
 assert.equal(new Set(cells).size,64)
 shapes.push(density)
}
const maxMip=Math.max(...shapes[0].map((a,i)=>Math.abs(a-shapes[1][i])))
assert(maxMip<.033)
for(const image of [null,{width:2048,height:512},source.image])bank.refine(image)
assert(bank.materials.every(m=>m.map===source))
bank.refine(sheet)
assert.equal(bank.blend.value,0)
const high=bank.materials[0].map
bank.refine(sheet)
assert(high.image===sheet&&bank.materials.every(m=>m.map===high&&m.transparent&&!m.depthWrite&&m.depthTest))
const program={...T.ShaderLib.sprite,uniforms:{}}
bank.materials[0].onBeforeCompile(program)
assert(program.vertexShader.includes('portWorld = modelMatrix'))
assert(program.fragmentShader.includes('vapor(float')&&program.fragmentShader.includes('weight*ground*hull*nearFade'))
assert.equal(program.uniforms.cloudMip,bank.low)
const slots=world.children.length
const vehicle=r.boxes.find(b=>b.type==='car'&&!b.c)
const p=sky.pillars.find(p=>p.index===vehicle.index)
r.p.x=vehicle.x+5;r.p.z=vehicle.z;r.time=16
sky.atmosphere(r,.01,false)
assert(!p.active&&!p.shown)
vehicle.armor=0
sky.atmosphere(r,.01,false)
assert(p.active&&p.shown&&p.flame.every(o=>o.visible))
const field=new LightField()
field.begin(r,0,sky.pillars)
assert(field.sources.some(o=>o.x===p.x&&o.y===p.y+1.67))
vehicle.armor=10
r.vehicle.hp=0
sky.atmosphere(r,.01,false)
assert(!p.shown&&p.all.every(o=>!o.visible)&&sky.pillars.at(-1).active)
r.format=3;sky.atmosphere(r,0,false)
assert(!sky.pillars.at(-1).active)
r.format=0
const point={x:3,y:.5,z:6}
const fire=sky.clouds[0]
function settle(time){
 r.time=time
 sky.atmosphere(r,.01,false)
 return fire.v.filter(o=>o.visible).flatMap(o=>[
  ...o.position.toArray(),...o.scale.toArray(),o.material.rotation,o.material.opacity,...o.material.userData.air.cell.toArray()
 ])
}
sky.explode(point,20)
assert.equal(settle(19.95).length,0)
assert.equal(settle(20).length,11)
const initial=fire.v[0].scale.x
const early=settle(20.144)
assert(early.length>=77&&fire.v[0].scale.x>initial*2)
assert(settle(20.79).length&&fire.v.slice(0,7).every(o=>!o.visible))
assert.deepEqual(settle(20.144),early)
let samples=0,plumes=0
for(let j=0;j<=384;j++){
 settle(20+j/120)
 for(const o of world.children){
  if(!o.visible)continue
  const q=o.material.userData.air
  if(!q)continue
  const {x,y,z}=q.cell
  assert(Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<64&&y>=0&&y<64)
  assert(z>=0&&z<=1&&o.material.opacity>=0&&o.material.opacity<=1)
  assert(o.scale.x>0&&o.scale.y>0&&o.position.toArray().every(Number.isFinite))
  samples++
  if(fire.v.includes(o))plumes++
 }
}
assert.equal(bank.blend.value,1)
assert(fire.v.every(o=>!o.visible))
for(let j=0;j<75;j++)sky.explode(point,24)
settle(24.2)
assert.equal(world.children.length,slots)
assert(sky.clouds.every(v=>v.event))
sky.reset()
assert(world.children.every(o=>!o.visible))
console.log({maxMip,samples,plumes,slots})
