'use strict'
// Extra offline diagnostic. Capture the work delivered to WebGL, identified
// by actual bytes rather than object handles or allocation order. No part
// of this hook is installed for timing, release builds or regular captures.
module.exports=function submission(){
 const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
  x=>x.toString(16).padStart(2,'0')).join('')
 const hash=x=>digest(new TextEncoder().encode(JSON.stringify(x)))
 const contexts=new WeakMap()
 const canvas=HTMLCanvasElement.prototype,open=canvas.getContext
 canvas.getContext=function(type,...opts){
  const gl=open.call(this,type,...opts)
  if(type!=='webgl'||!gl||contexts.has(gl))return gl
  const hook=(name,watch)=>{
   const original=gl[name]
   gl[name]=function(...args){
    const result=original.apply(this,args)
    watch(args,result)
    return result
   }
  }
  const labels=new WeakMap(),buffers=new WeakMap(),textures=new WeakMap(),units=[]
  const attributes=[],uniform={},state={},sources=[]
  let active=0,buffer,rows,vertices
  hook('bindBuffer',([,b])=>{buffer=b})
  hook('bufferData',([,data])=>{
   if(typeof data!=='number')throw Error('Expecting an allocated vertex buffer')
   buffers.set(buffer,new Map())
  })
  hook('bufferSubData',([,offset,data])=>{
   if(!(data instanceof Float32Array)||data.length%8)throw Error('Unrecognised vertices')
   const lo=[Infinity,Infinity,Infinity],hi=lo.map(n=>-n)
   for(let j=0;j<data.length;j+=8)for(let k=0;k<3;k++){
    const p=data[j+k]
    if(!Number.isFinite(p))throw Error('Nonfinite position')
    if(p<lo[k])lo[k]=p
    if(p>hi[k])hi[k]=p
   }
   buffers.get(buffer).set(offset,{length:data.byteLength,sum:digest(data),box:[lo,hi]})
  })
  hook('vertexAttribPointer',([index,...layout])=>{attributes[index]={buffer,layout}})
  hook('getUniformLocation',([,name],loc)=>{if(loc)labels.set(loc,name)})
  for(const key of ['1i','2f','3f','4f','3fv','4fv']){
   hook('uniform'+key,([loc,...values])=>{
    if(loc)uniform[labels.get(loc)]=(key.endsWith('v')?Array.from(values[0]):values).map(Math.fround)
   })
  }
  hook('shaderSource',([,source])=>sources.push(source))
  for(const name of ['viewport','blendFuncSeparate','depthMask','clearColor'])hook(name,args=>{state[name]=args})
  hook('enable',([cap])=>{state[cap]=true})
  hook('disable',([cap])=>{state[cap]=false})
  hook('activeTexture',([unit])=>{active=unit-gl.TEXTURE0})
  hook('bindTexture',([,t])=>{units[active]=t;if(t&&!textures.has(t))textures.set(t,{params:{}})})
  for(const key of ['texParameteri','texParameterf'])hook(key,([,id,v])=>{textures.get(units[active]).params[id]=v})
  hook('generateMipmap',()=>{textures.get(units[active]).mips=true})
  for(const sub of [true,false])hook(sub?'texSubImage2D':'texImage2D',args=>{
   const q=textures.get(units[active]),src=args.at(-1),canvas=src instanceof HTMLCanvasElement
   const pixels=canvas?src.getContext('2d').getImageData(0,0,src.width,src.height):null
   if(args[1]!==0||sub&&(args[2]!==0||args[3]!==0))throw Error('Only whole base levels supported')
   const dims=pixels?[pixels.width,pixels.height]:args.slice(sub?4:3,sub?6:5)
   if(sub&&(q.dims[0]!==dims[0]||q.dims[1]!==dims[1]))throw Error('Partial texture upload')
   q.dims=dims;q.format=args.slice(-3,-1);q.sum=digest(pixels?pixels.data:src)
  })
  const texture=t=>{
   if(!t)return null
   const {dims,format,sum,params,mips=false}=textures.get(t)
   return sum.then(v=>[dims,format,v,params,mips])
  }
  hook('drawArrays',([mode,first,count])=>{
   if(!rows)return
   const [{buffer:b,layout:[,,,stride]}]=attributes
   if(stride!==32||attributes.length!==3||attributes.some(a=>a.buffer!==b))throw Error('Unrecognised layout')
   const data=buffers.get(b).get(first*stride)
   if(!data||data.length!==count*stride)throw Error('Non-contiguous draw')
   vertices+=count
   rows.push(Promise.all([mode,count,data.sum,texture(units[0]),texture(units[1]),
    attributes.map(a=>a.layout),{...uniform},{...state},data.box]))
  })
  contexts.set(gl,{
   begin(){rows=[];vertices=0},
   async end(detailed){
    const raw=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4)
    gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,raw)
    const sent=rows;rows=null
    const commands=await Promise.all(sent)
    const payload={draws:sent.length,vertices,rgba:await digest(raw)}
    if(!detailed){
     // The general fingerprint uses actual bytes. The enclosing
     // positions are redundant unless checking individual omissions.
     payload.inputs=await hash([sources,commands.map(r=>r.slice(0,8))])
     return payload
    }
    const names=new Map(),values=[]
    function index(v){
     const key=JSON.stringify(v)
     if(!names.has(key)){names.set(key,values.length);values.push(v)}
     return names.get(key)
    }
    const stream=commands.map(row=>row.map(index))
    return {...payload,inputs:await hash([sources,commands]),sources,stream,values}
   }
  })
  return gl
 }
 window.realitySubmission=gl=>contexts.get(gl)
}
