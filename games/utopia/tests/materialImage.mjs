import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { recoverMap } from '../src/materialImage.ts'

const files=['loom','kiln','maple']
let checked=0
for(const label of files){
  const file=readFileSync(new URL('../src/'+label+'Surface.png',import.meta.url))
  const target=label+'.png'
  const bad=256*1024
  for(const mode of ['clean','partial','timeout','changed','short','offset','hole','rejected','whole','type','abort']){
    const ctl=new AbortController()
    let count=0,lost=false,first=0
    const read=async(url,init)=>{
      assert.equal(url,target)
      assert.equal(init.mode,'same-origin')
      assert.equal(init.redirect,'error')
      assert(!init.signal.aborted)
      const [_,lo,hi]=/^bytes=(\d+)-(\d+)$/.exec(init.headers.Range)
      const start=+lo,end=Math.min(+hi,file.length-1)
      count++
      if(!start)first++
      const headers={'Content-Type':'image/png',ETag:'"current"'}
      if(mode==='whole')return new Response(file,{headers})
      if(start===bad){
        if(mode==='abort'){ctl.abort();throw Error('disposed')}
        if(mode==='timeout'&&!lost){lost=true;throw Error('reset')}
        if(mode==='changed')headers.ETag='"other"'
        if(mode==='type')headers['Content-Type']='text/html'
        if(mode==='rejected')return new Response('missing',{status:404})
      }
      const startHeader=mode==='offset'&&start===bad?start+1:start
      const total=mode==='hole'&&start===bad?file.length+1:file.length
      headers['Content-Range']='bytes '+startHeader+'-'+end+'/'+total
      let body=file.subarray(start,end+1)
      if(start===bad&&(mode==='short'||mode==='partial'&&!lost)){
        body=body.subarray(0,11)
        lost=true
      }
      if(start===2*bad)await new Promise(r=>setTimeout(r,2))
      return new Response(body,{status:206,headers})
    }
    if(['clean','partial','timeout','whole'].includes(mode)){
      const result=await recoverMap(target,ctl,read)
      assert(Buffer.from(await result.arrayBuffer()).equals(file))
      assert.equal(result.type,'image/png')
      assert.equal(count,mode==='whole'?1:Math.ceil(file.length/bad)+(mode==='clean'?0:1))
      assert(!ctl.signal.aborted)
    }else{
      await assert.rejects(recoverMap(target,ctl,read))
      assert(ctl.signal.aborted)
    }
    assert.equal(first,1)
    checked++
  }
}
console.log('PASS full and interrupted PNGs, ranges, version, size, cancellation and ordered bytes',checked)
