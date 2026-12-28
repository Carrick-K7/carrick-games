// Fault injection is restricted to local builds in the capture harness.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { PNG } from 'playwright-core/lib/utilsBundle'

export function recoveryProbe(){
  const files=new Map()
  return {
    async respond(route,path,name){
      if(!files.has(name)){
        const original=await readFile(path)
        files.set(name,{original,damaged:false,decoded:createHash('sha256').update(PNG.sync.read(original).data).digest('hex')})
      }
      const entry=files.get(name)
      const range=route.request().headers().range
      const headers={'Content-Type':'image/png',ETag:'"test-image"'}
      if(!range)return route.fulfill({status:200,headers,body:Buffer.alloc(0)})
      const [,a,b]=/^bytes=(\d+)-(\d+)$/.exec(range)
      const start=+a,end=Math.min(+b,entry.original.length-1)
      let body=entry.original.subarray(start,end+1)
      if(start>0&&!entry.damaged){entry.damaged=true;body=body.subarray(0,193)}
      headers['Content-Range']='bytes '+start+'-'+end+'/'+entry.original.length
      return route.fulfill({status:206,headers,body})
    },
    async verify(page){
      for(const key of ['mapleSurface','kilnSurface','loomSurface'])assert(files.has(key))
      for(const [key,file] of files){
        assert(file.damaged,key)
        const digest=await page.evaluate(async key=>{
          const image=game.display.u[key].value.image
          const target=document.createElement('canvas')
          const w=target.width=image.naturalWidth,h=target.height=image.naturalHeight
          const context=target.getContext('2d')
          context.drawImage(image,0,0)
          const bytes=context.getImageData(0,0,w,h).data
          const hash=await crypto.subtle.digest('SHA-256',bytes)
          return [...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('')
        },key)
        assert.equal(digest,file.decoded,key)
        console.log('PASS recovered RGBA',key,digest)
      }
    },
  }
}
