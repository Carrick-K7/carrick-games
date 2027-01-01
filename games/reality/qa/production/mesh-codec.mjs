// Reality's offline interchange between the model exporter and a renderer.
// Pure ECMAScript. Positions and UVs stay Float32, including tiled UVs.
// Keep face order and seams. The normal and tangent use the octahedral map.
export const bytesPerCorner=36
export const fields=Object.freeze({position:0,uv:12,linearRGB:20,hand:26,normal:28,tangent:32})
const magic=0x31474d52 // RMG1
const header=24
const {hypot,abs,min,max}=Math
const finite=Number.isFinite
const inRange=(value,n)=>Number.isInteger(value)&&value>=0&&value<n
const vector=(p,n)=>Array.isArray(p)&&p.length===n&&p.every(finite)
const sign=x=>x<0?-1:1
function check(ok,part){if(!ok)throw Error('Invalid RMG1 '+part)}
function fold(view,at,x,y,z){
 const s=abs(x)+abs(y)+abs(z)
 check(abs(x*x+y*y+z*z-1)<.00001,'unit vector')
 const a=x/s,b=y/s
 view.setInt16(at,Math.round(32767*(z<0?sign(a)*(1-abs(b)):a)),true)
 view.setInt16(at+2,Math.round(32767*(z<0?sign(b)*(1-abs(a)):b)),true)
}
function unfold(view,at,p,i){
 const a=view.getInt16(at,true)/32767,b=view.getInt16(at+2,true)/32767
 check(a>=-1&&b>=-1,'direction code')
 const z=1-abs(a)-abs(b)
 const x=z<0?sign(a)*(1-abs(b)):a
 const y=z<0?sign(b)*(1-abs(a)):b
 const length=hypot(x,y,z)
 p[i]=x/length;p[i+1]=y/length;p[i+2]=z/length
}
function validate(meta,available){
 const {nodes,meshes,materials,roots,units,axes}=meta
 check(units==='m'&&axes==='+X,+Y,-Z','coordinate system')
 for(const list of [nodes,meshes,materials,roots])check(Array.isArray(list)&&list.length,'table')
 const names=new Set()
 for(const {name,id} of materials){
  check(typeof name==='string'&&name&&inRange(id,4294967296)&&!names.has(id),'material')
  names.add(id)
 }
 let total=0
 for(const {parts} of meshes){
  check(Array.isArray(parts)&&parts.length,'mesh')
  for(const {mat,first,count,low,high} of parts){
   check(inRange(mat,materials.length),'material index')
   check(first===total&&count>0&&count%3===0&&Number.isSafeInteger(count)&&total+count<=available,'range')
   check(vector(low,3)&&vector(high,3)&&low.every((v,i)=>v<=high[i]),'bounds')
   total+=count
  }
 }
 check(total===available,'corner count')
 const visited=new Set(),used=new Set(),stack=[...roots]
 while(stack.length){
  const index=stack.pop()
  check(inRange(index,nodes.length)&&!visited.has(index),'node reference or cycle')
  const {name,mesh,at,q,children}=nodes[index]
  check(typeof name==='string'&&name&&Array.isArray(children),'node')
  check(vector(at,3)&&vector(q,4)&&abs(hypot(...q)-1)<1e-6,'pivot or rotation')
  if(mesh!==null){check(inRange(mesh,meshes.length),'instance');used.add(mesh)}
  visited.add(index)
  for(const child of children)stack.push(child)
 }
 check(visited.size===nodes.length&&used.size===meshes.length,'unreachable node or mesh')
}

