import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolveObjectURL} from 'node:buffer'
import {loadImage} from '@napi-rs/canvas'
import {equipment} from '../dist/loadout.js?v=2.22.34'
import {prepare,refinePreview,detailFor} from '../dist/preparation.js?v=2.22.34'
import {rev} from '../dist/resources.js?v=2.22.34'

const read=file=>readFileSync(new URL('../dist/art/'+file,import.meta.url))
for(const id of [...equipment,'-recon']){
 const name='preview'+id+'.webp',bytes=read(name)
 assert(rev[name]&&bytes.length<20000,name)
 const image=await loadImage(bytes)
 assert(image.width>=310&&image.height>=90,name)
}

const oldFetch=globalThis.fetch,oldImage=globalThis.Image,seen=[]
let resume,hold,requested
function block(name){
 hold=name
 requested=Promise.withResolvers()
 return requested.promise
}
try{
 globalThis.fetch=async url=>{
  const name=url.split('?')[0].slice(4)
  seen.push(name)
  if(name===hold)await new Promise(resolve=>{resume=resolve;requested.resolve()})
  return new Response(read(name))
 }
 globalThis.Image=class{
  async decode(){
   const blob=resolveObjectURL(this.src)
   this.bytes=blob.size
   assert(blob.size>100)
  }
 }
 const options={compactPreview:true,deferPortrait:true}
 const rack=()=>prepare('rack',[14],undefined,options)
 const art=await rack(),models=art.meshes
 assert.deepEqual([...seen].sort(),['field-gear.bin','field-kit.bin','field-surfaces.bin'])
 assert(seen.reduce((sum,file)=>sum+read(file).length,0)<825000)
 assert(!models.recon1&&!models.gear14_2)
 assert.equal(models.hands0_1,models.hands0_2)
 assert.equal(await rack(),art)
 const before=art.patina
 await detailFor(14)
 assert(models.gear14_2?.length)
 assert.equal(seen.filter(f=>f.startsWith('portrait')).length,1)

 // The foreground match must not join a pending download for high-detail
 // hands, even with both originals now in the request cache.
 const delayedArms=block('arms.bin')
 const updates=[]
 const upgrading=refinePreview(14,()=>true,geometry=>updates.push(geometry))
 await delayedArms
 const entered=Promise.all([prepare('field'),rack(),prepare('catalog',[],undefined,options)])
 let timeout
 try{
  const deadline=new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Blocked on HD arms')),3000)})
  for(const x of await Promise.race([entered,deadline]))assert.equal(x,art)
  assert.equal(seen.at(-1),'field-units.bin')
  assert.equal(models.recon1,models.recon2)
  assert.equal(models.hands0_1,models.hands0_2)
 }finally{clearTimeout(timeout);resume()}
 await upgrading
 assert.deepEqual(updates,[true,false])
 assert.notEqual(models.hands0_1,models.hands0_2)
 assert.notEqual(art.patina,before)
 assert(!seen.includes('grain.webp')&&!seen.includes('ak47-base.jpg'))

 // Leave a vehicle before its model arrives. Keep the decoded geometry,
 // but do not install it over the next exhibit or fetch its textures.
 let active=true
 const delayedCar=block('atlas.bin')
 const stale=refinePreview('atlas',()=>active,()=>assert.fail('Stale update'))
 await delayedCar
 active=false;resume();await stale
 assert(!seen.includes('recovery.webp'))
 const changed=[]
 await refinePreview('recon',()=>true,geometry=>changed.push(geometry))
 assert.deepEqual(changed,[true,false])
 assert.notEqual(models.recon1,models.recon2)
 assert(seen.includes('operator.webp')&&seen.includes('ak47-base.jpg'))
 assert(!seen.includes('flight.bin')&&!seen.includes('airframe.webp'))
 await refinePreview('recon',()=>true,()=>assert.fail('Already at full quality'))
 assert.equal(new Set(seen).size,seen.length)
 console.log('Stock previews, three-pack rack, isolated upgrades, selector cancellation and match reuse passed')
}finally{
 resume?.()
 globalThis.fetch=oldFetch;globalThis.Image=oldImage
}
