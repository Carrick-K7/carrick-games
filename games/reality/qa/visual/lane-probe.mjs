// Optional offline WASM diagnostic. Keep the ordinary frame intact and
// record which pixels actually receive the exposed asphalt texture.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'

export const details=['bay','jurong','jp','ew27e','bus-179-s0','bus-199-s0'].flatMap(s=>[0,2].map(k=>'sg-'+s+'-'+k)).concat('sg-gardens-0','sg-gardens-2')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')

export async function probe(init,dir,stage){
 assert(['base','trial'].includes(stage))
 let tracked=false,begin=null,list=[],api
 const instantiate=WebAssembly.instantiate
 // Capture the API in this disposable process only. Never patch a module
 // or replace any instructions inside the actual game WASM.
 WebAssembly.instantiate=async(...args)=>{
  assert(!api)
  const result=await instantiate(...args)
  api=result.instance.exports
  return {instance:{exports:{...api,
   begin(...values){
    if(tracked){assert(!begin);begin=values}
    return api.begin(...values)
   },
   draw(...values){
    if(tracked)list.push(values)
    return api.draw(...values)
   }
  }}}
 }
 try{await init()}finally{WebAssembly.instantiate=instantiate}
 assert(api)
 return {
  arm(id){
   assert(!tracked)
   tracked=stage==='trial'&&details.includes(id)
   begin=null
   list=[]
  },
  read(id,canvas){
   if(!details.includes(id))return
   const png=canvas.toBuffer('image/png')
   writeFileSync(join(dir,id+'.png'),png,{flag:'wx'})
   if(!tracked)return
   tracked=false
   assert(begin&&list.length)
   const [w,h]=begin
   assert.deepEqual([w,h],[1280,720])
   const pixels=w*h
   const memory=api.memory.buffer
   const frame=Buffer.from(memory,65536,8*pixels)
   const original=Buffer.from(frame)
   const replay=()=>{
    api.begin(...begin)
    for(const params of list)api.draw(...params)
    assert.equal(api.memory.buffer,memory)
    assert(frame.subarray(pixels*4).equals(original.subarray(pixels*4)),id+' depth')
   }
   replay()
   assert(frame.equals(original),id+' unmodified replay')
   const maps=[]
   let roadCalls=0
   const found=new Set()
   for(const [,,mat]of list){
    const [width,height,count,flags]=new Uint32Array(memory,mat,4)
    if(!(flags&16))continue
    roadCalls++
    if(found.has(mat))continue
    assert.deepEqual([width,height,count,flags&32],[1024,2048,8,0])
    found.add(mat)
    const ptr=new Uint32Array(memory,mat+16,count)
    for(const [k,p]of ptr.entries()){
     const bytes=new Uint32Array(memory,p,(width>>k)*(height>>k))
     maps.push({bytes,saved:bytes.slice()})
    }
   }
   const response=rgb=>{
    for(const {bytes,saved}of maps){
     for(let i=0;i<bytes.length;i++)bytes[i]=(saved[i]&0xff000000)|rgb
    }
    replay()
    return new Uint32Array(memory,65536,pixels).slice()
   }
   const mask=Buffer.alloc(pixels/8)
   let covered=0
   try{
    const black=response(0),white=response(0xffffff)
    for(let i=0;i<pixels;i++)if(white[i]!==black[i]){
     mask[i>>3]|=1<<(i&7)
     covered++
    }
   }finally{
    for(const {bytes,saved}of maps)bytes.set(saved)
    frame.set(original)
   }
   replay()
   assert(frame.equals(original),id+' restored replay')
   const output={id,w,h,draws:list.length,roadCalls,levels:maps.length,covered,
    sha:sha(png),full:sha(original),restored:sha(frame),mask:mask.toString('base64')}
   writeFileSync(join(dir,id+'.mask.gz'),gzipSync(JSON.stringify(output),{level:9}),{flag:'wx'})
   console.log('Asphalt pixels',id,covered,'across',roadCalls,'draws')
  }
 }
}
