// Keep the ordinary image cache on the fast path. A stalled transfer of
// a multi-megabyte relief map must not leave this visit without a surface.
// Only retry the same local asset. Standalone files never enter fetch().
import { Texture, TextureLoader } from 'three'

const block=256*1024
const maxBytes=32*1024*1024
const directTimeout=18000
const idleTimeout=45000

type Read=(url:string,init:RequestInit)=>Promise<Response>
type Segment={data:Blob,total:number,etag:string|null,whole:boolean}
async function read(url:string,start:number,end:number,readFile:Read,parent:AbortSignal):Promise<Segment>{
  const controller=new AbortController()
  const cancel=()=>controller.abort()
  if(parent.aborted)throw new Error('Disposed material')
  parent.addEventListener('abort',cancel,{once:true})
  let timer=setTimeout(cancel,idleTimeout)
  // A working low-bandwidth connection may take minutes for a batch.
  // Restart the idle timer after progress, never on a zero-byte read.
  async function receive(response:Response,limit:number){
    if(!response.body)throw new Error('Missing image body')
    const reader=response.body.getReader()
    const parts:Blob[]=[]
    let size=0
    try{
      for(;;){
        const result=await reader.read()
        if(result.done)break
        const bytes=result.value
        if(!bytes.length)continue
        size+=bytes.length
        if(size>limit)throw new Error('Oversized image body')
        clearTimeout(timer)
        timer=setTimeout(cancel,idleTimeout)
        parts.push(new Blob([bytes]))
      }
    }finally{
      reader.releaseLock()
    }
    return new Blob(parts,{type:'image/png'})
  }
  try{
    const response=await readFile(url,{
      headers:{Range:'bytes='+start+'-'+end},
      signal:controller.signal,redirect:'error',mode:'same-origin',
    })
    const {headers,status}=response
    const etag=headers.get('etag')
    const kind=headers.get('content-type')?.split(';')[0].trim()
    if(kind!=='image/png'||Number(headers.get('content-length'))>maxBytes)
      throw new Error('Unexpected material response')
    if(status===200&&start===0){
      // A local server is allowed to ignore a range and return the file.
      const data=await receive(response,maxBytes)
      if(!data.size||data.size>maxBytes)throw new Error('Invalid texture length')
      return {data,etag,total:data.size,whole:true}
    }
    const fields=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(headers.get('content-range')??'')
    if(status!==206||!fields)throw new Error('Missing material range')
    const total=Number(fields[3]),last=Number(fields[2])
    if(total>maxBytes||total<=start||Number(fields[1])!==start||last!==Math.min(total-1,end))
      throw new Error('Mismatched material range')
    const data=await receive(response,last-start+1)
    if(data.size!==last-start+1)throw new Error('Incomplete material range')
    return {data,total,etag,whole:false}
  }catch(error){
    cancel()
    throw error
  }finally{
    clearTimeout(timer)
    parent.removeEventListener('abort',cancel)
  }
}

// The nine maps share the same origin. Three workers per image can fill
// the browser's connection queue long before more transfers can start.
// Share the budget across maps and hold a slot until the body is read.
const pending = new Set<() => void>()
const maxReads = 6
let active = 0
function schedule(signal: AbortSignal, request: () => Promise<Segment>): Promise<Segment> {
  if (signal.aborted) return Promise.reject(new Error('Disposed material'))
  function start() {
    active++
    return request().finally(() => {
      active--
      const next = pending.values().next().value
      if (next) {
        pending.delete(next)
        next()
      }
    })
  }
  if (active < maxReads) return start()
  return new Promise((resolve, reject) => {
    function resume() {
      signal.removeEventListener('abort', cancel)
      resolve(start())
    }
    function cancel() {
      pending.delete(resume)
      reject(new Error('Disposed material'))
    }
    signal.addEventListener('abort', cancel, { once: true })
    pending.add(resume)
  })
}

// A changed response, even one of equal length, invalidates the entire
// attempt. Join blobs in offset order only after every part was received.
export async function recoverMap(url:string,abort:AbortController,readFile:Read=fetch){
  const segment=async(i:number)=>{
    const start=i*block
    const request=()=>schedule(abort.signal,
      ()=>read(url,start,start+block-1,readFile,abort.signal))
    try{return await request()}catch(error){
      if(abort.signal.aborted)throw error
      return await request()
    }
  }
  try{
    const first=await segment(0)
    if(first.whole)return first.data
    const count=Math.ceil(first.total/block), parts:Blob[]=[first.data]
    let next=1
    const worker=async()=>{
      while(next<count){
        const i=next++,part=await segment(i)
        if(first.total!==part.total||first.etag!==part.etag)throw new Error('Material changed while loading')
        parts[i]=part.data
      }
    }
    await Promise.all([worker(),worker(),worker()])
    const file=new Blob(parts,{type:'image/png'})
    if(file.size!==first.total)throw new Error('Missing material bytes')
    return file
  }catch(error){
    abort.abort()
    throw error
  }
}

export function materialImage(source:URL,height:number){
  if((source.protocol!=='https:'&&source.protocol!=='http:')||source.origin!==location.origin)
    return new TextureLoader().load(source.href)
  const map=new Texture(), controller=new AbortController()
  const direct=new Image()
  let disposed=false, recovering=false
  const usable=(img:HTMLImageElement)=>img.naturalWidth===2048&&img.naturalHeight===height
  let frame:number|undefined,timer:ReturnType<typeof setTimeout>|undefined
  const stop=()=>{
    if(frame!==undefined)cancelAnimationFrame(frame)
    clearTimeout(timer)
    direct.onload=null
    direct.onerror=null
  }
  const dispose=()=>{
    disposed=true
    controller.abort()
    stop()
    direct.removeAttribute('src')
    map.removeEventListener('dispose',dispose)
  }
  const publish=(img:HTMLImageElement)=>{
    if(disposed)return
    map.removeEventListener('dispose',dispose)
    map.image=img
    map.needsUpdate=true
  }
  const retry=async()=>{
    if(disposed||recovering)return
    recovering=true
    stop()
    direct.removeAttribute('src')
    try{
      const file=await recoverMap(source.href,controller)
      if(disposed)return
      const url=URL.createObjectURL(file)
      try{
        const image=new Image()
        image.src=url
        await image.decode()
        if(!usable(image))throw new Error('Invalid material dimensions')
        publish(image)
      }finally{
        URL.revokeObjectURL(url)
      }
    }catch(error){
      if(!disposed)console.warn('Material image unavailable',map.name,error)
    }
  }
  map.addEventListener('dispose',dispose)
  direct.onerror=retry
  direct.onload=()=>{
    if(!usable(direct))return void retry()
    stop()
    publish(direct)
  }
  direct.src=source.href
  // Start downloading immediately. The first draw may block delivery of
  // image events for longer than the deadline, synchronously or in the
  // first animation frame. Give the browser a turn after that draw.
  frame=requestAnimationFrame(()=>{
    frame=requestAnimationFrame(()=>{
      frame=undefined
      timer=setTimeout(()=>{
        // A finished image still has its load or error event to deliver.
        if(!direct.complete)void retry()
      },directTimeout)
    })
  })
  return map
}