// parts[].values uses the GLB's FLOAT stride (position, uv, linear rgb,
// normal, tangent and handedness). The vertex payload is independent of
// instance count. The same mesh may appear at several articulation points.
export function encode({materials,meshes,nodes,roots}){
 const streams=[]
 let first=0
 const tables=meshes.map(({parts})=>({parts:parts.map(({mat,values})=>{
  check(values instanceof Float32Array&&values.length>0&&values.length%45===0,'source stride')
  const count=values.length/15
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity]
  for(let i=0;i<values.length;i+=15)for(let k=0;k<3;k++){
   low[k]=min(low[k],values[i+k])
   high[k]=max(high[k],values[i+k])
  }
  const row={mat,first,count,low,high}
  first+=count
  streams.push(values)
  return row
 })}))
 const meta={units:'m',axes:'+X,+Y,-Z',meshes:tables,nodes,roots,materials}
 validate(meta,first)
 const text=new TextEncoder().encode(JSON.stringify(meta))
 const base=header+Math.ceil(text.length/4)*4
 const size=base+bytesPerCorner*first
 check(size<=0xffffffff,'size')
 const bytes=new Uint8Array(size)
 const view=new DataView(bytes.buffer)
 ;[magic,size,text.length,base,bytesPerCorner,first].forEach((v,k)=>view.setUint32(k*4,v,true))
 bytes.set(text,header)
 let b=base
 for(const a of streams)for(let i=0;i<a.length;i+=15,b+=bytesPerCorner){
  for(let j=0;j<5;j++){
   check(finite(a[i+j]),'position or UV')
   view.setFloat32(b+j*4,a[i+j],true)
  }
  for(let j=0;j<3;j++){
   const c=a[i+5+j]
   check(c>=0&&c<=1,'colour')
   view.setUint16(b+20+j*2,Math.round(65535*c),true)
  }
  check(abs(a[i+14])===1,'handedness')
  view.setInt8(b+26,a[i+14])
  fold(view,b+28,a[i+8],a[i+9],a[i+10])
  fold(view,b+32,a[i+11],a[i+12],a[i+13])
  check(abs(a[i+8]*a[i+11]+a[i+9]*a[i+12]+a[i+10]*a[i+13])<1e-5,'tangent plane')
 }
 return bytes
}

const srgb=v=>v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055
export function decode(bytes){
 check(bytes instanceof Uint8Array&&bytes.length>=header,'header')
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 const word=k=>view.getUint32(k*4,true)
 const size=word(2),base=word(3),count=word(5)
 check(word(0)===magic&&word(1)===bytes.length&&word(4)===bytesPerCorner,'version or length')
 check(base===header+Math.ceil(size/4)*4&&base+count*bytesPerCorner===bytes.length,'offsets')
 for(let j=header+size;j<base;j++)check(bytes[j]===0,'padding')
 const meta=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(header,header+size)))
 validate(meta,count)
 // Decode only requested parts. Reject damaged colours, bounds, frames or
 // padding before returning a part to either renderer.
 function unpack(mesh,index,legacy=false){
  const part=meta.meshes[mesh]?.parts[index]
  check(inRange(mesh,meta.meshes.length)&&inRange(index,meta.meshes[mesh].parts.length),'part')
  const {first,count,low,high}=part,step=legacy?8:15
  const values=new Float32Array(count*step)
  const p=new Float64Array(15)
  const l=[Infinity,Infinity,Infinity],h=[-Infinity,-Infinity,-Infinity]
  let b=base+first*bytesPerCorner
  for(let j=0;j<count;j++,b+=bytesPerCorner){
   for(let k=0;k<5;k++){
    const f=view.getFloat32(b+k*4,true)
    check(finite(f),'vertex')
    p[k]=f
    if(k<3){
     l[k]=min(l[k],f);h[k]=max(h[k],f)
     const c=view.getUint16(b+20+2*k,true)/65535
     p[5+k]=legacy?srgb(c):c
    }
   }
   const hand=p[14]=view.getInt8(b+26)
   check(abs(hand)===1&&!view.getUint8(b+27),'hand or padding')
   unfold(view,b+28,p,8);unfold(view,b+32,p,11)
   const dot=p[8]*p[11]+p[9]*p[12]+p[10]*p[13]
   check(abs(dot)<.0002,'tangent plane')
   const w=1/Math.sqrt(1-dot*dot)
   for(let k=0;k<3;k++)p[k+11]=(p[k+11]-p[k+8]*dot)*w
   for(let k=0;k<step;k++)values[j*step+k]=p[k]
  }
  for(let k=0;k<3;k++)check(l[k]===low[k]&&h[k]===high[k],'decoded bounds')
  return values
 }
 return {meta,unpack,count,base}
}
